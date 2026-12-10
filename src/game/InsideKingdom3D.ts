import * as THREE from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createStoneBrickTexture,
  createWoodPlankTexture,
  createRoofTileTexture,
  createDragonBannerTexture,
  createPrayerFlagTexture,
  createTerrainDetailAlbedoTexture,
  createTerrainSurfaceNormalMap,
  createTerracottaBrickTexture,
  createTerracottaTileTexture,
  createNepaleseDoublePennantTexture,
  createStripedAwningTexture,
  createHimalayanAshlarStoneTexture,
  createHimalayanAshlarNormalMap,
  createPagodaShingleRoofTexture,
  createPagodaRoofNormalMap,
  createNewariWhitePlasterTexture,
  createNepaleseCrestBannerTexture,
  createCrimsonTempleDrapeTexture,
  createNewariCarvedWoodDoorTexture,
} from './proceduralTextures';
import { applyDualScaleGrassShader } from './TerrainGenerator';
import {
  ContactShadowEntry,
  ShadowProjectionState,
  createContactShadowMaterial,
  createFlatContactShadow,
  syncContactShadowEntries,
} from './shadows';
import {
  CombatUnitClass,
  createUnitMaterialPool,
  resolveCameraRelativeDirection8,
  UNIT_FRAME_SPECS,
  UnitAnimState,
  UnitMaterialPool,
} from './UnitSpriteAtlases';
import {
  CavalryGateGuardFactory,
  CavalryGateGuardInstance,
  normalizeCustomCavalryScene,
  updateCavalryGateGuardRig,
} from './vfx/CavalryGateGuardRig';
import {
  FootUnitClass,
  TroopAnimMode,
  TroopUnit3DFactory,
  TroopUnit3DInstance,
  updateTroopUnit3DRig,
} from './vfx/TroopUnit3DRig';
import {
  disposeNormalized3DSubtree,
  normalizeCustom3DScene,
} from './vfx/CustomModelNormalizer';
import { ASSET_3D_SLOT_MAP, Custom3DModelSlotId } from '../services/customCastleModelStore';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type OuterBuildCategory =
  | 'food_farm'
  | 'gold_mine'
  | 'lumber_mill'
  | 'stone_quarry'
  | 'barracks';

export type InnerCitadelCategory =
  | 'academy'
  | 'treasure_house'
  | 'alliance_hall'
  | 'hospital'
  | 'storage'
  | 'trading_post'
  | 'watch_tower'
  | 'wall_gate';

export type LegacyBuildingCategory = 'tower' | 'mill' | 'shrine';

export type MergeBuildingCategory =
  | InnerCitadelCategory
  | OuterBuildCategory
  | LegacyBuildingCategory;

export const OUTER_BUILD_CATEGORIES: OuterBuildCategory[] = [
  'food_farm',
  'gold_mine',
  'lumber_mill',
  'stone_quarry',
  'barracks',
];

export const OUTER_BUILD_DURATION_SEC: Record<OuterBuildCategory, number> = {
  food_farm: 12,
  lumber_mill: 14,
  stone_quarry: 16,
  gold_mine: 18,
  barracks: 22,
};

export interface KingdomBuildQueueItem {
  id: string;
  plotId: string;
  slotIndex: number;
  category: OuterBuildCategory;
  cost: { wood: number; stone: number; iron: number; food: number };
  durationMs: number;
  startedAt: number | null;
  completesAt: number | null;
}

export type PlotZone = 'inner' | 'outer_south';

export interface KingdomMergePlot {
  plotId: string;
  slotIndex: number;
  zone: PlotZone;
  locked: boolean;
  position: [number, number, number];
  building: {
    id: string;
    category: MergeBuildingCategory;
    name: string;
    subtitle: string;
    icon: string;
    level: number;
    maxLevel: number;
    powerBonus: number;
    productionText: string;
    quickActionLabel: string;
    quickActionIcon: string;
    rewardType: 'wood' | 'stone' | 'iron' | 'food' | 'gold' | 'gems' | 'troops';
    rewardAmount: number;
  } | null;
}

export interface InsideKingdomState {
  keepLevel: number;
  keepMaxLevel: number;
  keepPower: number;
  plots: KingdomMergePlot[];
  selectedPlotId: string | null; // 'keep' or plotId
}

export interface InsideKingdomSnapshot {
  keepLevel: number;
  keepPower: number;
  selectedPlotId: string | null;
  slots: Array<{ slotIndex: number; category: MergeBuildingCategory; level: number } | null>;
}

export interface BuildingTemplateSpec {
  baseName: string;
  labelName: string;
  subtitle: string;
  icon: string;
  basePower: number;
  baseCost: { wood: number; stone: number; iron: number; food: number };
  rewardType: 'wood' | 'stone' | 'iron' | 'food' | 'gold' | 'gems' | 'troops';
  baseRewardAmount: number;
  quickActionIcon: string;
  linkedHubTab?: 'resources' | 'barracks' | 'troops' | 'shrines' | 'congress';
  linkedActionLabel?: string;
  getProductionText: (level: number) => string;
  getQuickActionLabel: (level: number) => string;
  getTierName: (level: number) => string;
}

export const BUILDING_TEMPLATES: Record<MergeBuildingCategory, BuildingTemplateSpec> = {
  academy: {
    baseName: 'Academy (Pathshala)',
    labelName: 'Academy',
    subtitle: 'ROYAL SCHOLARLY RESEARCH & MARTIAL ARTS HALL',
    icon: '📜',
    basePower: 3400,
    baseCost: { wood: 2200, stone: 2400, iron: 1600, food: 1500 },
    rewardType: 'gems',
    baseRewardAmount: 20,
    quickActionIcon: '📚',
    linkedHubTab: 'troops',
    linkedActionLabel: 'Open Academy Research',
    getProductionText: (lvl) => `+${6 * lvl}% Research & Troop Discipline · +${(3400 * lvl).toLocaleString()} Power`,
    getQuickActionLabel: (lvl) => `Collect Research Grant (+${20 * lvl} Gems)`,
    getTierName: () => 'Academy (Pathshala)',
  },
  treasure_house: {
    baseName: 'Treasure House (Dhukuti)',
    labelName: 'Treasure House',
    subtitle: 'GUARDED LION VAULT & ROYAL TREASURY',
    icon: '🪙',
    basePower: 3600,
    baseCost: { wood: 2000, stone: 2600, iron: 1800, food: 1200 },
    rewardType: 'gold',
    baseRewardAmount: 950,
    quickActionIcon: '💰',
    linkedHubTab: 'resources',
    linkedActionLabel: 'Open Royal Vault',
    getProductionText: (lvl) => `Safeguards Royal Treasury · +${(950 * lvl).toLocaleString()} Gold Tribute`,
    getQuickActionLabel: (lvl) => `Collect Vault Gold (+${(950 * lvl).toLocaleString()} Gold)`,
    getTierName: () => 'Treasure House (Dhukuti)',
  },
  alliance_hall: {
    baseName: 'Hall of Alliance (Mandapa)',
    labelName: 'Hall of Alliance',
    subtitle: 'THREE-TIER PAGODA DIPLOMACY & SHRINE COUNCIL',
    icon: '🛕',
    basePower: 3500,
    baseCost: { wood: 2100, stone: 2500, iron: 1500, food: 1400 },
    rewardType: 'gems',
    baseRewardAmount: 25,
    quickActionIcon: '🤝',
    linkedHubTab: 'shrines',
    linkedActionLabel: 'Open Alliance & Shrines',
    getProductionText: (lvl) => `Coordinates Allied Rallies & Shrines · +${25 * lvl} Gems`,
    getQuickActionLabel: (lvl) => `Claim Alliance Blessing (+${25 * lvl} Gems)`,
    getTierName: () => 'Hall of Alliance (Mandapa)',
  },
  hospital: {
    baseName: 'Hospital (Vaidya Khana)',
    labelName: 'Hospital',
    subtitle: 'HIMALAYAN HERB APOTHECARY & WOUNDED CARE',
    icon: '🌿',
    basePower: 2900,
    baseCost: { wood: 1800, stone: 2000, iron: 1100, food: 1800 },
    rewardType: 'food',
    baseRewardAmount: 1200,
    quickActionIcon: '⚕️',
    linkedHubTab: 'troops',
    linkedActionLabel: 'Open Hospital Healing',
    getProductionText: (lvl) => `+${12 * lvl}% Wounded Recovery Speed · Herbal Remedies`,
    getQuickActionLabel: (lvl) => `Gather Medicinal Herbs (+${(1200 * lvl).toLocaleString()} Food)`,
    getTierName: () => 'Hospital (Vaidya Khana)',
  },
  storage: {
    baseName: 'Storage (Bhandar Ghar)',
    labelName: 'Storage',
    subtitle: 'TWO-STORY GRANARY & CITADEL RESOURCE DEPOT',
    icon: '🏛️',
    basePower: 2800,
    baseCost: { wood: 2200, stone: 2200, iron: 1200, food: 1200 },
    rewardType: 'stone',
    baseRewardAmount: 1500,
    quickActionIcon: '📦',
    linkedHubTab: 'resources',
    linkedActionLabel: 'Open Vault Stockpile',
    getProductionText: (lvl) => `Protects Vault Stockpiles · +${(1500 * lvl).toLocaleString()} Stone Reserve`,
    getQuickActionLabel: (lvl) => `Draw Depot Reserve (+${(1500 * lvl).toLocaleString()} Stone)`,
    getTierName: () => 'Storage (Bhandar Ghar)',
  },
  trading_post: {
    baseName: 'Trading Post (Pasal)',
    labelName: 'Trading Post',
    subtitle: 'CARAVAN BAZAAR, SPICES & MERCHANT EXCHANGE',
    icon: '⚖️',
    basePower: 3000,
    baseCost: { wood: 2100, stone: 1900, iron: 1300, food: 1500 },
    rewardType: 'gold',
    baseRewardAmount: 850,
    quickActionIcon: '🪙',
    linkedHubTab: 'resources',
    linkedActionLabel: 'Open Merchant Bazaar',
    getProductionText: (lvl) => `Caravan Trade Tariff · +${(850 * lvl).toLocaleString()} Gold / Harvest`,
    getQuickActionLabel: (lvl) => `Collect Trade Tariff (+${(850 * lvl).toLocaleString()} Gold)`,
    getTierName: () => 'Trading Post (Pasal)',
  },
  watch_tower: {
    baseName: 'Watch Tower (Kot)',
    labelName: 'Watch Tower',
    subtitle: 'CORNER SENTINEL TOWER & NEPALESE FLAG BASTION',
    icon: '🗼',
    basePower: 3800,
    baseCost: { wood: 1900, stone: 2600, iron: 1800, food: 1100 },
    rewardType: 'gold',
    baseRewardAmount: 650,
    quickActionIcon: '🏹',
    linkedHubTab: 'barracks',
    linkedActionLabel: 'Open Garrison',
    getProductionText: (lvl) => `Guards Citadel Perimeter · +${(3800 * lvl).toLocaleString()} Defense Power`,
    getQuickActionLabel: (lvl) => `Collect Watch Tribute (+${(650 * lvl).toLocaleString()} Gold)`,
    getTierName: () => 'Watch Tower (Kot)',
  },
  wall_gate: {
    baseName: 'Wall Gatehouse (Wall)',
    labelName: 'Wall',
    subtitle: 'FORTIFIED TERRACOTTA WALL, PORTCULLIS & MOAT BRIDGE',
    icon: '🧱',
    basePower: 4200,
    baseCost: { wood: 2400, stone: 3200, iron: 2000, food: 1200 },
    rewardType: 'stone',
    baseRewardAmount: 1400,
    quickActionIcon: '🛡️',
    linkedHubTab: 'barracks',
    linkedActionLabel: 'Inspect Gate Fortifications',
    getProductionText: (lvl) => `Moated Gatehouse Defense · +${(4200 * lvl).toLocaleString()} Wall Strength`,
    getQuickActionLabel: (lvl) => `Inspect Gate Fortifications (+${(1400 * lvl).toLocaleString()} Stone)`,
    getTierName: () => 'Wall Gatehouse (Wall)',
  },
  // =========================================================================
  // 5 OUTER-GATE CONSTRUCTIBLE & MERGEABLE BUILDING TYPES (20 Outer Areas)
  // =========================================================================
  food_farm: {
    baseName: 'Food Building',
    labelName: 'Food Farm',
    subtitle: 'TERRACED RICE & GRAIN FARMSTEAD',
    icon: '🌾',
    basePower: 1850,
    baseCost: { wood: 1400, stone: 1200, iron: 700, food: 600 },
    rewardType: 'food',
    baseRewardAmount: 1700,
    quickActionIcon: '🌾',
    getProductionText: (lvl) => `Produces +${(1700 * lvl).toLocaleString()} Food / Harvest · +${(1850 * lvl).toLocaleString()} Power`,
    getQuickActionLabel: (lvl) => `Harvest Crops (+${(1700 * lvl).toLocaleString()} Food)`,
    getTierName: (lvl) =>
      lvl <= 1
        ? 'Terraced Grain Plot'
        : lvl === 2
          ? 'Irrigated Paddy Farmstead'
          : lvl === 3
            ? 'Royal Valley Granary Farm'
            : lvl === 4
              ? 'Golden Harvest Estate'
              : 'Grand Himalayan Agrarian Terrace',
  },
  gold_mine: {
    baseName: 'Gold Mine',
    labelName: 'Gold Mine',
    subtitle: 'ROYAL GOLD ORE SHAFT & SMELTER',
    icon: '🪙',
    basePower: 2200,
    baseCost: { wood: 1600, stone: 1800, iron: 1200, food: 1000 },
    rewardType: 'gold',
    baseRewardAmount: 850,
    quickActionIcon: '⛏️',
    getProductionText: (lvl) => `Extracts +${(850 * lvl).toLocaleString()} Gold / Harvest · +${(2200 * lvl).toLocaleString()} Power`,
    getQuickActionLabel: (lvl) => `Extract Gold Ore (+${(850 * lvl).toLocaleString()} Gold)`,
    getTierName: (lvl) =>
      lvl <= 1
        ? 'Foothill Gold Vein'
        : lvl === 2
          ? 'Timber-Shored Ore Mine'
          : lvl === 3
            ? 'Royal Aurum Shaft'
            : lvl === 4
              ? 'Deep Mountain Mint Works'
              : 'Imperial Sovereign Gold Foundry',
  },
  lumber_mill: {
    baseName: 'Lumber Production',
    labelName: 'Lumber Mill',
    subtitle: 'WATERWHEEL SAWMILL & TIMBER YARD',
    icon: '🪵',
    basePower: 1950,
    baseCost: { wood: 1200, stone: 1500, iron: 900, food: 900 },
    rewardType: 'wood',
    baseRewardAmount: 1850,
    quickActionIcon: '🪓',
    getProductionText: (lvl) => `Produces +${(1850 * lvl).toLocaleString()} Wood / Harvest · +${(1950 * lvl).toLocaleString()} Power`,
    getQuickActionLabel: (lvl) => `Harvest Lumber (+${(1850 * lvl).toLocaleString()} Wood)`,
    getTierName: (lvl) =>
      lvl <= 1
        ? 'Pine Timber Yard'
        : lvl === 2
          ? 'Waterwheel Cedar Sawmill'
          : lvl === 3
            ? 'Highland Joinery & Mill'
            : lvl === 4
              ? 'Royal Guild Timber Works'
              : 'Grand Himalayan Cedar Mill',
  },
  stone_quarry: {
    baseName: 'Stone Quarry',
    labelName: 'Stone Quarry',
    subtitle: 'GRANITE MASONRY PIT & JIB CRANE',
    icon: '🪨',
    basePower: 2050,
    baseCost: { wood: 1500, stone: 1100, iron: 1100, food: 1000 },
    rewardType: 'stone',
    baseRewardAmount: 1850,
    quickActionIcon: '⛏️',
    getProductionText: (lvl) => `Quarries +${(1850 * lvl).toLocaleString()} Stone / Harvest · +${(2050 * lvl).toLocaleString()} Power`,
    getQuickActionLabel: (lvl) => `Quarry Cut Stone (+${(1850 * lvl).toLocaleString()} Stone)`,
    getTierName: (lvl) =>
      lvl <= 1
        ? 'Granite Cutting Pit'
        : lvl === 2
          ? 'Jib-Crane Stone Quarry'
          : lvl === 3
            ? 'Ashlar Masonry Works'
            : lvl === 4
              ? 'Royal Fortress Quarry'
              : 'Grand Himalayan Marble Quarry',
  },
  barracks: {
    baseName: 'Barracks',
    labelName: 'Barracks',
    subtitle: 'INFANTRY, ARCHERS & CAVALRY TRAINING HALL',
    icon: '⚔️',
    basePower: 2450,
    baseCost: { wood: 2000, stone: 1800, iron: 1400, food: 1400 },
    rewardType: 'troops',
    baseRewardAmount: 180,
    quickActionIcon: '🗡️',
    linkedHubTab: 'barracks',
    linkedActionLabel: 'Open Barracks Training',
    getProductionText: (lvl) => `Trains +${180 * lvl} Troops & Boosts Gate Defense · +${(2450 * lvl).toLocaleString()} Power`,
    getQuickActionLabel: (lvl) => `Train +${180 * lvl} Troops`,
    getTierName: (lvl) =>
      lvl <= 1
        ? 'Gurkha Recruit Barracks'
        : lvl === 2
          ? 'Khukuri Vanguard Barracks'
          : lvl === 3
            ? 'Royal Highland War Hall'
            : lvl === 4
              ? 'Grand Citadel War Academy'
              : 'Supreme Dragon Guard Barracks',
  },
  // Legacy compatibility templates (auto-migrated on load)
  tower: {
    baseName: 'Watch Tower (Kot)',
    labelName: 'Watch Tower',
    subtitle: 'CORNER SENTINEL TOWER',
    icon: '🗼',
    basePower: 3800,
    baseCost: { wood: 1900, stone: 2500, iron: 1600, food: 1000 },
    rewardType: 'gold',
    baseRewardAmount: 650,
    quickActionIcon: '🏹',
    getProductionText: (lvl) => `+${(3800 * lvl).toLocaleString()} Citadel Defense`,
    getQuickActionLabel: (lvl) => `Collect Tribute (+${650 * lvl} Gold)`,
    getTierName: () => 'Watch Tower (Kot)',
  },
  mill: {
    baseName: 'Lumber Production',
    labelName: 'Lumber Mill',
    subtitle: 'WATERWHEEL SAWMILL & TIMBER YARD',
    icon: '🪵',
    basePower: 1950,
    baseCost: { wood: 1200, stone: 1500, iron: 900, food: 900 },
    rewardType: 'wood',
    baseRewardAmount: 1850,
    quickActionIcon: '🪓',
    getProductionText: (lvl) => `Produces +${(1850 * lvl).toLocaleString()} Wood / Harvest`,
    getQuickActionLabel: (lvl) => `Harvest Lumber (+${(1850 * lvl).toLocaleString()} Wood)`,
    getTierName: (lvl) => `Lv.${lvl} Lumber Mill`,
  },
  shrine: {
    baseName: 'Hall of Alliance (Mandapa)',
    labelName: 'Hall of Alliance',
    subtitle: 'THREE-TIER PAGODA COUNCIL',
    icon: '🛕',
    basePower: 3500,
    baseCost: { wood: 2000, stone: 2400, iron: 1500, food: 1500 },
    rewardType: 'gems',
    baseRewardAmount: 25,
    quickActionIcon: '🤝',
    getProductionText: (lvl) => `Coordinates Allied Rallies · +${25 * lvl} Gems`,
    getQuickActionLabel: (lvl) => `Claim Blessing (+${25 * lvl} Gems)`,
    getTierName: () => 'Hall of Alliance (Mandapa)',
  },
};

export function normalizeOuterCategory(cat: MergeBuildingCategory): MergeBuildingCategory {
  if (cat === 'mill') return 'lumber_mill';
  if (cat === 'tower') return 'watch_tower';
  if (cat === 'shrine') return 'alliance_hall';
  return cat;
}

export function createBuildingData(category: MergeBuildingCategory, level: number, uniqueSuffix?: string) {
  const normalized = normalizeOuterCategory(category);
  const tpl = BUILDING_TEMPLATES[normalized];
  const multiplier = Math.pow(2.15, level - 1);
  return {
    id: `bldg-${normalized}-lv${level}-${uniqueSuffix || Math.random().toString(36).slice(2, 7)}`,
    category: normalized,
    name: tpl.getTierName(level),
    subtitle: tpl.subtitle,
    icon: tpl.icon,
    level,
    maxLevel: 10,
    powerBonus: Math.round(tpl.basePower * multiplier),
    productionText: tpl.getProductionText(level),
    quickActionLabel: tpl.getQuickActionLabel(level),
    quickActionIcon: tpl.quickActionIcon,
    rewardType: tpl.rewardType,
    rewardAmount: Math.round(tpl.baseRewardAmount * Math.pow(1.85, level - 1)),
  };
}

/**
 * 28 Symmetrical 3D Plots matching Reference Layout:
 * - Slots 0–7 (inner, locked): 7 Fixed Inner Citadel Buildings + Wall Gatehouse inside the Moated Wall (cannot be removed or moved)
 * - Slots 8–27 (outer_south): 20 Buildable Areas outside the Moat Bridge in two organized rows flanking the approach road
 */
const COURTYARD_PLOT_COORDS: Array<[number, number, number]> = [
  // Inner Walled Courtyard (Slots 0–7, locked fixed structures matching reference image 2)
  [1570, 11.0, 1571], // 0: Academy (Pathshala) — Upper Terrace West
  [1629, 11.0, 1571], // 1: Treasure House (Dhukuti) — Upper Terrace East
  [1580, 10.0, 1611], // 2: Hall of Alliance (Mandapa) — Lower Courtyard West-Center
  [1564, 10.0, 1630], // 3: Hospital (Vaidya Khana) — Lower Courtyard South-West
  [1614, 10.0, 1612], // 4: Storage (Bhandar Ghar) — Lower Courtyard East-Center
  [1634, 10.0, 1602], // 5: Trading Post (Pasal) — Lower Courtyard North-East
  [1652, 10.0, 1644], // 6: Watch Tower (Kot) — SE Corner Bastion
  [1600, 10.0, 1646], // 7: Wall Gate (Wall) — South Main Gatehouse
  // Outer Gate Approach — West Road Row (10 buildable areas: slots 8–17)
  [1578, 10.0, 1676],
  [1560, 10.0, 1676],
  [1578, 10.0, 1692],
  [1560, 10.0, 1692],
  [1578, 10.0, 1708],
  [1560, 10.0, 1708],
  [1578, 10.0, 1724],
  [1560, 10.0, 1724],
  [1578, 10.0, 1740],
  [1560, 10.0, 1740],
  // Outer Gate Approach — East Road Row (10 buildable areas: slots 18–27)
  [1622, 10.0, 1676],
  [1640, 10.0, 1676],
  [1622, 10.0, 1692],
  [1640, 10.0, 1692],
  [1622, 10.0, 1708],
  [1640, 10.0, 1708],
  [1622, 10.0, 1724],
  [1640, 10.0, 1724],
  [1622, 10.0, 1740],
  [1640, 10.0, 1740],
];

const PLOT_ZONES: PlotZone[] = [
  'inner', 'inner', 'inner', 'inner', 'inner', 'inner', 'inner', 'inner',
  'outer_south', 'outer_south', 'outer_south', 'outer_south', 'outer_south',
  'outer_south', 'outer_south', 'outer_south', 'outer_south', 'outer_south',
  'outer_south', 'outer_south', 'outer_south', 'outer_south', 'outer_south',
  'outer_south', 'outer_south', 'outer_south', 'outer_south', 'outer_south',
];

const INITIAL_SLOT_SEEDS: Array<{ category: MergeBuildingCategory; level: number } | null> = [
  // Inner Courtyard (8 locked reference citadel slots — cannot be removed or moved)
  { category: 'academy', level: 1 },
  { category: 'treasure_house', level: 1 },
  { category: 'alliance_hall', level: 1 },
  { category: 'hospital', level: 1 },
  { category: 'storage', level: 1 },
  { category: 'trading_post', level: 1 },
  { category: 'watch_tower', level: 1 },
  { category: 'wall_gate', level: 1 },
  // Outer Gate West Row (10 plots: 2 starter Barracks + 1 Food + 7 empty areas ready to build)
  { category: 'barracks', level: 1 },
  { category: 'food_farm', level: 1 },
  { category: 'barracks', level: 1 },
  null,
  null,
  null,
  null,
  null,
  null,
  null,
  // Outer Gate East Row (10 plots: 1 Lumber + 1 Gold Mine + 1 Stone Quarry + 7 empty areas ready to build)
  { category: 'lumber_mill', level: 1 },
  { category: 'gold_mine', level: 1 },
  { category: 'stone_quarry', level: 1 },
  null,
  null,
  null,
  null,
  null,
  null,
  null,
];

export class InsideKingdom3D {
  public rootGroup = new THREE.Group();
  public pickableObjects: THREE.Object3D[] = [];

  private stoneMat: THREE.MeshStandardMaterial;
  private darkStoneMat: THREE.MeshStandardMaterial;
  private creamStoneMat: THREE.MeshStandardMaterial;
  private brickMat: THREE.MeshStandardMaterial;
  private terracottaRoofMat: THREE.MeshStandardMaterial;
  private citadelStoneMat: THREE.MeshStandardMaterial;
  private citadelRoofMat: THREE.MeshStandardMaterial;
  private newariPlasterMat: THREE.MeshStandardMaterial;
  private crimsonDrapeMat: THREE.MeshStandardMaterial;
  private nepaleseWallBannerMat: THREE.MeshStandardMaterial;
  private carvedGateDoorMat: THREE.MeshStandardMaterial;
  private citadelGoldMat: THREE.MeshStandardMaterial;
  private woodMat: THREE.MeshStandardMaterial;
  private darkWoodMat: THREE.MeshStandardMaterial;
  private roofMat: THREE.MeshStandardMaterial;
  private crimsonRoofMat: THREE.MeshStandardMaterial;
  private goldMat: THREE.MeshStandardMaterial;
  private whiteStuccoMat: THREE.MeshStandardMaterial;
  private carpetMat: THREE.MeshStandardMaterial;
  private moatWaterMat: THREE.MeshStandardMaterial;
  private dirtRoadMat: THREE.MeshStandardMaterial;
  private awningMat: THREE.MeshStandardMaterial;
  private nepaleseFlagMat: THREE.MeshStandardMaterial;
  private foliageGreenMat: THREE.MeshStandardMaterial;
  private soilMat: THREE.MeshStandardMaterial;
  private lanternMat: THREE.MeshStandardMaterial;
  private bannerMat: THREE.MeshStandardMaterial;
  private prayerFlagMat: THREE.MeshStandardMaterial;

  private plots: KingdomMergePlot[] = [];
  private plotGroupsMap = new Map<string, THREE.Group>();
  private plotBuildingMeshesMap = new Map<string, THREE.Group>();
  private plotHighlightRingsMap = new Map<string, THREE.Mesh>();
  private plotLabelSpritesMap = new Map<string, THREE.Sprite>();
  private plotLabelKeysMap = new Map<string, string>();
  private radialShadowMat: THREE.MeshBasicMaterial;
  private octagonalShadowMat: THREE.MeshBasicMaterial;
  private contactShadowEntries: ContactShadowEntry[] = [];
  private plotShadowEntriesMap = new Map<string, ContactShadowEntry>();

  private animWaterwheels: THREE.Object3D[] = [];
  private animWardRings: THREE.Object3D[] = [];
  private animBlessingRings: THREE.Object3D[] = [];
  private animDragonBanners: Array<{ obj: THREE.Object3D; phase: number }> = [];
  private animPrayerFlags: THREE.Object3D[] = [];
  private animPlotBuildings: Array<{
    group: THREE.Group;
    baseScale: number;
    phase: number;
    breathAmp: number;
    swayAmp: number;
    speed: number;
  }> = [];
  private animStaticBuildings: Array<{
    obj: THREE.Object3D;
    phase: number;
    breathAmp: number;
    swayAmp: number;
    speed: number;
  }> = [];
  private animRoofSways: Array<{
    obj: THREE.Object3D;
    baseRotX: number;
    baseRotZ: number;
    phase: number;
    amp: number;
  }> = [];
  private animMapleCanopies: Array<{ obj: THREE.Object3D; phase: number; baseRotZ: number }> = [];
  private animSmokeVents: THREE.Object3D[] = [];

  // Living Kingdom details: Chimney smoke pool, fireflies, villagers, carts, and gate troops
  private smokePool: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    active: boolean;
    life: number;
    maxLife: number;
    vx: number;
    vy: number;
    vz: number;
    baseScale: number;
  }> = [];
  private smokeSpawnTimer = 0;
  private smokeEmitterIdx = 0;
  private readonly _tempVentPos = new THREE.Vector3();

  private gatePortcullisGroup: THREE.Group | null = null;
  private gatePortcullisLift = 0;

  private dustPool: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    active: boolean;
    life: number;
    maxLife: number;
    vx: number;
    vy: number;
    vz: number;
    baseScale: number;
  }> = [];
  private dustSpawnTimer = 0;
  private dustSeed = 0;

  private fireflyPoints: THREE.Points | null = null;
  private fireflyMat: THREE.PointsMaterial | null = null;
  private fireflyBasePos: Float32Array = new Float32Array(0);
  private fireflyPhase: Float32Array = new Float32Array(0);
  private fireflyPosAttr: THREE.BufferAttribute | null = null;

  private carterPool: UnitMaterialPool | null = null;
  private drillMode: 'auto' | UnitAnimState = 'auto';
  private battleTestTimer = 0;
  private battleTestLastStrike = -1;
  private readonly battleTestDurationSec = 7.6;

  private cavalryGateGuardFactory: CavalryGateGuardFactory | null = null;
  private troopUnit3DFactory: TroopUnit3DFactory | null = null;
  private plotBuildingSlots = new Map<
    string,
    { category: MergeBuildingCategory; proceduralRoot: THREE.Group; customSlot: THREE.Group }
  >();
  private customBuildingTemplates = new Map<MergeBuildingCategory, THREE.Group>();
  private cavalryGateGuards3D: Array<{
    unitId: string;
    rig: CavalryGateGuardInstance;
    phase: number;
  }> = [];
  private cavalryGuardLabelsMap = new Map<string, THREE.Sprite>();
  private cavalryGuardPickables: THREE.Object3D[] = [];
  private cavalryGuardHitGeo: THREE.BufferGeometry | null = null;
  private cavalryGuardHitMat: THREE.MeshBasicMaterial | null = null;

  private staticGateGuards: Array<{
    group: THREE.Group;
    cavalryRig: CavalryGateGuardInstance | null;
    troopRig: TroopUnit3DInstance | null;
    unitClass: CombatUnitClass;
    forwardX: number;
    forwardZ: number;
    phase: number;
  }> = [];

  private plazaDrillSquad: Array<{
    group: THREE.Group;
    cavalryRig: CavalryGateGuardInstance | null;
    troopRig: TroopUnit3DInstance | null;
    unitClass: CombatUnitClass;
    homeX: number;
    homeZ: number;
    facingX: number;
    facingZ: number;
    rankSide: -1 | 1;
    phase: number;
  }> = [];

  private gatePatrolUnits: Array<{
    group: THREE.Group;
    cavalryRig: CavalryGateGuardInstance | null;
    troopRig: TroopUnit3DInstance | null;
    unitClass: CombatUnitClass;
    waypoints: Array<[number, number]>;
    speed: number;
    progress: number;
    phase: number;
  }> = [];

  private trainSquadPool: Array<{
    active: boolean;
    progress: number;
    waypoints: Array<[number, number]>;
    soldiers: Array<{
      group: THREE.Group;
      cavalryRig: CavalryGateGuardInstance | null;
      troopRig: TroopUnit3DInstance | null;
      unitClass: CombatUnitClass;
      offsetX: number;
      offsetZ: number;
      phase: number;
    }>;
  }> = [];

  private villagerUnits: Array<{
    group: THREE.Group;
    leftLeg: THREE.Object3D;
    rightLeg: THREE.Object3D;
    leftArm: THREE.Object3D;
    rightArm: THREE.Object3D;
    waypoints: Array<[number, number]>;
    speed: number;
    progress: number;
    phase: number;
  }> = [];

  private harvestCartUnits: Array<{
    group: THREE.Group;
    sprite: THREE.Sprite;
    waypoints: Array<[number, number]>;
    speed: number;
    progress: number;
    phase: number;
  }> = [];

  private keepGroup = new THREE.Group();
  private keepBodyGroup = new THREE.Group();
  private keepLevel = 20;
  private keepMaxLevel = 30;
  private keepPower = 24000;
  private selectedPlotId: string | null = null;
  private selectedUnitId: string | null = null;

  // Active 3D scale-pop animations when merging or constructing
  private activePopAnimations: Array<{
    group: THREE.Group;
    baseScale: number;
    elapsed: number;
    duration: number;
  }> = [];

  // Callbacks to WorldMap & React UI
  private onStateChange?: (state: InsideKingdomState) => void;
  private onMergeEffect?: (worldPos: THREE.Vector3, text: string, color: string) => void;
  private onInnerPlotActivate?: (plotId: string, category: MergeBuildingCategory | 'keep') => void;

  // Timed Construction Queue Plot Markers
  private constructingPlotId: string | null = null;
  private queuedPlotIds = new Set<string>();

  constructor(options?: {
    onStateChange?: (state: InsideKingdomState) => void;
    onMergeEffect?: (worldPos: THREE.Vector3, text: string, color: string) => void;
    onInnerPlotActivate?: (plotId: string, category: MergeBuildingCategory | 'keep') => void;
  }) {
    this.onStateChange = options?.onStateChange;
    this.onMergeEffect = options?.onMergeEffect;
    this.onInnerPlotActivate = options?.onInnerPlotActivate;

    const stoneTex = createStoneBrickTexture();
    const ashlarStoneTex = createHimalayanAshlarStoneTexture();
    const ashlarNormalTex = createHimalayanAshlarNormalMap();
    const pagodaRoofTex = createPagodaShingleRoofTexture();
    const pagodaRoofNormTex = createPagodaRoofNormalMap();
    const newariPlasterTex = createNewariWhitePlasterTexture();
    const nepaleseCrestTex = createNepaleseCrestBannerTexture();
    const crimsonDrapeTex = createCrimsonTempleDrapeTexture();
    const carvedDoorTex = createNewariCarvedWoodDoorTexture();
    const brickTex = createTerracottaBrickTexture();
    const tileTex = createTerracottaTileTexture();
    const woodTex = createWoodPlankTexture();
    const roofTex = createRoofTileTexture();
    const dragonBannerTex = createDragonBannerTexture();
    const prayerFlagTex = createPrayerFlagTexture();
    const nepaleseFlagTex = createNepaleseDoublePennantTexture();
    const awningTex = createStripedAwningTexture();

    this.stoneMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0xb2a898,
      roughness: 0.88,
      metalness: 0.06,
      envMapIntensity: 0.24,
    });
    this.darkStoneMat = new THREE.MeshStandardMaterial({
      map: ashlarStoneTex,
      normalMap: ashlarNormalTex,
      normalScale: new THREE.Vector2(1.05, 1.05),
      color: 0x9c968b,
      roughness: 0.9,
      metalness: 0.04,
      envMapIntensity: 0.2,
    });
    this.creamStoneMat = new THREE.MeshStandardMaterial({
      map: ashlarStoneTex,
      normalMap: ashlarNormalTex,
      normalScale: new THREE.Vector2(1.0, 1.0),
      color: 0xddd6c7,
      roughness: 0.86,
      metalness: 0.03,
      envMapIntensity: 0.24,
    });
    this.brickMat = new THREE.MeshStandardMaterial({
      map: brickTex,
      roughness: 0.82,
      metalness: 0.05,
      envMapIntensity: 0.26,
    });
    this.terracottaRoofMat = new THREE.MeshStandardMaterial({
      map: tileTex,
      roughness: 0.66,
      metalness: 0.12,
      envMapIntensity: 0.3,
    });
    this.citadelStoneMat = new THREE.MeshStandardMaterial({
      map: ashlarStoneTex,
      normalMap: ashlarNormalTex,
      normalScale: new THREE.Vector2(1.2, 1.2),
      color: 0xe6e1d6,
      roughness: 0.88,
      metalness: 0.03,
      envMapIntensity: 0.22,
    });
    this.citadelRoofMat = new THREE.MeshStandardMaterial({
      map: pagodaRoofTex,
      normalMap: pagodaRoofNormTex,
      normalScale: new THREE.Vector2(1.15, 1.15),
      color: 0xebe4da,
      roughness: 0.74,
      metalness: 0.05,
      envMapIntensity: 0.25,
    });
    this.newariPlasterMat = new THREE.MeshStandardMaterial({
      map: newariPlasterTex,
      color: 0xeae2d2,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.24,
    });
    this.crimsonDrapeMat = new THREE.MeshStandardMaterial({
      map: crimsonDrapeTex,
      color: 0xf1ece6,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
      envMapIntensity: 0.26,
    });
    this.nepaleseWallBannerMat = new THREE.MeshStandardMaterial({
      map: nepaleseCrestTex,
      color: 0xf5f0eb,
      roughness: 0.7,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.carvedGateDoorMat = new THREE.MeshStandardMaterial({
      map: carvedDoorTex,
      color: 0xf5efe6,
      roughness: 0.66,
      metalness: 0.1,
      envMapIntensity: 0.3,
    });
    this.citadelGoldMat = new THREE.MeshStandardMaterial({
      color: 0xebb634,
      emissive: 0x7c4a03,
      emissiveIntensity: 0.34,
      roughness: 0.32,
      metalness: 0.65,
      envMapIntensity: 0.95,
    });
    this.woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x7e5028,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.26,
    });
    this.darkWoodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x5c3319,
      roughness: 0.76,
      metalness: 0.05,
      envMapIntensity: 0.26,
    });
    this.roofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      color: 0xa34f34,
      roughness: 0.62,
      metalness: 0.14,
      envMapIntensity: 0.32,
    });
    this.crimsonRoofMat = new THREE.MeshStandardMaterial({
      map: tileTex,
      color: 0xb85232,
      roughness: 0.6,
      metalness: 0.14,
      envMapIntensity: 0.32,
    });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: 0xebb634,
      roughness: 0.3,
      metalness: 0.62,
      emissive: 0x7c4a03,
      emissiveIntensity: 0.34,
      envMapIntensity: 0.95,
    });
    this.whiteStuccoMat = new THREE.MeshStandardMaterial({
      color: 0xe4ddd0,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.24,
    });
    this.carpetMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.8,
      metalness: 0.04,
    });
    this.moatWaterMat = new THREE.MeshStandardMaterial({
      color: 0x2e86c1,
      roughness: 0.16,
      metalness: 0.22,
      transparent: true,
      opacity: 0.9,
    });
    this.dirtRoadMat = new THREE.MeshStandardMaterial({
      color: 0xc5a276,
      roughness: 0.92,
      metalness: 0.02,
    });
    this.awningMat = new THREE.MeshStandardMaterial({
      map: awningTex,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    this.nepaleseFlagMat = new THREE.MeshStandardMaterial({
      map: nepaleseFlagTex,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.58,
    });
    this.foliageGreenMat = new THREE.MeshStandardMaterial({
      color: 0x3b7d31,
      roughness: 0.8,
      metalness: 0.04,
    });
    this.soilMat = new THREE.MeshStandardMaterial({
      color: 0x5c3a24,
      roughness: 0.94,
      metalness: 0.02,
    });
    this.lanternMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    this.bannerMat = new THREE.MeshStandardMaterial({
      map: dragonBannerTex,
      side: THREE.DoubleSide,
      roughness: 0.55,
    });
    this.prayerFlagMat = new THREE.MeshStandardMaterial({
      map: prayerFlagTex,
      side: THREE.DoubleSide,
      roughness: 0.6,
    });
    this.radialShadowMat = createContactShadowMaterial('radial', 0.7);
    this.octagonalShadowMat = createContactShadowMaterial('octagonal', 0.72);

    this.initWalledCourtyardEnvironment();
    this.initCentralImperialKeep();
    this.initMergePlots();
    this.initLivingKingdomDetails(10.0);
    this.refreshAnimatedPartsCache();
    this.refreshHighlightsAndLabels();
  }

  private refreshAnimatedPartsCache() {
    this.animWaterwheels = [];
    this.animWardRings = [];
    this.animBlessingRings = [];
    this.animDragonBanners = [];
    this.animPrayerFlags = [];
    this.animPlotBuildings = [];
    this.animStaticBuildings = [];
    this.animRoofSways = [];
    this.animMapleCanopies = [];
    this.animSmokeVents = [];
    this.rootGroup.traverse((obj) => {
      const ud = obj.userData;
      if (!ud) return;
      if (ud.isWaterwheel) {
        this.animWaterwheels.push(obj);
      } else if (ud.isWardRing) {
        this.animWardRings.push(obj);
      } else if (ud.isBlessingRing) {
        this.animBlessingRings.push(obj);
      } else if (ud.isDragonBanner) {
        this.animDragonBanners.push({ obj, phase: Number(ud.phase || 0) });
      } else if (ud.isPrayerFlag) {
        this.animPrayerFlags.push(obj);
      } else if (ud.isMapleCanopy) {
        this.animMapleCanopies.push({
          obj,
          phase: Number(ud.phase || 0),
          baseRotZ: Number(ud.baseRotZ || 0),
        });
      } else if (ud.isSmokeVent) {
        this.animSmokeVents.push(obj);
      } else if (ud.isPlotBuilding) {
        this.animPlotBuildings.push({
          group: obj as THREE.Group,
          baseScale: Number(ud.baseScale || 1),
          phase: Number(ud.phase || 0),
          breathAmp: Number(ud.breathAmp || 0.014),
          swayAmp: Number(ud.swayAmp || 0.008),
          speed: Number(ud.speed || 1.4),
        });
      } else if (ud.isStaticBuildingBody) {
        this.animStaticBuildings.push({
          obj,
          phase: Number(ud.phase || 0),
          breathAmp: Number(ud.breathAmp || 0.011),
          swayAmp: Number(ud.swayAmp || 0.005),
          speed: Number(ud.speed || 1.05),
        });
      } else if (ud.isRoofSway) {
        this.animRoofSways.push({
          obj,
          baseRotX: Number(ud.baseRotX ?? obj.rotation.x),
          baseRotZ: Number(ud.baseRotZ ?? obj.rotation.z),
          phase: Number(ud.phase || 0),
          amp: Number(ud.amp || 0.007),
        });
      }
    });
  }

  public setCallbacks(callbacks: {
    onStateChange?: (state: InsideKingdomState) => void;
    onMergeEffect?: (worldPos: THREE.Vector3, text: string, color: string) => void;
  }) {
    this.onStateChange = callbacks.onStateChange;
    this.onMergeEffect = callbacks.onMergeEffect;
    this.emitState();
  }

  public getState(): InsideKingdomState {
    return {
      keepLevel: this.keepLevel,
      keepMaxLevel: this.keepMaxLevel,
      keepPower: this.keepPower,
      plots: this.plots.map((p) => ({
        ...p,
        building: p.building ? { ...p.building } : null,
      })),
      selectedPlotId: this.selectedPlotId,
    };
  }

  public getSnapshot(): InsideKingdomSnapshot {
    return {
      keepLevel: this.keepLevel,
      keepPower: this.keepPower,
      selectedPlotId: this.selectedPlotId,
      slots: this.plots.map((p) =>
        p.building
          ? {
              slotIndex: p.slotIndex,
              category: p.building.category,
              level: p.building.level,
            }
          : null
      ),
    };
  }

  private getPreferredZone(category: MergeBuildingCategory): PlotZone {
    return OUTER_BUILD_CATEGORIES.includes(category as OuterBuildCategory) || category === 'mill'
      ? 'outer_south'
      : 'inner';
  }

  public restoreState(snapshot: Partial<InsideKingdomSnapshot>): void {
    if (typeof snapshot.keepLevel === 'number' && snapshot.keepLevel >= 1) {
      this.keepLevel = Math.min(this.keepMaxLevel, Math.max(1, Math.round(snapshot.keepLevel)));
      this.keepPower =
        typeof snapshot.keepPower === 'number' && snapshot.keepPower > 0
          ? Math.round(snapshot.keepPower)
          : Math.round(24000 * Math.pow(1.18, Math.max(0, this.keepLevel - 20)));

      const oldSprite = this.plotLabelSpritesMap.get('keep');
      if (oldSprite) {
        this.keepGroup.remove(oldSprite);
        if (oldSprite.material.map) oldSprite.material.map.dispose();
        oldSprite.material.dispose();
      }
      const keepSprite = this.createReferenceLabelSprite(`Castle`, `Lv.${this.keepLevel}`);
      keepSprite.position.set(0, 22.8, 0);
      keepSprite.scale.set(11.6, 3.1, 1);
      this.keepGroup.add(keepSprite);
      this.plotLabelSpritesMap.set('keep', keepSprite);
    }

    if (Array.isArray(snapshot.slots)) {
      const normalizedSlots: Array<{ category: MergeBuildingCategory; level: number } | null> = new Array(
        this.plots.length
      ).fill(null);
      const displacedOuter: Array<{ category: MergeBuildingCategory; level: number }> = [];

      const isLegacy16 = snapshot.slots.length <= 16;

      for (let i = 0; i < snapshot.slots.length; i++) {
        const savedSlot = snapshot.slots[i];
        if (!savedSlot || !savedSlot.category || !BUILDING_TEMPLATES[savedSlot.category]) {
          continue;
        }
        const cat = normalizeOuterCategory(savedSlot.category);
        const lvl = Math.min(10, Math.max(1, Math.round(savedSlot.level || 1)));
        const preferredZone = this.getPreferredZone(cat);
        if (preferredZone === 'outer_south') {
          if (i < this.plots.length && this.plots[i].zone === 'outer_south' && (!isLegacy16 || cat === 'barracks')) {
            normalizedSlots[i] = { category: cat, level: lvl };
          } else {
            displacedOuter.push({ category: cat, level: lvl });
          }
        }
      }

      // Always keep slots 0..7 locked to the 8 Reference Inner Citadel structures
      for (let i = 0; i < 8; i++) {
        if (INITIAL_SLOT_SEEDS[i]) {
          normalizedSlots[i] = {
            category: INITIAL_SLOT_SEEDS[i]!.category,
            level: Math.max(1, Math.floor(this.keepLevel / 6)),
          };
        }
      }

      // Place outer-gate buildings onto the 20 outer plots cleanly
      for (const bldg of displacedOuter) {
        const range =
          bldg.category === 'barracks'
            ? [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27]
            : [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
        const targetIdx = range.find((idx) => normalizedSlots[idx] === null);
        if (targetIdx !== undefined) {
          normalizedSlots[targetIdx] = bldg;
        }
      }

      for (let i = 0; i < this.plots.length; i++) {
        const plot = this.plots[i];
        const entry = normalizedSlots[i];
        plot.building = entry ? createBuildingData(entry.category, entry.level, `${plot.slotIndex}`) : null;
        this.rebuildPlot3DMesh(plot);
      }
    }

    if (snapshot.selectedPlotId !== undefined) {
      const validPlot =
        snapshot.selectedPlotId === null ||
        snapshot.selectedPlotId === 'keep' ||
        this.plots.some((p) => p.plotId === snapshot.selectedPlotId);
      this.selectedPlotId = validPlot ? snapshot.selectedPlotId : null;
    }

    this.refreshAnimatedPartsCache();
    this.refreshHighlightsAndLabels();
    this.emitState();
  }

  private emitState() {
    this.onStateChange?.(this.getState());
  }

  private addMesh(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    castShadow = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow && mat !== this.lanternMat;
    m.receiveShadow = mat !== this.lanternMat;
    parent.add(m);
    return m;
  }

  /**
   * 1. Build the 3D Walled Himalayan Citadel Courtyard (Prominent 4-Sided Wall Border, Gatehouse, Corner Towers, and Surrounding Forest & Bushes except Main Gate)
   */
  private initWalledCourtyardEnvironment() {
    const center = new THREE.Vector3(1600, 10.0, 1600);

    // 1. Contoured Himalayan Highland Grass Valley surrounding the Citadel & 20 Outer Plots
    const grassValleyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: createTerrainDetailAlbedoTexture(),
      normalMap: createTerrainSurfaceNormalMap(),
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.89,
      metalness: 0.02,
      flatShading: false,
    });
    applyDualScaleGrassShader(grassValleyMat);

    const buildValleyAxis = (halfExtent: number, halfSteps: number): number[] => {
      const vals: number[] = [];
      for (let i = -halfSteps; i <= halfSteps; i++) {
        const s = i / halfSteps;
        const absS = Math.abs(s);
        const eased = Math.sign(s) * (absS * 0.14 + Math.pow(absS, 2.7) * 0.86);
        vals.push(eased * halfExtent);
      }
      return vals;
    };

    const valleyXs = buildValleyAxis(920, 32);
    const valleyZs = buildValleyAxis(920, 32);
    const vCols = valleyXs.length;
    const vRows = valleyZs.length;
    const vCount = vCols * vRows;

    const evalValleyHeight = (dx: number, dz: number): number => {
      const boxDx = Math.max(0, Math.abs(dx) - 84);
      const boxDz = dz < 0 ? Math.max(0, -dz - 84) : Math.max(0, dz - 162);
      const outBox = Math.hypot(boxDx, boxDz);
      const inSouthGateRoad = dz > 142 && Math.abs(dx) < 16;
      const roadFlatten = inSouthGateRoad ? 1 - THREE.MathUtils.smoothstep(Math.abs(dx), 7, 16) : 0;

      if (outBox <= 0.01) {
        return center.y - 0.04;
      }

      const hillT = THREE.MathUtils.smoothstep(outBox, 0, 260);
      const farT = THREE.MathUtils.smoothstep(outBox, 120, 760);
      const wave =
        Math.sin((1600 + dx) * 0.016 + (1600 + dz) * 0.013) * 4.8 +
        Math.cos((1600 + dx) * 0.031 - (1600 + dz) * 0.027) * 2.4 +
        Math.sin(outBox * 0.019) * 2.6;
      const lift = farT * 34.0 + hillT * (7.5 + wave);
      return center.y - 0.04 + lift * (1 - roadFlatten * 0.85);
    };

    const vPositions = new Float32Array(vCount * 3);
    const vNormals = new Float32Array(vCount * 3);
    const vUvs = new Float32Array(vCount * 2);
    const vColors = new Float32Array(vCount * 3);
    const vIndices: number[] = [];

    const forestLoamCol = new THREE.Color('#2d5a2b');
    const meadowGrassCol = new THREE.Color('#4f8f3d');
    const sunlitHillCol = new THREE.Color('#66a347');
    const highlandRidgeCol = new THREE.Color('#3b6e37');
    const tempValleyCol = new THREE.Color();
    const uvScale = 0.044;

    let vIdx = 0;
    for (let iz = 0; iz < vRows; iz++) {
      const dz = valleyZs[iz];
      const wz = 1600 + dz;
      for (let ix = 0; ix < vCols; ix++) {
        const dx = valleyXs[ix];
        const wx = 1600 + dx;
        const wy = evalValleyHeight(dx, dz);

        vPositions[vIdx * 3] = wx;
        vPositions[vIdx * 3 + 1] = wy;
        vPositions[vIdx * 3 + 2] = wz;

        const eps = 3.5;
        const hL = evalValleyHeight(dx - eps, dz);
        const hR = evalValleyHeight(dx + eps, dz);
        const hD = evalValleyHeight(dx, dz - eps);
        const hU = evalValleyHeight(dx, dz + eps);
        const nx = hL - hR;
        const ny = 2.0 * eps;
        const nz = hD - hU;
        const invLen = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
        vNormals[vIdx * 3] = nx * invLen;
        vNormals[vIdx * 3 + 1] = ny * invLen;
        vNormals[vIdx * 3 + 2] = nz * invLen;

        vUvs[vIdx * 2] = wx * uvScale;
        vUvs[vIdx * 2 + 1] = wz * uvScale;

        const boxDx = Math.max(0, Math.abs(dx) - 70);
        const boxDz = dz < 0 ? Math.max(0, -dz - 64) : Math.max(0, dz - 152);
        const wallDist = Math.hypot(boxDx, boxDz);
        const forestBand = wallDist < 34 ? 1 - THREE.MathUtils.smoothstep(wallDist, 6, 34) : 0;
        const macroWave = Math.sin(wx * 0.011 + wz * 0.009) * 0.5 + 0.5;
        const elevGain = Math.max(0, wy - center.y);

        tempValleyCol.copy(meadowGrassCol).lerp(sunlitHillCol, macroWave * 0.45);
        tempValleyCol.lerp(forestLoamCol, forestBand * 0.58);
        if (elevGain > 6) {
          tempValleyCol.lerp(highlandRidgeCol, THREE.MathUtils.clamp((elevGain - 6) / 28, 0, 0.55));
        }

        vColors[vIdx * 3] = tempValleyCol.r;
        vColors[vIdx * 3 + 1] = tempValleyCol.g;
        vColors[vIdx * 3 + 2] = tempValleyCol.b;
        vIdx++;
      }
    }

    for (let iz = 0; iz < vRows - 1; iz++) {
      for (let ix = 0; ix < vCols - 1; ix++) {
        const a = iz * vCols + ix;
        const b = iz * vCols + (ix + 1);
        const c = (iz + 1) * vCols + ix;
        const d = (iz + 1) * vCols + (ix + 1);
        vIndices.push(a, c, b);
        vIndices.push(b, c, d);
      }
    }

    const valleyGeo = new THREE.BufferGeometry();
    valleyGeo.setIndex(vIndices);
    valleyGeo.setAttribute('position', new THREE.BufferAttribute(vPositions, 3));
    valleyGeo.setAttribute('normal', new THREE.BufferAttribute(vNormals, 3));
    valleyGeo.setAttribute('uv', new THREE.BufferAttribute(vUvs, 2));
    valleyGeo.setAttribute('color', new THREE.BufferAttribute(vColors, 3));

    const valleyMesh = new THREE.Mesh(valleyGeo, grassValleyMat);
    valleyMesh.receiveShadow = true;
    valleyMesh.name = 'InsideKingdomGrassValley';
    this.rootGroup.add(valleyMesh);

    // 2. SURROUNDING BLUE WATER MOAT & STONE EMBANKMENT (Encircling the Fortified Walls)
    const moatBed = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(134, 0.14, 122),
      this.darkStoneMat,
      1600,
      center.y - 0.16,
      1600,
      false
    );
    moatBed.receiveShadow = true;

    const moatWater = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(132, 0.18, 120),
      this.moatWaterMat,
      1600,
      center.y - 0.04,
      1600,
      false
    );
    moatWater.renderOrder = 1;

    // Outer Moat Stone Curbing (4 clean segments leaving South Bridge opening at X=1593..1607)
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(136, 0.55, 1.8), this.creamStoneMat, 1600, center.y + 0.16, 1539, false);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.8, 0.55, 124), this.creamStoneMat, 1533, center.y + 0.16, 1600, false);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.8, 0.55, 124), this.creamStoneMat, 1667, center.y + 0.16, 1600, false);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(60, 0.55, 1.8), this.creamStoneMat, 1563, center.y + 0.16, 1661, false);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(60, 0.55, 1.8), this.creamStoneMat, 1637, center.y + 0.16, 1661, false);

    // Inner Grassy Berm & Sandstone Quay just outside the brick walls
    const innerMoatBank = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(113, 0.42, 101),
      this.creamStoneMat,
      1600,
      center.y - 0.08,
      1600,
      false
    );
    innerMoatBank.receiveShadow = true;

    // 3. INNER CITADEL COURTYARD SLAB (Cream Sandstone Paving + Lush Courtyard Lawn Borders)
    const courtyardSlab = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(104, 0.36, 92),
      this.creamStoneMat,
      1600,
      center.y - 0.08,
      1600,
      false
    );
    courtyardSlab.receiveShadow = true;

    // Lush lawn strips hugging inside corners of the Lower & Upper Courtyard (matching Reference Image 2)
    const addLawnStrip = (w: number, d: number, x: number, y: number, z: number) => {
      const lawn = this.addMesh(this.rootGroup, new THREE.BoxGeometry(w, 0.08, d), this.foliageGreenMat, x, y, z, false);
      lawn.receiveShadow = true;
    };
    addLawnStrip(22, 14, 1563, center.y + 0.12, 1601);
    addLawnStrip(22, 14, 1639, center.y + 0.12, 1624);
    addLawnStrip(18, 12, 1560, center.y + 1.03, 1561);
    addLawnStrip(18, 12, 1640, center.y + 1.03, 1561);

    // Subtle sandstone pavers along Central Processional Axis & Crossway
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(12.5, 0.24, 56), this.stoneMat, 1600, center.y + 0.04, 1618, false);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(88, 0.22, 7.5), this.stoneMat, 1600, center.y + 0.03, 1602, false);

    // 4. RAISED ROYAL UPPER TERRACE (Y = 11.0, Z = 1555..1586) & STEPPED INTERIOR WATER CANAL (Z = 1589)
    const upperTerrace = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(99, 1.0, 31.5),
      this.creamStoneMat,
      1600,
      center.y + 0.5,
      1570.5,
      true
    );
    upperTerrace.receiveShadow = true;
    // Upper Terrace front retaining wall trim
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(99.2, 0.22, 0.8), this.stoneMat, 1600, center.y + 0.98, 1586.3, false);

    // Interior Water Canal dividing Upper Royal Terrace from Lower Courtyard (Z = 1589.2)
    for (const [cx, cw] of [
      [1571, 39],
      [1629, 39],
    ]) {
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(cw, 0.18, 4.4), this.darkStoneMat, cx, center.y + 0.04, 1589.2, false);
      const canalWater = this.addMesh(this.rootGroup, new THREE.BoxGeometry(cw - 0.8, 0.18, 3.6), this.moatWaterMat, cx, center.y + 0.16, 1589.2, false);
      canalWater.renderOrder = 2;
      // Stone canal border walls & decorative lantern piers
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(cw, 0.55, 0.5), this.creamStoneMat, cx, center.y + 0.35, 1591.4, true);
    }

    // Twin Arched Stone Footbridges across the Interior Canal (X = 1575 & X = 1625)
    for (const bx of [1575, 1625]) {
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(5.6, 0.65, 6.2), this.creamStoneMat, bx, center.y + 0.72, 1589.2, true);
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(0.45, 0.85, 6.4), this.stoneMat, bx - 2.6, center.y + 1.2, 1589.2, true);
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(0.45, 0.85, 6.4), this.stoneMat, bx + 2.6, center.y + 1.2, 1589.2, true);
      // South sloped stone ramp linking footbridge deck (11.045) smoothly down to Lower Courtyard (10.14)
      const canalRamp = this.addMesh(
        this.rootGroup,
        new THREE.BoxGeometry(5.4, 0.42, 3.9),
        this.creamStoneMat,
        bx,
        center.y + 0.376,
        1594.15,
        true
      );
      canalRamp.rotation.x = Math.atan2(0.905, 3.7);
      // Small brick bridge-gate piers matching Reference Image 2
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.1, 2.2, 1.1), this.brickMat, bx - 2.6, center.y + 1.8, 1591.8, true);
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.1, 2.2, 1.1), this.brickMat, bx + 2.6, center.y + 1.8, 1591.8, true);
    }

    // Central Grand Stone Staircase ascending from Lower Courtyard (Y=10) to Upper Terrace (Y=11)
    for (let s = 0; s < 5; s++) {
      this.addMesh(
        this.rootGroup,
        new THREE.BoxGeometry(14.0, 0.22, 1.2),
        this.creamStoneMat,
        1600,
        center.y + 0.1 + s * 0.2,
        1591.2 - s * 1.1,
        true
      );
    }
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(0.9, 1.5, 6.5), this.creamStoneMat, 1592.7, center.y + 0.85, 1588.8, true);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(0.9, 1.5, 6.5), this.creamStoneMat, 1607.3, center.y + 0.85, 1588.8, true);

    // 5. ARCHED STONE MOAT BRIDGE & 20-PLOT OUTER APPROACH DISTRICT (Z = 1648..1756)
    // Arched Stone Moat Bridge spanning across the southern water moat (Z = 1648..1664)
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(12.2, 0.8, 17.5), this.creamStoneMat, 1600, center.y + 0.18, 1656, true);
    // North & South sloped stone approach aprons matching bridge ramp curve (courtyard 10.16 <-> 10.58 <-> road 10.10)
    const moatNorthRamp = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(11.6, 0.42, 3.6),
      this.creamStoneMat,
      1600,
      center.y + 0.158,
      1645.525,
      true
    );
    moatNorthRamp.rotation.x = -Math.atan2(0.42, 3.45);
    const moatSouthRamp = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(11.6, 0.42, 3.6),
      this.creamStoneMat,
      1600,
      center.y + 0.128,
      1666.475,
      true
    );
    moatSouthRamp.rotation.x = Math.atan2(0.48, 3.45);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(0.85, 1.15, 17.8), this.stoneMat, 1593.9, center.y + 0.72, 1656, true);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(0.85, 1.15, 17.8), this.stoneMat, 1606.1, center.y + 0.72, 1656, true);
    for (const pz of [1649, 1656, 1663]) {
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.15, 1.65, 1.15), this.creamStoneMat, 1593.9, center.y + 1.0, pz, true);
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.15, 1.65, 1.15), this.creamStoneMat, 1606.1, center.y + 1.0, pz, true);
    }

    // Main Dirt & Stone Outer Approach Road south of the Moat Bridge (Z = 1664..1762)
    const outerRoad = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(13.5, 0.16, 98),
      this.dirtRoadMat,
      1600,
      center.y - 0.01,
      1713,
      false
    );
    outerRoad.receiveShadow = true;
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(6.8, 0.18, 96), this.creamStoneMat, 1600, center.y + 0.01, 1713, false);

    // West & East Organized Outer District Aprons (hosting the 20 buildable areas: Z = 1668..1748)
    const westOuterApron = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(38.5, 0.18, 82),
      this.dirtRoadMat,
      1569,
      center.y - 0.02,
      1708,
      false
    );
    westOuterApron.receiveShadow = true;
    const eastOuterApron = this.addMesh(
      this.rootGroup,
      new THREE.BoxGeometry(38.5, 0.18, 82),
      this.dirtRoadMat,
      1631,
      center.y - 0.02,
      1708,
      false
    );
    eastOuterApron.receiveShadow = true;

    // Cross-lanes connecting every row of the 20 outer building areas to the main road
    for (const rowZ of [1676, 1692, 1708, 1724, 1740]) {
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(86, 0.15, 3.6), this.stoneMat, 1600, center.y + 0.0, rowZ, false);
    }

    // 6. HIMALAYAN ASHLAR STONE CRENELLATED PERIMETER WALLS (Matching Reference Citadel)
    const wallHeight = 7.4;
    const wallThick = 4.0;

    // North Stone Rampart (Z = 1554, X = 1548..1652)
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(104, wallHeight, wallThick), this.citadelStoneMat, 1600, center.y + wallHeight / 2, 1554);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(104.6, 0.42, wallThick + 0.5), this.darkStoneMat, 1600, center.y + wallHeight + 0.15, 1554);

    // West Stone Rampart (X = 1548, Z = 1554..1646)
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(wallThick, wallHeight, 92), this.citadelStoneMat, 1548, center.y + wallHeight / 2, 1600);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(wallThick + 0.5, 0.42, 92.6), this.darkStoneMat, 1548, center.y + wallHeight + 0.15, 1600);

    // East Stone Rampart (X = 1652, Z = 1554..1646)
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(wallThick, wallHeight, 92), this.citadelStoneMat, 1652, center.y + wallHeight / 2, 1600);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(wallThick + 0.5, 0.42, 92.6), this.darkStoneMat, 1652, center.y + wallHeight + 0.15, 1600);

    // South Stone Rampart Flanks (Z = 1646, leaving 18m Main Gatehouse opening X = 1591..1609)
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(43, wallHeight, wallThick), this.citadelStoneMat, 1569.5, center.y + wallHeight / 2, 1646);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(43.4, 0.42, wallThick + 0.5), this.darkStoneMat, 1569.5, center.y + wallHeight + 0.15, 1646);

    this.addMesh(this.rootGroup, new THREE.BoxGeometry(43, wallHeight, wallThick), this.citadelStoneMat, 1630.5, center.y + wallHeight / 2, 1646);
    this.addMesh(this.rootGroup, new THREE.BoxGeometry(43.4, 0.42, wallThick + 0.5), this.darkStoneMat, 1630.5, center.y + wallHeight + 0.15, 1646);

    // Hanging Vertical Crimson Nepalese Wall Banners on South/West/East Ramparts
    for (const bx of [1569.5, 1630.5]) {
      this.addMesh(this.rootGroup, new THREE.PlaneGeometry(3.2, 5.4), this.nepaleseWallBannerMat, bx, center.y + 4.1, 1648.1, false);
    }
    const westBanner = this.addMesh(this.rootGroup, new THREE.PlaneGeometry(3.2, 5.4), this.nepaleseWallBannerMat, 1545.9, center.y + 4.1, 1622, false);
    westBanner.rotation.y = -Math.PI / 2;
    const eastBanner = this.addMesh(this.rootGroup, new THREE.PlaneGeometry(3.2, 5.4), this.nepaleseWallBannerMat, 1654.1, center.y + 4.1, 1622, false);
    eastBanner.rotation.y = Math.PI / 2;

    // Ashlar Stone Battlements
    for (let x = 1554; x <= 1646; x += 5.5) {
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(2.8, 1.35, 1.0), this.citadelStoneMat, x, center.y + wallHeight + 0.82, 1552.4);
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(2.9, 0.25, 1.15), this.darkStoneMat, x, center.y + wallHeight + 1.55, 1552.4);
      if (x < 1588 || x > 1612) {
        this.addMesh(this.rootGroup, new THREE.BoxGeometry(2.8, 1.35, 1.0), this.citadelStoneMat, x, center.y + wallHeight + 0.82, 1647.6);
        this.addMesh(this.rootGroup, new THREE.BoxGeometry(2.9, 0.25, 1.15), this.darkStoneMat, x, center.y + wallHeight + 1.55, 1647.6);
      }
    }
    for (let z = 1560; z <= 1640; z += 5.5) {
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.0, 1.35, 2.8), this.citadelStoneMat, 1546.4, center.y + wallHeight + 0.82, z);
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.15, 0.25, 2.9), this.darkStoneMat, 1546.4, center.y + wallHeight + 1.55, z);
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.0, 1.35, 2.8), this.citadelStoneMat, 1653.6, center.y + wallHeight + 0.82, z);
      this.addMesh(this.rootGroup, new THREE.BoxGeometry(1.15, 0.25, 2.9), this.darkStoneMat, 1653.6, center.y + wallHeight + 1.55, z);
    }

    // Perimeter Square Ashlar-Stone & Pagoda-Roof Bastion Towers
    const bastionCoords: Array<[number, number]> = [
      [1548, 1554],
      [1652, 1554],
      [1548, 1646],
      [1548, 1600],
      [1652, 1600],
    ];
    for (let bi = 0; bi < bastionCoords.length; bi++) {
      const [cx, cz] = bastionCoords[bi];
      const cGroup = new THREE.Group();
      cGroup.position.set(cx, center.y, cz);
      const towerShadow = createFlatContactShadow({
        width: 13.5,
        depth: 13.5,
        y: 0.09,
        material: this.radialShadowMat,
        shiftAmount: 1.3,
        renderOrder: 2,
      });
      cGroup.add(towerShadow.mesh);
      this.contactShadowEntries.push(towerShadow.entry);

      this.addMesh(cGroup, new THREE.BoxGeometry(8.6, 1.1, 8.6), this.darkStoneMat, 0, 0.55, 0);
      this.addMesh(cGroup, new THREE.BoxGeometry(7.2, 10.0, 7.2), this.citadelStoneMat, 0, 5.5, 0);
      this.addMesh(cGroup, new THREE.PlaneGeometry(2.8, 5.0), this.nepaleseWallBannerMat, 0, 5.8, 3.65, false);
      this.addMesh(cGroup, new THREE.BoxGeometry(7.8, 0.5, 7.8), this.darkStoneMat, 0, 10.6, 0);
      this.addMesh(cGroup, new THREE.BoxGeometry(5.6, 2.6, 5.6), this.newariPlasterMat, 0, 12.1, 0);
      this.addMesh(cGroup, new THREE.BoxGeometry(5.9, 0.45, 5.9), this.crimsonDrapeMat, 0, 13.25, 0);
      this.addMesh(cGroup, new THREE.BoxGeometry(7.4, 0.35, 7.4), this.citadelGoldMat, 0, 13.5, 0, false);
      const bRoof = this.addMesh(cGroup, new THREE.ConeGeometry(5.8, 2.9, 4), this.citadelRoofMat, 0, 14.95, 0);
      bRoof.rotation.y = Math.PI / 4;
      this.addMesh(cGroup, new THREE.CylinderGeometry(0.16, 0.42, 1.8, 8), this.citadelGoldMat, 0, 16.9, 0);
      const bFlag = this.addMesh(cGroup, new THREE.PlaneGeometry(2.4, 3.0), this.nepaleseFlagMat, 1.2, 18.0, 0, false);
      bFlag.userData = { isDragonBanner: true, phase: bi * 1.1 };
      this.rootGroup.add(cGroup);
    }

    // 7. SOUTHERN WALL GATEHOUSE PORTAL & ANIMATED WROUGHT-IRON PORTCULLIS (Z = 1646)
    const gateGroup = new THREE.Group();
    gateGroup.position.set(1600, center.y, 1646);
    this.addMesh(gateGroup, new THREE.BoxGeometry(5.2, 11.4, 5.8), this.citadelStoneMat, -9.2, 5.7, 0);
    this.addMesh(gateGroup, new THREE.BoxGeometry(5.2, 11.4, 5.8), this.citadelStoneMat, 9.2, 5.7, 0);
    this.addMesh(gateGroup, new THREE.PlaneGeometry(2.6, 4.8), this.nepaleseWallBannerMat, -9.2, 6.2, 2.95, false);
    this.addMesh(gateGroup, new THREE.PlaneGeometry(2.6, 4.8), this.nepaleseWallBannerMat, 9.2, 6.2, 2.95, false);
    this.addMesh(gateGroup, new THREE.BoxGeometry(5.8, 0.5, 6.4), this.darkStoneMat, -9.2, 11.6, 0);
    this.addMesh(gateGroup, new THREE.BoxGeometry(5.8, 0.5, 6.4), this.darkStoneMat, 9.2, 11.6, 0);

    // Twin Gatehouse Pagoda Turrets flanking the Archway
    for (const gx of [-9.2, 9.2]) {
      this.addMesh(gateGroup, new THREE.BoxGeometry(4.2, 2.4, 4.2), this.newariPlasterMat, gx, 13.0, 0);
      this.addMesh(gateGroup, new THREE.BoxGeometry(4.45, 0.42, 4.45), this.crimsonDrapeMat, gx, 14.05, 0);
      this.addMesh(gateGroup, new THREE.BoxGeometry(5.3, 0.3, 5.3), this.citadelGoldMat, gx, 14.25, 0, false);
      const tRoof = this.addMesh(gateGroup, new THREE.ConeGeometry(4.2, 2.2, 4), this.citadelRoofMat, gx, 15.35, 0);
      tRoof.rotation.y = Math.PI / 4;
      this.addMesh(gateGroup, new THREE.CylinderGeometry(0.12, 0.3, 1.3, 8), this.citadelGoldMat, gx, 16.85, 0);
    }
    // Overhead Stone & Crimson-Draped Gate Lintels connecting the Gate Towers
    this.addMesh(gateGroup, new THREE.BoxGeometry(14.5, 2.8, 5.0), this.citadelStoneMat, 0, 10.2, 0);
    this.addMesh(gateGroup, new THREE.BoxGeometry(14.8, 0.9, 5.25), this.crimsonDrapeMat, 0, 8.95, 0);
    this.addMesh(gateGroup, new THREE.BoxGeometry(15.2, 0.45, 5.5), this.citadelGoldMat, 0, 11.8, 0);

    // Animated Wrought-Iron & Brass-Studded Portcullis Gate
    const portcullis = new THREE.Group();
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.82,
    });
    const spikeGeo = new THREE.ConeGeometry(0.22, 0.7, 6);
    spikeGeo.rotateX(Math.PI);
    const barGeo = new THREE.CylinderGeometry(0.16, 0.16, 8.4, 8);
    for (let bx = -5.6; bx <= 5.61; bx += 1.4) {
      this.addMesh(portcullis, barGeo, ironMat, bx, 4.6, 0, true);
      this.addMesh(portcullis, spikeGeo, this.goldMat, bx, 0.25, 0, false);
    }
    const crossBeamGeo = new THREE.BoxGeometry(12.8, 0.38, 0.38);
    for (const cy of [1.6, 4.4, 7.2]) {
      this.addMesh(portcullis, crossBeamGeo, ironMat, 0, cy, 0, true);
    }
    gateGroup.add(portcullis);
    this.gatePortcullisGroup = portcullis;
    this.rootGroup.add(gateGroup);

    // Build Lush 3D Forest & Bushes outside the Water Moat & inside Courtyard Lawn Edges
    this.initSurroundingForestAndBushes(center.y);
  }

  /**
   * 1B. Procedural 3D Forest Trees & Lush Bushes around the Moat & Courtyard Lawns
   */
  private initSurroundingForestAndBushes(baseY: number) {
    const forestGroup = new THREE.Group();

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.9, metalness: 0.05 });
    const pineDarkMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.78, metalness: 0.05 });
    const pineMidMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.75, metalness: 0.06 });
    const pineBrightMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72, metalness: 0.06 });
    const bushDarkMat = new THREE.MeshStandardMaterial({ color: 0x2d7a36, roughness: 0.8, metalness: 0.04 });
    const bushLightMat = new THREE.MeshStandardMaterial({ color: 0x4ca647, roughness: 0.76, metalness: 0.05 });
    const mapleCrimsonMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72, metalness: 0.04 });
    const mapleOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.72, metalness: 0.04 });

    const trunkGeo = new THREE.CylinderGeometry(0.42, 0.72, 3.2, 7);
    const coneBotGeo = new THREE.ConeGeometry(3.2, 4.4, 7);
    const coneMidGeo = new THREE.ConeGeometry(2.5, 3.8, 7);
    const coneTopGeo = new THREE.ConeGeometry(1.7, 3.2, 7);

    const mapleTrunkGeo = new THREE.CylinderGeometry(0.32, 0.56, 3.4, 7);
    const mapleMainGeo = new THREE.DodecahedronGeometry(2.35, 1);
    const mapleSideGeo = new THREE.DodecahedronGeometry(1.65, 1);
    const mapleTopGeo = new THREE.DodecahedronGeometry(1.45, 1);

    const bushCenterGeo = new THREE.DodecahedronGeometry(1.3, 1);
    const bushSideGeo = new THREE.DodecahedronGeometry(0.92, 1);
    const pineShadowGeo = new THREE.PlaneGeometry(6.8, 6.8);

    const spawnPineTree = (x: number, z: number, scale: number, seed: number, yBase = baseY) => {
      const tree = new THREE.Group();
      tree.position.set(x, yBase, z);
      tree.scale.setScalar(scale);
      tree.rotation.y = (seed * 1.7) % (Math.PI * 2);

      const leafMat = seed % 3 === 0 ? pineDarkMat : seed % 3 === 1 ? pineMidMat : pineBrightMat;
      const pShadow = new THREE.Mesh(pineShadowGeo, this.radialShadowMat);
      pShadow.rotation.x = -Math.PI / 2;
      pShadow.position.y = 0.04;
      pShadow.renderOrder = 2;
      tree.add(pShadow);

      this.addMesh(tree, trunkGeo, trunkMat, 0, 1.6, 0, true);
      this.addMesh(tree, coneBotGeo, leafMat, 0, 3.9, 0, true);
      this.addMesh(tree, coneMidGeo, leafMat, 0, 6.2, 0, true);
      this.addMesh(tree, coneTopGeo, leafMat, 0, 8.2, 0, true);
      forestGroup.add(tree);
    };

    const maplePalette = [mapleCrimsonMat, mapleOrangeMat];
    const spawnMapleTree = (x: number, z: number, scale: number, seed: number, yBase = baseY) => {
      const tree = new THREE.Group();
      tree.position.set(x, yBase, z);
      tree.scale.setScalar(scale);
      tree.rotation.y = (seed * 2.17) % (Math.PI * 2);

      const pShadow = new THREE.Mesh(pineShadowGeo, this.radialShadowMat);
      pShadow.rotation.x = -Math.PI / 2;
      pShadow.position.y = 0.04;
      pShadow.renderOrder = 2;
      tree.add(pShadow);

      this.addMesh(tree, mapleTrunkGeo, trunkMat, 0, 1.7, 0, true);
      const canopy = new THREE.Group();
      canopy.position.set(0, 3.1, 0);
      canopy.userData = { isMapleCanopy: true, phase: seed * 0.73, baseRotZ: 0 };

      const mainMat = maplePalette[seed % maplePalette.length];
      const mainCrown = this.addMesh(canopy, mapleMainGeo, mainMat, 0, 1.4, 0, true);
      mainCrown.scale.set(1.12, 0.88, 1.05);
      this.addMesh(canopy, mapleSideGeo, maplePalette[(seed + 1) % 2], -1.25, 0.95, 0.65, true);
      this.addMesh(canopy, mapleSideGeo, mainMat, 1.2, 1.05, -0.55, true);
      this.addMesh(canopy, mapleTopGeo, mainMat, 0.15, 2.7, 0.1, true);
      tree.add(canopy);
      forestGroup.add(tree);
    };

    const spawnBushCluster = (x: number, z: number, scale: number, seed: number, yBase = baseY) => {
      const bush = new THREE.Group();
      bush.position.set(x, yBase, z);
      bush.scale.set(scale * 1.12, scale * 0.82, scale * 1.12);
      bush.rotation.y = (seed * 2.3) % (Math.PI * 2);

      const bMat = seed % 2 === 0 ? bushDarkMat : bushLightMat;
      this.addMesh(bush, bushCenterGeo, bMat, 0, 0.9, 0, true);
      this.addMesh(bush, bushSideGeo, bushDarkMat, -0.95, 0.65, 0.35, true);
      this.addMesh(bush, bushSideGeo, bushLightMat, 0.9, 0.65, -0.3, true);
      forestGroup.add(bush);
    };

    let seed = 1;
    // Curated Courtyard Shrubs matching Reference Image 2 (Upper Terrace corners & Lower Courtyard greens)
    const courtyardBushes: Array<[number, number, number, number]> = [
      [1556, 1561, 0.82, baseY + 1.0],
      [1564, 1559, 0.7, baseY + 1.0],
      [1644, 1561, 0.82, baseY + 1.0],
      [1636, 1559, 0.7, baseY + 1.0],
      [1556, 1599, 0.8, baseY],
      [1561, 1612, 0.72, baseY],
      [1645, 1618, 0.84, baseY],
      [1641, 1631, 0.76, baseY],
      [1556, 1639, 0.74, baseY],
      [1586, 1639, 0.68, baseY],
      [1626, 1639, 0.72, baseY],
    ];
    for (const [bx, bz, bs, by] of courtyardBushes) {
      spawnBushCluster(bx, bz, bs, seed++, by);
    }

    // Outer Moat Embankment Shrubs & Rocks (outside water moat: X<1532, X>1668, Z<1538)
    for (let x = 1528; x <= 1672; x += 6.5) {
      spawnBushCluster(x, 1534, 0.92, seed++);
    }
    for (let z = 1542; z <= 1656; z += 7.0) {
      spawnBushCluster(1527, z, 0.92, seed++);
      spawnBushCluster(1673, z, 0.92, seed++);
    }

    // Surrounding Highland Forest Belt cleanly framing the Moated Citadel & 20 Outer Plots
    for (let z = 1516; z <= 1529; z += 7.5) {
      for (let x = 1514; x <= 1686; x += 8.0) {
        const tx = x + (((seed * 31) % 4) - 2.0);
        const tz = z + (((seed * 19) % 4) - 2.0);
        if (seed % 5 === 0) {
          spawnMapleTree(tx, tz, 0.92, seed++);
        } else {
          spawnPineTree(tx, tz, 0.96, seed++);
        }
      }
    }
    for (let z = 1536; z <= 1748; z += 8.2) {
      for (const tx of [1515, 1522, 1678, 1685]) {
        const jz = z + (((seed * 23) % 4) - 2.0);
        if (seed % 4 === 0) {
          spawnMapleTree(tx, jz, 0.9, seed++);
        } else {
          spawnPineTree(tx, jz, 0.95, seed++);
        }
      }
    }
    for (let x = 1524; x <= 1676; x += 8.5) {
      if (x > 1584 && x < 1616) continue;
      if (seed % 4 === 1) {
        spawnMapleTree(x, 1756, 0.92, seed++);
      } else {
        spawnPineTree(x, 1756, 0.96, seed++);
      }
    }

    this.rootGroup.add(forestGroup);
  }

  /**
   * 2. Build 1) Royal Castle (Durbar) on the Upper Terrace at (1600, 11.0, 1569)
   * Strictly upright & straight terracotta-brick Newari palace matching Reference Images 1 & 2.
   */
  private initCentralImperialKeep() {
    this.keepGroup.position.set(1600, 11.0, 1569);
    this.keepGroup.userData = { insidePlotId: 'keep' };

    const keepShadow = createFlatContactShadow({
      width: 28,
      depth: 24,
      y: 0.1,
      material: this.octagonalShadowMat,
      shiftAmount: 1.7,
      renderOrder: 2,
    });
    this.keepGroup.add(keepShadow.mesh);
    this.contactShadowEntries.push(keepShadow.entry);
    this.keepGroup.add(this.keepBodyGroup);

    // Stepped Ashlar-Stone Terrace Plinth & Twin Red-Gold Stair Runners
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(22.5, 0.9, 17.5), this.citadelStoneMat, 0, 0.45, 0);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(19.2, 0.7, 14.5), this.citadelStoneMat, 0, 1.25, 0);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(1.75, 0.14, 3.6), this.carpetMat, -3.5, 0.85, 8.2);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(1.75, 0.14, 3.6), this.carpetMat, 3.5, 0.85, 8.2);

    // Central Himalayan Newari Pagoda Sanctuary Core (Tier 1..3)
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(15.6, 3.8, 12.2), this.newariPlasterMat, 0, 3.5, 0);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(4.2, 3.4, 0.4), this.carvedGateDoorMat, 0, 3.3, 6.15);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(4.8, 0.55, 0.65), this.citadelGoldMat, 0, 5.15, 6.2);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(16.0, 0.55, 12.6), this.crimsonDrapeMat, 0, 5.42, 0);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(16.8, 0.38, 13.4), this.citadelGoldMat, 0, 5.75, 0, false);
    const roof1 = this.addMesh(this.keepBodyGroup, new THREE.ConeGeometry(12.2, 2.7, 4), this.citadelRoofMat, 0, 7.1, 0);
    roof1.rotation.y = Math.PI / 4;

    // Tier 2 Central Pagoda Pavilion
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(10.6, 3.3, 8.6), this.newariPlasterMat, 0, 9.4, 0);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(11.0, 0.45, 9.0), this.crimsonDrapeMat, 0, 10.9, 0);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(11.8, 0.34, 9.8), this.citadelGoldMat, 0, 11.15, 0, false);
    const roof2 = this.addMesh(this.keepBodyGroup, new THREE.ConeGeometry(8.6, 2.4, 4), this.citadelRoofMat, 0, 12.25, 0);
    roof2.rotation.y = Math.PI / 4;

    // Tier 3 Golden Spire Pavilion
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(6.4, 2.6, 5.4), this.newariPlasterMat, 0, 14.3, 0);
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(7.8, 0.3, 6.8), this.citadelGoldMat, 0, 15.6, 0, false);
    const roof3 = this.addMesh(this.keepBodyGroup, new THREE.ConeGeometry(5.8, 2.2, 4), this.citadelRoofMat, 0, 16.65, 0);
    roof3.rotation.y = Math.PI / 4;

    // Golden Kalasha / Gajur Finial Pinnacle + Fluttering Nepalese Double-Pennant Flag
    this.addMesh(this.keepBodyGroup, new THREE.CylinderGeometry(0.18, 0.65, 2.4, 12), this.citadelGoldMat, 0, 18.8, 0);
    this.addMesh(this.keepBodyGroup, new THREE.SphereGeometry(0.55, 10, 10), this.citadelGoldMat, 0, 20.1, 0);
    const summitFlag = this.addMesh(this.keepBodyGroup, new THREE.PlaneGeometry(3.1, 3.8), this.nepaleseFlagMat, 1.55, 19.8, 0, false);
    summitFlag.userData = { isDragonBanner: true, phase: 0.4 };

    // 4 Symmetric Stone & Pagoda-Roof Corner Turret Pavilions
    for (const [cx, cz] of [
      [-6.8, -4.6],
      [6.8, -4.6],
      [-6.8, 4.6],
      [6.8, 4.6],
    ]) {
      this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(4.2, 5.8, 4.2), this.citadelStoneMat, cx, 4.5, cz);
      this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(4.4, 0.45, 4.4), this.crimsonDrapeMat, cx, 7.35, cz);
      this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(5.0, 0.28, 5.0), this.citadelGoldMat, cx, 7.65, cz, false);
      const cRoof = this.addMesh(this.keepBodyGroup, new THREE.ConeGeometry(3.8, 2.2, 4), this.citadelRoofMat, cx, 8.85, cz);
      cRoof.rotation.y = Math.PI / 4;
      this.addMesh(this.keepBodyGroup, new THREE.CylinderGeometry(0.1, 0.3, 1.3, 8), this.citadelGoldMat, cx, 10.35, cz);
    }

    // Hearth Chimney Vent for gentle warm wisps
    this.addMesh(this.keepBodyGroup, new THREE.BoxGeometry(0.9, 1.8, 0.9), this.citadelStoneMat, 4.2, 6.2, -3.8);
    const keepVent = new THREE.Object3D();
    keepVent.position.set(4.2, 7.3, -3.8);
    keepVent.userData = { isSmokeVent: true };
    this.keepBodyGroup.add(keepVent);

    // Invisible Hit Collider for clicking the Royal Castle
    const hitCollider = new THREE.Mesh(
      new THREE.BoxGeometry(22, 22, 18),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitCollider.position.y = 11;
    hitCollider.userData = { insidePlotId: 'keep' };
    this.keepGroup.add(hitCollider);
    this.pickableObjects.push(hitCollider);

    // Keep Reference Label (hidden by default; shown only when Keep is selected)
    const keepSprite = this.createReferenceLabelSprite('Castle', `Lv.${this.keepLevel}`);
    keepSprite.position.set(0, 22.8, 0);
    keepSprite.scale.set(11.6, 3.1, 1);
    keepSprite.visible = this.selectedPlotId === 'keep';
    this.keepGroup.add(keepSprite);
    this.plotLabelSpritesMap.set('keep', keepSprite);

    this.rootGroup.add(this.keepGroup);
  }

  /**
   * 3. Initialize the 28 Interactive 3D Building Plots (8 Locked Inner + 20 Buildable Outer Gate Plots)
   */
  private initMergePlots() {
    COURTYARD_PLOT_COORDS.forEach((coords, index) => {
      const plotId = `plot-${index}`;
      const seed = INITIAL_SLOT_SEEDS[index];
      const zone: PlotZone = PLOT_ZONES[index] || (index < 8 ? 'inner' : 'outer_south');
      const plotData: KingdomMergePlot = {
        plotId,
        slotIndex: index,
        zone,
        locked: zone === 'inner',
        position: coords,
        building: seed ? createBuildingData(seed.category, seed.level, `${index}`) : null,
      };
      this.plots.push(plotData);

      const plotGroup = new THREE.Group();
      plotGroup.position.set(coords[0], coords[1], coords[2]);
      plotGroup.userData = { insidePlotId: plotId };

      const skipPlinth = index === 6 || index === 7; // Watch Tower bastion & Wall Gatehouse sit flush on wall/road

      if (!skipPlinth) {
        const plotShadow = createFlatContactShadow({
          width: 11.2,
          depth: 11.2,
          y: 0.1,
          material: this.radialShadowMat,
          shiftAmount: 0.85,
          renderOrder: 2,
        });
        plotGroup.add(plotShadow.mesh);
        this.contactShadowEntries.push(plotShadow.entry);
        this.plotShadowEntriesMap.set(plotId, plotShadow.entry);

        if (zone === 'inner') {
          this.addMesh(plotGroup, new THREE.BoxGeometry(9.2, 0.45, 9.2), this.creamStoneMat, 0, 0.225, 0, true);
          this.addMesh(plotGroup, new THREE.BoxGeometry(9.5, 0.14, 9.5), this.stoneMat, 0, 0.07, 0, false);
        } else {
          this.addMesh(plotGroup, new THREE.BoxGeometry(8.6, 0.34, 8.6), this.creamStoneMat, 0, 0.17, 0, true);
          this.addMesh(plotGroup, new THREE.BoxGeometry(9.0, 0.14, 9.0), this.woodMat, 0, 0.07, 0, false);
        }
      }

      // Interactive Selection / Merge-Candidate Indicator Ring
      const ringGeo = new THREE.RingGeometry(4.6, 5.35, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const highlightRing = new THREE.Mesh(ringGeo, ringMat);
      highlightRing.rotation.x = -Math.PI / 2;
      highlightRing.position.y = 0.14;
      highlightRing.renderOrder = 4;
      highlightRing.visible = false;
      plotGroup.add(highlightRing);
      this.plotHighlightRingsMap.set(plotId, highlightRing);

      // Raycast Pickable Collider for this 3D Plot
      const collider = new THREE.Mesh(
        index === 7 ? new THREE.BoxGeometry(15, 16, 8) : new THREE.CylinderGeometry(4.8, 4.8, 14, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      collider.position.y = 7.0;
      collider.userData = { insidePlotId: plotId };
      plotGroup.add(collider);
      this.pickableObjects.push(collider);

      this.plotGroupsMap.set(plotId, plotGroup);
      this.rootGroup.add(plotGroup);

      this.rebuildPlot3DMesh(plotData);
    });
  }

  /**
   * 4. Procedural 3D Building Generator:
   * - 8 Reference Terracotta-Brick Inner Citadel Buildings (Strictly Upright & Straight)
   * - 5 Outer-Gate Constructible Types: Food Farm, Gold Mine, Lumber Mill, Stone Quarry, Barracks
   */
  private rebuildPlot3DMesh(plot: KingdomMergePlot) {
    const plotGroup = this.plotGroupsMap.get(plot.plotId);
    if (!plotGroup) return;

    const oldMesh = this.plotBuildingMeshesMap.get(plot.plotId);
    if (oldMesh) {
      plotGroup.remove(oldMesh);
      this.plotBuildingMeshesMap.delete(plot.plotId);
    }
    const oldSprite = this.plotLabelSpritesMap.get(plot.plotId);
    if (oldSprite) {
      plotGroup.remove(oldSprite);
      if (oldSprite.material.map) oldSprite.material.map.dispose();
      oldSprite.material.dispose();
      this.plotLabelSpritesMap.delete(plot.plotId);
    }
    this.plotLabelKeysMap.delete(plot.plotId);

    const plotShadowEntry = this.plotShadowEntriesMap.get(plot.plotId);

    if (!plot.building) {
      const isConstructing = this.constructingPlotId === plot.plotId;
      const isQueued = this.queuedPlotIds.has(plot.plotId);

      if (plotShadowEntry) {
        plotShadowEntry.baseScaleX = isConstructing || isQueued ? 1.15 : 0.92;
        plotShadowEntry.baseScaleZ = isConstructing || isQueued ? 1.15 : 0.92;
        plotShadowEntry.shiftAmount = 0.45;
      }

      const emptyGroup = new THREE.Group();
      emptyGroup.position.y = 0.36;
      emptyGroup.userData.baseScale = 1;

      if (isConstructing || isQueued) {
        // Timber & stone construction scaffolding frame on reserved outer plot
        this.addMesh(emptyGroup, new THREE.BoxGeometry(5.6, 0.48, 5.6), this.stoneMat, 0, 0.24, 0, true);
        const postH = isConstructing ? 4.4 : 2.6;
        for (const [sx, sz] of [
          [-2.35, -2.35],
          [2.35, -2.35],
          [-2.35, 2.35],
          [2.35, 2.35],
        ]) {
          this.addMesh(emptyGroup, new THREE.BoxGeometry(0.32, postH, 0.32), this.woodMat, sx, postH / 2 + 0.2, sz, true);
        }
        this.addMesh(emptyGroup, new THREE.BoxGeometry(5.0, 0.26, 0.28), this.woodMat, 0, postH * 0.65, -2.35, true);
        this.addMesh(emptyGroup, new THREE.BoxGeometry(5.0, 0.26, 0.28), this.woodMat, 0, postH * 0.65, 2.35, true);
        this.addMesh(emptyGroup, new THREE.BoxGeometry(0.28, 0.26, 5.0), this.woodMat, -2.35, postH * 0.65, 0, true);
        this.addMesh(emptyGroup, new THREE.BoxGeometry(0.28, 0.26, 5.0), this.woodMat, 2.35, postH * 0.65, 0, true);
        if (isConstructing) {
          this.addMesh(emptyGroup, new THREE.BoxGeometry(3.2, 1.5, 3.2), this.brickMat, 0, 1.1, 0, true);
          this.addMesh(emptyGroup, new THREE.BoxGeometry(4.6, 0.22, 0.26), this.goldMat, 0, postH + 0.2, 0, true);
        }
      } else {
        const holoMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          wireframe: true,
          transparent: true,
          opacity: 0.42,
        });
        this.addMesh(emptyGroup, new THREE.BoxGeometry(4.4, 0.4, 4.4), holoMat, 0, 0.2, 0, false);
        for (const [sx, sz] of [
          [-3.6, -3.6],
          [3.6, -3.6],
          [-3.6, 3.6],
          [3.6, 3.6],
        ]) {
          this.addMesh(emptyGroup, new THREE.CylinderGeometry(0.18, 0.22, 0.85, 6), this.woodMat, sx, 0.42, sz, true);
        }
      }

      plotGroup.add(emptyGroup);
      this.plotBuildingMeshesMap.set(plot.plotId, emptyGroup);

      const outerNum = plot.zone === 'outer_south' ? plot.slotIndex - 7 : plot.slotIndex + 1;
      const statusTitle = isConstructing
        ? `🔨 Outer Area #${outerNum}`
        : isQueued
          ? `⏳ Outer Area #${outerNum}`
          : plot.zone === 'outer_south'
            ? `➕ Outer Area #${outerNum}`
            : `➕ Plot #${plot.slotIndex + 1}`;
      const statusSub = isConstructing
        ? 'CONSTRUCTING NOW'
        : isQueued
          ? 'QUEUED FOR BUILD'
          : plot.zone === 'outer_south'
            ? 'BUILD FOOD · GOLD · LUMBER · STONE · BARRACKS'
            : 'FORTIFIED INNER CITADEL';
      const statusColor = isConstructing ? '#f59e0b' : isQueued ? '#fbbf24' : '#38bdf8';

      const emptySprite = this.createBadgeSprite(statusTitle, statusSub, statusColor, isConstructing);
      emptySprite.position.set(0, isConstructing ? 6.2 : 3.8, 0);
      emptySprite.scale.set(10.6, 2.65, 1);
      plotGroup.add(emptySprite);
      this.plotLabelSpritesMap.set(plot.plotId, emptySprite);
      this.plotLabelKeysMap.set(
        plot.plotId,
        `empty|${plot.zone}|${isConstructing ? 'c' : isQueued ? 'q' : '0'}`
      );
      this.refreshAnimatedPartsCache();
      return;
    }

    const { category, level } = plot.building;
    const isInner = plot.locked;
    const bGroup = new THREE.Group();
    bGroup.position.y = plot.slotIndex === 6 || plot.slotIndex === 7 ? 0.0 : isInner ? 0.45 : 0.35;

    const tierScale = isInner ? 1.0 : 1.0 + Math.min(level - 1, 6) * 0.075;
    bGroup.userData = {
      isPlotBuilding: !isInner,
      baseScale: tierScale,
      popBounce: 1,
      phase: plot.slotIndex * 1.37,
      breathAmp: isInner ? 0 : 0.012,
      swayAmp: isInner ? 0 : 0.004,
      speed: 1.45,
    };
    bGroup.scale.setScalar(tierScale);
    if (plotShadowEntry) {
      plotShadowEntry.baseScaleX = 1.04 * tierScale;
      plotShadowEntry.baseScaleZ = 1.04 * tierScale;
      plotShadowEntry.shiftAmount = 1.05 * tierScale;
    }

    // =========================================================================
    // 8 FIXED INNER CITADEL BUILDINGS (Matching Reference Images 1 & 2)
    // =========================================================================
    if (category === 'academy') {
      // 3) ACADEMY (PATHSHALA): 2-story brick hall, wooden ground colonnade, hipped tile roof
      this.addMesh(bGroup, new THREE.BoxGeometry(7.2, 2.3, 5.2), this.brickMat, 0, 1.15, -0.3);
      for (let cx = -3.0; cx <= 3.01; cx += 1.5) {
        this.addMesh(bGroup, new THREE.CylinderGeometry(0.18, 0.22, 2.3, 8), this.darkWoodMat, cx, 1.15, 2.5);
      }
      this.addMesh(bGroup, new THREE.BoxGeometry(7.6, 0.35, 5.8), this.darkWoodMat, 0, 2.45, 0);
      this.addMesh(bGroup, new THREE.BoxGeometry(6.8, 2.1, 4.8), this.brickMat, 0, 3.65, -0.1);
      const roof = this.addMesh(bGroup, new THREE.ConeGeometry(5.6, 2.4, 4), this.terracottaRoofMat, 0, 5.8, -0.1);
      roof.rotation.y = Math.PI / 4;
      this.addMesh(bGroup, new THREE.BoxGeometry(4.2, 0.24, 0.35), this.terracottaRoofMat, 0, 6.95, -0.1);
    } else if (category === 'treasure_house') {
      // 2) TREASURE HOUSE (DHUKUTI): Square brick vault, twin stone lion guardians, golden upper cupola
      this.addMesh(bGroup, new THREE.BoxGeometry(7.0, 3.2, 7.0), this.brickMat, 0, 1.6, 0);
      this.addMesh(bGroup, new THREE.BoxGeometry(2.2, 2.4, 0.45), this.darkWoodMat, 0, 1.2, 3.55);
      // Stone entrance stairs & two guardian lions
      this.addMesh(bGroup, new THREE.BoxGeometry(2.8, 0.4, 1.4), this.creamStoneMat, 0, 0.2, 4.0);
      for (const lx of [-1.65, 1.65]) {
        this.addMesh(bGroup, new THREE.BoxGeometry(0.95, 0.5, 1.05), this.creamStoneMat, lx, 0.25, 4.0);
        this.addMesh(bGroup, new THREE.BoxGeometry(0.65, 0.95, 0.75), this.creamStoneMat, lx, 0.95, 4.0);
      }
      const roof1 = this.addMesh(bGroup, new THREE.ConeGeometry(6.4, 2.3, 4), this.terracottaRoofMat, 0, 4.35, 0);
      roof1.rotation.y = Math.PI / 4;
      this.addMesh(bGroup, new THREE.BoxGeometry(3.8, 1.8, 3.8), this.brickMat, 0, 6.0, 0);
      const roof2 = this.addMesh(bGroup, new THREE.ConeGeometry(3.8, 1.8, 4), this.goldMat, 0, 7.75, 0);
      roof2.rotation.y = Math.PI / 4;
      this.addMesh(bGroup, new THREE.CylinderGeometry(0.14, 0.42, 1.5, 8), this.goldMat, 0, 9.2, 0);
    } else if (category === 'alliance_hall' || category === 'shrine') {
      // 4) HALL OF ALLIANCE (MANDAPA): Three-tier square Newari pagoda & stone steps
      this.addMesh(bGroup, new THREE.BoxGeometry(7.6, 0.75, 7.6), this.creamStoneMat, 0, 0.375, 0);
      this.addMesh(bGroup, new THREE.BoxGeometry(2.4, 0.55, 1.3), this.creamStoneMat, 0, 0.275, 4.2);
      this.addMesh(bGroup, new THREE.BoxGeometry(6.2, 2.5, 6.2), this.brickMat, 0, 2.0, 0);
      this.addMesh(bGroup, new THREE.BoxGeometry(1.8, 1.9, 0.35), this.darkWoodMat, 0, 1.7, 3.12);
      const r1 = this.addMesh(bGroup, new THREE.ConeGeometry(6.2, 2.0, 4), this.terracottaRoofMat, 0, 4.25, 0);
      r1.rotation.y = Math.PI / 4;
      this.addMesh(bGroup, new THREE.BoxGeometry(4.5, 2.0, 4.5), this.brickMat, 0, 5.9, 0);
      const r2 = this.addMesh(bGroup, new THREE.ConeGeometry(4.7, 1.8, 4), this.terracottaRoofMat, 0, 7.75, 0);
      r2.rotation.y = Math.PI / 4;
      this.addMesh(bGroup, new THREE.BoxGeometry(2.9, 1.6, 2.9), this.brickMat, 0, 9.15, 0);
      const r3 = this.addMesh(bGroup, new THREE.ConeGeometry(3.2, 1.6, 4), this.terracottaRoofMat, 0, 10.65, 0);
      r3.rotation.y = Math.PI / 4;
      this.addMesh(bGroup, new THREE.CylinderGeometry(0.14, 0.45, 1.7, 8), this.goldMat, 0, 12.15, 0);
    } else if (category === 'hospital') {
      // 5) HOSPITAL (VAIDYA KHANA): Pillared brick clinic, open verandah & herb planters
      this.addMesh(bGroup, new THREE.BoxGeometry(7.2, 0.45, 5.8), this.creamStoneMat, 0, 0.225, 0.3);
      this.addMesh(bGroup, new THREE.BoxGeometry(6.6, 2.7, 3.8), this.brickMat, 0, 1.8, -0.6);
      for (const px of [-2.8, -1.0, 1.0, 2.8]) {
        this.addMesh(bGroup, new THREE.CylinderGeometry(0.18, 0.22, 2.7, 8), this.darkWoodMat, px, 1.8, 2.6);
      }
      const roof = this.addMesh(bGroup, new THREE.ConeGeometry(5.5, 2.3, 4), this.terracottaRoofMat, 0, 4.3, 0.3);
      roof.rotation.y = Math.PI / 4;
      // Herb planter boxes in front verandah
      this.addMesh(bGroup, new THREE.BoxGeometry(1.5, 0.45, 1.0), this.creamStoneMat, -2.2, 0.65, 3.2);
      this.addMesh(bGroup, new THREE.BoxGeometry(1.2, 0.35, 0.8), this.foliageGreenMat, -2.2, 0.95, 3.2);
      this.addMesh(bGroup, new THREE.BoxGeometry(1.5, 0.45, 1.0), this.creamStoneMat, 2.2, 0.65, 3.2);
      this.addMesh(bGroup, new THREE.BoxGeometry(1.2, 0.35, 0.8), this.foliageGreenMat, 2.2, 0.95, 3.2);
    } else if (category === 'storage') {
      // 6) STORAGE (BHANDAR GHAR): 2-story brick warehouse with heavy double doors
      this.addMesh(bGroup, new THREE.BoxGeometry(7.2, 2.6, 5.2), this.brickMat, 0, 1.3, 0);
      this.addMesh(bGroup, new THREE.BoxGeometry(2.4, 2.1, 0.35), this.darkWoodMat, 0, 1.05, 2.65);
      this.addMesh(bGroup, new THREE.BoxGeometry(7.4, 0.25, 5.4), this.creamStoneMat, 0, 2.7, 0);
      this.addMesh(bGroup, new THREE.BoxGeometry(6.8, 1.9, 4.8), this.brickMat, 0, 3.75, 0);
      const roof = this.addMesh(bGroup, new THREE.ConeGeometry(5.5, 2.2, 4), this.terracottaRoofMat, 0, 5.8, 0);
      roof.rotation.y = Math.PI / 4;
      this.addMesh(bGroup, new THREE.BoxGeometry(1.8, 0.25, 0.35), this.goldMat, 0, 6.8, 0);
    } else if (category === 'trading_post') {
      // 7) TRADING POST (PASAL): 2-story bazaar hall with striped merchant awnings & market goods
      this.addMesh(bGroup, new THREE.BoxGeometry(7.2, 2.6, 5.0), this.brickMat, 0, 1.3, -0.3);
      this.addMesh(bGroup, new THREE.BoxGeometry(6.8, 2.1, 4.6), this.brickMat, 0, 3.65, -0.3);
      const roof = this.addMesh(bGroup, new THREE.ConeGeometry(5.5, 2.2, 4), this.terracottaRoofMat, 0, 5.75, -0.3);
      roof.rotation.y = Math.PI / 4;
      // Striped Merchant Awning overhanging the front market stall
      const awning = this.addMesh(bGroup, new THREE.BoxGeometry(6.6, 0.14, 2.3), this.awningMat, 0, 2.35, 3.0);
      awning.rotation.x = 0.24;
      // Market baskets & trade crates
      this.addMesh(bGroup, new THREE.CylinderGeometry(0.42, 0.34, 0.55, 8), this.woodMat, -2.0, 0.3, 3.4);
      this.addMesh(bGroup, new THREE.CylinderGeometry(0.42, 0.34, 0.55, 8), this.goldMat, -1.0, 0.3, 3.5);
      this.addMesh(bGroup, new THREE.BoxGeometry(0.95, 0.6, 0.75), this.woodMat, 1.4, 0.3, 3.4);
    } else if (category === 'watch_tower' || category === 'tower') {
      // 8A) WATCH TOWER (KOT): SE corner bastion with 4 golden shields & Nepalese double-pennant flag
      this.addMesh(bGroup, new THREE.BoxGeometry(8.8, 1.4, 8.8), this.creamStoneMat, 0, 0.7, 0);
      this.addMesh(bGroup, new THREE.BoxGeometry(7.0, 11.4, 7.0), this.brickMat, 0, 7.1, 0);
      this.addMesh(bGroup, new THREE.BoxGeometry(7.6, 0.45, 7.6), this.darkWoodMat, 0, 13.0, 0);
      this.addMesh(bGroup, new THREE.BoxGeometry(5.8, 2.6, 5.8), this.darkWoodMat, 0, 14.5, 0);
      // 4 Circular Golden Shields on upper gallery faces
      for (const [sx, sz, ry] of [
        [0, 2.98, 0],
        [0, -2.98, 0],
        [2.98, 0, Math.PI / 2],
        [-2.98, 0, Math.PI / 2],
      ]) {
        const shield = this.addMesh(bGroup, new THREE.CylinderGeometry(0.85, 0.85, 0.16, 16), this.goldMat, sx, 14.5, sz);
        shield.rotation.x = Math.PI / 2;
        shield.rotation.z = ry;
      }
      const tRoof = this.addMesh(bGroup, new THREE.ConeGeometry(5.6, 2.8, 4), this.terracottaRoofMat, 0, 17.1, 0);
      tRoof.rotation.y = Math.PI / 4;
      this.addMesh(bGroup, new THREE.CylinderGeometry(0.1, 0.32, 4.4, 8), this.goldMat, 0, 19.8, 0);
      const nepFlag = this.addMesh(bGroup, new THREE.PlaneGeometry(2.6, 3.2), this.nepaleseFlagMat, 1.35, 20.5, 0, false);
      nepFlag.userData = { isDragonBanner: true, phase: 0.7 };
    } else if (category === 'wall_gate') {
      // 8B) WALL GATEHOUSE ORNAMENTS: Golden tympanum crest & ceremonial banners framing the road arch
      const crest = this.addMesh(bGroup, new THREE.ConeGeometry(2.9, 2.4, 3), this.goldMat, 0, 9.2, 2.6);
      crest.rotation.y = Math.PI / 2;
      const bLeft = this.addMesh(bGroup, new THREE.PlaneGeometry(1.7, 4.6), this.bannerMat, -6.5, 7.2, 3.1);
      bLeft.userData = { isDragonBanner: true, phase: 0.3 };
      const bRight = this.addMesh(bGroup, new THREE.PlaneGeometry(1.7, 4.6), this.bannerMat, 6.5, 7.2, 3.1);
      bRight.userData = { isDragonBanner: true, phase: 1.7 };
    } else if (category === 'food_farm') {
      // OUTER PLOT: FOOD BUILDING (Terraced green fields, golden grain & brick-timber granary)
      this.addMesh(bGroup, new THREE.BoxGeometry(7.2, 0.24, 7.2), this.soilMat, 0, 0.12, 0);
      for (let r = -2.2; r <= 2.3; r += 1.5) {
        this.addMesh(bGroup, new THREE.BoxGeometry(3.2, 0.36, 0.9), this.foliageGreenMat, -1.7, 0.32, r);
      }
      this.addMesh(bGroup, new THREE.BoxGeometry(2.8, 2.1, 3.2), this.brickMat, 1.8, 1.05, -0.6);
      const fRoof = this.addMesh(bGroup, new THREE.ConeGeometry(2.7, 1.5, 4), this.terracottaRoofMat, 1.8, 2.8, -0.6);
      fRoof.rotation.y = Math.PI / 4;
      if (level >= 2) {
        this.addMesh(bGroup, new THREE.CylinderGeometry(0.95, 1.05, 2.4 + level * 0.25, 10), this.creamStoneMat, 1.8, 1.3, 1.8);
        this.addMesh(bGroup, new THREE.ConeGeometry(1.25, 1.0, 10), this.terracottaRoofMat, 1.8, 2.8 + level * 0.25, 1.8);
      }
    } else if (category === 'gold_mine') {
      // OUTER PLOT: GOLD MINE (Stone quarry mound, timber portal, minecart & gleaming gold ore)
      this.addMesh(bGroup, new THREE.DodecahedronGeometry(2.8, 1), this.darkStoneMat, -0.6, 1.5, -0.8);
      this.addMesh(bGroup, new THREE.BoxGeometry(2.8, 2.2, 1.6), this.woodMat, 0.4, 1.1, 1.0);
      this.addMesh(bGroup, new THREE.BoxGeometry(1.6, 1.5, 1.8), this.darkStoneMat, 0.4, 0.85, 1.2);
      // Minecart & gold nuggets
      this.addMesh(bGroup, new THREE.BoxGeometry(1.3, 0.65, 1.6), this.darkWoodMat, 0.4, 0.45, 2.6);
      this.addMesh(bGroup, new THREE.DodecahedronGeometry(0.55, 0), this.goldMat, 0.4, 0.9, 2.6);
      this.addMesh(bGroup, new THREE.BoxGeometry(0.9, 0.45, 0.55), this.goldMat, -1.9, 0.3, 2.4);
      if (level >= 2) {
        const stackH = 2.8 + level * 0.35;
        this.addMesh(bGroup, new THREE.CylinderGeometry(0.4, 0.6, stackH, 8), this.brickMat, 2.3, stackH / 2, -1.2);
        const vent = new THREE.Object3D();
        vent.position.set(2.3, stackH + 0.4, -1.2);
        vent.userData = { isSmokeVent: true };
        bGroup.add(vent);
      }
    } else if (category === 'lumber_mill' || category === 'mill') {
      // OUTER PLOT: LUMBER PRODUCTION (Timber sawmill hall, spinning waterwheel, cedar log piles)
      const hallH = 2.4 + Math.min(level - 1, 4) * 0.45;
      this.addMesh(bGroup, new THREE.BoxGeometry(4.4, hallH, 3.6), this.woodMat, -0.5, hallH / 2, -0.3);
      const roof = this.addMesh(bGroup, new THREE.ConeGeometry(3.6, 1.8, 4), this.terracottaRoofMat, -0.5, hallH + 0.9, -0.3);
      roof.rotation.y = Math.PI / 4;

      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(2.15, 1.65, -0.3);
      wheelGroup.userData = { isWaterwheel: true };
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.15, 8, 16), this.darkWoodMat);
      rim.rotation.y = Math.PI / 2;
      wheelGroup.add(rim);
      for (let sp = 0; sp < 4; sp++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.2), this.goldMat);
        spoke.rotation.x = (sp * Math.PI) / 4;
        wheelGroup.add(spoke);
      }
      bGroup.add(wheelGroup);

      // Stacked cedar logs in front
      for (let i = 0; i < 3; i++) {
        const log = this.addMesh(bGroup, new THREE.CylinderGeometry(0.28, 0.28, 2.5, 8), this.woodMat, -0.8, 0.35 + (i === 2 ? 0.45 : 0), 2.3 + (i === 1 ? 0.6 : 0));
        log.rotation.z = Math.PI / 2;
      }
    } else if (category === 'stone_quarry') {
      // OUTER PLOT: STONE QUARRY (Stepped granite quarry wall, jib crane, cut stone blocks)
      this.addMesh(bGroup, new THREE.BoxGeometry(5.8, 2.4, 2.6), this.stoneMat, -0.4, 1.2, -1.6);
      this.addMesh(bGroup, new THREE.BoxGeometry(4.2, 3.4, 1.8), this.creamStoneMat, -0.8, 1.7, -2.1);
      // Timber Jib Crane
      this.addMesh(bGroup, new THREE.CylinderGeometry(0.22, 0.28, 4.2, 8), this.darkWoodMat, 2.1, 2.1, 0.8);
      const jib = this.addMesh(bGroup, new THREE.BoxGeometry(3.2, 0.24, 0.24), this.woodMat, 1.0, 3.8, 0.8);
      jib.rotation.z = 0.28;
      this.addMesh(bGroup, new THREE.BoxGeometry(1.1, 0.9, 1.1), this.creamStoneMat, -1.5, 0.45, 2.1);
      this.addMesh(bGroup, new THREE.BoxGeometry(0.95, 0.85, 0.95), this.stoneMat, 0.1, 0.425, 2.2);
    } else if (category === 'barracks') {
      // OUTER PLOT: BARRACKS (Terracotta-brick & timber war hall with pagoda tiers & dragon banners)
      const stories = Math.min(4, 1 + Math.floor((level - 1) / 1));
      let curY = 0;
      for (let s = 0; s < stories; s++) {
        const w = 5.2 - s * 0.7;
        const d = 4.4 - s * 0.55;
        const h = s === 0 ? 2.5 : 1.9;
        this.addMesh(bGroup, new THREE.BoxGeometry(w, h, d), s === 0 ? this.brickMat : this.darkWoodMat, 0, curY + h / 2, 0);
        curY += h;
        const roof = this.addMesh(bGroup, new THREE.ConeGeometry(w * 0.76, 1.55, 4), this.terracottaRoofMat, 0, curY + 0.7, 0);
        roof.rotation.y = Math.PI / 4;
        curY += 1.0;
      }
      this.addMesh(bGroup, new THREE.CylinderGeometry(0.1, 0.3, 1.4, 8), this.goldMat, 0, curY + 0.8, 0);
      const b1 = this.addMesh(bGroup, new THREE.PlaneGeometry(0.85, 2.2), this.bannerMat, -2.2, 1.6, 2.4);
      b1.userData = { isDragonBanner: true, phase: plot.slotIndex };
      const b2 = this.addMesh(bGroup, new THREE.PlaneGeometry(0.85, 2.2), this.bannerMat, 2.2, 1.6, 2.4);
      b2.userData = { isDragonBanner: true, phase: plot.slotIndex + 1.5 };
    }

    const proceduralRoot = new THREE.Group();
    const customSlot = new THREE.Group();
    customSlot.visible = false;
    for (let i = bGroup.children.length - 1; i >= 0; i--) {
      proceduralRoot.add(bGroup.children[i]);
    }
    bGroup.add(proceduralRoot);
    bGroup.add(customSlot);

    const normCat: MergeBuildingCategory =
      category === 'tower'
        ? 'watch_tower'
        : category === 'mill'
          ? 'lumber_mill'
          : category === 'shrine'
            ? 'alliance_hall'
            : category;
    this.plotBuildingSlots.set(plot.plotId, { category: normCat, proceduralRoot, customSlot });
    const customTmpl = this.customBuildingTemplates.get(normCat);
    if (customTmpl) {
      customSlot.add(SkeletonUtils.clone(customTmpl));
      customSlot.visible = true;
      proceduralRoot.visible = false;
    }

    plotGroup.add(bGroup);
    this.plotBuildingMeshesMap.set(plot.plotId, bGroup);
    this.refreshAnimatedPartsCache();
  }

  /**
   * Create Dark-Slate & Brass Diamond-Tipped Label Banner matching Reference Image 2
   */
  private createReferenceLabelSprite(title: string, badge?: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 128);
      const xL = 34;
      const xR = 478;
      const yT = 26;
      const yB = 102;
      const yM = 64;

      // Pointed dark-slate banner ribbon
      ctx.beginPath();
      ctx.moveTo(14, yM);
      ctx.lineTo(xL, yT);
      ctx.lineTo(xR, yT);
      ctx.lineTo(498, yM);
      ctx.lineTo(xR, yB);
      ctx.lineTo(xL, yB);
      ctx.closePath();
      ctx.fillStyle = 'rgba(18, 29, 45, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#d4b46a';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Inner subtle gold border line
      ctx.beginPath();
      ctx.moveTo(22, yM);
      ctx.lineTo(xL + 4, yT + 5);
      ctx.lineTo(xR - 4, yT + 5);
      ctx.lineTo(490, yM);
      ctx.lineTo(xR - 4, yB - 5);
      ctx.lineTo(xL + 4, yB - 5);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(212, 180, 106, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Downward pointer diamond under center
      ctx.beginPath();
      ctx.moveTo(246, yB);
      ctx.lineTo(256, 118);
      ctx.lineTo(266, yB);
      ctx.closePath();
      ctx.fillStyle = '#d4b46a';
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 34px "Inter", "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#f8fafc';
      const labelText = badge ? `${title} · ${badge}` : title;
      ctx.fillText(labelText, 256, yM + 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 22;
    return sprite;
  }

  /**
   * Create a crisp 3D CanvasTexture Sprite Billboard for outer building level & merge hints
   */
  private createBadgeSprite(
    title: string,
    subtitle: string,
    borderColor: string,
    isMergeCandidate: boolean
  ): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 128);

      ctx.fillStyle = isMergeCandidate ? 'rgba(6, 78, 59, 0.94)' : 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = isMergeCandidate ? '#4ade80' : borderColor;
      ctx.lineWidth = isMergeCandidate ? 6 : 4;

      const r = 22;
      ctx.beginPath();
      ctx.moveTo(16 + r, 14);
      ctx.lineTo(496 - r, 14);
      ctx.quadraticCurveTo(496, 14, 496, 14 + r);
      ctx.lineTo(496, 114 - r);
      ctx.quadraticCurveTo(496, 114, 496 - r, 114);
      ctx.lineTo(16 + r, 114);
      ctx.quadraticCurveTo(16, 114, 16, 114 - r);
      ctx.lineTo(16, 14 + r);
      ctx.quadraticCurveTo(16, 14, 16 + r, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 34px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isMergeCandidate ? '#bbf7d0' : '#fef08a';
      ctx.fillText(title, 256, 60);

      ctx.font = 'bold 21px "Inter", sans-serif';
      ctx.fillStyle = isMergeCandidate ? '#4ade80' : '#cbd5e1';
      ctx.fillText(subtitle, 256, 95);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 20;
    return sprite;
  }

  /**
   * Update 3D selection rings and floating labels across all 28 plots
   */
  private refreshHighlightsAndLabels() {
    const selectedPlot = this.plots.find((p) => p.plotId === this.selectedPlotId) || null;
    const selectedBldg = selectedPlot?.building || null;

    const keepSprite = this.plotLabelSpritesMap.get('keep');
    if (keepSprite) {
      keepSprite.visible = this.selectedPlotId === 'keep';
    }

    const showGateGuards =
      this.selectedPlotId === 'keep' || this.selectedPlotId === 'plot-7';
    this.cavalryGuardLabelsMap.forEach((sprite, unitId) => {
      sprite.visible = showGateGuards || this.selectedUnitId === unitId;
    });

    for (const plot of this.plots) {
      const ring = this.plotHighlightRingsMap.get(plot.plotId);
      const plotGroup = this.plotGroupsMap.get(plot.plotId);
      if (!ring || !plotGroup) continue;

      const isSelected = plot.plotId === this.selectedPlotId;
      const isMatchingTwin =
        !isSelected &&
        !plot.locked &&
        !selectedPlot?.locked &&
        selectedBldg !== null &&
        plot.building !== null &&
        plot.building.category === selectedBldg.category &&
        plot.building.level === selectedBldg.level &&
        plot.building.level < plot.building.maxLevel;

      const isConstructing = !plot.building && this.constructingPlotId === plot.plotId;
      const isQueued = !plot.building && !isConstructing && this.queuedPlotIds.has(plot.plotId);

      if (isSelected) {
        ring.visible = false;
      } else if (isConstructing) {
        ring.visible = true;
        (ring.material as THREE.MeshBasicMaterial).color.setHex(0xf59e0b);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.92;
      } else if (isQueued) {
        ring.visible = true;
        (ring.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.78;
      } else {
        ring.visible = false;
      }

      const labelKey = plot.building
        ? `${plot.building.category}|${plot.building.level}|${plot.building.powerBonus}|${isMatchingTwin ? 1 : 0}|${plot.locked ? 1 : 0}|${isSelected ? 1 : 0}`
        : `empty|${plot.zone}|${isConstructing ? 'c' : isQueued ? 'q' : '0'}`;
      if (this.plotLabelKeysMap.get(plot.plotId) === labelKey && this.plotLabelSpritesMap.has(plot.plotId)) {
        const existingSprite = this.plotLabelSpritesMap.get(plot.plotId);
        if (existingSprite) {
          existingSprite.visible = isSelected;
        }
        continue;
      }
      this.plotLabelKeysMap.set(plot.plotId, labelKey);

      const oldSprite = this.plotLabelSpritesMap.get(plot.plotId);
      if (oldSprite) {
        plotGroup.remove(oldSprite);
        if (oldSprite.material.map) oldSprite.material.map.dispose();
        oldSprite.material.dispose();
      }

      if (plot.building) {
        const b = plot.building;
        if (plot.locked) {
          const sprite = this.createReferenceLabelSprite(BUILDING_TEMPLATES[b.category].labelName);
          const labelY =
            b.category === 'watch_tower' ? 23.0 : b.category === 'wall_gate' ? 14.8 : b.category === 'alliance_hall' ? 14.2 : 10.6;
          sprite.position.set(0, labelY, 0);
          sprite.scale.set(11.4, 2.9, 1);
          sprite.visible = isSelected;
          plotGroup.add(sprite);
          this.plotLabelSpritesMap.set(plot.plotId, sprite);
        } else {
          const borderColor =
            b.category === 'barracks'
              ? '#f87171'
              : b.category === 'gold_mine'
                ? '#facc15'
                : b.category === 'food_farm'
                  ? '#4ade80'
                  : b.category === 'stone_quarry'
                    ? '#94a3b8'
                    : '#38bdf8';

          const titleText = `${b.icon} Lv.${b.level} ${BUILDING_TEMPLATES[b.category].labelName}`;
          const subText = isMatchingTwin
            ? `✨ CLICK TO MERGE → LV.${b.level + 1}!`
            : `⚡ ${b.powerBonus.toLocaleString()} PWR`;

          const sprite = this.createBadgeSprite(titleText, subText, borderColor, isMatchingTwin);
          const topY = 7.4 + Math.min(b.level, 6) * 0.95;
          sprite.position.set(0, topY, 0);
          sprite.scale.set(11.2, 2.8, 1);
          sprite.visible = isSelected;
          plotGroup.add(sprite);
          this.plotLabelSpritesMap.set(plot.plotId, sprite);
        }
      } else {
        const outerNum = plot.zone === 'outer_south' ? plot.slotIndex - 7 : plot.slotIndex + 1;
        const emptySprite = this.createBadgeSprite(
          isConstructing
            ? `🔨 Outer Area #${outerNum}`
            : isQueued
              ? `⏳ Outer Area #${outerNum}`
              : plot.zone === 'outer_south'
                ? `➕ Outer Area #${outerNum}`
                : `➕ Plot #${plot.slotIndex + 1}`,
          isConstructing
            ? 'CONSTRUCTING NOW'
            : isQueued
              ? 'QUEUED FOR BUILD'
              : plot.zone === 'outer_south'
                ? 'BUILD FOOD · GOLD · LUMBER · STONE · BARRACKS'
                : 'FORTIFIED INNER CITADEL',
          isConstructing ? '#f59e0b' : isQueued ? '#fbbf24' : '#38bdf8',
          isConstructing
        );
        emptySprite.position.set(0, isConstructing ? 6.2 : 3.8, 0);
        emptySprite.scale.set(10.6, 2.65, 1);
        emptySprite.visible = isSelected;
        plotGroup.add(emptySprite);
        this.plotLabelSpritesMap.set(plot.plotId, emptySprite);
      }
    }
  }

  public clearSelection(): void {
    if (this.selectedPlotId === null && this.selectedUnitId === null) return;
    this.selectedPlotId = null;
    this.selectedUnitId = null;
    this.refreshHighlightsAndLabels();
    this.emitState();
  }

  public handleUnitClick(unitId: string): void {
    this.selectedPlotId = null;
    this.selectedUnitId = unitId;
    this.refreshHighlightsAndLabels();
    this.emitState();
  }

  public async applyCavalryGlbBuffer(
    loader: GLTFLoader,
    buffer: ArrayBuffer | null,
    basePath = '',
    maxAniso = 1
  ): Promise<void> {
    if (!this.cavalryGateGuardFactory) return;
    if (!buffer) {
      this.cavalryGateGuardFactory.applyCustomTemplate(null, []);
      return;
    }
    const gltf = await loader.parseAsync(buffer.slice(0), basePath);
    const normalized = normalizeCustomCavalryScene(gltf.scene, maxAniso);
    this.cavalryGateGuardFactory.applyCustomTemplate(normalized, gltf.animations);
  }

  public async applyFootTroopGlbBuffer(
    loader: GLTFLoader,
    unitClass: FootUnitClass,
    buffer: ArrayBuffer | null,
    basePath = '',
    maxAniso = 1
  ): Promise<void> {
    if (!this.troopUnit3DFactory) {
      this.troopUnit3DFactory = new TroopUnit3DFactory();
    }
    if (!buffer) {
      this.troopUnit3DFactory.applyCustomTemplate(unitClass, null, []);
      return;
    }
    const spec = ASSET_3D_SLOT_MAP[unitClass];
    const gltf = await loader.parseAsync(buffer.slice(0), basePath);
    const normalized = normalizeCustom3DScene(gltf.scene, {
      targetHeight: spec.targetHeight,
      maxFootprint: spec.maxFootprint,
      fallbackColorHex: spec.fallbackColorHex,
      maxAniso,
    });
    this.troopUnit3DFactory.applyCustomTemplate(unitClass, normalized, gltf.animations);
  }

  public async applyBuildingCategoryGlbBuffer(
    loader: GLTFLoader,
    category: MergeBuildingCategory,
    buffer: ArrayBuffer | null,
    basePath = '',
    maxAniso = 1
  ): Promise<void> {
    const prev = this.customBuildingTemplates.get(category);
    if (prev) {
      disposeNormalized3DSubtree(prev);
      this.customBuildingTemplates.delete(category);
    }
    let nextTemplate: THREE.Group | null = null;
    if (buffer) {
      const slotId = category as Custom3DModelSlotId;
      const spec = ASSET_3D_SLOT_MAP[slotId];
      const gltf = await loader.parseAsync(buffer.slice(0), basePath);
      nextTemplate = normalizeCustom3DScene(gltf.scene, {
        targetHeight: spec?.targetHeight ?? 7.0,
        maxFootprint: spec?.maxFootprint ?? 8.4,
        fallbackColorHex: spec?.fallbackColorHex ?? 0xb45309,
        maxAniso,
      });
      this.customBuildingTemplates.set(category, nextTemplate);
    }

    this.plotBuildingSlots.forEach((slot) => {
      if (slot.category !== category) return;
      while (slot.customSlot.children.length > 0) {
        slot.customSlot.remove(slot.customSlot.children[0]);
      }
      if (nextTemplate) {
        slot.customSlot.add(SkeletonUtils.clone(nextTemplate));
        slot.customSlot.visible = true;
        slot.proceduralRoot.visible = false;
      } else {
        slot.customSlot.visible = false;
        slot.proceduralRoot.visible = true;
      }
    });
  }

  public syncConstructionPlots(activePlotId: string | null, queuedPlotIds: string[]): void {
    const prevActive = this.constructingPlotId;
    const prevQueued = new Set(this.queuedPlotIds);
    const nextQueued = new Set(queuedPlotIds);

    this.constructingPlotId = activePlotId;
    this.queuedPlotIds = nextQueued;

    let changedAny = false;
    for (const plot of this.plots) {
      if (plot.building) continue;
      const wasState = prevActive === plot.plotId ? 'c' : prevQueued.has(plot.plotId) ? 'q' : '0';
      const nowState = activePlotId === plot.plotId ? 'c' : nextQueued.has(plot.plotId) ? 'q' : '0';
      if (wasState !== nowState) {
        this.rebuildPlot3DMesh(plot);
        changedAny = true;
      }
    }
    if (changedAny) {
      this.refreshHighlightsAndLabels();
    }
  }

  /**
   * Trigger a 3D elastic scale-pop animation on a plot's building mesh
   */
  private triggerPopAnimation(plotId: string) {
    const bGroup = this.plotBuildingMeshesMap.get(plotId);
    if (!bGroup) return;
    const baseScale = typeof bGroup.userData?.baseScale === 'number' ? bGroup.userData.baseScale : 1;
    const existing = this.activePopAnimations.find((a) => a.group === bGroup);
    if (existing) {
      existing.baseScale = baseScale;
      existing.elapsed = 0;
      return;
    }
    this.activePopAnimations.push({
      group: bGroup,
      baseScale,
      elapsed: 0,
      duration: 0.42,
    });
  }

  /**
   * Handle clicking on a 3D plot or the Keep in the 3D scene
   * Note: Buildings inside the gate wall (plot.locked === true) cannot be removed or moved.
   */
  public handlePlotClick(
    clickedId: string,
    fromUserClick = false
  ): {
    action: 'selected' | 'merged' | 'moved';
    mergedBuildingName?: string;
    newLevel?: number;
  } {
    this.selectedUnitId = null;
    if (clickedId === 'keep') {
      this.selectedPlotId = 'keep';
      this.refreshHighlightsAndLabels();
      this.emitState();
      if (fromUserClick) {
        this.onInnerPlotActivate?.('keep', 'keep');
      }
      return { action: 'selected' };
    }

    const targetPlot = this.plots.find((p) => p.plotId === clickedId);
    if (!targetPlot) return { action: 'selected' };

    const sourcePlot =
      this.selectedPlotId && this.selectedPlotId !== 'keep'
        ? this.plots.find((p) => p.plotId === this.selectedPlotId) || null
        : null;

    if (
      sourcePlot &&
      !sourcePlot.locked &&
      !targetPlot.locked &&
      sourcePlot.plotId !== targetPlot.plotId &&
      sourcePlot.building &&
      targetPlot.building &&
      sourcePlot.building.category === targetPlot.building.category &&
      sourcePlot.building.level === targetPlot.building.level &&
      targetPlot.building.level < targetPlot.building.maxLevel
    ) {
      const nextLevel = targetPlot.building.level + 1;
      const category = targetPlot.building.category;

      sourcePlot.building = null;
      targetPlot.building = createBuildingData(category, nextLevel, `${targetPlot.slotIndex}`);
      this.selectedPlotId = targetPlot.plotId;

      this.rebuildPlot3DMesh(sourcePlot);
      this.rebuildPlot3DMesh(targetPlot);
      this.triggerPopAnimation(targetPlot.plotId);
      this.refreshHighlightsAndLabels();
      this.emitState();

      const worldPos = new THREE.Vector3(
        targetPlot.position[0],
        targetPlot.position[1] + 4.5,
        targetPlot.position[2]
      );
      this.onMergeEffect?.(
        worldPos,
        `✨ MERGED! Lv.${nextLevel} ${targetPlot.building.name}!`,
        '#4ade80'
      );

      return {
        action: 'merged',
        mergedBuildingName: targetPlot.building.name,
        newLevel: nextLevel,
      };
    }

    this.selectedPlotId = targetPlot.plotId;
    this.refreshHighlightsAndLabels();
    this.emitState();
    if (fromUserClick && targetPlot.locked && targetPlot.building) {
      this.onInnerPlotActivate?.(targetPlot.plotId, targetPlot.building.category);
    }
    return { action: 'selected' };
  }

  /**
   * Merge the currently selected outer plot with its first matching twin outside the gate
   */
  public mergeSelectedWithMatchingTwin(): boolean {
    if (!this.selectedPlotId || this.selectedPlotId === 'keep') return false;
    const sourcePlot = this.plots.find((p) => p.plotId === this.selectedPlotId);
    if (!sourcePlot || !sourcePlot.building || sourcePlot.locked) return false;

    const twinPlot = this.plots.find(
      (p) =>
        !p.locked &&
        p.plotId !== sourcePlot.plotId &&
        p.building &&
        p.building.category === sourcePlot.building!.category &&
        p.building.level === sourcePlot.building!.level &&
        p.building.level < p.building.maxLevel
    );

    if (!twinPlot) return false;
    this.handlePlotClick(twinPlot.plotId);
    return true;
  }

  /**
   * One-Click Auto-Merge All matching unlocked outer 3D building pairs (inner-wall fortifications stay locked)
   */
  public autoMergeAll(): number {
    let mergesCount = 0;
    let foundPair = true;

    while (foundPair) {
      foundPair = false;
      for (let i = 0; i < this.plots.length; i++) {
        const plotA = this.plots[i];
        if (plotA.locked || !plotA.building || plotA.building.level >= plotA.building.maxLevel) continue;

        for (let j = i + 1; j < this.plots.length; j++) {
          const plotB = this.plots[j];
          if (
            !plotB.locked &&
            plotB.building &&
            plotB.building.category === plotA.building.category &&
            plotB.building.level === plotA.building.level
          ) {
            const nextLevel = plotA.building.level + 1;
            const cat = plotA.building.category;

            plotB.building = null;
            plotA.building = createBuildingData(cat, nextLevel, `${plotA.slotIndex}`);

            this.rebuildPlot3DMesh(plotB);
            this.rebuildPlot3DMesh(plotA);
            this.triggerPopAnimation(plotA.plotId);

            const worldPos = new THREE.Vector3(
              plotA.position[0],
              plotA.position[1] + 4.5,
              plotA.position[2]
            );
            this.onMergeEffect?.(
              worldPos,
              `✨ AUTO-MERGE → Lv.${nextLevel} ${plotA.building.name}!`,
              '#facc15'
            );

            this.selectedPlotId = plotA.plotId;
            mergesCount++;
            foundPair = true;
            break;
          }
        }
        if (foundPair) break;
      }
    }

    if (mergesCount > 0) {
      this.refreshHighlightsAndLabels();
      this.emitState();
    }
    return mergesCount;
  }

  /**
   * Construct a new Lv.1 3D Barracks or Resource Production Mill onto any of the 20 Outer-Gate building plots.
   * Inside-the-wall slots (zone === 'inner') are locked fortifications and cannot be built over, moved, or removed.
   */
  public constructBuilding(category: MergeBuildingCategory, preferredPlotId?: string): KingdomMergePlot | null {
    const normalizedCat = normalizeOuterCategory(category);
    let targetPlot: KingdomMergePlot | undefined;
    if (preferredPlotId && preferredPlotId !== 'keep') {
      const candidate = this.plots.find((p) => p.plotId === preferredPlotId);
      if (candidate && !candidate.locked && !candidate.building && candidate.zone === 'outer_south') {
        targetPlot = candidate;
      }
    }
    if (!targetPlot) {
      if (normalizedCat === 'barracks' || normalizedCat === 'food_farm') {
        targetPlot =
          this.plots.find((p) => !p.locked && !p.building && p.slotIndex >= 8 && p.slotIndex <= 17) ||
          this.plots.find((p) => !p.locked && !p.building && p.zone === 'outer_south');
      } else {
        targetPlot =
          this.plots.find((p) => !p.locked && !p.building && p.slotIndex >= 18 && p.slotIndex <= 27) ||
          this.plots.find((p) => !p.locked && !p.building && p.zone === 'outer_south');
      }
    }
    if (!targetPlot) return null;

    targetPlot.building = createBuildingData(normalizedCat, 1, `${targetPlot.slotIndex}`);
    this.selectedPlotId = targetPlot.plotId;
    this.rebuildPlot3DMesh(targetPlot);
    this.triggerPopAnimation(targetPlot.plotId);
    this.refreshHighlightsAndLabels();
    this.emitState();

    const worldPos = new THREE.Vector3(
      targetPlot.position[0],
      targetPlot.position[1] + 4.0,
      targetPlot.position[2]
    );
    this.onMergeEffect?.(
      worldPos,
      `🔨 BUILT Lv.1 ${BUILDING_TEMPLATES[normalizedCat].baseName}!`,
      '#38bdf8'
    );

    return targetPlot;
  }

  /**
   * Clear an unlocked Outer-Gate plot so a new production building or Barracks can be constructed.
   * Buildings inside the gate wall (plot.locked === true) can NEVER be removed or moved.
   */
  public demolishOuterPlot(plotId: string): boolean {
    const plot = this.plots.find((p) => p.plotId === plotId);
    if (!plot || plot.locked || plot.zone !== 'outer_south' || !plot.building) {
      return false;
    }
    const prevName = plot.building.name;
    plot.building = null;
    this.rebuildPlot3DMesh(plot);
    this.refreshHighlightsAndLabels();
    this.emitState();
    this.onMergeEffect?.(
      new THREE.Vector3(plot.position[0], plot.position[1] + 3.5, plot.position[2]),
      `🧹 Cleared ${prevName}`,
      '#94a3b8'
    );
    return true;
  }

  /**
   * Upgrade the Central Royal Castle (Durbar)
   */
  public upgradeImperialKeep(): boolean {
    if (this.keepLevel >= this.keepMaxLevel) return false;
    this.keepLevel += 1;
    this.keepPower = Math.round(this.keepPower * 1.18);

    const oldSprite = this.plotLabelSpritesMap.get('keep');
    if (oldSprite) {
      this.keepGroup.remove(oldSprite);
      if (oldSprite.material.map) oldSprite.material.map.dispose();
      oldSprite.material.dispose();
    }
    const keepSprite = this.createReferenceLabelSprite('Castle', `Lv.${this.keepLevel}`);
    keepSprite.position.set(0, 22.8, 0);
    keepSprite.scale.set(11.6, 3.1, 1);
    keepSprite.visible = this.selectedPlotId === 'keep';
    this.keepGroup.add(keepSprite);
    this.plotLabelSpritesMap.set('keep', keepSprite);

    this.onMergeEffect?.(
      new THREE.Vector3(1600, 22, 1569),
      `🏯 ROYAL CASTLE UPGRADED TO LV.${this.keepLevel}!`,
      '#fef08a'
    );

    this.emitState();
    return true;
  }

  /**
   * 5. Living Kingdom Details:
   * - Continuous Gurkha Gate Patrols + Train-triggered Reinforcement Squads marching out the South Gate
   * - Villagers & Wheeled Harvest Carts along the Outer Gate Road & Mill Yard
   * - Pooled Warm Chimney Smoke Wisps above Mills & Imperial Keep hearth
   * - Floating Golden-Lime Fireflies above Vegetable Gardens, Maples, and Shrines
   */
  private initLivingKingdomDetails(baseY: number) {
    const livingGroup = new THREE.Group();
    const tunicMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72 });
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.45 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a077, roughness: 0.78 });
    const spearMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.75 });
    const cartWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.82 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.9 });
    const pumpkinCargoMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });

    const legGeo = new THREE.BoxGeometry(0.2, 0.55, 0.2);
    const armGeo = new THREE.BoxGeometry(0.16, 0.5, 0.16);
    const torsoGeo = new THREE.BoxGeometry(0.5, 0.62, 0.32);
    const headGeo = new THREE.SphereGeometry(0.22, 8, 7);
    const helmetGeo = new THREE.ConeGeometry(0.28, 0.24, 8);
    const spearGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.45, 5);
    const shieldGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.08, 8);

    const carterSprites: THREE.Sprite[] = [];

    this.carterPool = createUnitMaterialPool('carter', 'courtyard', 4, () => {
      const idleMat = this.carterPool?.getIdleFallbackMaterial();
      if (idleMat) {
        for (let i = 0; i < carterSprites.length; i++) {
          carterSprites[i].material = idleMat;
        }
      }
    });

    if (!this.cavalryGateGuardFactory) {
      this.cavalryGateGuardFactory = new CavalryGateGuardFactory();
    }
    if (!this.troopUnit3DFactory) {
      this.troopUnit3DFactory = new TroopUnit3DFactory();
    }

    const guardShadowMat = createContactShadowMaterial('radial', 0.65);
    const guardShadowGeo = new THREE.CircleGeometry(0.95, 16);

    const buildSoldier = (
      unitClass: CombatUnitClass,
      isOfficer: boolean,
      withBanner = false,
      customHeight?: number
    ) => {
      const g = new THREE.Group();

      const shadowDisc = new THREE.Mesh(guardShadowGeo, guardShadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.025;
      if (unitClass === 'cavalry') shadowDisc.scale.set(1.25, 1.45, 1);
      g.add(shadowDisc);

      let cavalryRig: CavalryGateGuardInstance | null = null;
      let troopRig: TroopUnit3DInstance | null = null;
      if (unitClass === 'cavalry') {
        cavalryRig = this.cavalryGateGuardFactory!.createGuard('my', isOfficer ? 1.15 : 1.05);
        g.add(cavalryRig.group);
      } else {
        const unitScale = customHeight
          ? Math.max(1.0, customHeight / 2.45)
          : isOfficer
            ? 1.28
            : 1.16;
        troopRig = this.troopUnit3DFactory!.createUnit(unitClass, 'my', unitScale);
        g.add(troopRig.group);
      }

      if (withBanner) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.2, 6), brassMat);
        pole.position.set(-0.72, 2.15, 0.14);
        g.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.0), this.bannerMat);
        flag.position.set(-0.08, 3.25, 0.14);
        flag.userData = { isDragonBanner: true, phase: 0.8 };
        g.add(flag);
      }

      return { group: g, cavalryRig, troopRig, unitClass };
    };

    const villagerPalettes = [
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x4338ca, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.8 }),
    ];
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xe7c98e, roughness: 0.85 });
    const hatGeo = new THREE.ConeGeometry(0.34, 0.18, 8);

    const buildVillager = (seed: number) => {
      const g = new THREE.Group();
      const coatMat = villagerPalettes[seed % villagerPalettes.length];

      const leftLeg = new THREE.Mesh(legGeo, armorMat);
      leftLeg.position.set(-0.12, 0.28, 0);
      g.add(leftLeg);

      const rightLeg = new THREE.Mesh(legGeo, armorMat);
      rightLeg.position.set(0.12, 0.28, 0);
      g.add(rightLeg);

      const torso = new THREE.Mesh(torsoGeo, coatMat);
      torso.position.y = 0.82;
      torso.castShadow = true;
      g.add(torso);

      const leftArm = new THREE.Mesh(armGeo, coatMat);
      leftArm.position.set(-0.33, 0.82, 0);
      g.add(leftArm);

      const rightArm = new THREE.Mesh(armGeo, coatMat);
      rightArm.position.set(0.33, 0.82, 0);
      g.add(rightArm);

      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 1.28;
      g.add(head);

      const hat = new THREE.Mesh(hatGeo, hatMat);
      hat.position.y = 1.46;
      g.add(hat);

      // Woven harvest pack on back
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.24), sackMat);
      pack.position.set(0, 0.86, -0.26);
      g.add(pack);

      return { group: g, leftLeg, rightLeg, leftArm, rightArm };
    };

    // A0a. Two Mounted 3D Cavalry Warriors (with Horse, Shield, Khukuri & War Lance) Flanking the South Gatehouse Entrance
    if (!this.cavalryGateGuardFactory) {
      this.cavalryGateGuardFactory = new CavalryGateGuardFactory();
    }
    if (!this.cavalryGuardHitGeo) {
      this.cavalryGuardHitGeo = new THREE.CylinderGeometry(1.35, 1.35, 4.1, 8);
    }
    if (!this.cavalryGuardHitMat) {
      this.cavalryGuardHitMat = new THREE.MeshBasicMaterial({ visible: false });
    }
    const horseShadowGeo = new THREE.CircleGeometry(1.3, 16);
    const gateCavalryPositions: Array<{ unitId: string; badge: string; x: number; z: number; yaw: number }> = [
      { unitId: 'gate_cav_west', badge: 'West Gate', x: 1596.0, z: 1650.2, yaw: 0 },
      { unitId: 'gate_cav_east', badge: 'East Gate', x: 1604.0, z: 1650.2, yaw: 0 },
    ];
    gateCavalryPositions.forEach((cfg, idx) => {
      const gy = this.getCitadelSurfaceY(cfg.x, cfg.z);
      const cavRig = this.cavalryGateGuardFactory!.createGuard('my', 1.26);
      cavRig.group.position.set(cfg.x, gy, cfg.z);
      cavRig.group.rotation.y = cfg.yaw;
      cavRig.group.userData = { insideUnitId: cfg.unitId };
      livingGroup.add(cavRig.group);
      this.cavalryGateGuards3D.push({ unitId: cfg.unitId, rig: cavRig, phase: idx * 1.6 });

      const guardHit = new THREE.Mesh(this.cavalryGuardHitGeo!, this.cavalryGuardHitMat!);
      guardHit.position.set(0, 2.05, 0);
      guardHit.userData = { insideUnitId: cfg.unitId, isGateGuardHit: true };
      cavRig.group.add(guardHit);
      this.pickableObjects.push(guardHit);
      this.cavalryGuardPickables.push(guardHit);

      const guardTag = this.createReferenceLabelSprite('Gate Cavalry', cfg.badge);
      guardTag.position.set(0, 4.8, 0);
      guardTag.scale.set(7.6, 2.0, 1);
      guardTag.visible = false;
      cavRig.group.add(guardTag);
      this.cavalryGuardLabelsMap.set(cfg.unitId, guardTag);

      const hShadow = new THREE.Mesh(horseShadowGeo, guardShadowMat);
      hShadow.rotation.x = -Math.PI / 2;
      hShadow.position.set(cfg.x, gy + 0.03, cfg.z);
      hShadow.scale.set(1.05, 1.45, 1);
      livingGroup.add(hShadow);
    });

    // A0b. Stationary Inner Terrace & Gatehouse Infantry/Archer Guards standing vigilantly inside the walls
    const gateGuardPositions: Array<{
      x: number;
      z: number;
      fx: number;
      fz: number;
      officer: boolean;
      unitClass: CombatUnitClass;
    }> = [
      { x: 1594.2, z: 1604.5, fx: 0, fz: 1, officer: false, unitClass: 'archer' },
      { x: 1605.8, z: 1604.5, fx: 0, fz: 1, officer: true, unitClass: 'infantry' },
    ];
    gateGuardPositions.forEach((cfg, idx) => {
      const customH = cfg.unitClass === 'cavalry' ? 3.35 : 3.05;
      const s = buildSoldier(cfg.unitClass, cfg.officer, false, customH);
      s.group.position.set(cfg.x, this.getCitadelSurfaceY(cfg.x, cfg.z), cfg.z);
      livingGroup.add(s.group);
      this.staticGateGuards.push({
        group: s.group,
        cavalryRig: s.cavalryRig,
        troopRig: s.troopRig,
        unitClass: s.unitClass,
        forwardX: cfg.fx,
        forwardZ: cfg.fz,
        phase: idx * 0.9,
      });
    });

    // A1. 8-Unit Combined-Arms Courtyard Drill Squad in Opposing Ranks on the Central Inner Plaza
    const drillRowClasses: Array<{ z: number; west: CombatUnitClass; east: CombatUnitClass }> = [
      { z: 1620.5, west: 'infantry', east: 'infantry' },
      { z: 1623.5, west: 'cavalry', east: 'cavalry' },
      { z: 1626.5, west: 'archer', east: 'archer' },
      { z: 1629.5, west: 'infantry', east: 'archer' },
    ];
    drillRowClasses.forEach((rowCfg, rIdx) => {
      // West rank facing East (+X)
      const westH = rowCfg.west === 'cavalry' ? 3.45 : 3.15;
      const west = buildSoldier(rowCfg.west, rIdx === 0, rIdx === 0, westH);
      west.group.position.set(1595.2, baseY, rowCfg.z);
      livingGroup.add(west.group);
      this.plazaDrillSquad.push({
        group: west.group,
        cavalryRig: west.cavalryRig,
        troopRig: west.troopRig,
        unitClass: west.unitClass,
        homeX: 1595.2,
        homeZ: rowCfg.z,
        facingX: 1,
        facingZ: 0,
        rankSide: -1,
        phase: rIdx * 0.65,
      });

      // East rank facing West (-X)
      const eastH = rowCfg.east === 'cavalry' ? 3.45 : 3.15;
      const east = buildSoldier(rowCfg.east, rIdx === 0, false, eastH);
      east.group.position.set(1604.8, baseY, rowCfg.z);
      livingGroup.add(east.group);
      this.plazaDrillSquad.push({
        group: east.group,
        cavalryRig: east.cavalryRig,
        troopRig: east.troopRig,
        unitClass: east.unitClass,
        homeX: 1604.8,
        homeZ: rowCfg.z,
        facingX: -1,
        facingZ: 0,
        rankSide: 1,
        phase: rIdx * 0.65 + 0.35,
      });
    });

    // A2. Inner-Courtyard Citadel Garrison Patrols (strictly INSIDE the stone walls, never wandering outside)
    const patrolRoutes: Array<{
      waypoints: Array<[number, number]>;
      speed: number;
      progress: number;
      officer: boolean;
      unitClass: CombatUnitClass;
    }> = [
      {
        waypoints: [
          [1586.0, 1612.0],
          [1586.0, 1636.0],
          [1614.0, 1636.0],
          [1614.0, 1612.0],
          [1586.0, 1612.0],
        ],
        speed: 0.044,
        progress: 0.08,
        officer: true,
        unitClass: 'cavalry',
      },
      {
        waypoints: [
          [1616.0, 1614.0],
          [1616.0, 1635.0],
          [1584.0, 1635.0],
          [1584.0, 1614.0],
          [1616.0, 1614.0],
        ],
        speed: 0.04,
        progress: 0.36,
        officer: false,
        unitClass: 'archer',
      },
      {
        waypoints: [
          [1591.5, 1616.0],
          [1591.5, 1637.5],
          [1608.5, 1637.5],
          [1608.5, 1616.0],
          [1591.5, 1616.0],
        ],
        speed: 0.038,
        progress: 0.64,
        officer: false,
        unitClass: 'infantry',
      },
      {
        waypoints: [
          [1610.0, 1637.0],
          [1590.0, 1637.0],
          [1590.0, 1615.0],
          [1610.0, 1615.0],
          [1610.0, 1637.0],
        ],
        speed: 0.042,
        progress: 0.82,
        officer: true,
        unitClass: 'cavalry',
      },
    ];

    for (let i = 0; i < patrolRoutes.length; i++) {
      const pr = patrolRoutes[i];
      const s = buildSoldier(pr.unitClass, pr.officer, pr.officer && i === 0);
      s.group.position.set(
        pr.waypoints[0][0],
        this.getCitadelSurfaceY(pr.waypoints[0][0], pr.waypoints[0][1]),
        pr.waypoints[0][1]
      );
      livingGroup.add(s.group);
      this.gatePatrolUnits.push({
        ...s,
        waypoints: pr.waypoints,
        speed: pr.speed,
        progress: pr.progress,
        phase: i * 1.4,
      });
    }

    // B. Pre-allocated 5-Unit Combined-Arms Reinforcement Squad Pool (musters inside courtyard up to inner gate)
    const squadFormationSlots: Array<{ x: number; z: number; unitClass: CombatUnitClass }> = [
      { x: 0, z: 0, unitClass: 'infantry' },
      { x: -1.65, z: -1.7, unitClass: 'cavalry' },
      { x: 1.65, z: -1.7, unitClass: 'cavalry' },
      { x: -1.5, z: -3.4, unitClass: 'archer' },
      { x: 1.5, z: -3.4, unitClass: 'archer' },
    ];
    for (let q = 0; q < 4; q++) {
      const squadSoldiers: Array<{
        group: THREE.Group;
        cavalryRig: CavalryGateGuardInstance | null;
        troopRig: TroopUnit3DInstance | null;
        unitClass: CombatUnitClass;
        offsetX: number;
        offsetZ: number;
        phase: number;
      }> = [];
      for (let k = 0; k < squadFormationSlots.length; k++) {
        const slotCfg = squadFormationSlots[k];
        const s = buildSoldier(slotCfg.unitClass, k === 0, k === 0);
        s.group.visible = false;
        livingGroup.add(s.group);
        squadSoldiers.push({
          ...s,
          offsetX: slotCfg.x,
          offsetZ: slotCfg.z,
          phase: k * 1.05 + q * 0.7,
        });
      }
      this.trainSquadPool.push({
        active: false,
        progress: 0,
        waypoints: [
          [1600, 1608],
          [1600, 1622],
          [1600, 1636],
        ],
        soldiers: squadSoldiers,
      });
    }

    // Pre-allocated Footstep Dust Puff Pool (for marching gate squads & patrols)
    const dustGeo = new THREE.DodecahedronGeometry(0.42, 0);
    for (let i = 0; i < 28; i++) {
      const dMat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xd6c29f : 0xc2ab84,
        roughness: 0.96,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const dMesh = new THREE.Mesh(dustGeo, dMat);
      dMesh.visible = false;
      dMesh.castShadow = false;
      dMesh.receiveShadow = false;
      livingGroup.add(dMesh);
      this.dustPool.push({
        mesh: dMesh,
        mat: dMat,
        active: false,
        life: 0,
        maxLife: 0.85,
        vx: 0,
        vy: 0.75,
        vz: 0,
        baseScale: 0.65,
      });
    }

    // C. Strolling Villagers on the Outer Gate Road & Production Yard (staying off water moat!)
    const villagerRoutes: Array<{ waypoints: Array<[number, number]>; speed: number; progress: number }> = [
      {
        waypoints: [
          [1603.5, 1668],
          [1603.5, 1708],
          [1618, 1708],
          [1618, 1676],
          [1603.5, 1668],
        ],
        speed: 0.036,
        progress: 0.12,
      },
      {
        waypoints: [
          [1618, 1676],
          [1618, 1724],
          [1604, 1724],
          [1604, 1676],
          [1618, 1676],
        ],
        speed: 0.033,
        progress: 0.48,
      },
      {
        waypoints: [
          [1602.5, 1668],
          [1602.5, 1738],
          [1604.5, 1738],
          [1604.5, 1668],
          [1602.5, 1668],
        ],
        speed: 0.038,
        progress: 0.77,
      },
      {
        waypoints: [
          [1584, 1692],
          [1603, 1692],
          [1603, 1648],
          [1601, 1668],
          [1584, 1692],
        ],
        speed: 0.035,
        progress: 0.31,
      },
    ];
    for (let i = 0; i < villagerRoutes.length; i++) {
      const vr = villagerRoutes[i];
      const v = buildVillager(i);
      v.group.position.set(
        vr.waypoints[0][0],
        this.getCitadelSurfaceY(vr.waypoints[0][0], vr.waypoints[0][1]),
        vr.waypoints[0][1]
      );
      livingGroup.add(v.group);
      this.villagerUnits.push({
        ...v,
        waypoints: vr.waypoints,
        speed: vr.speed,
        progress: vr.progress,
        phase: i * 1.9,
      });
    }

    // D. Animated 8-Way Villager Carters hauling harvest carts along Outer Gate Road & across Moat Bridge
    const buildHarvestCarter = () => {
      const cartGroup = new THREE.Group();

      const shadowDisc = new THREE.Mesh(guardShadowGeo, guardShadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.025;
      shadowDisc.scale.set(1.45, 0.95, 1);
      cartGroup.add(shadowDisc);

      const baseHeight = 2.85;
      const initMat =
        this.carterPool?.getIdleFallbackMaterial() ||
        new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthWrite: false });
      const sprite = new THREE.Sprite(initMat);
      sprite.center.set(0.5, 0);
      sprite.position.y = 0.065;
      sprite.scale.set(baseHeight * UNIT_FRAME_SPECS.carter.aspect, baseHeight, 1);
      sprite.renderOrder = 11;
      sprite.frustumCulled = false;
      cartGroup.add(sprite);
      carterSprites.push(sprite);

      return { group: cartGroup, sprite };
    };

    const cartConfigs: Array<{ waypoints: Array<[number, number]>; speed: number; progress: number }> = [
      {
        waypoints: [
          [1602.4, 1646],
          [1602.4, 1740],
          [1618, 1740],
          [1618, 1676],
          [1602.4, 1668],
          [1602.4, 1646],
        ],
        speed: 0.022,
        progress: 0.05,
      },
      {
        waypoints: [
          [1597.6, 1740],
          [1597.6, 1646],
          [1602.4, 1646],
          [1602.4, 1740],
          [1597.6, 1740],
        ],
        speed: 0.021,
        progress: 0.55,
      },
    ];
    for (let i = 0; i < cartConfigs.length; i++) {
      const cc = cartConfigs[i];
      const cart = buildHarvestCarter();
      cart.group.position.set(
        cc.waypoints[0][0],
        this.getCitadelSurfaceY(cc.waypoints[0][0], cc.waypoints[0][1]),
        cc.waypoints[0][1]
      );
      livingGroup.add(cart.group);
      this.harvestCartUnits.push({
        ...cart,
        waypoints: cc.waypoints,
        speed: cc.speed,
        progress: cc.progress,
        phase: i * 1.8,
      });
    }

    // E. Pre-allocated Warm Chimney Smoke Puff Pool (zero runtime material/geometry allocations)
    const smokeGeo = new THREE.DodecahedronGeometry(0.45, 1);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xf5efe6 : 0xe2e8f0,
        roughness: 0.95,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      livingGroup.add(mesh);
      this.smokePool.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 2.6,
        vx: 0,
        vy: 1.6,
        vz: 0,
        baseScale: 0.7,
      });
    }

    // F. Floating Fireflies near Vegetable Gardens, Maples, and Shrines
    const fireflyCenters: Array<[number, number, number]> = [
      [1565, baseY + 1.8, 1569],
      [1635, baseY + 1.8, 1569],
      [1561, baseY + 1.8, 1631],
      [1639, baseY + 1.8, 1631],
      [1618, baseY + 3.2, 1588],
      [1634, baseY + 3.2, 1588],
      [1618, baseY + 3.2, 1614],
      [1634, baseY + 3.2, 1614],
      [1627, baseY + 1.8, 1654],
      [1627, baseY + 1.8, 1695],
      [1573, baseY + 1.8, 1695],
    ];
    const fireflyCount = 66;
    const fPositions = new Float32Array(fireflyCount * 3);
    this.fireflyBasePos = new Float32Array(fireflyCount * 3);
    this.fireflyPhase = new Float32Array(fireflyCount);

    for (let i = 0; i < fireflyCount; i++) {
      const anchor = fireflyCenters[i % fireflyCenters.length];
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 1.4 + ((i * 7) % 5) * 0.75;
      const bx = anchor[0] + Math.cos(ang) * rad;
      const by = anchor[1] + ((i % 4) - 1) * 0.65;
      const bz = anchor[2] + Math.sin(ang) * rad;
      this.fireflyBasePos[i * 3] = bx;
      this.fireflyBasePos[i * 3 + 1] = by;
      this.fireflyBasePos[i * 3 + 2] = bz;
      fPositions[i * 3] = bx;
      fPositions[i * 3 + 1] = by;
      fPositions[i * 3 + 2] = bz;
      this.fireflyPhase[i] = i * 0.85;
    }

    const fireflyGeo = new THREE.BufferGeometry();
    this.fireflyPosAttr = new THREE.BufferAttribute(fPositions, 3);
    fireflyGeo.setAttribute('position', this.fireflyPosAttr);

    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 64;
    glowCanvas.height = 64;
    const gCtx = glowCanvas.getContext('2d');
    if (gCtx) {
      const grad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255, 252, 200, 1)');
      grad.addColorStop(0.35, 'rgba(234, 248, 110, 0.85)');
      grad.addColorStop(1, 'rgba(190, 242, 100, 0)');
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, 64, 64);
    }
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    this.fireflyMat = new THREE.PointsMaterial({
      map: glowTex,
      color: 0xfef08a,
      size: 1.05,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.fireflyPoints = new THREE.Points(fireflyGeo, this.fireflyMat);
    this.fireflyPoints.renderOrder = 12;
    livingGroup.add(this.fireflyPoints);

    this.rootGroup.add(livingGroup);
  }

  /**
   * Exact walkable deck/bridge/ramp/staircase surface height inside the Citadel & outer district
   */
  private getCitadelSurfaceY(x: number, z: number): number {
    const baseY = 10.0;

    // 1. Southern Arched Stone Moat Bridge (Z = 1647.25..1664.75) + North/South Approach Ramps
    if (x >= 1593.5 && x <= 1606.5 && z >= 1643.8 && z <= 1668.2) {
      const bridgeDeckY = baseY + 0.58;
      if (z >= 1647.25 && z <= 1664.75) {
        return bridgeDeckY;
      }
      if (z < 1647.25) {
        const t = THREE.MathUtils.clamp((z - 1643.8) / (1647.25 - 1643.8), 0, 1);
        return THREE.MathUtils.lerp(baseY + 0.16, bridgeDeckY, t);
      }
      const t = THREE.MathUtils.clamp((1668.2 - z) / (1668.2 - 1664.75), 0, 1);
      return THREE.MathUtils.lerp(baseY + 0.1, bridgeDeckY, t);
    }

    // 2. Twin Interior Canal Footbridges (X = 1575 ± 2.8, X = 1625 ± 2.8) + South Ramps
    if ((Math.abs(x - 1575) <= 2.9 || Math.abs(x - 1625) <= 2.9) && z >= 1586.1 && z <= 1596.0) {
      const footbridgeY = baseY + 1.045;
      if (z <= 1592.3) {
        return footbridgeY;
      }
      const t = THREE.MathUtils.clamp((1596.0 - z) / (1596.0 - 1592.3), 0, 1);
      return THREE.MathUtils.lerp(baseY + 0.14, footbridgeY, t);
    }

    // 3. Central Grand Stone Staircase (X = 1593..1607, Z = 1586.2..1591.8)
    if (x >= 1593.0 && x <= 1607.0 && z >= 1586.2 && z <= 1591.8) {
      const t = THREE.MathUtils.clamp((1591.8 - z) / (1591.8 - 1586.2), 0, 1);
      return THREE.MathUtils.lerp(baseY + 0.16, baseY + 1.0, t);
    }

    // 4. Raised Royal Upper Terrace (Y = 11.0, Z = 1554.75..1586.25)
    if (x >= 1550.5 && x <= 1649.5 && z >= 1554.75 && z <= 1586.25) {
      if (z <= 1567 && (x <= 1569 || x >= 1631)) {
        return baseY + 1.07;
      }
      return baseY + 1.0;
    }

    // 5. Lower Courtyard Processional Axis, Crossway & Cobble Slab
    if (x >= 1593.75 && x <= 1606.25 && z >= 1590 && z <= 1646) {
      return baseY + 0.16;
    }
    if (x >= 1556 && x <= 1644 && z >= 1598.25 && z <= 1605.75) {
      return baseY + 0.14;
    }
    if (x >= 1548 && x <= 1652 && z >= 1554 && z <= 1646) {
      return baseY + 0.1;
    }

    // 6. Outer Approach Road & 20-Plot Side District Aprons
    if (x >= 1596.6 && x <= 1603.4 && z >= 1665 && z <= 1762) {
      return baseY + 0.1;
    }
    if (x >= 1549.75 && x <= 1650.25 && z >= 1665 && z <= 1762) {
      return baseY + 0.07;
    }

    return baseY;
  }

  /**
   * Sample a closed or open polyline waypoint path without allocating vectors
   */
  private sampleWaypointPath(
    waypoints: Array<[number, number]>,
    progress: number,
    outObj: THREE.Object3D
  ) {
    const segCount = waypoints.length - 1;
    if (segCount <= 0) return;
    const clamped = Math.max(0, Math.min(0.9999, progress));
    const scaled = clamped * segCount;
    const idx = Math.min(segCount - 1, Math.floor(scaled));
    const localT = scaled - idx;
    const p0 = waypoints[idx];
    const p1 = waypoints[idx + 1];
    const nx = p0[0] + (p1[0] - p0[0]) * localT;
    const nz = p0[1] + (p1[1] - p0[1]) * localT;
    outObj.position.set(nx, this.getCitadelSurfaceY(nx, nz), nz);
    const dx = p1[0] - p0[0];
    const dz = p1[1] - p0[1];
    if (dx * dx + dz * dz > 0.0001) {
      outObj.rotation.y = Math.atan2(dx, dz);
    }
  }

  /**
   * Spawn a trained 5-unit bannered reinforcement squad marching out from inside the Castle Gate
   */
  public dispatchTrainedTroops(slotIndex: number, count: number) {
    let squad = this.trainSquadPool.find((s) => !s.active);
    if (!squad) {
      squad = this.trainSquadPool[0];
    }
    if (!squad) return;

    const plot = this.plots[slotIndex];
    const laneOffset = ((slotIndex % 3) - 1) * 1.35;
    squad.active = true;
    squad.progress = 0;
    squad.waypoints = [
      [1600 + laneOffset * 0.35, 1612],
      [1600 + laneOffset * 0.45, 1632],
      [1600 + laneOffset * 0.55, 1646],
      [1599 + laneOffset, 1694],
      [1598 + laneOffset, 1756],
    ];
    for (let i = 0; i < squad.soldiers.length; i++) {
      const s = squad.soldiers[i];
      const sx = squad.waypoints[0][0] + s.offsetX;
      const sz = squad.waypoints[0][1] + s.offsetZ;
      s.group.visible = true;
      s.group.position.set(sx, this.getCitadelSurfaceY(sx, sz), sz);
    }

    if (plot) {
      this.triggerPopAnimation(plot.plotId);
    }
    const fxPos = new THREE.Vector3(1600, 15.2, 1646);
    this.onMergeEffect?.(
      fxPos,
      `🗡️ +${count.toLocaleString()} TROOPS MARCHING FROM GATE!`,
      '#4ade80'
    );
  }

  public setCourtyardDrillState(mode: 'auto' | UnitAnimState) {
    this.drillMode = mode;
    if (mode !== 'auto') {
      this.battleTestTimer = 0;
    }
    const modeLabel =
      mode === 'auto'
        ? 'AUTO GARRISON ROTATION'
        : mode === 'idle'
          ? 'IDLE GUARD STANCE'
          : mode === 'walk'
            ? 'PLAZA MARCH DRILL'
            : mode === 'attack'
              ? 'COMBAT WEAPON DRILL'
              : mode === 'mine'
                ? 'MINING & FORGE DRILL'
                : 'WAR CRY RALLY';
    this.onMergeEffect?.(new THREE.Vector3(1600, 14.5, 1625), `🗡️ ${modeLabel}`, '#fde047');
  }

  public triggerBattleTest() {
    this.drillMode = 'auto';
    this.battleTestTimer = this.battleTestDurationSec;
    this.battleTestLastStrike = -1;
    this.onMergeEffect?.(
      new THREE.Vector3(1600, 14.8, 1625),
      '⚔️ COURTYARD BATTLE TEST STARTED!',
      '#f97316'
    );
  }

  /**
   * Frame animation update for 3D courtyard buildings (waterwheels, rings, banners, shadows, pop-in scale, living kingdom details)
   */
  public update(
    delta: number,
    elapsed: number,
    shadowState?: ShadowProjectionState,
    camBasis?: {
      camForwardX: number;
      camForwardZ: number;
      camRightX: number;
      camRightZ: number;
    }
  ) {
    const camForwardX = camBasis?.camForwardX ?? 0;
    const camForwardZ = camBasis?.camForwardZ ?? -1;
    const camRightX = camBasis?.camRightX ?? 1;
    const camRightZ = camBasis?.camRightZ ?? 0;

    if (shadowState) {
      this.radialShadowMat.opacity = shadowState.contactOpacity;
      this.octagonalShadowMat.opacity = Math.min(0.84, shadowState.contactOpacity * 1.06);
      syncContactShadowEntries(this.contactShadowEntries, shadowState);
    }
    // Animate pulsing rings on selected & merge-candidate plots
    this.plotHighlightRingsMap.forEach((ring) => {
      if (ring.visible) {
        const pulse = 1.0 + Math.sin(elapsed * 5.5) * 0.06;
        ring.scale.set(pulse, pulse, 1);
      }
    });

    // Animate cached 3D building parts without scene graph traversal
    for (let i = 0; i < this.animWaterwheels.length; i++) {
      this.animWaterwheels[i].rotation.x += delta * 2.2;
    }
    for (let i = 0; i < this.animWardRings.length; i++) {
      this.animWardRings[i].rotation.z += delta * 0.65;
    }
    for (let i = 0; i < this.animBlessingRings.length; i++) {
      this.animBlessingRings[i].rotation.z -= delta * 0.55;
    }
    for (let i = 0; i < this.animDragonBanners.length; i++) {
      const b = this.animDragonBanners[i];
      b.obj.rotation.y = Math.sin(elapsed * 3.4 + b.phase) * 0.18;
    }
    for (let i = 0; i < this.animPrayerFlags.length; i++) {
      this.animPrayerFlags[i].rotation.z = Math.sin(elapsed * 4.0) * 0.1;
    }
    for (let i = 0; i < this.animMapleCanopies.length; i++) {
      const mc = this.animMapleCanopies[i];
      mc.obj.rotation.z = mc.baseRotZ + Math.sin(elapsed * 1.55 + mc.phase) * 0.032;
    }

    // Process elastic scale-pop animations preserving tier baseScale & breathing blend
    for (let i = this.activePopAnimations.length - 1; i >= 0; i--) {
      const anim = this.activePopAnimations[i];
      anim.elapsed += delta;
      const t = Math.min(1, anim.elapsed / anim.duration);
      const bounce = 1 + Math.sin(t * Math.PI) * 0.32;
      anim.group.userData.popBounce = bounce;
      if (!anim.group.userData.isPlotBuilding) {
        anim.group.scale.setScalar(anim.baseScale * bounce);
      }
      if (t >= 1) {
        anim.group.userData.popBounce = 1;
        if (!anim.group.userData.isPlotBuilding) {
          anim.group.scale.setScalar(anim.baseScale);
        }
        this.activePopAnimations.splice(i, 1);
      }
    }

    // Keep Royal Castle (Durbar) & Inner Citadel structures strictly upright & straight
    this.keepBodyGroup.scale.set(1, 1, 1);
    this.keepBodyGroup.rotation.set(0, 0, 0);

    // Subtle staggered breathing (strictly upright without tilt) for outer plot buildings
    for (let i = 0; i < this.animPlotBuildings.length; i++) {
      const pb = this.animPlotBuildings[i];
      const bounce = Number(pb.group.userData.popBounce || 1);
      const b = Math.sin(elapsed * pb.speed + pb.phase) * pb.breathAmp;
      const sXZ = pb.baseScale * bounce * (1 - b * 0.4);
      const sY = pb.baseScale * bounce * (1 + b);
      pb.group.scale.set(sXZ, sY, sXZ);
      pb.group.rotation.set(0, 0, 0);
    }

    let shouldLiftGate = false;

    for (let i = 0; i < this.cavalryGateGuards3D.length; i++) {
      const cg = this.cavalryGateGuards3D[i];
      updateCavalryGateGuardRig(cg.rig, elapsed, cg.phase, delta);
    }

    const toTroopMode = (st: UnitAnimState): TroopAnimMode =>
      st === 'attack'
        ? 'attack'
        : st === 'mine'
          ? 'mine'
          : st === 'rally'
            ? 'rally'
            : st === 'walk'
              ? 'walk'
              : 'idle';

    // Static Idle Gate & Terrace Guards (or synchronized with manual drillMode / victory rally)
    for (let i = 0; i < this.staticGateGuards.length; i++) {
      const g = this.staticGateGuards[i];
      let gState: UnitAnimState = 'idle';
      if (this.battleTestTimer > 0) {
        const testElapsed = this.battleTestDurationSec - this.battleTestTimer;
        gState = testElapsed >= 5.8 ? 'rally' : 'idle';
      } else if (this.drillMode !== 'auto') {
        gState = this.drillMode;
      }
      g.group.rotation.y = Math.atan2(g.forwardX, g.forwardZ);
      if (g.cavalryRig) {
        updateCavalryGateGuardRig(g.cavalryRig, elapsed, g.phase, delta, gState);
      } else if (g.troopRig) {
        updateTroopUnit3DRig(g.troopRig, elapsed, g.phase, delta, toTroopMode(gState));
      }
    }

    // 8-Unit Combined-Arms Courtyard Drill Squad (Auto sparring loop, manual pose lock, or 7.6s Battle Test)
    let battleElapsed = 0;
    let isBattleTestActive = false;
    if (this.battleTestTimer > 0) {
      isBattleTestActive = true;
      this.battleTestTimer = Math.max(0, this.battleTestTimer - delta);
      battleElapsed = this.battleTestDurationSec - this.battleTestTimer;

      if (battleElapsed >= 1.9 && battleElapsed <= 5.6) {
        const strikeBucket = Math.floor((battleElapsed - 1.9) / 1.15);
        if (strikeBucket !== this.battleTestLastStrike) {
          this.battleTestLastStrike = strikeBucket;
          const clashTexts = ['⚔️ KUKRI CLASH!', '🏹 LIMBU VOLLEY!', '🐎 THAKURI CHARGE!', '💥 CRITICAL HIT!'];
          const clashColors = ['#facc15', '#38bdf8', '#fb923c', '#f87171'];
          this.onMergeEffect?.(
            new THREE.Vector3(1600 + ((strikeBucket % 2) * 2 - 1) * 1.4, 14.2, 1624 + (strikeBucket % 3)),
            clashTexts[strikeBucket % clashTexts.length],
            clashColors[strikeBucket % clashColors.length]
          );
        }
      } else if (battleElapsed > 5.75 && this.battleTestLastStrike < 99) {
        this.battleTestLastStrike = 99;
        this.onMergeEffect?.(
          new THREE.Vector3(1600, 14.8, 1625),
          '🔥 GARRISON VICTORY RALLY!',
          '#4ade80'
        );
      }
    }

    let squadState: UnitAnimState = 'idle';
    if (isBattleTestActive) {
      if (battleElapsed < 1.8) squadState = 'walk';
      else if (battleElapsed < 5.75) squadState = 'attack';
      else squadState = 'rally';
    } else if (this.drillMode !== 'auto') {
      squadState = this.drillMode;
    } else {
      const cycle = elapsed % 9.5;
      if (cycle < 4.5) squadState = 'idle';
      else if (cycle < 7.5) squadState = 'attack';
      else squadState = 'rally';
    }

    const squadRate =
      squadState === 'attack'
        ? 12.2
        : squadState === 'walk'
          ? 10.2
          : squadState === 'mine'
            ? 8.8
            : squadState === 'rally'
              ? 8.5
              : 1.5;

    for (let i = 0; i < this.plazaDrillSquad.length; i++) {
      const u = this.plazaDrillSquad[i];
      let px = u.homeX;
      let pz = u.homeZ;
      let fx = u.facingX;
      let fz = u.facingZ;
      const rushSpan = u.unitClass === 'archer' ? 1.15 : 2.95;

      if (isBattleTestActive) {
        if (battleElapsed < 1.8) {
          const rush01 = Math.min(1, battleElapsed / 1.8);
          px = u.homeX - u.rankSide * (rush01 * rushSpan);
        } else if (battleElapsed < 5.75) {
          px = u.homeX - u.rankSide * rushSpan + (u.cavalryRig ? 0 : Math.sin(elapsed * 14 + u.phase) * 0.22);
        } else {
          const ret01 = Math.min(1, (battleElapsed - 5.75) / 1.8);
          px = u.homeX - u.rankSide * (rushSpan * (1 - ret01));
        }
      } else if (this.drillMode === 'walk') {
        const ang = elapsed * 1.15 + u.phase * 0.45;
        px = 1600 + Math.cos(ang) * (u.rankSide < 0 ? 4.4 : 2.6);
        pz = 1625 + Math.sin(ang) * 5.2;
        fx = -Math.sin(ang);
        fz = Math.cos(ang);
      }

      u.group.position.set(px, this.getCitadelSurfaceY(px, pz), pz);
      u.group.rotation.y = Math.atan2(fx, fz);
      if (u.cavalryRig) {
        updateCavalryGateGuardRig(u.cavalryRig, elapsed, u.phase, delta, squadState);
      } else if (u.troopRig) {
        updateTroopUnit3DRig(u.troopRig, elapsed, u.phase, delta, toTroopMode(squadState));
      }
    }

    // Continuous Gate Patrols
    for (let i = 0; i < this.gatePatrolUnits.length; i++) {
      const u = this.gatePatrolUnits[i];
      u.progress = (u.progress + delta * u.speed) % 1;
      this.sampleWaypointPath(u.waypoints, u.progress, u.group);
      if (Math.abs(u.group.position.z - 1646) < 22 && Math.abs(u.group.position.x - 1600) < 12) {
        shouldLiftGate = true;
      }
      if (u.cavalryRig) {
        updateCavalryGateGuardRig(u.cavalryRig, elapsed, u.phase, delta, 'walk');
      } else if (u.troopRig) {
        updateTroopUnit3DRig(u.troopRig, elapsed, u.phase, delta, 'walk');
      }
    }

    // 5-Unit Bannered Reinforcement Squads marching out the Castle Gate + Dust Trail
    this.dustSpawnTimer += delta;
    const emitDust = this.dustSpawnTimer >= 0.14;
    if (emitDust) this.dustSpawnTimer = 0;

    for (let q = 0; q < this.trainSquadPool.length; q++) {
      const sq = this.trainSquadPool[q];
      if (!sq.active) continue;
      sq.progress += delta * 0.13;
      if (sq.progress >= 1) {
        sq.active = false;
        for (let k = 0; k < sq.soldiers.length; k++) {
          sq.soldiers[k].group.visible = false;
        }
        continue;
      }
      for (let k = 0; k < sq.soldiers.length; k++) {
        const s = sq.soldiers[k];
        this.sampleWaypointPath(sq.waypoints, sq.progress, s.group);
        s.group.position.x += s.offsetX;
        s.group.position.z += s.offsetZ;
        s.group.position.y = this.getCitadelSurfaceY(s.group.position.x, s.group.position.z);
        if (Math.abs(s.group.position.z - 1646) < 24) {
          shouldLiftGate = true;
        }
        if (s.cavalryRig) {
          updateCavalryGateGuardRig(s.cavalryRig, elapsed, s.phase, delta, 'walk');
        } else if (s.troopRig) {
          updateTroopUnit3DRig(s.troopRig, elapsed, s.phase, delta, 'walk');
        }

        if (emitDust && (k === 0 || k === 3 || k === 4)) {
          for (let di = 0; di < this.dustPool.length; di++) {
            const d = this.dustPool[di];
            if (!d.active) {
              this.dustSeed++;
              d.active = true;
              d.life = 0;
              d.maxLife = 0.75 + (this.dustSeed % 3) * 0.12;
              d.vx = (((this.dustSeed * 17) % 10) - 5) * 0.14;
              d.vy = 0.75 + (this.dustSeed % 3) * 0.18;
              d.vz = -0.35 - (this.dustSeed % 3) * 0.12;
              d.baseScale = 0.65 + (this.dustSeed % 3) * 0.14;
              d.mesh.position.set(
                s.group.position.x,
                s.group.position.y + 0.22,
                s.group.position.z - 0.35
              );
              d.mesh.scale.setScalar(d.baseScale);
              d.mat.opacity = 0.56;
              d.mesh.visible = true;
              break;
            }
          }
        }
      }
    }

    // Smoothly hoist & lower Southern Gatehouse Wrought-Iron Portcullis
    if (this.gatePortcullisGroup) {
      this.gatePortcullisLift = THREE.MathUtils.damp(
        this.gatePortcullisLift,
        shouldLiftGate ? 1 : 0,
        shouldLiftGate ? 6.0 : 3.2,
        delta
      );
      this.gatePortcullisGroup.position.y = this.gatePortcullisLift * 6.8;
    }

    // Update pooled Marching Dust Puffs
    for (let i = 0; i < this.dustPool.length; i++) {
      const d = this.dustPool[i];
      if (!d.active) continue;
      d.life += delta;
      const t = d.life / d.maxLife;
      if (t >= 1) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      d.mesh.position.x += d.vx * delta;
      d.mesh.position.y += d.vy * delta;
      d.mesh.position.z += d.vz * delta;
      d.mesh.scale.setScalar(d.baseScale + t * 1.45);
      d.mat.opacity = Math.max(0, (1 - t) * 0.54);
    }

    // Villagers along the Outer Gate Road & Mill Yard
    for (let i = 0; i < this.villagerUnits.length; i++) {
      const v = this.villagerUnits[i];
      v.progress = (v.progress + delta * v.speed) % 1;
      this.sampleWaypointPath(v.waypoints, v.progress, v.group);
      const stride = Math.sin(elapsed * 7.5 + v.phase) * 0.42;
      v.leftLeg.rotation.x = stride;
      v.rightLeg.rotation.x = -stride;
      v.leftArm.rotation.x = -stride * 0.55;
      v.rightArm.rotation.x = stride * 0.55;
    }

    // Animated 8-Way Villager Carters hauling harvest carts along Outer Gate Road & Moat Bridge
    for (let i = 0; i < this.harvestCartUnits.length; i++) {
      const c = this.harvestCartUnits[i];
      c.progress = (c.progress + delta * c.speed) % 1;
      this.sampleWaypointPath(c.waypoints, c.progress, c.group);
      if (this.carterPool) {
        const rotY = c.group.rotation.y;
        const cDir = resolveCameraRelativeDirection8(
          Math.sin(rotY),
          Math.cos(rotY),
          camForwardX,
          camForwardZ,
          camRightX,
          camRightZ
        );
        const mat = this.carterPool.getMaterial('walk', cDir, elapsed * 7.2 + c.phase);
        if (mat) c.sprite.material = mat;
      }
    }

    // Warm Chimney Smoke Wisps from Active Mill Furnaces & Keep Hearth
    if (this.animSmokeVents.length > 0) {
      this.smokeSpawnTimer += delta;
      if (this.smokeSpawnTimer >= 0.24) {
        this.smokeSpawnTimer = 0;
        let slot: (typeof this.smokePool)[number] | null = null;
        for (let i = 0; i < this.smokePool.length; i++) {
          if (!this.smokePool[i].active) {
            slot = this.smokePool[i];
            break;
          }
        }
        if (slot) {
          const vent = this.animSmokeVents[this.smokeEmitterIdx % this.animSmokeVents.length];
          this.smokeEmitterIdx++;
          vent.getWorldPosition(this._tempVentPos);
          slot.active = true;
          slot.life = 0;
          slot.maxLife = 2.4 + (this.smokeEmitterIdx % 3) * 0.35;
          slot.vx = 0.28 + Math.sin(elapsed * 0.8 + this.smokeEmitterIdx) * 0.14;
          slot.vy = 1.55 + (this.smokeEmitterIdx % 4) * 0.18;
          slot.vz = -0.18 + Math.cos(elapsed * 0.7 + this.smokeEmitterIdx) * 0.12;
          slot.baseScale = 0.65 + (this.smokeEmitterIdx % 3) * 0.15;
          slot.mesh.position.copy(this._tempVentPos);
          slot.mesh.scale.setScalar(slot.baseScale);
          slot.mat.opacity = 0.52;
          slot.mesh.visible = true;
        }
      }
    }

    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.life += delta;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * delta;
      p.mesh.position.y += p.vy * delta;
      p.mesh.position.z += p.vz * delta;
      p.mesh.rotation.y += delta * 0.9;
      const sc = p.baseScale + t * 1.45;
      p.mesh.scale.setScalar(sc);
      p.mat.opacity = Math.max(0, Math.sin(t * Math.PI) * 0.48);
    }

    // Floating Fireflies near Vegetable Gardens, Maples, and Shrines
    if (this.fireflyPosAttr && this.fireflyMat) {
      const arr = this.fireflyPosAttr.array as Float32Array;
      const count = this.fireflyPhase.length;
      for (let i = 0; i < count; i++) {
        const ph = this.fireflyPhase[i];
        const i3 = i * 3;
        arr[i3] = this.fireflyBasePos[i3] + Math.sin(elapsed * 1.35 + ph) * 1.15;
        arr[i3 + 1] = this.fireflyBasePos[i3 + 1] + Math.sin(elapsed * 1.9 + ph * 1.3) * 0.58;
        arr[i3 + 2] = this.fireflyBasePos[i3 + 2] + Math.cos(elapsed * 1.15 + ph * 0.8) * 1.15;
      }
      this.fireflyPosAttr.needsUpdate = true;
      this.fireflyMat.opacity = 0.62 + Math.sin(elapsed * 2.8) * 0.24;
    }
  }

  public dispose() {
    for (const oldPick of this.cavalryGuardPickables) {
      const idx = this.pickableObjects.indexOf(oldPick);
      if (idx !== -1) this.pickableObjects.splice(idx, 1);
    }
    this.cavalryGuardPickables = [];
    this.cavalryGuardLabelsMap.forEach((sprite) => {
      sprite.material.map?.dispose();
      sprite.material.dispose();
    });
    this.cavalryGuardLabelsMap.clear();
    this.cavalryGuardHitGeo?.dispose();
    this.cavalryGuardHitGeo = null;
    this.cavalryGuardHitMat?.dispose();
    this.cavalryGuardHitMat = null;
    this.cavalryGateGuardFactory?.dispose();
    this.cavalryGateGuardFactory = null;
    this.troopUnit3DFactory?.dispose();
    this.troopUnit3DFactory = null;
    this.plotBuildingSlots.clear();
    this.customBuildingTemplates.forEach((tmpl) => disposeNormalized3DSubtree(tmpl));
    this.customBuildingTemplates.clear();
    this.cavalryGateGuards3D = [];
    this.carterPool?.dispose();
    this.carterPool = null;
  }
}
