import * as THREE from 'three';

export type MonsterArchetypeKey =
  | 'rabbit'
  | 'wolf'
  | 'bear'
  | 'goblin'
  | 'skeleton'
  | 'orc'
  | 'death_knight'
  | 'boss';

export interface MonsterArtConfig {
  key: MonsterArchetypeKey;
  label: string;
  imageUrl: string;
  spriteHeight: number;
  initialAspect: number;
  auraHex: number;
  auraCss: string;
  secondaryHex: number;
  secondaryCss: string;
  shadowRadius: number;
  ringInner: number;
  ringOuter: number;
  badgeY: number;
  belowTagDist: number;
  isHoverBoss?: boolean;
  isProcedural?: boolean;
}

export const MONSTER_ART_CONFIGS: Record<MonsterArchetypeKey, MonsterArtConfig> = {
  rabbit: {
    key: 'rabbit',
    label: 'Wild Rabbit',
    imageUrl: '',
    spriteHeight: 4.5,
    initialAspect: 0.98,
    auraHex: 0x4ade80,
    auraCss: '#4ade80',
    secondaryHex: 0x16a34a,
    secondaryCss: '#16a34a',
    shadowRadius: 1.65,
    ringInner: 1.7,
    ringOuter: 2.3,
    badgeY: 5.2,
    belowTagDist: 4.4,
    isProcedural: true,
  },
  wolf: {
    key: 'wolf',
    label: 'Timber Wolf',
    imageUrl: '',
    spriteHeight: 6.2,
    initialAspect: 1.18,
    auraHex: 0x60a5fa,
    auraCss: '#60a5fa',
    secondaryHex: 0x1d4ed8,
    secondaryCss: '#3b82f6',
    shadowRadius: 2.35,
    ringInner: 2.3,
    ringOuter: 3.1,
    badgeY: 7.0,
    belowTagDist: 5.2,
    isProcedural: true,
  },
  bear: {
    key: 'bear',
    label: 'Grizzly Bear',
    imageUrl: '',
    spriteHeight: 8.1,
    initialAspect: 1.06,
    auraHex: 0xf59e0b,
    auraCss: '#f59e0b',
    secondaryHex: 0x92400e,
    secondaryCss: '#b45309',
    shadowRadius: 2.95,
    ringInner: 2.8,
    ringOuter: 3.7,
    badgeY: 8.95,
    belowTagDist: 5.9,
    isProcedural: true,
  },
  goblin: {
    key: 'goblin',
    label: 'Golden Goblin',
    imageUrl: '/assets/aistudio/Golden_Goblin_with_Treasure_Sack_3d6e0643.webp',
    spriteHeight: 6.6,
    initialAspect: 0.88,
    auraHex: 0xfacc15,
    auraCss: '#facc15',
    secondaryHex: 0xd97706,
    secondaryCss: '#d97706',
    shadowRadius: 2.35,
    ringInner: 2.35,
    ringOuter: 3.15,
    badgeY: 7.55,
    belowTagDist: 5.4,
  },
  skeleton: {
    key: 'skeleton',
    label: 'Skeleton',
    imageUrl: '/assets/aistudio/Armored_Skeleton_Knight_with_Glowing_Eyes_8d07613d.webp',
    spriteHeight: 7.2,
    initialAspect: 0.84,
    auraHex: 0xdc2626,
    auraCss: '#ef4444',
    secondaryHex: 0x991b1b,
    secondaryCss: '#991b1b',
    shadowRadius: 2.5,
    ringInner: 2.45,
    ringOuter: 3.25,
    badgeY: 8.15,
    belowTagDist: 5.6,
  },
  orc: {
    key: 'orc',
    label: 'Orc',
    imageUrl: '/assets/aistudio/Fierce_Orc_Warrior_with_Branch_Club_2d06f5eb.webp',
    spriteHeight: 7.8,
    initialAspect: 0.96,
    auraHex: 0xea580c,
    auraCss: '#fb923c',
    secondaryHex: 0x84cc16,
    secondaryCss: '#84cc16',
    shadowRadius: 2.85,
    ringInner: 2.75,
    ringOuter: 3.65,
    badgeY: 8.75,
    belowTagDist: 5.9,
  },
  death_knight: {
    key: 'death_knight',
    label: 'Death Knight',
    imageUrl: '/assets/aistudio/Icy_Lich_King_with_Runeblade_ff11a57c.webp',
    spriteHeight: 8.9,
    initialAspect: 0.86,
    auraHex: 0x38bdf8,
    auraCss: '#38bdf8',
    secondaryHex: 0x1d4ed8,
    secondaryCss: '#2563eb',
    shadowRadius: 3.1,
    ringInner: 3.05,
    ringOuter: 4.05,
    badgeY: 9.85,
    belowTagDist: 6.2,
  },
  boss: {
    key: 'boss',
    label: 'Drago',
    imageUrl: '/assets/aistudio/Spectral_Bone_Dragon_Unleashed_b4e1a44d.webp',
    spriteHeight: 10.6,
    initialAspect: 1.38,
    auraHex: 0xa855f7,
    auraCss: '#c084fc',
    secondaryHex: 0xef4444,
    secondaryCss: '#ef4444',
    shadowRadius: 4.3,
    ringInner: 4.1,
    ringOuter: 5.4,
    badgeY: 11.6,
    belowTagDist: 7.8,
    isHoverBoss: false,
  },
};

export function resolveMonsterArchetypeKey(subtype?: string, level?: number, name?: string): MonsterArchetypeKey {
  const norm = `${subtype || ''} ${name || ''}`.toLowerCase();
  if (norm.includes('boss') || norm.includes('drago') || norm.includes('dragon') || (level ?? 1) >= 10) return 'boss';
  if (norm.includes('bear') || norm.includes('grizzly')) return 'bear';
  if (norm.includes('wolf') || norm.includes('direwolf')) return 'wolf';
  if (norm.includes('rabbit') || norm.includes('hare')) return 'rabbit';
  if (norm.includes('death_knight') || norm.includes('death knight') || norm.includes('lich')) return 'death_knight';
  if (norm.includes('goblin')) return 'goblin';
  if (norm.includes('skeleton')) return 'skeleton';
  return 'orc';
}

export function getMonsterArtConfig(subtype?: string, level?: number, name?: string): MonsterArtConfig {
  return MONSTER_ART_CONFIGS[resolveMonsterArchetypeKey(subtype, level, name)];
}

export interface ProcessedMonsterCutout {
  key: MonsterArchetypeKey;
  aspectRatio: number;
  dataUrl: string;
  canvas: HTMLCanvasElement;
}

const cutoutPromiseCache = new Map<MonsterArchetypeKey, Promise<ProcessedMonsterCutout>>();
const cutoutResolvedCache = new Map<MonsterArchetypeKey, ProcessedMonsterCutout>();
const threeTextureCache = new Map<
  MonsterArchetypeKey,
  {
    westTexture: THREE.CanvasTexture | null;
    eastTexture: THREE.CanvasTexture | null;
    aspectRatio: number;
    listeners: Array<(aspectRatio: number, westTexture: THREE.CanvasTexture, eastTexture: THREE.CanvasTexture) => void>;
  }
>();

function createMirroredHorizontalCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const flipped = document.createElement('canvas');
  flipped.width = Math.max(2, src.width);
  flipped.height = Math.max(2, src.height);
  const ctx = flipped.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, flipped.width, flipped.height);
    ctx.save();
    ctx.translate(flipped.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    ctx.restore();
  }
  return flipped;
}

/**
 * Removes solid white background from uploaded monster PNGs using an edge-connected
 * flood fill (preserving white/bright internal bones, armor highlights, and frost runes),
 * applies soft edge anti-aliasing + fringe suppression, and crops tightly to content bounds.
 */
function keyWhiteBackgroundFromImage(img: HTMLImageElement, maxDim = 512): { canvas: HTMLCanvasElement; aspectRatio: number } {
  const srcW = img.naturalWidth || img.width || 512;
  const srcH = img.naturalHeight || img.height || 512;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(2, Math.round(srcW * scale));
  const h = Math.max(2, Math.round(srcH * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { canvas: workCanvas, aspectRatio: srcW / Math.max(1, srcH) };
  }

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;
  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBackgroundCandidate = (idx: number): boolean => {
    const p = idx * 4;
    const a = data[p + 3];
    if (a <= 12) return true;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    return minC >= 220 && maxC - minC <= 34;
  };

  const enqueue = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isBackgroundCandidate(idx)) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < w) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < h) enqueue(x, y + 1);
  }

  // Clear connected white backdrop pixels
  for (let i = 0; i < total; i++) {
    if (bgMask[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // Soft 1px edge feather & white-fringe cleanup on silhouette boundary pixels
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (bgMask[idx]) continue;
      const touchesBg =
        bgMask[idx - 1] ||
        bgMask[idx + 1] ||
        bgMask[idx - w] ||
        bgMask[idx + w];
      if (!touchesBg) continue;

      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const chroma = maxC - minC;

      if (minC >= 198 && chroma <= 40) {
        const whiteness = Math.min(1, Math.max(0, (minC - 198) / 57));
        const newAlpha = Math.round(data[p + 3] * (1 - whiteness * 0.88));
        data[p + 3] = newAlpha;
        data[p] = Math.round(r * 0.78);
        data[p + 1] = Math.round(g * 0.78);
        data[p + 2] = Math.round(b * 0.78);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Find tight visible bounding box
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 18) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { canvas: workCanvas, aspectRatio: w / Math.max(1, h) };
  }

  const pad = 4;
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
  const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cw;
  outCanvas.height = ch;
  const outCtx = outCanvas.getContext('2d');
  if (outCtx) {
    outCtx.clearRect(0, 0, cw, ch);
    outCtx.drawImage(workCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
  }

  return {
    canvas: outCanvas,
    aspectRatio: cw / Math.max(1, ch),
  };
}

function trimTransparentCanvasBounds(src: HTMLCanvasElement, pad = 6): { canvas: HTMLCanvasElement; aspectRatio: number } {
  const w = src.width;
  const h = src.height;
  const ctx = src.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { canvas: src, aspectRatio: w / Math.max(1, h) };
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 14) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return { canvas: src, aspectRatio: w / Math.max(1, h) };
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
  const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const outCtx = out.getContext('2d');
  if (outCtx) {
    outCtx.clearRect(0, 0, cw, ch);
    outCtx.drawImage(src, cx, cy, cw, ch, 0, 0, cw, ch);
  }
  return { canvas: out, aspectRatio: cw / Math.max(1, ch) };
}

function drawWildRabbitCanvas(): { canvas: HTMLCanvasElement; aspectRatio: number } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return { canvas: c, aspectRatio: 1 };

  ctx.clearRect(0, 0, 512, 512);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Subtle emerald grass tuft under paws
  const grassGrad = ctx.createLinearGradient(120, 410, 390, 455);
  grassGrad.addColorStop(0, '#166534');
  grassGrad.addColorStop(0.5, '#22c55e');
  grassGrad.addColorStop(1, '#14532d');
  ctx.fillStyle = grassGrad;
  ctx.beginPath();
  ctx.ellipse(256, 434, 118, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back ear (slightly darker warm taupe)
  ctx.save();
  ctx.translate(238, 128);
  ctx.rotate(0.18);
  const earBackGrad = ctx.createLinearGradient(0, -88, 0, 40);
  earBackGrad.addColorStop(0, '#a88b73');
  earBackGrad.addColorStop(1, '#cbb5a0');
  ctx.fillStyle = earBackGrad;
  ctx.strokeStyle = '#3f2e21';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(0, -18, 24, 78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e5a3a9';
  ctx.beginPath();
  ctx.ellipse(-2, -16, 11, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Fluffy cotton tail on right (+X)
  const tailGrad = ctx.createRadialGradient(368, 344, 6, 374, 348, 38);
  tailGrad.addColorStop(0, '#ffffff');
  tailGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = tailGrad;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(374, 348, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hind leg & muscular haunch
  const furGrad = ctx.createRadialGradient(255, 290, 28, 280, 325, 145);
  furGrad.addColorStop(0, '#f8efe4');
  furGrad.addColorStop(0.45, '#d6bfae');
  furGrad.addColorStop(1, '#8c6d56');
  ctx.fillStyle = furGrad;
  ctx.strokeStyle = '#3b291d';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(294, 336, 92, 82, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Main crouched torso facing left
  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.ellipse(258, 326, 102, 74, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft cream chest & belly
  const chestGrad = ctx.createLinearGradient(170, 275, 235, 395);
  chestGrad.addColorStop(0, '#fffaf3');
  chestGrad.addColorStop(1, '#e7d7c6');
  ctx.fillStyle = chestGrad;
  ctx.beginPath();
  ctx.ellipse(202, 334, 48, 60, 0.16, 0, Math.PI * 2);
  ctx.fill();

  // Rear paw grounded
  ctx.fillStyle = '#ead8c7';
  ctx.strokeStyle = '#3b291d';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(282, 412, 54, 20, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Front legs & paws
  ctx.fillStyle = '#e7d4c0';
  ctx.beginPath();
  ctx.ellipse(186, 392, 22, 42, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(174, 420, 32, 16, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head facing left
  const headGrad = ctx.createRadialGradient(176, 222, 12, 192, 238, 72);
  headGrad.addColorStop(0, '#fbf4ec');
  headGrad.addColorStop(0.55, '#d5baa4');
  headGrad.addColorStop(1, '#8c6d56');
  ctx.fillStyle = headGrad;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(190, 238, 66, 56, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Snout & cheek puff
  ctx.fillStyle = '#f8ece0';
  ctx.beginPath();
  ctx.ellipse(144, 250, 28, 22, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Front upright ear
  ctx.save();
  ctx.translate(212, 146);
  ctx.rotate(0.05);
  const earFrontGrad = ctx.createLinearGradient(0, -96, 0, 48);
  earFrontGrad.addColorStop(0, '#b5977e');
  earFrontGrad.addColorStop(1, '#e7d5c3');
  ctx.fillStyle = earFrontGrad;
  ctx.strokeStyle = '#3b291d';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.ellipse(0, -14, 25, 86, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f4b6be';
  ctx.beginPath();
  ctx.ellipse(-2, -10, 12, 58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Bright expressive eye + glint
  ctx.fillStyle = '#1e1b18';
  ctx.beginPath();
  ctx.ellipse(172, 226, 11, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(168, 221, 4, 0, Math.PI * 2);
  ctx.fill();

  // Pink nose
  ctx.fillStyle = '#f472b6';
  ctx.beginPath();
  ctx.ellipse(123, 246, 8, 6, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Crisp whiskers
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(132, 252);
  ctx.lineTo(96, 246);
  ctx.moveTo(134, 257);
  ctx.lineTo(95, 261);
  ctx.moveTo(136, 262);
  ctx.lineTo(104, 274);
  ctx.stroke();

  return trimTransparentCanvasBounds(c);
}

function drawTimberWolfCanvas(): { canvas: HTMLCanvasElement; aspectRatio: number } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return { canvas: c, aspectRatio: 1 };

  ctx.clearRect(0, 0, 512, 512);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Bushy wolf tail on right
  const tailGrad = ctx.createLinearGradient(345, 240, 472, 330);
  tailGrad.addColorStop(0, '#64748b');
  tailGrad.addColorStop(0.55, '#475569');
  tailGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = tailGrad;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(356, 248);
  ctx.quadraticCurveTo(448, 224, 468, 304);
  ctx.quadraticCurveTo(426, 332, 344, 286);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Far legs (darker slate)
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  // Back far leg
  ctx.beginPath();
  ctx.moveTo(318, 300);
  ctx.lineTo(346, 368);
  ctx.lineTo(334, 422);
  ctx.lineTo(304, 422);
  ctx.lineTo(314, 366);
  ctx.lineTo(290, 306);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Front far leg
  ctx.beginPath();
  ctx.moveTo(174, 290);
  ctx.lineTo(156, 362);
  ctx.lineTo(138, 422);
  ctx.lineTo(166, 422);
  ctx.lineTo(186, 356);
  ctx.lineTo(202, 294);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Muscular body torso facing left
  const coatGrad = ctx.createLinearGradient(140, 175, 375, 345);
  coatGrad.addColorStop(0, '#94a3b8');
  coatGrad.addColorStop(0.45, '#475569');
  coatGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = coatGrad;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(152, 220);
  ctx.quadraticCurveTo(240, 198, 354, 226);
  ctx.quadraticCurveTo(386, 268, 352, 314);
  ctx.quadraticCurveTo(260, 326, 172, 312);
  ctx.quadraticCurveTo(130, 276, 152, 220);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Silver-cream underbelly
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.ellipse(258, 302, 74, 18, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // Near hind leg
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(336, 266);
  ctx.quadraticCurveTo(372, 312, 350, 364);
  ctx.lineTo(366, 426);
  ctx.lineTo(328, 426);
  ctx.lineTo(318, 358);
  ctx.quadraticCurveTo(300, 316, 308, 270);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Near foreleg
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(192, 274);
  ctx.lineTo(188, 356);
  ctx.lineTo(176, 428);
  ctx.lineTo(208, 428);
  ctx.lineTo(218, 352);
  ctx.lineTo(226, 274);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Spiked neck ruff / winter mane
  const ruffGrad = ctx.createLinearGradient(132, 165, 225, 295);
  ruffGrad.addColorStop(0, '#cbd5e1');
  ruffGrad.addColorStop(0.6, '#64748b');
  ruffGrad.addColorStop(1, '#334155');
  ctx.fillStyle = ruffGrad;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(148, 174);
  ctx.lineTo(210, 178);
  ctx.lineTo(228, 212);
  ctx.lineTo(212, 240);
  ctx.lineTo(222, 274);
  ctx.lineTo(180, 298);
  ctx.lineTo(146, 268);
  ctx.lineTo(126, 232);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pointed wolf ears
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(154, 168);
  ctx.lineTo(174, 114);
  ctx.lineTo(186, 166);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(124, 172);
  ctx.lineTo(136, 112);
  ctx.lineTo(156, 164);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Fierce wolf head & snarling muzzle facing left
  const headGrad = ctx.createLinearGradient(68, 160, 185, 248);
  headGrad.addColorStop(0, '#94a3b8');
  headGrad.addColorStop(0.55, '#475569');
  headGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.moveTo(146, 162);
  ctx.quadraticCurveTo(188, 176, 180, 224);
  ctx.quadraticCurveTo(146, 248, 108, 236);
  ctx.lineTo(72, 226);
  ctx.lineTo(94, 214);
  ctx.lineTo(62, 206);
  ctx.quadraticCurveTo(96, 172, 146, 162);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Silver cheek & muzzle highlight
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(64, 208);
  ctx.lineTo(106, 214);
  ctx.lineTo(104, 234);
  ctx.lineTo(74, 224);
  ctx.closePath();
  ctx.fill();

  // Sharp white fangs
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(78, 212);
  ctx.lineTo(83, 223);
  ctx.lineTo(88, 213);
  ctx.moveTo(92, 213);
  ctx.lineTo(96, 222);
  ctx.lineTo(101, 214);
  ctx.fill();

  // Black nose tip
  ctx.fillStyle = '#020617';
  ctx.beginPath();
  ctx.arc(62, 204, 7, 0, Math.PI * 2);
  ctx.fill();

  // Glowing icy-amber predator eye
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.ellipse(122, 192, 10, 6, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(121, 192, 3.2, 0, Math.PI * 2);
  ctx.fill();

  return trimTransparentCanvasBounds(c);
}

function drawGrizzlyBearCanvas(): { canvas: HTMLCanvasElement; aspectRatio: number } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return { canvas: c, aspectRatio: 1 };

  ctx.clearRect(0, 0, 512, 512);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Far legs (deep umber)
  ctx.fillStyle = '#3b2114';
  ctx.strokeStyle = '#1c0f08';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(306, 298, 52, 130, 18);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(142, 286, 52, 138, 18);
  ctx.fill();
  ctx.stroke();

  // Massive hunched bear torso & shoulder hump facing left
  const bearFurGrad = ctx.createRadialGradient(215, 225, 35, 260, 265, 195);
  bearFurGrad.addColorStop(0, '#9a5b32');
  bearFurGrad.addColorStop(0.55, '#6b3b1e');
  bearFurGrad.addColorStop(1, '#3b1e0d');
  ctx.fillStyle = bearFurGrad;
  ctx.strokeStyle = '#1c0f08';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(140, 196);
  ctx.quadraticCurveTo(192, 118, 282, 146);
  ctx.quadraticCurveTo(388, 174, 412, 272);
  ctx.quadraticCurveTo(404, 344, 336, 352);
  ctx.quadraticCurveTo(234, 362, 160, 336);
  ctx.quadraticCurveTo(116, 284, 140, 196);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Himalayan Moon/Grizzly golden-tan chest crest
  ctx.fillStyle = '#d9a467';
  ctx.beginPath();
  ctx.ellipse(166, 278, 34, 46, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Near hind leg
  ctx.fillStyle = '#5c3118';
  ctx.beginPath();
  ctx.roundRect(334, 270, 62, 162, 22);
  ctx.fill();
  ctx.stroke();

  // Near thick foreleg
  const legGrad = ctx.createLinearGradient(168, 250, 224, 434);
  legGrad.addColorStop(0, '#854a27');
  legGrad.addColorStop(1, '#4a2612');
  ctx.fillStyle = legGrad;
  ctx.beginPath();
  ctx.roundRect(172, 256, 60, 178, 22);
  ctx.fill();
  ctx.stroke();

  // Curved ivory bear claws on near & hind paws
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#1c0f08';
  ctx.lineWidth = 3;
  [172, 190, 208, 334, 352, 370].forEach((cx) => {
    ctx.beginPath();
    ctx.moveTo(cx, 428);
    ctx.lineTo(cx - 10, 444);
    ctx.lineTo(cx + 4, 436);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Rounded bear ears
  ctx.fillStyle = '#5c3118';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(178, 142, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a1623b';
  ctx.beginPath();
  ctx.arc(176, 144, 11, 0, Math.PI * 2);
  ctx.fill();

  // Broad bear head facing left
  const headGrad = ctx.createRadialGradient(132, 184, 16, 146, 202, 82);
  headGrad.addColorStop(0, '#a16137');
  headGrad.addColorStop(0.6, '#6b3b1e');
  headGrad.addColorStop(1, '#3b1e0d');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(146, 198, 70, 62, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Near ear in front
  ctx.fillStyle = '#733f20';
  ctx.beginPath();
  ctx.arc(198, 152, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Heavy grizzly snout facing left
  ctx.fillStyle = '#c48d59';
  ctx.beginPath();
  ctx.ellipse(86, 208, 38, 28, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Open roaring mouth + fangs
  ctx.fillStyle = '#450a0a';
  ctx.beginPath();
  ctx.ellipse(84, 224, 22, 12, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fefce8';
  ctx.beginPath();
  ctx.moveTo(68, 215);
  ctx.lineTo(73, 225);
  ctx.lineTo(78, 215);
  ctx.moveTo(90, 216);
  ctx.lineTo(95, 226);
  ctx.lineTo(100, 216);
  ctx.fill();

  // Dark nose pad
  ctx.fillStyle = '#18100c';
  ctx.beginPath();
  ctx.ellipse(56, 198, 12, 9, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Fierce amber eyes
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(118, 180, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c0f08';
  ctx.beginPath();
  ctx.arc(116, 180, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(114, 177, 2, 0, Math.PI * 2);
  ctx.fill();

  return trimTransparentCanvasBounds(c);
}

function buildProceduralWildlifeCutout(key: MonsterArchetypeKey): ProcessedMonsterCutout | null {
  if (typeof document === 'undefined') return null;
  let drawn: { canvas: HTMLCanvasElement; aspectRatio: number } | null = null;
  if (key === 'rabbit') drawn = drawWildRabbitCanvas();
  else if (key === 'wolf') drawn = drawTimberWolfCanvas();
  else if (key === 'bear') drawn = drawGrizzlyBearCanvas();
  if (!drawn) return null;

  const result: ProcessedMonsterCutout = {
    key,
    aspectRatio: drawn.aspectRatio,
    dataUrl: drawn.canvas.toDataURL('image/png'),
    canvas: drawn.canvas,
  };
  cutoutResolvedCache.set(key, result);
  return result;
}

function buildFallbackDrawnCanvas(img: HTMLImageElement | null, cfg: MonsterArtConfig): { canvas: HTMLCanvasElement; aspectRatio: number } {
  const c = document.createElement('canvas');
  const w = img && img.naturalWidth ? Math.min(512, img.naturalWidth) : 256;
  const h = img && img.naturalHeight ? Math.min(512, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w)) : Math.round(w / cfg.initialAspect);
  c.width = Math.max(2, w);
  c.height = Math.max(2, h);
  const ctx = c.getContext('2d');
  if (ctx) {
    if (img && img.naturalWidth > 0) {
      ctx.drawImage(img, 0, 0, c.width, c.height);
    } else {
      // Visible glowing silhouette emblem fallback so a monster can never disappear silently
      const grad = ctx.createRadialGradient(c.width * 0.5, c.height * 0.5, 10, c.width * 0.5, c.height * 0.5, c.width * 0.48);
      grad.addColorStop(0, cfg.auraCss);
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, c.width, c.height);
    }
  }
  return { canvas: c, aspectRatio: c.width / Math.max(1, c.height) };
}

function createMonsterSpriteCanvasTexture(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  texture.userData = { preserveSharedCache: true };
  return texture;
}

export function getCachedMonsterCutoutSync(key: MonsterArchetypeKey): ProcessedMonsterCutout | null {
  const cached = cutoutResolvedCache.get(key);
  if (cached) return cached;
  if (MONSTER_ART_CONFIGS[key]?.isProcedural) {
    return buildProceduralWildlifeCutout(key);
  }
  return null;
}

export function loadProcessedMonsterCutout(key: MonsterArchetypeKey): Promise<ProcessedMonsterCutout> {
  const resolved = cutoutResolvedCache.get(key);
  if (resolved) return Promise.resolve(resolved);

  const cfg = MONSTER_ART_CONFIGS[key];
  if (cfg.isProcedural) {
    const built = buildProceduralWildlifeCutout(key);
    if (built) return Promise.resolve(built);
  }

  const pending = cutoutPromiseCache.get(key);
  if (pending) return pending;

  const promise = new Promise<ProcessedMonsterCutout>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const { canvas, aspectRatio } = keyWhiteBackgroundFromImage(img, 512);
        const result: ProcessedMonsterCutout = {
          key,
          aspectRatio,
          dataUrl: canvas.toDataURL('image/png'),
          canvas,
        };
        cutoutResolvedCache.set(key, result);
        resolve(result);
      } catch {
        const drawn = buildFallbackDrawnCanvas(img, cfg);
        const result: ProcessedMonsterCutout = {
          key,
          aspectRatio: drawn.aspectRatio,
          dataUrl: cfg.imageUrl,
          canvas: drawn.canvas,
        };
        cutoutResolvedCache.set(key, result);
        resolve(result);
      }
    };
    img.onerror = () => {
      const drawn = buildFallbackDrawnCanvas(null, cfg);
      const result: ProcessedMonsterCutout = {
        key,
        aspectRatio: drawn.aspectRatio,
        dataUrl: cfg.imageUrl,
        canvas: drawn.canvas,
      };
      cutoutResolvedCache.set(key, result);
      resolve(result);
    };
    img.src = cfg.imageUrl;
  });

  cutoutPromiseCache.set(key, promise);
  return promise;
}

export function prewarmMonsterCutouts(): void {
  if (typeof Image === 'undefined') return;
  (['rabbit', 'wolf', 'bear', 'goblin', 'skeleton', 'orc', 'death_knight', 'boss'] as MonsterArchetypeKey[]).forEach((key) => {
    void loadProcessedMonsterCutout(key);
  });
}

export function getSharedMonsterDirectionalTextures(
  key: MonsterArchetypeKey,
  maxAnisotropy = 4,
  onReady?: (aspectRatio: number, westTexture: THREE.CanvasTexture, eastTexture: THREE.CanvasTexture) => void
): { westTexture: THREE.CanvasTexture | null; eastTexture: THREE.CanvasTexture | null; aspectRatio: number } {
  const resolvedCutout = cutoutResolvedCache.get(key);
  const existing = threeTextureCache.get(key);

  if (existing) {
    if (existing.westTexture && existing.eastTexture) {
      onReady?.(existing.aspectRatio, existing.westTexture, existing.eastTexture);
      return {
        westTexture: existing.westTexture,
        eastTexture: existing.eastTexture,
        aspectRatio: existing.aspectRatio,
      };
    }
    if (resolvedCutout) {
      const westTex = createMonsterSpriteCanvasTexture(resolvedCutout.canvas, maxAnisotropy);
      const eastTex = createMonsterSpriteCanvasTexture(
        createMirroredHorizontalCanvas(resolvedCutout.canvas),
        maxAnisotropy
      );
      existing.westTexture = westTex;
      existing.eastTexture = eastTex;
      existing.aspectRatio = resolvedCutout.aspectRatio;
      onReady?.(existing.aspectRatio, westTex, eastTex);
      return { westTexture: westTex, eastTexture: eastTex, aspectRatio: existing.aspectRatio };
    }
    if (onReady) {
      existing.listeners.push(onReady);
    }
    return { westTexture: null, eastTexture: null, aspectRatio: existing.aspectRatio };
  }

  const cfg = MONSTER_ART_CONFIGS[key];
  if (resolvedCutout) {
    const westTex = createMonsterSpriteCanvasTexture(resolvedCutout.canvas, maxAnisotropy);
    const eastTex = createMonsterSpriteCanvasTexture(
      createMirroredHorizontalCanvas(resolvedCutout.canvas),
      maxAnisotropy
    );
    threeTextureCache.set(key, {
      westTexture: westTex,
      eastTexture: eastTex,
      aspectRatio: resolvedCutout.aspectRatio,
      listeners: [],
    });
    onReady?.(resolvedCutout.aspectRatio, westTex, eastTex);
    return { westTexture: westTex, eastTexture: eastTex, aspectRatio: resolvedCutout.aspectRatio };
  }

  const entry: {
    westTexture: THREE.CanvasTexture | null;
    eastTexture: THREE.CanvasTexture | null;
    aspectRatio: number;
    listeners: Array<(aspectRatio: number, westTexture: THREE.CanvasTexture, eastTexture: THREE.CanvasTexture) => void>;
  } = {
    westTexture: null,
    eastTexture: null,
    aspectRatio: cfg.initialAspect,
    listeners: onReady ? [onReady] : [],
  };
  threeTextureCache.set(key, entry);

  loadProcessedMonsterCutout(key).then((cutout) => {
    entry.aspectRatio = cutout.aspectRatio;
    if (!entry.westTexture) {
      entry.westTexture = createMonsterSpriteCanvasTexture(cutout.canvas, maxAnisotropy);
    }
    if (!entry.eastTexture) {
      entry.eastTexture = createMonsterSpriteCanvasTexture(
        createMirroredHorizontalCanvas(cutout.canvas),
        maxAnisotropy
      );
    }
    const listeners = entry.listeners.splice(0, entry.listeners.length);
    for (let i = 0; i < listeners.length; i++) {
      listeners[i](cutout.aspectRatio, entry.westTexture, entry.eastTexture);
    }
  });

  return { westTexture: null, eastTexture: null, aspectRatio: entry.aspectRatio };
}

export function getSharedMonsterSpriteTexture(
  key: MonsterArchetypeKey,
  maxAnisotropy = 4,
  onReady?: (aspectRatio: number, texture: THREE.CanvasTexture) => void
): { texture: THREE.CanvasTexture | null; aspectRatio: number } {
  const { westTexture, aspectRatio } = getSharedMonsterDirectionalTextures(
    key,
    maxAnisotropy,
    onReady ? (ratio, west) => onReady(ratio, west) : undefined
  );
  return { texture: westTexture, aspectRatio };
}


