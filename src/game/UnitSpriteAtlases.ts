import * as THREE from 'three';
import {
  createMagarInfantryMaterialPool,
  getMagarInfantryFrameCanvas,
  loadMagarInfantryAtlas,
  MAGAR_IDLE_PORTRAIT_URL,
  MAGAR_SPRITE_ASPECT,
  MagarAnimDirection,
  MagarAnimState,
  MagarInfantryMaterialPool,
} from './MagarInfantrySpriteAtlas';

export type UnitSpriteClass = 'infantry' | 'archer' | 'cavalry' | 'carter';
export type CombatUnitClass = 'infantry' | 'archer' | 'cavalry';
export type UnitAnimState = MagarAnimState;
export type Direction8 =
  | 'front'
  | 'frontRight'
  | 'right'
  | 'backRight'
  | 'back'
  | 'backLeft'
  | 'left'
  | 'frontLeft';
export type UnitMaterialVariant = 'player' | 'allied' | 'courtyard';

export const ARCHER_IDLE_PORTRAIT_URL = '/assets/aistudio/archry_1f7d044d.webp';
export const ARCHER_WALK_SHEET_URL =
  '/assets/aistudio/3D_Archer_Animation_Sprite_Sheet_af1ecbb1.webp';
export const ARCHER_ATTACK_SHEET_URL =
  '/assets/aistudio/Nepalese_Archer_Attack_Sprite_Sheet_c9013a2d.webp';

export const CAVALRY_WALK_SHEET_URL =
  '/assets/aistudio/Nepali_Cavalry_Sprite_Sheet_51018736.webp';
export const CAVALRY_ATTACK_SHEET_URL =
  '/assets/aistudio/Nepali_Cavalry_Spear_Attack_Sprite_Sheet_d551ff27.webp';

export const CARTER_WALK_SHEET_URL =
  '/assets/aistudio/Nepalese_Villager_Cart_Sprite_Atlas_e14fa094.webp';

export const UNIT_PORTRAIT_URLS: Partial<Record<CombatUnitClass, string>> = {
  infantry: MAGAR_IDLE_PORTRAIT_URL,
  archer: ARCHER_IDLE_PORTRAIT_URL,
};

export interface UnitFrameSpec {
  width: number;
  height: number;
  aspect: number;
  targetBodyHeightPx: number;
  baselineBottomPadPx: number;
}

export const UNIT_FRAME_SPECS: Record<UnitSpriteClass, UnitFrameSpec> = {
  infantry: {
    width: 264,
    height: 256,
    aspect: MAGAR_SPRITE_ASPECT,
    targetBodyHeightPx: 186,
    baselineBottomPadPx: 6,
  },
  archer: {
    width: 264,
    height: 256,
    aspect: 264 / 256,
    targetBodyHeightPx: 186,
    baselineBottomPadPx: 6,
  },
  cavalry: {
    width: 336,
    height: 264,
    aspect: 336 / 264,
    targetBodyHeightPx: 210,
    baselineBottomPadPx: 6,
  },
  carter: {
    width: 368,
    height: 240,
    aspect: 368 / 240,
    targetBodyHeightPx: 178,
    baselineBottomPadPx: 6,
  },
};

export const DIRECTIONS_8: readonly Direction8[] = [
  'front',
  'frontRight',
  'right',
  'backRight',
  'back',
  'backLeft',
  'left',
  'frontLeft',
];

export interface UnitAtlasData {
  unitClass: Exclude<UnitSpriteClass, 'infantry'>;
  idle: Record<Direction8, HTMLCanvasElement[]>;
  walk: Record<Direction8, HTMLCanvasElement[]>;
  attack: Record<Direction8, HTMLCanvasElement[]>;
  mine: Record<Direction8, HTMLCanvasElement[]>;
  rally: HTMLCanvasElement[];
}

export interface UnitMaterialPool {
  unitClass: UnitSpriteClass;
  isReady: boolean;
  aspectRatio: number;
  getMaterial: (
    state: UnitAnimState,
    dir: Direction8,
    frameTick: number
  ) => THREE.SpriteMaterial | null;
  setTintHex: (hex: number) => void;
  getIdleFallbackMaterial: () => THREE.SpriteMaterial | null;
  dispose: () => void;
}

interface RowFlipEntry {
  row: number;
  flipX: boolean;
}

type DirectionRowMap = Record<Direction8, RowFlipEntry>;

interface SheetConfig {
  url: string;
  cols: number;
  rows: number;
  cropLeftPx: number;
  whiteThreshold: number;
  maxChroma: number;
  directionMap: DirectionRowMap;
}

// Verified per-sheet visual direction mappings (fixes flipped Left/Right rows from AI generation)
const ARCHER_WALK_CONFIG: SheetConfig = {
  url: ARCHER_WALK_SHEET_URL,
  cols: 4,
  rows: 8,
  cropLeftPx: 164,
  whiteThreshold: 236,
  maxChroma: 20,
  directionMap: {
    front: { row: 0, flipX: false },
    frontRight: { row: 1, flipX: false },
    right: { row: 2, flipX: false },
    backRight: { row: 3, flipX: false },
    back: { row: 4, flipX: false },
    backLeft: { row: 3, flipX: true },
    left: { row: 2, flipX: true },
    frontLeft: { row: 1, flipX: true },
  },
};

const ARCHER_ATTACK_CONFIG: SheetConfig = {
  url: ARCHER_ATTACK_SHEET_URL,
  cols: 4,
  rows: 8,
  cropLeftPx: 0,
  whiteThreshold: 236,
  maxChroma: 20,
  directionMap: {
    front: { row: 0, flipX: false },
    frontRight: { row: 1, flipX: false },
    right: { row: 2, flipX: false },
    backRight: { row: 3, flipX: false },
    back: { row: 4, flipX: false },
    backLeft: { row: 3, flipX: true },
    left: { row: 2, flipX: true },
    frontLeft: { row: 1, flipX: true },
  },
};

const CAVALRY_WALK_CONFIG: SheetConfig = {
  url: CAVALRY_WALK_SHEET_URL,
  cols: 4,
  rows: 8,
  cropLeftPx: 144,
  whiteThreshold: 236,
  maxChroma: 20,
  directionMap: {
    front: { row: 0, flipX: false },
    frontRight: { row: 7, flipX: true },
    right: { row: 6, flipX: true },
    backRight: { row: 5, flipX: true },
    back: { row: 4, flipX: false },
    backLeft: { row: 5, flipX: false },
    left: { row: 6, flipX: false },
    frontLeft: { row: 7, flipX: false },
  },
};

const CAVALRY_ATTACK_CONFIG: SheetConfig = {
  url: CAVALRY_ATTACK_SHEET_URL,
  cols: 4,
  rows: 7,
  cropLeftPx: 0,
  whiteThreshold: 236,
  maxChroma: 20,
  directionMap: {
    front: { row: 0, flipX: false },
    frontRight: { row: 1, flipX: true },
    right: { row: 2, flipX: false },
    backRight: { row: 5, flipX: false },
    back: { row: 3, flipX: false },
    backLeft: { row: 5, flipX: true },
    left: { row: 2, flipX: true },
    frontLeft: { row: 1, flipX: false },
  },
};

const CARTER_WALK_CONFIG: SheetConfig = {
  url: CARTER_WALK_SHEET_URL,
  cols: 4,
  rows: 8,
  cropLeftPx: 127,
  whiteThreshold: 236,
  maxChroma: 20,
  directionMap: {
    front: { row: 0, flipX: false },
    frontRight: { row: 7, flipX: true },
    right: { row: 6, flipX: true },
    backRight: { row: 5, flipX: true },
    back: { row: 4, flipX: false },
    backLeft: { row: 5, flipX: false },
    left: { row: 6, flipX: false },
    frontLeft: { row: 7, flipX: false },
  },
};

interface ExtractedCell {
  canvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  bodyHeight: number;
  torsoCenterX: number;
}

interface SheetGridSlices {
  rowYs: number[];
  rowColXs: number[][];
}

const cachedUnitAtlases = new Map<Exclude<UnitSpriteClass, 'infantry'>, UnitAtlasData>();
const unitLoadPromises = new Map<Exclude<UnitSpriteClass, 'infantry'>, Promise<UnitAtlasData>>();
const sharedUnitTextures = new Map<
  Exclude<UnitSpriteClass, 'infantry'>,
  {
    idle: Record<Direction8, THREE.CanvasTexture[]>;
    walk: Record<Direction8, THREE.CanvasTexture[]>;
    attack: Record<Direction8, THREE.CanvasTexture[]>;
    mine: Record<Direction8, THREE.CanvasTexture[]>;
    rally: THREE.CanvasTexture[];
  }
>();

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function pickMinimumInkCut(inkCounts: Int32Array, nominal: number, halfSearch: number): number {
  const len = inkCounts.length;
  const lo = Math.max(1, Math.floor(nominal - halfSearch));
  const hi = Math.min(len - 2, Math.ceil(nominal + halfSearch));

  let minVal = Infinity;
  for (let i = lo; i <= hi; i++) {
    if (inkCounts[i] < minVal) minVal = inkCounts[i];
  }

  let bestStart = -1;
  let bestEnd = -1;
  let bestMidDist = Infinity;
  let runStart = -1;

  for (let i = lo; i <= hi; i++) {
    if (inkCounts[i] <= minVal + 2) {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      const mid = (runStart + (i - 1)) * 0.5;
      const dist = Math.abs(mid - nominal);
      if (dist < bestMidDist) {
        bestMidDist = dist;
        bestStart = runStart;
        bestEnd = i - 1;
      }
      runStart = -1;
    }
  }
  if (runStart >= 0) {
    const mid = (runStart + hi) * 0.5;
    const dist = Math.abs(mid - nominal);
    if (dist < bestMidDist) {
      bestStart = runStart;
      bestEnd = hi;
    }
  }

  if (bestStart >= 0) {
    return Math.round((bestStart + bestEnd) * 0.5);
  }
  return Math.round(nominal);
}

function detectCroppedSheetGridSlices(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  cropLeftPx: number,
  whiteThreshold: number,
  maxChroma: number
): SheetGridSlices {
  const natW = img.naturalWidth || 1;
  const natH = img.naturalHeight || 1;
  const activeLeft = Math.max(0, Math.min(natW - cols * 8, cropLeftPx));
  const activeW = Math.max(cols * 8, natW - activeLeft);

  const fallbackRowYs = Array.from({ length: rows + 1 }, (_, r) => Math.round((r / rows) * natH));
  const fallbackColXs = Array.from(
    { length: cols + 1 },
    (_, c) => activeLeft + Math.round((c / cols) * activeW)
  );

  const scale = Math.min(1, 960 / Math.max(activeW, natH));
  const w = Math.max(cols * 8, Math.round(activeW * scale));
  const h = Math.max(rows * 8, Math.round(natH * scale));

  const scanCanvas = document.createElement('canvas');
  scanCanvas.width = w;
  scanCanvas.height = h;
  const ctx = scanCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      rowYs: fallbackRowYs,
      rowColXs: Array.from({ length: rows }, () => [...fallbackColXs]),
    };
  }

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, activeLeft, 0, activeW, natH, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const isInk = (p: number): boolean => {
    const a = data[p + 3];
    if (a <= 20) return false;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    return !(minC >= whiteThreshold && maxC - minC <= maxChroma);
  };

  const rowInk = new Int32Array(h);
  for (let y = 0; y < h; y++) {
    let count = 0;
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (isInk(rowOff + x * 4)) count++;
    }
    rowInk[y] = count;
  }

  const rowYs: number[] = [0];
  const rowHalfSearch = Math.max(4, Math.round((h / rows) * 0.14));
  for (let r = 1; r < rows; r++) {
    const cutY = pickMinimumInkCut(rowInk, (r / rows) * h, rowHalfSearch);
    rowYs.push(Math.round((cutY / h) * natH));
  }
  rowYs.push(natH);

  const rowColXs: number[][] = [];
  const colHalfSearch = Math.max(4, Math.round((w / cols) * 0.18));

  for (let r = 0; r < rows; r++) {
    const syScan = Math.max(0, Math.round((rowYs[r] / natH) * h));
    const eyScan = Math.min(h, Math.round((rowYs[r + 1] / natH) * h));
    const colInk = new Int32Array(w);
    for (let y = syScan; y < eyScan; y++) {
      const rowOff = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (isInk(rowOff + x * 4)) colInk[x]++;
      }
    }
    const colsForRow: number[] = [activeLeft];
    for (let c = 1; c < cols; c++) {
      const cutX = pickMinimumInkCut(colInk, (c / cols) * w, colHalfSearch);
      colsForRow.push(activeLeft + Math.round((cutX / w) * activeW));
    }
    colsForRow.push(natW);
    rowColXs.push(colsForRow);
  }

  return { rowYs, rowColXs };
}

function extractAndKeyCellSlice(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  options: { whiteThreshold: number; maxChroma: number; flipX?: boolean }
): ExtractedCell {
  const sw = Math.max(8, ex - sx);
  const sh = Math.max(8, ey - sy);

  const scale = Math.min(1, 280 / sh);
  const w = Math.max(16, Math.round(sw * scale));
  const h = Math.max(16, Math.round(sh * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      canvas: workCanvas,
      minX: 0,
      minY: 0,
      maxX: w - 1,
      maxY: h - 1,
      bodyHeight: h,
      torsoCenterX: w * 0.5,
    };
  }

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  if (options.flipX) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  ctx.restore();

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;

  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx: number): boolean => {
    const p = idx * 4;
    const a = data[p + 3];
    if (a <= 14) return true;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const chroma = maxC - minC;
    return minC >= options.whiteThreshold && chroma <= options.maxChroma;
  };

  const enqueue = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isBgPixel(idx)) {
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

  for (let i = 0; i < total; i++) {
    if (bgMask[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // Decontaminate 1-2px anti-aliased fringe against green grass terrain
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (bgMask[idx]) continue;
      const touchesBg =
        bgMask[idx - 1] || bgMask[idx + 1] || bgMask[idx - w] || bgMask[idx + w];
      if (!touchesBg) continue;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
      const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
      const chroma = maxC - minC;
      if (minC >= 202 && chroma <= 24) {
        const keep = Math.max(0.1, Math.min(1, (248 - minC) / 44));
        data[p + 3] = Math.round(data[p + 3] * keep);
        data[p] = Math.round(r * 0.86);
        data[p + 1] = Math.round(g * 0.86);
        data[p + 2] = Math.round(b * 0.86);
      }
    }
  }

  // Remove stray 1-2px edge specks
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x > 1 && x < w - 2 && y > 1 && y < h - 2) continue;
      const idx = y * w + x;
      if (data[idx * 4 + 3] === 0) continue;
      let solidNeighbors = 0;
      if (x > 0 && data[(idx - 1) * 4 + 3] > 20) solidNeighbors++;
      if (x + 1 < w && data[(idx + 1) * 4 + 3] > 20) solidNeighbors++;
      if (y > 0 && data[(idx - w) * 4 + 3] > 20) solidNeighbors++;
      if (y + 1 < h && data[(idx + w) * 4 + 3] > 20) solidNeighbors++;
      if (solidNeighbors <= 1) {
        data[idx * 4 + 3] = 0;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  const colMass = new Int32Array(w);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        colMass[x]++;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return {
      canvas: workCanvas,
      minX: 0,
      minY: 0,
      maxX: w - 1,
      maxY: h - 1,
      bodyHeight: h,
      torsoCenterX: w * 0.5,
    };
  }

  let maxColMass = 0;
  for (let x = minX; x <= maxX; x++) {
    if (colMass[x] > maxColMass) maxColMass = colMass[x];
  }
  const coreThreshold = Math.max(8, maxColMass * 0.44);
  let weightedSum = 0;
  let totalCoreWeight = 0;
  for (let x = minX; x <= maxX; x++) {
    if (colMass[x] >= coreThreshold) {
      const weight = colMass[x];
      weightedSum += x * weight;
      totalCoreWeight += weight;
    }
  }
  const torsoCenterX = totalCoreWeight > 0 ? weightedSum / totalCoreWeight : (minX + maxX) * 0.5;

  return {
    canvas: workCanvas,
    minX,
    minY,
    maxX,
    maxY,
    bodyHeight: maxY - minY + 1,
    torsoCenterX,
  };
}

function normalizeCellToUnitCanvas(
  cell: ExtractedCell,
  referenceBodyHeight: number,
  spec: UnitFrameSpec
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = spec.width;
  out.height = spec.height;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  const cw = cell.maxX - cell.minX + 1;
  const ch = cell.maxY - cell.minY + 1;
  const baselineY = spec.height - spec.baselineBottomPadPx;

  let drawScale = spec.targetBodyHeightPx / Math.max(16, referenceBodyHeight);
  if (cw * drawScale > spec.width - 4) {
    drawScale = (spec.width - 4) / cw;
  }
  if (ch * drawScale > baselineY - 4) {
    drawScale = (baselineY - 4) / ch;
  }

  const destW = cw * drawScale;
  const destH = ch * drawScale;
  const relTorsoX = (cell.torsoCenterX - cell.minX) * drawScale;
  const rawDx = Math.round(spec.width * 0.5 - relTorsoX);
  const dx = Math.max(2, Math.min(Math.round(spec.width - 2 - destW), rawDx));
  const dy = Math.round(baselineY - destH);

  ctx.clearRect(0, 0, spec.width, spec.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cell.canvas, cell.minX, cell.minY, cw, ch, dx, dy, destW, destH);
  return out;
}

function extractSheetFrames(
  img: HTMLImageElement,
  cfg: SheetConfig,
  spec: UnitFrameSpec
): Record<Direction8, HTMLCanvasElement[]> {
  const slices = detectCroppedSheetGridSlices(
    img,
    cfg.cols,
    cfg.rows,
    cfg.cropLeftPx,
    cfg.whiteThreshold,
    cfg.maxChroma
  );

  const rawByDir = {} as Record<Direction8, ExtractedCell[]>;
  const refHeights: number[] = [];

  for (const dir of DIRECTIONS_8) {
    const entry = cfg.directionMap[dir];
    const safeRow = Math.max(0, Math.min(cfg.rows - 1, entry.row));
    const colXs = slices.rowColXs[safeRow];
    const sy = slices.rowYs[safeRow];
    const ey = slices.rowYs[safeRow + 1];
    const list: ExtractedCell[] = [];
    for (let col = 0; col < cfg.cols; col++) {
      const cell = extractAndKeyCellSlice(img, colXs[col], sy, colXs[col + 1], ey, {
        whiteThreshold: cfg.whiteThreshold,
        maxChroma: cfg.maxChroma,
        flipX: entry.flipX,
      });
      list.push(cell);
      if (col === 0) refHeights.push(cell.bodyHeight);
    }
    rawByDir[dir] = list;
  }

  refHeights.sort((a, b) => a - b);
  const refBodyHeight = refHeights[Math.floor(refHeights.length / 2)] || 200;

  const out = {} as Record<Direction8, HTMLCanvasElement[]>;
  for (const dir of DIRECTIONS_8) {
    out[dir] = rawByDir[dir].map((cell) => normalizeCellToUnitCanvas(cell, refBodyHeight, spec));
  }
  return out;
}

function createBlankUnitCanvas(spec: UnitFrameSpec): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = spec.width;
  c.height = spec.height;
  return c;
}

function createEmptyDirRecord<T>(factory: () => T[]): Record<Direction8, T[]> {
  return {
    front: factory(),
    frontRight: factory(),
    right: factory(),
    backRight: factory(),
    back: factory(),
    backLeft: factory(),
    left: factory(),
    frontLeft: factory(),
  };
}

function buildFallbackUnitAtlas(unitClass: Exclude<UnitSpriteClass, 'infantry'>): UnitAtlasData {
  const spec = UNIT_FRAME_SPECS[unitClass];
  const blank = createBlankUnitCanvas(spec);
  return {
    unitClass,
    idle: createEmptyDirRecord(() => [blank]),
    walk: createEmptyDirRecord(() => [blank]),
    attack: createEmptyDirRecord(() => [blank]),
    mine: createEmptyDirRecord(() => [blank]),
    rally: [blank],
  };
}

export function getUnitAtlasSync(
  unitClass: Exclude<UnitSpriteClass, 'infantry'>
): UnitAtlasData | null {
  return cachedUnitAtlases.get(unitClass) || null;
}

export function loadUnitAtlas(
  unitClass: Exclude<UnitSpriteClass, 'infantry'>
): Promise<UnitAtlasData> {
  const existing = cachedUnitAtlases.get(unitClass);
  if (existing) return Promise.resolve(existing);
  const pending = unitLoadPromises.get(unitClass);
  if (pending) return pending;

  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    const fb = buildFallbackUnitAtlas(unitClass);
    cachedUnitAtlases.set(unitClass, fb);
    return Promise.resolve(fb);
  }

  const spec = UNIT_FRAME_SPECS[unitClass];

  const promise = (async (): Promise<UnitAtlasData> => {
    if (unitClass === 'archer') {
      const [walkRes, atkRes] = await Promise.allSettled([
        loadImageElement(ARCHER_WALK_CONFIG.url),
        loadImageElement(ARCHER_ATTACK_CONFIG.url),
      ]);
      const walk =
        walkRes.status === 'fulfilled'
          ? extractSheetFrames(walkRes.value, ARCHER_WALK_CONFIG, spec)
          : createEmptyDirRecord(() => [createBlankUnitCanvas(spec)]);
      const attack =
        atkRes.status === 'fulfilled'
          ? extractSheetFrames(atkRes.value, ARCHER_ATTACK_CONFIG, spec)
          : walk;
      const idle = createEmptyDirRecord<HTMLCanvasElement>(() => []);
      const mine = createEmptyDirRecord<HTMLCanvasElement>(() => []);
      for (const dir of DIRECTIONS_8) {
        idle[dir] = [walk[dir][0] || createBlankUnitCanvas(spec), walk[dir][1] || walk[dir][0]];
        mine[dir] = [...attack[dir]];
      }
      const rally = [...attack.front];
      const data: UnitAtlasData = { unitClass: 'archer', idle, walk, attack, mine, rally };
      cachedUnitAtlases.set('archer', data);
      return data;
    }

    if (unitClass === 'cavalry') {
      const [walkRes, atkRes] = await Promise.allSettled([
        loadImageElement(CAVALRY_WALK_CONFIG.url),
        loadImageElement(CAVALRY_ATTACK_CONFIG.url),
      ]);
      const walk =
        walkRes.status === 'fulfilled'
          ? extractSheetFrames(walkRes.value, CAVALRY_WALK_CONFIG, spec)
          : createEmptyDirRecord(() => [createBlankUnitCanvas(spec)]);
      const attack =
        atkRes.status === 'fulfilled'
          ? extractSheetFrames(atkRes.value, CAVALRY_ATTACK_CONFIG, spec)
          : walk;
      const idle = createEmptyDirRecord<HTMLCanvasElement>(() => []);
      const mine = createEmptyDirRecord<HTMLCanvasElement>(() => []);
      for (const dir of DIRECTIONS_8) {
        idle[dir] = [walk[dir][0] || createBlankUnitCanvas(spec)];
        mine[dir] = [...walk[dir]];
      }
      const rally = [...attack.front];
      const data: UnitAtlasData = { unitClass: 'cavalry', idle, walk, attack, mine, rally };
      cachedUnitAtlases.set('cavalry', data);
      return data;
    }

    // Villager Carter
    const walkRes = await Promise.allSettled([loadImageElement(CARTER_WALK_CONFIG.url)]);
    const walk =
      walkRes[0].status === 'fulfilled'
        ? extractSheetFrames(walkRes[0].value, CARTER_WALK_CONFIG, spec)
        : createEmptyDirRecord(() => [createBlankUnitCanvas(spec)]);
    const idle = createEmptyDirRecord<HTMLCanvasElement>(() => []);
    for (const dir of DIRECTIONS_8) {
      idle[dir] = [walk[dir][0] || createBlankUnitCanvas(spec)];
    }
    const data: UnitAtlasData = {
      unitClass: 'carter',
      idle,
      walk,
      attack: walk,
      mine: walk,
      rally: [...walk.front],
    };
    cachedUnitAtlases.set('carter', data);
    return data;
  })();

  unitLoadPromises.set(unitClass, promise);
  return promise;
}

export function loadUnitAtlasForClass(unitClass: UnitSpriteClass): Promise<unknown> {
  if (unitClass === 'infantry') return loadMagarInfantryAtlas();
  return loadUnitAtlas(unitClass);
}

function mapDirection8ToMagar4(dir: Direction8): MagarAnimDirection {
  if (dir === 'front' || dir === 'right' || dir === 'back' || dir === 'left') return dir;
  if (dir === 'frontRight' || dir === 'backRight') return 'right';
  return 'left';
}

export function getUnitFrameCanvas(
  unitClass: UnitSpriteClass,
  state: UnitAnimState,
  dir: Direction8,
  frameTick: number
): HTMLCanvasElement | null {
  if (unitClass === 'infantry') {
    return getMagarInfantryFrameCanvas(state, mapDirection8ToMagar4(dir), frameTick);
  }
  const atlas = cachedUnitAtlases.get(unitClass);
  if (!atlas) return null;
  const frames =
    state === 'rally' ? atlas.rally : atlas[state][dir] || atlas[state].front;
  if (!frames || frames.length === 0) return null;
  const idx = ((Math.floor(frameTick) % frames.length) + frames.length) % frames.length;
  return frames[idx];
}

/**
 * Resolves full 8-direction sprite facing from world-space forward vector (fx, fz)
 * relative to the active camera's horizontal basis vectors.
 */
export function resolveCameraRelativeDirection8(
  forwardX: number,
  forwardZ: number,
  camForwardX: number,
  camForwardZ: number,
  camRightX: number,
  camRightZ: number
): Direction8 {
  const dotForward = forwardX * camForwardX + forwardZ * camForwardZ;
  const dotRight = forwardX * camRightX + forwardZ * camRightZ;
  const frontness = -dotForward;
  let angle = Math.atan2(dotRight, frontness);
  if (angle < 0) angle += Math.PI * 2;
  const sector = Math.round(angle / (Math.PI / 4)) % 8;
  return DIRECTIONS_8[sector];
}

function createFrameTexture(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  tex.userData = { preserveSharedCache: true };
  return tex;
}

function ensureSharedUnitTextures(
  atlas: UnitAtlasData,
  maxAnisotropy: number
) {
  const cached = sharedUnitTextures.get(atlas.unitClass);
  if (cached) return cached;

  const makeDirTextures = (rec: Record<Direction8, HTMLCanvasElement[]>) => {
    const out = {} as Record<Direction8, THREE.CanvasTexture[]>;
    for (const dir of DIRECTIONS_8) {
      out[dir] = rec[dir].map((c) => createFrameTexture(c, maxAnisotropy));
    }
    return out;
  };

  const created = {
    idle: makeDirTextures(atlas.idle),
    walk: makeDirTextures(atlas.walk),
    attack: makeDirTextures(atlas.attack),
    mine: makeDirTextures(atlas.mine),
    rally: atlas.rally.map((c) => createFrameTexture(c, maxAnisotropy)),
  };
  sharedUnitTextures.set(atlas.unitClass, created);
  return created;
}

function wrapMagarPoolAsUnitPool(magarPool: MagarInfantryMaterialPool): UnitMaterialPool {
  return {
    unitClass: 'infantry',
    get isReady() {
      return magarPool.isReady;
    },
    aspectRatio: magarPool.aspectRatio,
    getMaterial(state: UnitAnimState, dir: Direction8, frameTick: number) {
      return magarPool.getMaterial(state, mapDirection8ToMagar4(dir), frameTick);
    },
    setTintHex(hex: number) {
      magarPool.setTintHex(hex);
    },
    getIdleFallbackMaterial() {
      return magarPool.getIdleFallbackMaterial();
    },
    dispose() {
      magarPool.dispose();
    },
  };
}

export function createUnitMaterialPool(
  unitClass: UnitSpriteClass,
  variant: UnitMaterialVariant,
  maxAnisotropy = 4,
  onReady?: () => void
): UnitMaterialPool {
  if (unitClass === 'infantry') {
    return wrapMagarPoolAsUnitPool(
      createMagarInfantryMaterialPool(variant, maxAnisotropy, onReady)
    );
  }

  let tintHex = variant === 'allied' ? 0xe0f2fe : 0xffffff;
  let disposed = false;
  let ready = false;
  const spec = UNIT_FRAME_SPECS[unitClass];

  const matTable = {
    idle: createEmptyDirRecord<THREE.SpriteMaterial>(() => []),
    walk: createEmptyDirRecord<THREE.SpriteMaterial>(() => []),
    attack: createEmptyDirRecord<THREE.SpriteMaterial>(() => []),
    mine: createEmptyDirRecord<THREE.SpriteMaterial>(() => []),
    rally: [] as THREE.SpriteMaterial[],
  };

  const makeMat = (tex: THREE.CanvasTexture): THREE.SpriteMaterial =>
    new THREE.SpriteMaterial({
      map: tex,
      color: tintHex,
      transparent: true,
      alphaTest: 0.16,
      depthWrite: true,
      side: THREE.DoubleSide,
    });

  const populate = (atlas: UnitAtlasData) => {
    if (disposed || ready) return;
    const textures = ensureSharedUnitTextures(atlas, maxAnisotropy);
    for (const dir of DIRECTIONS_8) {
      matTable.idle[dir] = textures.idle[dir].map(makeMat);
      matTable.walk[dir] = textures.walk[dir].map(makeMat);
      matTable.attack[dir] = textures.attack[dir].map(makeMat);
      matTable.mine[dir] = textures.mine[dir].map(makeMat);
    }
    matTable.rally = textures.rally.map(makeMat);
    ready = true;
    onReady?.();
  };

  const syncAtlas = getUnitAtlasSync(unitClass);
  if (syncAtlas) {
    populate(syncAtlas);
  } else {
    loadUnitAtlas(unitClass).then((atlas) => {
      populate(atlas);
    });
  }

  return {
    unitClass,
    get isReady() {
      return ready;
    },
    aspectRatio: spec.aspect,
    getMaterial(state: UnitAnimState, dir: Direction8, frameTick: number) {
      if (!ready) return null;
      const list = state === 'rally' ? matTable.rally : matTable[state][dir];
      if (!list || list.length === 0) return null;
      const idx = ((Math.floor(frameTick) % list.length) + list.length) % list.length;
      return list[idx];
    },
    getIdleFallbackMaterial() {
      if (!ready) return null;
      return matTable.idle.front[0] || matTable.walk.front[0] || null;
    },
    setTintHex(hex: number) {
      if (tintHex === hex) return;
      tintHex = hex;
      if (!ready) return;
      for (const dir of DIRECTIONS_8) {
        for (const m of matTable.idle[dir]) m.color.setHex(hex);
        for (const m of matTable.walk[dir]) m.color.setHex(hex);
        for (const m of matTable.attack[dir]) m.color.setHex(hex);
        for (const m of matTable.mine[dir]) m.color.setHex(hex);
      }
      for (const m of matTable.rally) m.color.setHex(hex);
    },
    dispose() {
      disposed = true;
      for (const dir of DIRECTIONS_8) {
        for (const m of matTable.idle[dir]) m.dispose();
        for (const m of matTable.walk[dir]) m.dispose();
        for (const m of matTable.attack[dir]) m.dispose();
        for (const m of matTable.mine[dir]) m.dispose();
        matTable.idle[dir] = [];
        matTable.walk[dir] = [];
        matTable.attack[dir] = [];
        matTable.mine[dir] = [];
      }
      for (const m of matTable.rally) m.dispose();
      matTable.rally = [];
    },
  };
}
