import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const imgAssetsDir = path.join(rootDir, 'src', 'assets', 'images');
const attachedBrandPath = path.join(
  rootDir,
  'public',
  'assets',
  'aistudio',
  'Empire_of_the_Rising_Towers_9d5f781a.png'
);
const masterCrestPath = path.join(imgAssetsDir, 'royal_crest_master.webp');
const srcFortressPath = path.join(imgAssetsDir, 'login_fortress_opt.webp');
const publicDir = path.join(rootDir, 'public');
const resDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');

const BG_COLOR = { r: 10, g: 14, b: 20, alpha: 1 }; // #0a0e14
const BG_HEX = '#0a0e14';

function resolveSourceCrestPath() {
  if (fs.existsSync(attachedBrandPath)) {
    return attachedBrandPath;
  }
  return masterCrestPath;
}

function createRoundedRectMask(size, radiusRatio = 0.06) {
  const r = Math.max(2, Math.round(size * radiusRatio));
  const svg = `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${size}" height="${size}" rx="${r}" ry="${r}" fill="white"/>
    </svg>
  `;
  return Buffer.from(svg);
}

function createCircleClipMask(size) {
  const half = size / 2;
  const r = half - 0.5;
  const svg = `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${half}" cy="${half}" r="${r}" fill="white"/>
    </svg>
  `;
  return Buffer.from(svg);
}

/**
 * Resizes the full brand artwork preserving the complete composition with minimal edge crop
 * using 'contain' on the obsidian canvas color, optionally applying a subtle corner radius.
 */
async function extractFullCrestSquare(
  srcPath,
  targetSize,
  { roundCornerRatio = 0, edgeTrimRatio = 0 } = {}
) {
  const meta = await sharp(srcPath).metadata();
  const w = meta.width || targetSize;
  const h = meta.height || targetSize;

  let pipeline = sharp(srcPath);
  if (edgeTrimRatio > 0) {
    const trimX = Math.round(w * edgeTrimRatio);
    const trimY = Math.round(h * edgeTrimRatio);
    pipeline = pipeline.extract({
      left: trimX,
      top: trimY,
      width: Math.max(16, w - trimX * 2),
      height: Math.max(16, h - trimY * 2),
    });
  }

  pipeline = pipeline
    .resize(targetSize, targetSize, {
      fit: 'contain',
      background: BG_COLOR,
      kernel: sharp.kernel.lanczos3,
    })
    .ensureAlpha();

  if (targetSize >= 64) {
    pipeline = pipeline.sharpen({ sigma: 0.55, m1: 0.35, m2: 1.1 });
  }

  let buf = await pipeline.png().toBuffer();

  if (roundCornerRatio > 0) {
    const mask = createRoundedRectMask(targetSize, roundCornerRatio);
    buf = await sharp(buf)
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
  }

  return buf;
}

async function renderCrestOnBackground(
  srcPath,
  size,
  crestScale = 1.0,
  {
    transparent = false,
    circleClip = false,
    roundCornerRatio = 0,
    format = 'png',
    quality = 92,
  } = {}
) {
  const crestSize = Math.min(size, Math.max(12, Math.round(size * crestScale)));
  const crestBuf = await extractFullCrestSquare(srcPath, crestSize, {
    roundCornerRatio,
  });

  const base = sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: transparent ? { r: 0, g: 0, b: 0, alpha: 0 } : BG_COLOR,
    },
  });

  const composited = await base
    .composite([{ input: crestBuf, gravity: 'center' }])
    .png()
    .toBuffer();

  if (circleClip) {
    const circleMask = createCircleClipMask(size);
    return sharp(composited)
      .composite([{ input: circleMask, blend: 'dest-in' }])
      .png({ compressionLevel: 9 })
      .toBuffer();
  }

  if (!transparent) {
    const out = sharp(composited).removeAlpha();
    if (format === 'webp') {
      return out.webp({ quality, effort: 5 }).toBuffer();
    }
    if (format === 'jpeg' || format === 'jpg') {
      return out.jpeg({ quality, mozjpeg: true }).toBuffer();
    }
    return out.png({ compressionLevel: 9, palette: size <= 512, quality: 92, effort: 8 }).toBuffer();
  }
  return composited;
}

async function renderSplash(srcPath, width, height) {
  const shortSide = Math.min(width, height);
  const crestSize = Math.round(shortSide * 0.58);
  const crestBuf = await extractFullCrestSquare(srcPath, crestSize, {
    roundCornerRatio: 0.06,
  });

  const glowSvg = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="bgGlow" cx="50%" cy="48%" r="58%">
          <stop offset="0%" stop-color="#1a2736" stop-opacity="1"/>
          <stop offset="52%" stop-color="#0d131b" stop-opacity="1"/>
          <stop offset="100%" stop-color="${BG_HEX}" stop-opacity="1"/>
        </radialGradient>
        <radialGradient id="goldAura" cx="50%" cy="50%" r="36%">
          <stop offset="0%" stop-color="#facc15" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#facc15" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#bgGlow)"/>
      <rect width="${width}" height="${height}" fill="url(#goldAura)"/>
    </svg>
  `);

  return sharp(glowSvg)
    .composite([{ input: crestBuf, gravity: 'center' }])
    .removeAlpha()
    .png({ compressionLevel: 9, palette: true, quality: 90, effort: 7 })
    .toBuffer();
}

/**
 * Generates a widescreen 1200x630 OpenGraph / Twitter social share banner for website publish cards.
 */
async function renderSocialShareBanner(srcPath) {
  const width = 1200;
  const height = 630;
  const crestSize = 548;

  let backdropBuf;
  if (fs.existsSync(srcFortressPath)) {
    backdropBuf = await sharp(srcFortressPath)
      .resize(width, height, { fit: 'cover', position: 'center', kernel: sharp.kernel.lanczos3 })
      .blur(6)
      .modulate({ brightness: 0.32, saturation: 0.85 })
      .png()
      .toBuffer();
  } else {
    backdropBuf = await sharp({
      create: { width, height, channels: 4, background: BG_COLOR },
    })
      .png()
      .toBuffer();
  }

  const overlaySvg = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="scrim" cx="50%" cy="50%" r="65%">
          <stop offset="0%" stop-color="#172334" stop-opacity="0.25"/>
          <stop offset="65%" stop-color="#0a0e14" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="#05080c" stop-opacity="0.92"/>
        </radialGradient>
        <radialGradient id="centerGlow" cx="50%" cy="50%" r="34%">
          <stop offset="0%" stop-color="#facc15" stop-opacity="0.34"/>
          <stop offset="65%" stop-color="#d97706" stop-opacity="0.1"/>
          <stop offset="100%" stop-color="#0a0e14" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#scrim)"/>
      <rect width="${width}" height="${height}" fill="url(#centerGlow)"/>
      <rect x="20" y="20" width="${width - 40}" height="${height - 40}" rx="18" ry="18"
        fill="none" stroke="#d4b16a" stroke-opacity="0.38" stroke-width="2"/>
      <rect x="${(width - crestSize) / 2 - 4}" y="${(height - crestSize) / 2 - 4}"
        width="${crestSize + 8}" height="${crestSize + 8}" rx="22" ry="22"
        fill="#0a0e14" fill-opacity="0.88" stroke="#facc15" stroke-opacity="0.55" stroke-width="2.5"/>
    </svg>
  `);

  const crestBuf = await extractFullCrestSquare(srcPath, crestSize, {
    roundCornerRatio: 0.036,
  });

  return sharp(backdropBuf)
    .composite([
      { input: overlaySvg },
      { input: crestBuf, gravity: 'center' },
    ])
    .removeAlpha()
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
}

function packPngsAsIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, data } of entries) {
    const dir = Buffer.alloc(16);
    dir.writeUInt8(size >= 256 ? 0 : size, 0);
    dir.writeUInt8(size >= 256 ? 0 : size, 1);
    dir.writeUInt8(0, 2);
    dir.writeUInt8(0, 3);
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(data.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.data)]);
}

async function optimizeWebAppImages(srcCrestPath) {
  // High-DPI WebP Royal Crest UI asset preserving the full square artwork
  fs.writeFileSync(
    path.join(imgAssetsDir, 'royal_crest_ui.webp'),
    await renderCrestOnBackground(srcCrestPath, 512, 1.0, {
      roundCornerRatio: 0,
      format: 'webp',
      quality: 92,
    })
  );

  // Compressed login fortress scene
  const outFortressPath = path.join(imgAssetsDir, 'login_fortress_opt.webp');
  if (fs.existsSync(srcFortressPath) && path.resolve(srcFortressPath) !== path.resolve(outFortressPath)) {
    await sharp(srcFortressPath)
      .resize({ width: 1280, withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })
      .webp({ quality: 80, effort: 5 })
      .toFile(outFortressPath);
  }

  // Lightweight hero portrait WebPs
  const heroFiles = [
    ['hero_bhimsen_thapa_1795354185737.jpg', 'hero_bhimsen_thapa.webp'],
    ['hero_bhakti_thapa_1795354185265.jpg', 'hero_bhakti_thapa.webp'],
    ['hero_balbhadra_kunwar_1795354188069.jpg', 'hero_balbhadra_kunwar.webp'],
    ['hero_yogamaya_devi_1795354186352.jpg', 'hero_yogamaya_devi.webp'],
    ['hero_damodar_pande_1795354185705.jpg', 'hero_damodar_pande.webp'],
  ];
  for (const [srcName, outName] of heroFiles) {
    const srcPath = path.join(imgAssetsDir, srcName);
    if (fs.existsSync(srcPath)) {
      await sharp(srcPath)
        .resize(512, 512, { fit: 'cover', position: 'top', kernel: sharp.kernel.lanczos3 })
        .webp({ quality: 82, effort: 5 })
        .toFile(path.join(imgAssetsDir, outName));
    }
  }
}

async function main() {
  const srcCrestPath = resolveSourceCrestPath();
  if (!fs.existsSync(srcCrestPath)) {
    throw new Error(`Missing source crest artwork at ${srcCrestPath}`);
  }

  await optimizeWebAppImages(srcCrestPath);

  // 1. Web Favicons, Boot Crest, PWA Icons & Website Social Publish Cards (public/)
  const favicon16 = await renderCrestOnBackground(srcCrestPath, 16, 1.0);
  const favicon32 = await renderCrestOnBackground(srcCrestPath, 32, 1.0);
  const favicon48 = await renderCrestOnBackground(srcCrestPath, 48, 1.0);
  const icoBuffer = packPngsAsIco([
    { size: 16, data: favicon16 },
    { size: 32, data: favicon32 },
    { size: 48, data: favicon48 },
  ]);

  fs.writeFileSync(path.join(publicDir, 'favicon-32x32.png'), favicon32);
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuffer);
  fs.writeFileSync(path.join(rootDir, 'favicon.ico'), icoBuffer);
  fs.writeFileSync(
    path.join(publicDir, 'apple-touch-icon.png'),
    await renderCrestOnBackground(srcCrestPath, 180, 0.96)
  );
  fs.writeFileSync(
    path.join(publicDir, 'pwa-192x192.png'),
    await renderCrestOnBackground(srcCrestPath, 192, 0.98)
  );
  fs.writeFileSync(
    path.join(publicDir, 'pwa-512x512.png'),
    await renderCrestOnBackground(srcCrestPath, 512, 0.98)
  );
  // Maskable icon keeps ~11% safe-zone margin on all sides so OS circles/squircles keep flags & spire intact
  fs.writeFileSync(
    path.join(publicDir, 'pwa-maskable-512x512.png'),
    await renderCrestOnBackground(srcCrestPath, 512, 0.78, {
      transparent: false,
      roundCornerRatio: 0.06,
    })
  );
  // Compact boot crest image for index.html splash screen
  fs.writeFileSync(
    path.join(publicDir, 'boot-crest.png'),
    await renderCrestOnBackground(srcCrestPath, 256, 1.0)
  );
  // OpenGraph / Twitter widescreen card & square logo for website publishing
  fs.writeFileSync(path.join(publicDir, 'og-share.jpg'), await renderSocialShareBanner(srcCrestPath));
  fs.writeFileSync(
    path.join(publicDir, 'og-logo.png'),
    await renderCrestOnBackground(srcCrestPath, 512, 0.98)
  );

  // 2. Android Mipmap Launcher Icons
  const mipmapSizes = [
    { dir: 'mipmap-mdpi', icon: 48, fg: 108 },
    { dir: 'mipmap-hdpi', icon: 72, fg: 162 },
    { dir: 'mipmap-xhdpi', icon: 96, fg: 216 },
    { dir: 'mipmap-xxhdpi', icon: 144, fg: 324 },
    { dir: 'mipmap-xxxhdpi', icon: 192, fg: 432 },
  ];

  for (const { dir, icon, fg } of mipmapSizes) {
    const outDir = path.join(resDir, dir);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, 'ic_launcher.png'),
      await renderCrestOnBackground(srcCrestPath, icon, 0.96, { roundCornerRatio: 0.08 })
    );
    fs.writeFileSync(
      path.join(outDir, 'ic_launcher_round.png'),
      await renderCrestOnBackground(srcCrestPath, icon, 0.72, {
        transparent: false,
        circleClip: true,
        roundCornerRatio: 0.08,
      })
    );
    fs.writeFileSync(
      path.join(outDir, 'ic_launcher_foreground.png'),
      await renderCrestOnBackground(srcCrestPath, fg, 0.68, {
        transparent: true,
        roundCornerRatio: 0.07,
      })
    );
  }

  // 3. Android Portrait & Landscape Splash Drawables
  const splashes = [
    { dir: 'drawable', w: 480, h: 320 },
    { dir: 'drawable-land-mdpi', w: 480, h: 320 },
    { dir: 'drawable-land-hdpi', w: 800, h: 480 },
    { dir: 'drawable-land-xhdpi', w: 1280, h: 720 },
    { dir: 'drawable-land-xxhdpi', w: 1600, h: 960 },
    { dir: 'drawable-land-xxxhdpi', w: 1920, h: 1280 },
    { dir: 'drawable-port-mdpi', w: 320, h: 480 },
    { dir: 'drawable-port-hdpi', w: 480, h: 800 },
    { dir: 'drawable-port-xhdpi', w: 720, h: 1280 },
    { dir: 'drawable-port-xxhdpi', w: 960, h: 1600 },
    { dir: 'drawable-port-xxxhdpi', w: 1280, h: 1920 },
  ];

  for (const { dir, w, h } of splashes) {
    const outDir = path.join(resDir, dir);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'splash.png'), await renderSplash(srcCrestPath, w, h));
  }

  console.log(`[generate-brand-icons] Generated all web, PWA, social share, UI, Android mipmap, and splash assets from ${path.relative(rootDir, srcCrestPath)}.`);
}

main().catch((err) => {
  console.error('[generate-brand-icons] Failed:', err);
  process.exit(1);
});
