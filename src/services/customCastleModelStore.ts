/**
 * customCastleModelStore.ts
 * Browser IndexedDB persistence for user-uploaded (.glb/.gltf) 3D models across
 * My Castle, all 3 Troop classes, Kingdom & World buildings, Mainland resources,
 * and all 8 Mainland monster archetypes.
 */

export const LOCAL_RODIN_CASTLE_GLB_URL = '/assets/models/my_castle_rodin.glb';
export const LOCAL_CAVALRY_GLB_URL = '/assets/models/cavalry_guard.glb';
export const HYPER3D_RODIN_CASTLE_WORKSPACE_URL =
  'https://hyper3d.ai/workspace/rodin/da9f07b8-49ec-4cc0-b6a6-158bcde656f1';

export type Asset3DCategory =
  | 'troops'
  | 'world_buildings'
  | 'kingdom_buildings'
  | 'resources'
  | 'monsters';

export type Custom3DModelSlotId =
  | 'infantry'
  | 'archer'
  | 'cavalry'
  | 'congress'
  | 'shrine_a'
  | 'shrine_b'
  | 'shrine_c'
  | 'academy'
  | 'treasure_house'
  | 'alliance_hall'
  | 'hospital'
  | 'storage'
  | 'trading_post'
  | 'watch_tower'
  | 'barracks'
  | 'food_farm'
  | 'gold_mine'
  | 'stone_quarry'
  | 'lumber_mill'
  | 'res_food'
  | 'res_gold'
  | 'res_stone'
  | 'res_wood'
  | 'res_iron'
  | 'res_crystal'
  | 'monster_rabbit'
  | 'monster_wolf'
  | 'monster_bear'
  | 'monster_goblin'
  | 'monster_skeleton'
  | 'monster_orc'
  | 'monster_death_knight'
  | 'monster_boss';

export interface Asset3DSlotSpec {
  slotId: Custom3DModelSlotId;
  dbKey: string;
  label: string;
  subtitle: string;
  category: Asset3DCategory;
  localDropInUrl: string;
  fallbackColorHex: number;
  targetHeight: number;
  maxFootprint: number;
}

export const ASSET_3D_SLOT_CATALOG: readonly Asset3DSlotSpec[] = [
  // Troops
  {
    slotId: 'infantry',
    dbKey: 'troop-infantry-glb',
    label: 'Magar Infantry',
    subtitle: 'Khukuri Warrior & Studded Shield',
    category: 'troops',
    localDropInUrl: '/assets/models/custom_infantry.glb',
    fallbackColorHex: 0x991b1b,
    targetHeight: 2.35,
    maxFootprint: 1.6,
  },
  {
    slotId: 'archer',
    dbKey: 'troop-archer-glb',
    label: 'Limbu Archery',
    subtitle: 'Himalayan Recurve Bow & Quiver',
    category: 'troops',
    localDropInUrl: '/assets/models/custom_archer.glb',
    fallbackColorHex: 0x0f766e,
    targetHeight: 2.35,
    maxFootprint: 1.6,
  },
  {
    slotId: 'cavalry',
    dbKey: 'cavalry-guard-glb',
    label: 'Thakuri Cavalry',
    subtitle: 'Armored Warhorse, Lance & Shield',
    category: 'troops',
    localDropInUrl: LOCAL_CAVALRY_GLB_URL,
    fallbackColorHex: 0xb08d57,
    targetHeight: 2.85,
    maxFootprint: 3.25,
  },

  // World Map Buildings
  {
    slotId: 'congress',
    dbKey: 'world-congress-glb',
    label: 'The Congress',
    subtitle: 'Central Sovereign Citadel of Crystal & Gold',
    category: 'world_buildings',
    localDropInUrl: '/assets/models/custom_congress.glb',
    fallbackColorHex: 0xd4af37,
    targetHeight: 28.0,
    maxFootprint: 36.0,
  },
  {
    slotId: 'shrine_a',
    dbKey: 'world-shrine-a-glb',
    label: 'A Shrine',
    subtitle: 'Royal Arcane Sanctuary (Tier A)',
    category: 'world_buildings',
    localDropInUrl: '/assets/models/custom_shrine_a.glb',
    fallbackColorHex: 0x38bdf8,
    targetHeight: 11.5,
    maxFootprint: 13.5,
  },
  {
    slotId: 'shrine_b',
    dbKey: 'world-shrine-b-glb',
    label: 'B Shrine',
    subtitle: 'Crimson Pagoda Shrine (Tier B)',
    category: 'world_buildings',
    localDropInUrl: '/assets/models/custom_shrine_b.glb',
    fallbackColorHex: 0xef4444,
    targetHeight: 10.5,
    maxFootprint: 12.5,
  },
  {
    slotId: 'shrine_c',
    dbKey: 'world-shrine-c-glb',
    label: 'C Shrine',
    subtitle: 'Mystic Crystal Shrine (Tier C)',
    category: 'world_buildings',
    localDropInUrl: '/assets/models/custom_shrine_c.glb',
    fallbackColorHex: 0xa855f7,
    targetHeight: 9.5,
    maxFootprint: 11.5,
  },

  // Inside Kingdom Buildings
  {
    slotId: 'academy',
    dbKey: 'kingdom-academy-glb',
    label: 'Research Lab (Academy)',
    subtitle: 'Pathshala Royal Scholarly & Tech Hall',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_academy.glb',
    fallbackColorHex: 0xb45309,
    targetHeight: 7.4,
    maxFootprint: 8.6,
  },
  {
    slotId: 'treasure_house',
    dbKey: 'kingdom-treasure-house-glb',
    label: 'Treasure House',
    subtitle: 'Dhukuti Lion-Guarded Royal Treasury',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_treasure_house.glb',
    fallbackColorHex: 0xd97706,
    targetHeight: 8.6,
    maxFootprint: 8.6,
  },
  {
    slotId: 'alliance_hall',
    dbKey: 'kingdom-alliance-hall-glb',
    label: 'Alliance Hall',
    subtitle: 'Mandapa Three-Tier Pagoda Council',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_alliance_hall.glb',
    fallbackColorHex: 0x991b1b,
    targetHeight: 10.5,
    maxFootprint: 8.8,
  },
  {
    slotId: 'hospital',
    dbKey: 'kingdom-hospital-glb',
    label: 'Hospital',
    subtitle: 'Vaidya Khana Apothecary & Clinic',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_hospital.glb',
    fallbackColorHex: 0x15803d,
    targetHeight: 6.2,
    maxFootprint: 8.4,
  },
  {
    slotId: 'storage',
    dbKey: 'kingdom-storage-glb',
    label: 'Store House',
    subtitle: 'Bhandar Ghar Granary & Supply Vault',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_storage.glb',
    fallbackColorHex: 0x78350f,
    targetHeight: 6.8,
    maxFootprint: 8.4,
  },
  {
    slotId: 'trading_post',
    dbKey: 'kingdom-trading-post-glb',
    label: 'Shop (Trading Post)',
    subtitle: 'Pasal Merchant Bazaar & Market Stalls',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_trading_post.glb',
    fallbackColorHex: 0xc2410c,
    targetHeight: 6.8,
    maxFootprint: 8.4,
  },
  {
    slotId: 'watch_tower',
    dbKey: 'kingdom-watch-tower-glb',
    label: 'Watch Tower',
    subtitle: 'Kot Corner Bastion & Sentry Gallery',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_watch_tower.glb',
    fallbackColorHex: 0x64748b,
    targetHeight: 16.5,
    maxFootprint: 9.2,
  },
  {
    slotId: 'barracks',
    dbKey: 'kingdom-barracks-glb',
    label: 'Barrack',
    subtitle: 'Sena Ghar Garrison & Martial Yard',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_barracks.glb',
    fallbackColorHex: 0x7f1d1d,
    targetHeight: 7.8,
    maxFootprint: 8.6,
  },
  {
    slotId: 'food_farm',
    dbKey: 'kingdom-food-farm-glb',
    label: 'Kingdom Food Farm',
    subtitle: 'Terraced Wheat Plot & Granary',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_kingdom_farm.glb',
    fallbackColorHex: 0x65a30d,
    targetHeight: 5.2,
    maxFootprint: 8.0,
  },
  {
    slotId: 'gold_mine',
    dbKey: 'kingdom-gold-mine-glb',
    label: 'Kingdom Gold Mine',
    subtitle: 'Inner Quarry Adit & Smelter',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_kingdom_gold_mine.glb',
    fallbackColorHex: 0xeab308,
    targetHeight: 5.8,
    maxFootprint: 8.0,
  },
  {
    slotId: 'stone_quarry',
    dbKey: 'kingdom-stone-quarry-glb',
    label: 'Kingdom Stone Quarry',
    subtitle: 'Ashlar Cliff Face & Jib Crane',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_kingdom_quarry.glb',
    fallbackColorHex: 0x78716c,
    targetHeight: 5.8,
    maxFootprint: 8.0,
  },
  {
    slotId: 'lumber_mill',
    dbKey: 'kingdom-lumber-mill-glb',
    label: 'Kingdom Lumber Mill',
    subtitle: 'Cedar Sawmill & Waterwheel',
    category: 'kingdom_buildings',
    localDropInUrl: '/assets/models/custom_kingdom_lumber.glb',
    fallbackColorHex: 0x92400e,
    targetHeight: 6.0,
    maxFootprint: 8.0,
  },

  // Mainland Resources
  {
    slotId: 'res_food',
    dbKey: 'world-res-food-glb',
    label: 'Mainland Food Farm',
    subtitle: 'Terraced Wheat Fields, Waterwheel & Windmill',
    category: 'resources',
    localDropInUrl: '/assets/models/custom_res_food.glb',
    fallbackColorHex: 0x84cc16,
    targetHeight: 6.2,
    maxFootprint: 9.2,
  },
  {
    slotId: 'res_gold',
    dbKey: 'world-res-gold-glb',
    label: 'Mainland Gold Mine',
    subtitle: 'Gold Seam Adit, Rail & Ore Cart',
    category: 'resources',
    localDropInUrl: '/assets/models/custom_res_gold.glb',
    fallbackColorHex: 0xfacc15,
    targetHeight: 6.2,
    maxFootprint: 9.2,
  },
  {
    slotId: 'res_stone',
    dbKey: 'world-res-stone-glb',
    label: 'Mainland Stone Quarry',
    subtitle: 'Terraced Granite Shelf & Crane',
    category: 'resources',
    localDropInUrl: '/assets/models/custom_res_stone.glb',
    fallbackColorHex: 0xa8a29e,
    targetHeight: 6.4,
    maxFootprint: 9.2,
  },
  {
    slotId: 'res_wood',
    dbKey: 'world-res-wood-glb',
    label: 'Mainland Lumber Camp',
    subtitle: 'Sawmill Shed, Circular Saw & Cedar Groves',
    category: 'resources',
    localDropInUrl: '/assets/models/custom_res_wood.glb',
    fallbackColorHex: 0x78350f,
    targetHeight: 6.6,
    maxFootprint: 9.2,
  },
  {
    slotId: 'res_iron',
    dbKey: 'world-res-iron-glb',
    label: 'Mainland Iron & Ore Mine',
    subtitle: 'Blast Smelter Furnace & Hoist Wheel',
    category: 'resources',
    localDropInUrl: '/assets/models/custom_res_iron.glb',
    fallbackColorHex: 0x64748b,
    targetHeight: 6.2,
    maxFootprint: 9.0,
  },
  {
    slotId: 'res_crystal',
    dbKey: 'world-res-crystal-glb',
    label: 'Mainland Crystal Vein',
    subtitle: 'Arcane Basalt Crater & Glowing Spires',
    category: 'resources',
    localDropInUrl: '/assets/models/custom_res_crystal.glb',
    fallbackColorHex: 0x38bdf8,
    targetHeight: 6.8,
    maxFootprint: 8.8,
  },

  // Mainland Monsters
  {
    slotId: 'monster_rabbit',
    dbKey: 'world-monster-rabbit-glb',
    label: 'Himalayan Wild Hare',
    subtitle: 'Lv.1-2 Wildlife Critter',
    category: 'monsters',
    localDropInUrl: '/assets/models/custom_monster_rabbit.glb',
    fallbackColorHex: 0xd6d3d1,
    targetHeight: 2.3,
    maxFootprint: 2.6,
  },
  {
    slotId: 'monster_wolf',
    dbKey: 'world-monster-wolf-glb',
    label: 'Alpine Timber Wolf',
    subtitle: 'Lv.2-3 Pack Predator',
    category: 'monsters',
    localDropInUrl: '/assets/models/custom_monster_wolf.glb',
    fallbackColorHex: 0x64748b,
    targetHeight: 3.1,
    maxFootprint: 4.2,
  },
  {
    slotId: 'monster_bear',
    dbKey: 'world-monster-bear-glb',
    label: 'Himalayan Black Bear',
    subtitle: 'Lv.3-4 Heavy Beast',
    category: 'monsters',
    localDropInUrl: '/assets/models/custom_monster_bear.glb',
    fallbackColorHex: 0x451a03,
    targetHeight: 4.1,
    maxFootprint: 4.8,
  },
  {
    slotId: 'monster_goblin',
    dbKey: 'world-monster-goblin-glb',
    label: 'Treasure Goblin',
    subtitle: 'Lv.4-5 Gold Raider',
    category: 'monsters',
    localDropInUrl: '/assets/models/custom_monster_goblin.glb',
    fallbackColorHex: 0x4d7c0f,
    targetHeight: 3.6,
    maxFootprint: 3.4,
  },
  {
    slotId: 'monster_skeleton',
    dbKey: 'world-monster-skeleton-glb',
    label: 'Risen Skeleton Warrior',
    subtitle: 'Lv.5-6 Undead Raider',
    category: 'monsters',
    localDropInUrl: '/assets/models/custom_monster_skeleton.glb',
    fallbackColorHex: 0xe7e5e4,
    targetHeight: 4.2,
    maxFootprint: 3.4,
  },
  {
    slotId: 'monster_orc',
    dbKey: 'world-monster-orc-glb',
    label: 'Mountain Ironback Orc',
    subtitle: 'Lv.7-8 War Brute',
    category: 'monsters',
    localDropInUrl: '/assets/models/custom_monster_orc.glb',
    fallbackColorHex: 0x3f6212,
    targetHeight: 5.0,
    maxFootprint: 4.4,
  },
  {
    slotId: 'monster_death_knight',
    dbKey: 'world-monster-death-knight-glb',
    label: 'Frost Death Knight',
    subtitle: 'Lv.9 Elite Champion',
    category: 'monsters',
    localDropInUrl: '/assets/models/custom_monster_death_knight.glb',
    fallbackColorHex: 0x0284c7,
    targetHeight: 5.8,
    maxFootprint: 5.2,
  },
  {
    slotId: 'monster_boss',
    dbKey: 'world-monster-boss-glb',
    label: 'Drago World Boss',
    subtitle: 'Lv.10+ Winged Crystal Colossus',
    category: 'monsters',
    localDropInUrl: '/assets/models/custom_monster_boss.glb',
    fallbackColorHex: 0xdc2626,
    targetHeight: 9.2,
    maxFootprint: 9.6,
  },
] as const;

export const ASSET_3D_SLOT_MAP: Record<Custom3DModelSlotId, Asset3DSlotSpec> = ASSET_3D_SLOT_CATALOG.reduce(
  (acc, item) => {
    acc[item.slotId] = item;
    return acc;
  },
  {} as Record<Custom3DModelSlotId, Asset3DSlotSpec>
);

export type Asset3DSourceKind = 'custom' | 'local' | 'procedural';

export interface Asset3DSlotStatus {
  source: Asset3DSourceKind;
  fileName?: string;
}

export type Asset3DStatusMap = Partial<Record<Custom3DModelSlotId, Asset3DSlotStatus>>;

const DB_NAME = 'empire_custom_models_db';
const DB_VERSION = 1;
const STORE_NAME = 'models';
const MY_CASTLE_KEY = 'my-castle-glb';
const CAVALRY_GUARD_KEY = 'cavalry-guard-glb';
const MAX_GLB_BYTES = 120 * 1024 * 1024; // 120 MB safety cap

export interface CustomCastleGlbMeta {
  fileName: string;
  sizeBytes: number;
  updatedAt: number;
}

export interface CustomCastleGlbRecord extends CustomCastleGlbMeta {
  id: string;
  mimeType: string;
  buffer: ArrayBuffer;
}

function validateGlbOrGltfBuffer(buffer: ArrayBuffer): void {
  if (buffer.byteLength < 12) {
    throw new Error('The selected 3D model is too small or empty.');
  }
  const view = new DataView(buffer);
  const isGlbMagic = view.getUint32(0, true) === 0x46546c67;
  if (isGlbMagic) return;

  const sliceLen = Math.min(buffer.byteLength, 4096);
  const textHead = new TextDecoder().decode(new Uint8Array(buffer, 0, sliceLen)).trimStart();
  if (textHead.startsWith('{') && textHead.includes('"asset"')) {
    return;
  }

  throw new Error('File is not a valid binary .glb or .gltf 3D model.');
}

function openModelDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open custom 3D model store.'));
  });
}

async function saveCustomGlbBufferForKey(
  id: string,
  buffer: ArrayBuffer,
  fileName: string,
  mimeType = 'model/gltf-binary'
): Promise<CustomCastleGlbMeta> {
  if (buffer.byteLength <= 0) {
    throw new Error('Selected 3D model file is empty.');
  }
  if (buffer.byteLength > MAX_GLB_BYTES) {
    throw new Error('3D model must be 120 MB or smaller.');
  }
  validateGlbOrGltfBuffer(buffer);

  const record: CustomCastleGlbRecord = {
    id,
    fileName,
    mimeType,
    sizeBytes: buffer.byteLength,
    updatedAt: Date.now(),
    buffer,
  };

  const db = await openModelDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to persist GLB in IndexedDB.'));
    });
  } finally {
    db.close();
  }

  return {
    fileName: record.fileName,
    sizeBytes: record.sizeBytes,
    updatedAt: record.updatedAt,
  };
}

async function saveCustomGlbFileForKey(id: string, file: File): Promise<CustomCastleGlbMeta> {
  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith('.glb') && !lowerName.endsWith('.gltf')) {
    throw new Error('Please choose a valid .glb or .gltf 3D model file.');
  }
  if (file.size <= 0) {
    throw new Error('Selected 3D model file is empty.');
  }
  if (file.size > MAX_GLB_BYTES) {
    throw new Error('3D model must be 120 MB or smaller.');
  }

  const buffer = await file.arrayBuffer();
  return saveCustomGlbBufferForKey(id, buffer, file.name, file.type || 'model/gltf-binary');
}

async function saveCustomGlbFromUrlForKey(
  id: string,
  rawUrl: string,
  fallbackName: string
): Promise<CustomCastleGlbMeta> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Paste a direct https:// .glb download URL first.');
  }

  const resp = await fetch('/api/import-glb-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: trimmed }),
  });

  if (!resp.ok) {
    let errMsg = `Failed to import 3D model (${resp.status}).`;
    try {
      const json = (await resp.json()) as { error?: string };
      if (json?.error) errMsg = json.error;
    } catch {
      // Ignore JSON parse fallback
    }
    throw new Error(errMsg);
  }

  const fileName = resp.headers.get('X-Castle-Filename') || fallbackName;
  const buffer = await resp.arrayBuffer();
  return saveCustomGlbBufferForKey(id, buffer, fileName, 'model/gltf-binary');
}

async function loadCustomGlbForKey(id: string): Promise<CustomCastleGlbRecord | null> {
  try {
    const db = await openModelDb();
    try {
      return await new Promise<CustomCastleGlbRecord | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => {
          const res = req.result as CustomCastleGlbRecord | undefined;
          resolve(res && res.buffer ? res : null);
        };
        req.onerror = () => reject(req.error || new Error('Failed to load GLB.'));
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

async function clearCustomGlbForKey(id: string): Promise<void> {
  try {
    const db = await openModelDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Failed to remove GLB.'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore storage errors when clearing
  }
}

// ============================================================
// Generic Slot API (All 33 Troop / Building / Resource / Monster Slots)
// ============================================================
export async function saveCustomAssetGlb(
  slotId: Custom3DModelSlotId,
  file: File
): Promise<CustomCastleGlbMeta> {
  return saveCustomGlbFileForKey(ASSET_3D_SLOT_MAP[slotId].dbKey, file);
}

export async function saveCustomAssetGlbFromUrl(
  slotId: Custom3DModelSlotId,
  rawUrl: string
): Promise<CustomCastleGlbMeta> {
  return saveCustomGlbFromUrlForKey(ASSET_3D_SLOT_MAP[slotId].dbKey, rawUrl, `${slotId}.glb`);
}

export async function loadCustomAssetGlb(
  slotId: Custom3DModelSlotId
): Promise<CustomCastleGlbRecord | null> {
  return loadCustomGlbForKey(ASSET_3D_SLOT_MAP[slotId].dbKey);
}

export async function clearCustomAssetGlb(slotId: Custom3DModelSlotId): Promise<void> {
  return clearCustomGlbForKey(ASSET_3D_SLOT_MAP[slotId].dbKey);
}

export async function loadAllCustomAssetRecords(): Promise<
  Partial<Record<Custom3DModelSlotId, CustomCastleGlbRecord>>
> {
  const out: Partial<Record<Custom3DModelSlotId, CustomCastleGlbRecord>> = {};
  try {
    const db = await openModelDb();
    try {
      const allRecords = await new Promise<CustomCastleGlbRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as CustomCastleGlbRecord[]) || []);
        req.onerror = () => reject(req.error || new Error('Failed to read custom 3D assets.'));
      });
      const byDbKey = new Map<string, CustomCastleGlbRecord>();
      for (let i = 0; i < allRecords.length; i++) {
        const rec = allRecords[i];
        if (rec?.id && rec.buffer) {
          byDbKey.set(rec.id, rec);
        }
      }
      for (let i = 0; i < ASSET_3D_SLOT_CATALOG.length; i++) {
        const spec = ASSET_3D_SLOT_CATALOG[i];
        const found = byDbKey.get(spec.dbKey);
        if (found) out[spec.slotId] = found;
      }
    } finally {
      db.close();
    }
  } catch {
    // Ignore IndexedDB unavailability
  }
  return out;
}

// ============================================================
// Legacy Castle & Cavalry Convenience Aliases (Preserved)
// ============================================================
export async function saveCustomCastleGlb(file: File): Promise<CustomCastleGlbMeta> {
  return saveCustomGlbFileForKey(MY_CASTLE_KEY, file);
}

export async function saveCustomCastleGlbFromUrl(rawUrl: string): Promise<CustomCastleGlbMeta> {
  return saveCustomGlbFromUrlForKey(MY_CASTLE_KEY, rawUrl, 'my_castle_rodin.glb');
}

export async function loadCustomCastleGlb(): Promise<CustomCastleGlbRecord | null> {
  return loadCustomGlbForKey(MY_CASTLE_KEY);
}

export async function getCustomCastleGlbMeta(): Promise<CustomCastleGlbMeta | null> {
  const rec = await loadCustomCastleGlb();
  if (!rec) return null;
  return {
    fileName: rec.fileName,
    sizeBytes: rec.sizeBytes,
    updatedAt: rec.updatedAt,
  };
}

export async function clearCustomCastleGlb(): Promise<void> {
  return clearCustomGlbForKey(MY_CASTLE_KEY);
}

export async function saveCustomCavalryGlb(file: File): Promise<CustomCastleGlbMeta> {
  return saveCustomGlbFileForKey(CAVALRY_GUARD_KEY, file);
}

export async function saveCustomCavalryGlbFromUrl(rawUrl: string): Promise<CustomCastleGlbMeta> {
  return saveCustomGlbFromUrlForKey(CAVALRY_GUARD_KEY, rawUrl, 'cavalry_guard.glb');
}

export async function loadCustomCavalryGlb(): Promise<CustomCastleGlbRecord | null> {
  return loadCustomGlbForKey(CAVALRY_GUARD_KEY);
}

export async function getCustomCavalryGlbMeta(): Promise<CustomCastleGlbMeta | null> {
  const rec = await loadCustomCavalryGlb();
  if (!rec) return null;
  return {
    fileName: rec.fileName,
    sizeBytes: rec.sizeBytes,
    updatedAt: rec.updatedAt,
  };
}

export async function clearCustomCavalryGlb(): Promise<void> {
  return clearCustomGlbForKey(CAVALRY_GUARD_KEY);
}
