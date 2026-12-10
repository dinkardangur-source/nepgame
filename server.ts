import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import dns from 'dns';
import net from 'net';
import { fileURLToPath } from 'url';
import { GoogleGenAI, GenerateVideosOperation } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

function isAllowedCorsOrigin(origin: string | undefined, reqHost: string | undefined): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) {
      return true;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return true;
    }
    if (parsed.protocol === 'https:' && (hostname.endsWith('.run.app') || hostname.endsWith('.web.app') || hostname.endsWith('.firebaseapp.com'))) {
      return true;
    }
    if (parsed.protocol === 'capacitor:') {
      return hostname === 'localhost';
    }
  } catch {
    return false;
  }
  return false;
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const reqHost = typeof req.headers.host === 'string' ? req.headers.host : undefined;
  if (isAllowedCorsOrigin(origin, reqHost) && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

let ai: GoogleGenAI | null = null;
let cachedGeminiKey: string | undefined;

function getGenAIClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  if (!ai || cachedGeminiKey !== key) {
    ai = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedGeminiKey = key;
  }
  return ai;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_ASPECT_RATIOS = new Set(['1:1', '3:4', '9:16', '16:9', '4:3']);
const ALLOWED_IMAGE_SIZES = new Set(['1K', '2K', '4K']);

function normalizeImageMimeType(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase();
    if (ALLOWED_IMAGE_MIME_TYPES.has(cleaned)) return cleaned;
  }
  return 'image/jpeg';
}

function getUpstreamErrorInfo(error: unknown, fallbackMessage: string): { status: number; message: string } {
  const errObj = error as { status?: number; code?: number; message?: string } | undefined;
  const rawMessage = typeof errObj?.message === 'string' && errObj.message.trim()
    ? errObj.message.trim()
    : fallbackMessage;
  const rawStatus = Number(errObj?.status ?? errObj?.code);
  if (rawStatus === 400 || rawStatus === 403 || rawStatus === 404 || rawStatus === 429) {
    return { status: rawStatus, message: rawMessage };
  }
  if (/PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(rawMessage)) {
    return { status: 403, message: rawMessage };
  }
  if (/RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
    return { status: 429, message: rawMessage };
  }
  return { status: 500, message: rawMessage };
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const { status } = getUpstreamErrorInfo(error, '');
      const isTransient = status === 429 || status === 503 || status === 500;
      if (!isTransient || attempt >= maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

if (!process.env.GEMINI_API_KEY) {
  console.warn('[Himalayan Realms] GEMINI_API_KEY not found in environment.');
} else {
  getGenAIClient();
}

// Veo Video Generation API
app.post('/api/generate-video', async (req: Request, res: Response) => {
  try {
    const client = getGenAIClient();
    if (!client) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const mimeType = normalizeImageMimeType(body.mimeType);
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    const aspectRatio = body.aspectRatio === '9:16' ? '9:16' : '16:9';

    if (!imageBase64.trim()) {
      return res.status(400).json({ error: 'imageBase64 is required.' });
    }

    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');

    const operation = await withGeminiRetry(() =>
      client.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: prompt || 'Cinematic fantasy realm sequence with subtle environmental motion and natural lighting',
        image: {
          imageBytes: cleanBase64,
          mimeType,
        },
        config: {
          numberOfVideos: 1,
          resolution: '720p',
          aspectRatio,
        },
      })
    );

    console.log('[Veo] Video generation started:', operation.name);
    return res.json({ operationName: operation.name });
  } catch (error: unknown) {
    console.error('[Veo] Error starting video generation:', error);
    const { status, message } = getUpstreamErrorInfo(error, 'Failed to start video generation');
    return res.status(status).json({ error: message });
  }
});

// Video polling
app.post('/api/video-status', async (req: Request, res: Response) => {
  try {
    const client = getGenAIClient();
    if (!client) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }
    const operationName = typeof req.body?.operationName === 'string' ? req.body.operationName.trim() : '';
    if (!operationName || operationName.length > 512) {
      return res.status(400).json({ error: 'Valid operationName is required.' });
    }
    const op = new GenerateVideosOperation();
    op.name = operationName;
    const updated = await withGeminiRetry(() => client.operations.getVideosOperation({ operation: op }));
    return res.json({ done: !!updated.done, error: updated.error || null });
  } catch (error: unknown) {
    console.error('[Veo] Error checking status:', error);
    const { status, message } = getUpstreamErrorInfo(error, 'Failed to check status');
    return res.status(status).json({ error: message });
  }
});

// Video download
app.post('/api/video-download', async (req: Request, res: Response) => {
  try {
    const client = getGenAIClient();
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!client || !key) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }
    const operationName = typeof req.body?.operationName === 'string' ? req.body.operationName.trim() : '';
    if (!operationName || operationName.length > 512) {
      return res.status(400).json({ error: 'Valid operationName is required.' });
    }
    const op = new GenerateVideosOperation();
    op.name = operationName;
    const updated = await client.operations.getVideosOperation({ operation: op });
    const videoUri = updated.response?.generatedVideos?.[0]?.video?.uri;
    if (!videoUri) {
      return res.status(404).json({ error: 'Video URI not ready or generation failed' });
    }

    const safeVideoUrl = await assertSafeExternalHttpsUrl(videoUri);
    const videoHost = safeVideoUrl.hostname.toLowerCase();
    if (videoHost !== 'generativelanguage.googleapis.com' && !videoHost.endsWith('.googleapis.com')) {
      return res.status(502).json({ error: 'Unexpected video host returned by upstream operation.' });
    }

    const videoRes = await fetch(safeVideoUrl.toString(), {
      headers: { 'x-goog-api-key': key },
    });
    if (!videoRes.ok) {
      throw new Error(`Failed to fetch video stream from Google servers: ${videoRes.statusText}`);
    }
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', 'inline; filename="himalayan_realm_animated.mp4"');
    const arrayBuffer = await videoRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    res.end(buffer);
  } catch (error: unknown) {
    console.error('[Veo] Error downloading video:', error);
    const { status, message } = getUpstreamErrorInfo(error, 'Failed to download video');
    return res.status(status).json({ error: message });
  }
});

// Image Generation & Editing API using gemini-nano-banana-2.1
app.post('/api/generate-image', async (req: Request, res: Response) => {
  try {
    const client = getGenAIClient();
    if (!client) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const mimeType = normalizeImageMimeType(body.mimeType);
    const aspectRatio =
      typeof body.aspectRatio === 'string' && ALLOWED_IMAGE_ASPECT_RATIOS.has(body.aspectRatio)
        ? body.aspectRatio
        : '1:1';
    const imageSize =
      typeof body.imageSize === 'string' && ALLOWED_IMAGE_SIZES.has(body.imageSize)
        ? body.imageSize
        : '1K';

    if (!prompt) {
      return res.status(400).json({ error: 'prompt is required.' });
    }

    const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
    if (imageBase64.trim()) {
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
      parts.push({
        inlineData: {
          data: cleanBase64,
          mimeType,
        },
      });
    }
    parts.push({ text: prompt });

    const response = await withGeminiRetry(() =>
      client.models.generateContent({
        model: 'gemini-nano-banana-2.1',
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio,
            imageSize,
          },
        },
      })
    );

    let resultImageUrl: string | null = null;
    let resultText = '';
    const candidateParts = response.candidates?.[0]?.content?.parts || [];
    for (const part of candidateParts) {
      if ((part as { thought?: boolean }).thought) continue;
      if (part.inlineData?.data) {
        resultImageUrl = `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
      } else if (part.text) {
        resultText += part.text;
      }
    }

    if (!resultImageUrl) {
      return res.status(500).json({ error: 'Model did not return an image part.', text: resultText });
    }

    return res.json({ imageUrl: resultImageUrl, text: resultText });
  } catch (error: unknown) {
    console.error('[ImageStudio] Error generating image:', error);
    const { status, message } = getUpstreamErrorInfo(error, 'Failed to generate image');
    return res.status(status).json({ error: message });
  }
});

const MAX_IMPORT_GLB_BYTES = 60 * 1024 * 1024; // 60 MB hard limit

function isBlockedIpAddress(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!normalized) return true;
  if (normalized.startsWith('::ffff:')) {
    return isBlockedIpAddress(normalized.slice(7));
  }
  const family = net.isIP(normalized);
  if (family === 4) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (family === 6) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd')) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafeExternalHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Please enter a valid https:// URL to a .glb or .gltf 3D model.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only secure https:// model URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Model URLs must not contain embedded credentials.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Local or private network URLs cannot be imported.');
  }

  if (net.isIP(host) && isBlockedIpAddress(host)) {
    throw new Error('Private or reserved IP addresses cannot be imported.');
  }

  if (
    (host === 'hyper3d.ai' || host === 'www.hyper3d.ai') &&
    parsed.pathname.toLowerCase().includes('/workspace/')
  ) {
    throw new Error(
      'This Hyper3D workspace link is an interactive webpage behind your Hyper3D login, not a direct .glb file. Open it in Hyper3D, click Export -> .GLB, and upload the downloaded .glb file (or paste its direct .glb download URL).'
    );
  }

  if (!net.isIP(host)) {
    const records = await dns.promises.lookup(host, { all: true });
    if (!records || records.length === 0) {
      throw new Error('Unable to resolve model host.');
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        throw new Error('Resolved model host points to a private or reserved network address.');
      }
    }
  }

  return parsed;
}

function isValidGlbOrGltfBuffer(buf: Buffer): boolean {
  if (buf.length >= 12 && buf.readUInt32LE(0) === 0x46546c67) {
    return true;
  }
  const head = buf.subarray(0, Math.min(buf.length, 4096)).toString('utf8').trimStart();
  return head.startsWith('{') && head.includes('"asset"');
}

app.post('/api/import-glb-url', async (req: Request, res: Response) => {
  try {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      return res.status(400).json({ error: 'Please provide an https:// URL to a .glb or .gltf file.' });
    }

    let currentUrl = (await assertSafeExternalHttpsUrl(rawUrl)).toString();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    try {
      let response: globalThis.Response | null = null;
      for (let hops = 0; hops < 4; hops++) {
        response = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            Accept: 'model/gltf-binary,model/gltf+json,application/octet-stream,*/*;q=0.5',
            'User-Agent': 'HimalayanRealms-AssetLoader/1.0',
          },
        });

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          if (!location) break;
          const nextResolved = new URL(location, currentUrl).toString();
          currentUrl = (await assertSafeExternalHttpsUrl(nextResolved)).toString();
          continue;
        }
        break;
      }

      if (!response || !response.ok) {
        const statusLabel = response ? `HTTP ${response.status}` : 'no response';
        return res.status(400).json({
          error: `Could not download 3D model from URL (${statusLabel}). Ensure it is a direct public .glb link, or export the .glb from Hyper3D and upload it directly.`,
        });
      }

      const contentLenHeader = Number(response.headers.get('content-length') || 0);
      if (contentLenHeader > MAX_IMPORT_GLB_BYTES) {
        return res.status(400).json({ error: 'Remote 3D model exceeds the 60 MB limit.' });
      }

      const chunks: Buffer[] = [];
      let totalBytes = 0;
      if (response.body) {
        const reader = response.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            totalBytes += value.byteLength;
            if (totalBytes > MAX_IMPORT_GLB_BYTES) {
              await reader.cancel();
              return res.status(400).json({ error: 'Remote 3D model exceeds the 60 MB limit.' });
            }
            chunks.push(Buffer.from(value));
          }
        }
      }

      const buf = Buffer.concat(chunks, totalBytes);
      const contentType = (response.headers.get('content-type') || 'unknown').split(';')[0].trim();
      if (!isValidGlbOrGltfBuffer(buf)) {
        return res.status(400).json({
          error: `The URL returned "${contentType}" instead of a binary .glb/.gltf 3D model. Export the .glb file from Hyper3D and upload it directly, or paste the direct .glb CDN URL.`,
        });
      }

      const finalPathname = new URL(currentUrl).pathname;
      const baseName = path.basename(finalPathname).replace(/[^a-zA-Z0-9._-]/g, '');
      const fileName =
        baseName && (baseName.toLowerCase().endsWith('.glb') || baseName.toLowerCase().endsWith('.gltf'))
          ? baseName
          : 'my_castle_rodin.glb';

      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('X-Castle-Filename', fileName);
      return res.send(buf);
    } finally {
      clearTimeout(timer);
    }
  } catch (error: any) {
    const msg =
      error?.name === 'AbortError'
        ? 'Timed out downloading the 3D model URL.'
        : error?.message || 'Failed to import 3D model from URL.';
    return res.status(400).json({ error: msg });
  }
});

// Static assets route for GLB models, images & audio
const staticOptions = {
  setHeaders: (res: Response, filePath: string) => {
    const lower = filePath.toLowerCase();
    if (lower.endsWith('.glb')) {
      res.setHeader('Content-Type', 'model/gltf-binary');
    } else if (lower.endsWith('.wasm')) {
      res.setHeader('Content-Type', 'application/wasm');
    } else if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) {
      res.setHeader('Content-Type', 'audio/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
    } else if (lower.endsWith('.mp3')) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Accept-Ranges', 'bytes');
    } else if (lower.endsWith('.ogg')) {
      res.setHeader('Content-Type', 'audio/ogg');
      res.setHeader('Accept-Ranges', 'bytes');
    } else if (lower.endsWith('.wav')) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Accept-Ranges', 'bytes');
    }
  }
};

const SUNO_SHARE_URL = 'https://suno.com/s/0FN9i4DgSc0hoN3w';
const SUNO_FALLBACK_STREAM_URL = 'https://d2lwuy8qc234o3.cloudfront.net/1/clip/860e838c-93f0-4bfe-9c6d-caab105ca950.m4a';
let cachedSunoAudioUrl: string | null = null;
let cachedSunoAudioAt = 0;

function isAllowedSunoAudioHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'suno.com' ||
    host.endsWith('.suno.com') ||
    host.endsWith('.suno.ai') ||
    host.endsWith('.cloudfront.net')
  );
}

async function resolveSunoStreamUrl(): Promise<string> {
  const now = Date.now();
  if (cachedSunoAudioUrl && now - cachedSunoAudioAt < 60 * 60 * 1000) {
    return cachedSunoAudioUrl;
  }

  try {
    const shareRes = await fetch(SUNO_SHARE_URL, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
      headers: {
        'User-Agent': 'EmpireOfTheRisingTowers-AudioLoader/1.0',
        Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
      },
    });
    if (shareRes.ok) {
      const html = await shareRes.text();
      const ogAudioMatch = html.match(/<meta[^>]+property=["']og:audio(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i);
      const rawMatches = [
        ...(ogAudioMatch?.[1] ? [ogAudioMatch[1]] : []),
        ...[
          ...html.matchAll(/https:\/\/[a-zA-Z0-9.-]+(?:\.cloudfront\.net|\.suno\.ai|\.suno\.com)\/[^"'\s<>\\]+\.(?:m4a|mp3)/gi),
        ].map((m) => m[0]),
      ];

      const filtered = rawMatches
        .filter((u) => !/\/sil-\d+\./i.test(u))
        .sort((a, b) => {
          const score = (u: string) => (u.includes('/clip/') ? 2 : 0) + (u.toLowerCase().endsWith('.m4a') ? 1 : 0);
          return score(b) - score(a);
        });

      for (const candidate of filtered) {
        try {
          const parsed = await assertSafeExternalHttpsUrl(candidate);
          if (isAllowedSunoAudioHost(parsed.hostname)) {
            cachedSunoAudioUrl = parsed.toString();
            cachedSunoAudioAt = now;
            return cachedSunoAudioUrl;
          }
        } catch {
          // Try next candidate
        }
      }
    }
  } catch {
    // Fall through to known resolved CDN stream
  }

  return SUNO_FALLBACK_STREAM_URL;
}

app.get('/api/bgm/suno-theme', async (req: Request, res: Response) => {
  const localAudioPath = path.join(__dirname, 'public/assets/audio/bell_flute_war_theme.m4a');

  try {
    const streamUrl = await resolveSunoStreamUrl();
    const safeUrl = await assertSafeExternalHttpsUrl(streamUrl);
    if (!isAllowedSunoAudioHost(safeUrl.hostname)) {
      throw new Error('Disallowed audio host');
    }

    const upstreamHeaders: Record<string, string> = {
      'User-Agent': 'EmpireOfTheRisingTowers-AudioLoader/1.0',
      Accept: 'audio/mp4,audio/mpeg,audio/*;q=0.9,*/*;q=0.5',
    };
    if (typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/i.test(req.headers.range.trim())) {
      upstreamHeaders.Range = req.headers.range.trim();
    }

    const upstreamRes = await fetch(safeUrl.toString(), {
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: upstreamHeaders,
    });

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      throw new Error(`Upstream Suno CDN returned HTTP ${upstreamRes.status}`);
    }

    const contentType = upstreamRes.headers.get('content-type') || 'audio/mp4';
    const contentLength = upstreamRes.headers.get('content-length');
    const contentRange = upstreamRes.headers.get('content-range');
    const acceptRanges = upstreamRes.headers.get('accept-ranges') || 'bytes';

    res.status(upstreamRes.status);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', acceptRanges);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (req.method === 'HEAD') {
      return res.end();
    }

    const arrayBuf = await upstreamRes.arrayBuffer();
    return res.end(Buffer.from(arrayBuf));
  } catch (err) {
    if (fs.existsSync(localAudioPath)) {
      res.setHeader('Content-Type', 'audio/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
      return res.sendFile(localAudioPath);
    }
    console.error('[BGM Proxy] Unable to load Suno theme:', err);
    return res.status(502).json({ error: 'Unable to stream background music.' });
  }
});
const apkDir = path.join(__dirname, 'android-apk');

function resolveLocalApkInfo() {
  const versionFilePath = path.join(__dirname, 'apk-version.json');
  const latestManifestPath = path.join(apkDir, 'latest.json');
  let versionName = '1.0.0';
  let versionCode = 1;

  if (fs.existsSync(versionFilePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(versionFilePath, 'utf8'));
      if (typeof parsed.versionName === 'string') versionName = parsed.versionName;
      if (typeof parsed.versionCode === 'number') versionCode = parsed.versionCode;
    } catch {
      // Ignore parse errors
    }
  }

  let fileName = 'Empire-of-the-Rising-Towers.apk';
  let filePath = path.join(apkDir, fileName);
  let updatedAt: string | null = null;

  if (fs.existsSync(latestManifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(latestManifestPath, 'utf8'));
      if (typeof manifest.versionName === 'string') versionName = manifest.versionName;
      if (typeof manifest.versionCode === 'number') versionCode = manifest.versionCode;
      if (typeof manifest.updatedAt === 'string') updatedAt = manifest.updatedAt;
      if (typeof manifest.apkFile === 'string') {
        const candidate = path.join(apkDir, manifest.apkFile);
        if (fs.existsSync(candidate)) {
          fileName = manifest.apkFile;
          filePath = candidate;
        }
      }
    } catch {
      // Ignore parse errors
    }
  }

  if (!fs.existsSync(filePath) && fs.existsSync(apkDir)) {
    const entries = fs.readdirSync(apkDir).filter((f) => f.endsWith('.apk'));
    if (entries.length > 0) {
      const preferred =
        entries.find((f) => f === 'Empire-of-the-Rising-Towers.apk') ||
        entries.find((f) => f.startsWith('Empire-of-the-Rising-Towers')) ||
        entries[0];
      fileName = preferred;
      filePath = path.join(apkDir, preferred);
    }
  }

  const available = fs.existsSync(filePath);
  const stat = available ? fs.statSync(filePath) : null;

  return {
    available,
    fileName: 'Empire-of-the-Rising-Towers.apk',
    actualFileName: fileName,
    filePath,
    versionName,
    versionCode,
    sizeBytes: stat ? stat.size : 0,
    updatedAt: updatedAt || (stat ? stat.mtime.toISOString() : null),
    downloadUrl: available ? '/download/apk' : null,
  };
}

app.use('/assets', express.static(path.join(__dirname, 'public/assets'), staticOptions));
app.use('/assets', express.static(path.join(__dirname, 'assets'), staticOptions));
app.use('/android-apk', express.static(apkDir, {
  setHeaders: (res: Response, filePath: string) => {
    if (filePath.endsWith('.apk')) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
    }
  }
}));

app.get('/api/apk-info', (_req: Request, res: Response) => {
  const info = resolveLocalApkInfo();
  res.json({
    available: info.available,
    fileName: info.fileName,
    versionName: info.versionName,
    versionCode: info.versionCode,
    sizeBytes: info.sizeBytes,
    updatedAt: info.updatedAt,
    downloadUrl: info.downloadUrl,
  });
});

app.get('/download/apk', (_req: Request, res: Response) => {
  const info = resolveLocalApkInfo();
  if (!info.available) {
    return res.status(404).json({ error: 'Local APK build not generated yet.' });
  }
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="Empire-of-the-Rising-Towers.apk"');
  return res.sendFile(info.filePath);
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

async function startServer() {
  // In development, mount Vite dev server as middleware with HMR disabled (avoids port 24678 conflicts)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // In production, serve built dist files
    app.use(express.static(path.join(__dirname, 'dist'), staticOptions));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Himalayan Realms server running at http://${HOST}:${PORT}/`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
