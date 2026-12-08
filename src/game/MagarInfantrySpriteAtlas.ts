import * as THREE from 'three';
import magarMiningSheetUrl from '../assets/images/magar_mining_spritesheet_1796359317845.jpg';

export const MAGAR_IDLE_PORTRAIT_URL = '/assets/aistudio/chibi_infantry_457b1780.jpg';
export const MAGAR_READY_SHEET_URL =
  '/assets/aistudio/nepali_infantry_walk_march_rally_512px_frames_99c169cc.png';
export const MAGAR_WALK_RALLY_SHEET_URL =
  '/assets/aistudio/Nepali_Warrior_Animation_Sprite_Sheet-1_a151cd3e.png';
export const MAGAR_ATTACK_SHEET_URL =
  '/assets/aistudio/Nepali_Warrior_Attack_Sprite_Sheet_d31b6b69.png';
export const MAGAR_MINING_SHEET_URL = magarMiningSheetUrl;

export type MagarAnimState = 'idle' | 'walk' | 'attack' | 'mine' | 'rally';
export type MagarAnimDirection = 'front' | 'right' | 'back' | 'left';
export type MagarMaterialVariant = 'player' | 'allied' | 'courtyard';

export const MAGAR_FRAME_WIDTH = 264;
export const MAGAR_FRAME_HEIGHT = 256;
export const MAGAR_SPRITE_ASPECT = MAGAR_FRAME_WIDTH / MAGAR_FRAME_HEIGHT;

const TARGET_BODY_HEIGHT_PX = 186;
const GROUND_BASELINE_Y = MAGAR_FRAME_HEIGHT - 6;

const DIRECTIONS: readonly MagarAnimDirection[] = ['front', 'right', 'back', 'left'];

export interface MagarInfantryAtlasData {
  idle: Record<MagarAnimDirection, HTMLCanvasElement[]>;
  walk: Record<MagarAnimDirection, HTMLCanvasElement[]>;
  attack: Record<MagarAnimDirection, HTMLCanvasElement[]>;
  mine: Record<MagarAnimDirection, HTMLCanvasElement[]>;
  rally: HTMLCanvasElement[];
}

export interface MagarInfantryMaterialPool {
  isReady: boolean;
  aspectRatio: number;
  getMaterial: (
    state: MagarAnimState,
    dir: MagarAnimDirection,
    frameTick: number
  ) => THREE.SpriteMaterial | null;
  setTintHex: (hex: number) => void;
  getIdleFallbackMaterial: () => THREE.SpriteMaterial | null;
  dispose: () => void;
}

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
  rowYs: number[]; // length rows + 1 in natural image pixels
  rowColXs: number[][]; // [row][col] length cols + 1 in natural image pixels
}

let cachedAtlasData: MagarInfantryAtlasData | null = null;
let atlasLoadPromise: Promise<MagarInfantryAtlasData> | null = null;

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

/**
 * Finds the best gutter index inside [center - halfSearch, center + halfSearch] with the
 * minimum foreground ink, preferring the midpoint of empty white plateaus so sprites never get sliced.
 */
function pickMinimumInkCut(inkCounts: Int32Array, nominal: number, halfSearch: number): number {
  const len = inkCounts.length;
  const lo = Math.max(1, Math.floor(nominal - halfSearch));
  const hi = Math.min(len - 2, Math.ceil(nominal + halfSearch));

  let minVal = Infinity;
  for (let i = lo; i <= hi; i++) {
    if (inkCounts[i] < minVal) minVal = inkCounts[i];
  }

  // Average the indices that tie near the minimum (within +2 pixels tolerance) nearest to nominal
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

/**
 * Detects exact per-row column gutters and horizontal row gutters in a sprite sheet
 * so slightly uneven AI grid layouts are sliced cleanly through empty white valleys.
 */
function detectSheetGridSlices(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  whiteThreshold: number,
  maxChroma: number
): SheetGridSlices {
  const natW = img.naturalWidth || 1;
  const natH = img.naturalHeight || 1;
  const fallbackRowYs = Array.from({ length: rows + 1 }, (_, r) => Math.round((r / rows) * natH));
  const fallbackColXs = Array.from({ length: cols + 1 }, (_, c) => Math.round((c / cols) * natW));

  const scale = Math.min(1, 960 / Math.max(natW, natH));
  const w = Math.max(cols * 8, Math.round(natW * scale));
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
  ctx.drawImage(img, 0, 0, w, h);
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

  // Horizontal ink projection for row gutters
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

  // Per-row vertical ink projection for column gutters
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
    const colsForRow: number[] = [0];
    for (let c = 1; c < cols; c++) {
      const cutX = pickMinimumInkCut(colInk, (c / cols) * w, colHalfSearch);
      colsForRow.push(Math.round((cutX / w) * natW));
    }
    colsForRow.push(natW);
    rowColXs.push(colsForRow);
  }

  return { rowYs, rowColXs };
}

/**
 * Extracts a cell slice, strips border-connected studio backdrops while preserving internal
 * white clothing/slashes, removes edge halos & stray border specks, and measures the solid
 * torso centroid X so swinging weapons never push the character body sideways.
 */
function extractAndKeyCellSlice(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  options: { whiteThreshold: number; maxChroma: number; alreadyTransparent?: boolean }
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
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;

  if (!options.alreadyTransparent) {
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

    // Decontaminate 1-2px outer anti-aliased fringe so zero white halo appears against grass/night terrain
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

    // Suppress tiny stray isolated border specks (<= 4px in 1px edge band)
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
  }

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

  // Isolate solid torso/head/pelvis columns (>= 48% of peak column vertical coverage)
  // so wide kukri arcs, shields, and pickaxe handles don't shift the character center X.
  let maxColMass = 0;
  for (let x = minX; x <= maxX; x++) {
    if (colMass[x] > maxColMass) maxColMass = colMass[x];
  }
  const coreThreshold = Math.max(8, maxColMass * 0.48);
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

/**
 * Renders an extracted sprite frame onto the normalized 264x256 output canvas anchored
 * by torso centroid X and planted ground baseline Y (eliminates skating and hopping).
 */
function normalizeCellToFrameCanvas(
  cell: ExtractedCell,
  referenceBodyHeight: number
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = MAGAR_FRAME_WIDTH;
  out.height = MAGAR_FRAME_HEIGHT;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  const cw = cell.maxX - cell.minX + 1;
  const ch = cell.maxY - cell.minY + 1;

  let drawScale = TARGET_BODY_HEIGHT_PX / Math.max(16, referenceBodyHeight);
  if (cw * drawScale > MAGAR_FRAME_WIDTH - 4) {
    drawScale = (MAGAR_FRAME_WIDTH - 4) / cw;
  }
  if (ch * drawScale > GROUND_BASELINE_Y - 4) {
    drawScale = (GROUND_BASELINE_Y - 4) / ch;
  }

  const destW = cw * drawScale;
  const destH = ch * drawScale;
  const relTorsoX = (cell.torsoCenterX - cell.minX) * drawScale;
  const rawDx = Math.round(MAGAR_FRAME_WIDTH * 0.5 - relTorsoX);
  const dx = Math.max(2, Math.min(Math.round(MAGAR_FRAME_WIDTH - 2 - destW), rawDx));
  const dy = Math.round(GROUND_BASELINE_Y - destH);

  ctx.clearRect(0, 0, MAGAR_FRAME_WIDTH, MAGAR_FRAME_HEIGHT);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cell.canvas, cell.minX, cell.minY, cw, ch, dx, dy, destW, destH);
  return out;
}

function createPlaceholderFrameCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = MAGAR_FRAME_WIDTH;
  c.height = MAGAR_FRAME_HEIGHT;
  return c;
}

function buildFallbackAtlas(): MagarInfantryAtlasData {
  const blank = createPlaceholderFrameCanvas();
  return {
    idle: { front: [blank], right: [blank], back: [blank], left: [blank] },
    walk: { front: [blank], right: [blank], back: [blank], left: [blank] },
    attack: { front: [blank], right: [blank], back: [blank], left: [blank] },
    mine: { front: [blank], right: [blank], back: [blank], left: [blank] },
    rally: [blank],
  };
}

export function getMagarInfantryAtlasSync(): MagarInfantryAtlasData | null {
  return cachedAtlasData;
}

export function loadMagarInfantryAtlas(): Promise<MagarInfantryAtlasData> {
  if (cachedAtlasData) return Promise.resolve(cachedAtlasData);
  if (atlasLoadPromise) return atlasLoadPromise;

  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    cachedAtlasData = buildFallbackAtlas();
    return Promise.resolve(cachedAtlasData);
  }

  atlasLoadPromise = Promise.allSettled([
    loadImageElement(MAGAR_WALK_RALLY_SHEET_URL),
    loadImageElement(MAGAR_ATTACK_SHEET_URL),
    loadImageElement(MAGAR_READY_SHEET_URL),
    loadImageElement(MAGAR_MINING_SHEET_URL),
  ]).then(([walkRes, atkRes, readyRes, mineRes]) => {
    const walkImg = walkRes.status === 'fulfilled' ? walkRes.value : null;
    const atkImg = atkRes.status === 'fulfilled' ? atkRes.value : null;
    const readyImg = readyRes.status === 'fulfilled' ? readyRes.value : null;
    const mineImg = mineRes.status === 'fulfilled' ? mineRes.value : null;

    // 1. Extract 6x5 Walk & Rally Sheet using gutter-snapped slices
    const walkRaw: Record<MagarAnimDirection, ExtractedCell[]> = {
      front: [],
      right: [],
      back: [],
      left: [],
    };
    const rallyRaw: ExtractedCell[] = [];
    let walkRefBodyHeight = 210;

    if (walkImg) {
      const walkSlices = detectSheetGridSlices(walkImg, 6, 5, 238, 18);
      const dirRows: Array<{ dir: MagarAnimDirection; row: number }> = [
        { dir: 'front', row: 0 },
        { dir: 'right', row: 1 },
        { dir: 'back', row: 2 },
        { dir: 'left', row: 3 },
      ];
      for (const { dir, row } of dirRows) {
        const colXs = walkSlices.rowColXs[row];
        const sy = walkSlices.rowYs[row];
        const ey = walkSlices.rowYs[row + 1];
        for (let col = 0; col < 6; col++) {
          walkRaw[dir].push(
            extractAndKeyCellSlice(walkImg, colXs[col], sy, colXs[col + 1], ey, {
              whiteThreshold: 238,
              maxChroma: 18,
            })
          );
        }
      }
      if (walkRaw.front.length > 0) {
        const sortedHeights = walkRaw.front.map((c) => c.bodyHeight).sort((a, b) => a - b);
        walkRefBodyHeight = sortedHeights[Math.floor(sortedHeights.length / 2)] || 210;
      }
      const rallyColXs = walkSlices.rowColXs[4];
      const rallySy = walkSlices.rowYs[4];
      const rallyEy = walkSlices.rowYs[5];
      for (let col = 0; col < 6; col++) {
        rallyRaw.push(
          extractAndKeyCellSlice(walkImg, rallyColXs[col], rallySy, rallyColXs[col + 1], rallyEy, {
            whiteThreshold: 238,
            maxChroma: 18,
          })
        );
      }
    }

    // 2. Extract 3x3 Ready/Idle Front Pose (cell col=0, row=2 has grounded idle ready stance)
    let readyIdleCanvas: HTMLCanvasElement | null = null;
    if (readyImg) {
      const readySlices = detectSheetGridSlices(readyImg, 3, 3, 240, 14);
      const rColXs = readySlices.rowColXs[2];
      const readyCell = extractAndKeyCellSlice(
        readyImg,
        rColXs[0],
        readySlices.rowYs[2],
        rColXs[1],
        readySlices.rowYs[3],
        {
          whiteThreshold: 240,
          maxChroma: 14,
          alreadyTransparent: false,
        }
      );
      readyIdleCanvas = normalizeCellToFrameCanvas(readyCell, readyCell.bodyHeight);
    }

    const walk: Record<MagarAnimDirection, HTMLCanvasElement[]> = {
      front: walkRaw.front.map((c) => normalizeCellToFrameCanvas(c, walkRefBodyHeight)),
      right: walkRaw.right.map((c) => normalizeCellToFrameCanvas(c, walkRefBodyHeight)),
      back: walkRaw.back.map((c) => normalizeCellToFrameCanvas(c, walkRefBodyHeight)),
      left: walkRaw.left.map((c) => normalizeCellToFrameCanvas(c, walkRefBodyHeight)),
    };

    const rally: HTMLCanvasElement[] = rallyRaw.map((c) =>
      normalizeCellToFrameCanvas(c, walkRefBodyHeight * 1.12)
    );

    // 3. Extract 8x4 Kukri Attack Sheet with per-row column gutter detection
    const attack: Record<MagarAnimDirection, HTMLCanvasElement[]> = {
      front: [],
      right: [],
      back: [],
      left: [],
    };
    if (atkImg) {
      const atkSlices = detectSheetGridSlices(atkImg, 8, 4, 242, 12);
      const atkRaw: Record<MagarAnimDirection, ExtractedCell[]> = {
        front: [],
        right: [],
        back: [],
        left: [],
      };
      const dirRows: Array<{ dir: MagarAnimDirection; row: number }> = [
        { dir: 'front', row: 0 },
        { dir: 'right', row: 1 },
        { dir: 'back', row: 2 },
        { dir: 'left', row: 3 },
      ];
      for (const { dir, row } of dirRows) {
        const colXs = atkSlices.rowColXs[row];
        const sy = atkSlices.rowYs[row];
        const ey = atkSlices.rowYs[row + 1];
        for (let col = 0; col < 8; col++) {
          atkRaw[dir].push(
            extractAndKeyCellSlice(atkImg, colXs[col], sy, colXs[col + 1], ey, {
              whiteThreshold: 242,
              maxChroma: 12,
            })
          );
        }
      }
      const openingHeights = DIRECTIONS.map((d) => atkRaw[d][0]?.bodyHeight || 200).sort(
        (a, b) => a - b
      );
      const atkRefBodyHeight = openingHeights[Math.floor(openingHeights.length / 2)] || 200;
      for (const dir of DIRECTIONS) {
        attack[dir] = atkRaw[dir].map((c) => normalizeCellToFrameCanvas(c, atkRefBodyHeight));
      }
    }

    // 4. Extract 6x4 Dedicated Pickaxe & Axe Mining Sheet
    const mine: Record<MagarAnimDirection, HTMLCanvasElement[]> = {
      front: [],
      right: [],
      back: [],
      left: [],
    };
    if (mineImg) {
      const mineSlices = detectSheetGridSlices(mineImg, 6, 4, 232, 18);
      const mineRaw: Record<MagarAnimDirection, ExtractedCell[]> = {
        front: [],
        right: [],
        back: [],
        left: [],
      };
      const dirRows: Array<{ dir: MagarAnimDirection; row: number }> = [
        { dir: 'front', row: 0 },
        { dir: 'right', row: 1 },
        { dir: 'back', row: 2 },
        { dir: 'left', row: 3 },
      ];
      for (const { dir, row } of dirRows) {
        const colXs = mineSlices.rowColXs[row];
        const sy = mineSlices.rowYs[row];
        const ey = mineSlices.rowYs[row + 1];
        for (let col = 0; col < 6; col++) {
          mineRaw[dir].push(
            extractAndKeyCellSlice(mineImg, colXs[col], sy, colXs[col + 1], ey, {
              whiteThreshold: 232,
              maxChroma: 18,
            })
          );
        }
      }
      // Anchor scale to calm upright opening stance (col 0) & recovery stance (col 5) so crouched impact strikes stay natural size
      const uprightMineHeights = DIRECTIONS.flatMap((d) => [
        mineRaw[d][0]?.bodyHeight || 190,
        mineRaw[d][5]?.bodyHeight || 190,
      ]).sort((a, b) => a - b);
      const mineRefBodyHeight =
        uprightMineHeights[Math.floor(uprightMineHeights.length / 2)] || 190;
      for (const dir of DIRECTIONS) {
        mine[dir] = mineRaw[dir].map((c) => normalizeCellToFrameCanvas(c, mineRefBodyHeight));
      }
    }

    // 5. Assemble Idle Frames (Ready Front Stance + Calm Directional Stances)
    const idleFrontPrimary = readyIdleCanvas || walk.front[0] || createPlaceholderFrameCanvas();
    const idleFrontAlt = walk.front[0] || idleFrontPrimary;
    const idle: Record<MagarAnimDirection, HTMLCanvasElement[]> = {
      front: [idleFrontPrimary, idleFrontAlt],
      right: [walk.right[2] || walk.right[0] || idleFrontPrimary],
      back: [walk.back[2] || walk.back[0] || idleFrontPrimary],
      left: [walk.left[2] || walk.left[0] || idleFrontPrimary],
    };

    for (const dir of DIRECTIONS) {
      if (walk[dir].length === 0) walk[dir] = [idle[dir][0]];
      if (attack[dir].length === 0) attack[dir] = [...walk[dir]];
      if (mine[dir].length === 0) mine[dir] = [...attack[dir]];
    }
    if (rally.length === 0) {
      rally.push(...walk.front);
    }

    cachedAtlasData = { idle, walk, attack, mine, rally };
    return cachedAtlasData;
  });

  return atlasLoadPromise;
}

export function getMagarInfantryFrameCanvas(
  state: MagarAnimState,
  dir: MagarAnimDirection,
  frameTick: number
): HTMLCanvasElement | null {
  if (!cachedAtlasData) return null;
  const frames =
    state === 'rally'
      ? cachedAtlasData.rally
      : cachedAtlasData[state][dir] || cachedAtlasData[state].front;
  if (!frames || frames.length === 0) return null;
  const idx = ((Math.floor(frameTick) % frames.length) + frames.length) % frames.length;
  return frames[idx];
}

/**
 * Resolves the 4-direction sprite facing row from a world-space forward direction (fx, fz)
 * relative to the active camera horizontal basis vectors (camForward, camRight).
 */
export function resolveCameraRelativeDirection(
  forwardX: number,
  forwardZ: number,
  camForwardX: number,
  camForwardZ: number,
  camRightX: number,
  camRightZ: number
): MagarAnimDirection {
  const dotForward = forwardX * camForwardX + forwardZ * camForwardZ;
  const dotRight = forwardX * camRightX + forwardZ * camRightZ;
  if (Math.abs(dotRight) >= Math.abs(dotForward)) {
    return dotRight >= 0 ? 'right' : 'left';
  }
  return dotForward > 0 ? 'back' : 'front';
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

interface VariantTextureSet {
  idle: Record<MagarAnimDirection, THREE.CanvasTexture[]>;
  walk: Record<MagarAnimDirection, THREE.CanvasTexture[]>;
  attack: Record<MagarAnimDirection, THREE.CanvasTexture[]>;
  mine: Record<MagarAnimDirection, THREE.CanvasTexture[]>;
  rally: THREE.CanvasTexture[];
}

let sharedTextureSet: VariantTextureSet | null = null;

function ensureSharedTextureSet(atlas: MagarInfantryAtlasData, maxAnisotropy: number): VariantTextureSet {
  if (sharedTextureSet) return sharedTextureSet;
  sharedTextureSet = {
    idle: {
      front: atlas.idle.front.map((c) => createFrameTexture(c, maxAnisotropy)),
      right: atlas.idle.right.map((c) => createFrameTexture(c, maxAnisotropy)),
      back: atlas.idle.back.map((c) => createFrameTexture(c, maxAnisotropy)),
      left: atlas.idle.left.map((c) => createFrameTexture(c, maxAnisotropy)),
    },
    walk: {
      front: atlas.walk.front.map((c) => createFrameTexture(c, maxAnisotropy)),
      right: atlas.walk.right.map((c) => createFrameTexture(c, maxAnisotropy)),
      back: atlas.walk.back.map((c) => createFrameTexture(c, maxAnisotropy)),
      left: atlas.walk.left.map((c) => createFrameTexture(c, maxAnisotropy)),
    },
    attack: {
      front: atlas.attack.front.map((c) => createFrameTexture(c, maxAnisotropy)),
      right: atlas.attack.right.map((c) => createFrameTexture(c, maxAnisotropy)),
      back: atlas.attack.back.map((c) => createFrameTexture(c, maxAnisotropy)),
      left: atlas.attack.left.map((c) => createFrameTexture(c, maxAnisotropy)),
    },
    mine: {
      front: atlas.mine.front.map((c) => createFrameTexture(c, maxAnisotropy)),
      right: atlas.mine.right.map((c) => createFrameTexture(c, maxAnisotropy)),
      back: atlas.mine.back.map((c) => createFrameTexture(c, maxAnisotropy)),
      left: atlas.mine.left.map((c) => createFrameTexture(c, maxAnisotropy)),
    },
    rally: atlas.rally.map((c) => createFrameTexture(c, maxAnisotropy)),
  };
  return sharedTextureSet;
}

export function createMagarInfantryMaterialPool(
  variant: MagarMaterialVariant,
  maxAnisotropy = 4,
  onReady?: () => void
): MagarInfantryMaterialPool {
  let tintHex = variant === 'allied' ? 0xe0f2fe : 0xffffff;
  let disposed = false;
  let ready = false;

  const matTable: {
    idle: Record<MagarAnimDirection, THREE.SpriteMaterial[]>;
    walk: Record<MagarAnimDirection, THREE.SpriteMaterial[]>;
    attack: Record<MagarAnimDirection, THREE.SpriteMaterial[]>;
    mine: Record<MagarAnimDirection, THREE.SpriteMaterial[]>;
    rally: THREE.SpriteMaterial[];
  } = {
    idle: { front: [], right: [], back: [], left: [] },
    walk: { front: [], right: [], back: [], left: [] },
    attack: { front: [], right: [], back: [], left: [] },
    mine: { front: [], right: [], back: [], left: [] },
    rally: [],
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

  const populate = (atlas: MagarInfantryAtlasData) => {
    if (disposed || ready) return;
    const textures = ensureSharedTextureSet(atlas, maxAnisotropy);
    for (const dir of DIRECTIONS) {
      matTable.idle[dir] = textures.idle[dir].map(makeMat);
      matTable.walk[dir] = textures.walk[dir].map(makeMat);
      matTable.attack[dir] = textures.attack[dir].map(makeMat);
      matTable.mine[dir] = textures.mine[dir].map(makeMat);
    }
    matTable.rally = textures.rally.map(makeMat);
    ready = true;
    onReady?.();
  };

  const syncAtlas = getMagarInfantryAtlasSync();
  if (syncAtlas) {
    populate(syncAtlas);
  } else {
    loadMagarInfantryAtlas().then((atlas) => {
      populate(atlas);
    });
  }

  return {
    get isReady() {
      return ready;
    },
    aspectRatio: MAGAR_SPRITE_ASPECT,
    getMaterial(state: MagarAnimState, dir: MagarAnimDirection, frameTick: number) {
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
      for (const dir of DIRECTIONS) {
        for (const m of matTable.idle[dir]) m.color.setHex(hex);
        for (const m of matTable.walk[dir]) m.color.setHex(hex);
        for (const m of matTable.attack[dir]) m.color.setHex(hex);
        for (const m of matTable.mine[dir]) m.color.setHex(hex);
      }
      for (const m of matTable.rally) m.color.setHex(hex);
    },
    dispose() {
      disposed = true;
      for (const dir of DIRECTIONS) {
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
