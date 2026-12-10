import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  TerrainGenerator,
  TerrainBiomeType,
  TerrainLodMode,
  HexTileData,
} from './TerrainGenerator';
import { CameraController } from './CameraController';
import {
  RESERVED_PLOTS,
  STRATEGIC_DISTANCE_LINKS,
  WORLD_MONSTERS,
  WORLD_RESOURCES,
  WORLD_BOUNDS,
  NILE_HIGHWAY_BRIDGES,
  WorldEntity,
  EntityAction,
  CastleSpawnData,
  PlayerAllianceIdentity,
  generateRandomCastles,
  pickValidCastleCoordinate,
  getNileChannelsAtZ,
} from './WorldCoordinates';
import {
  ASSET_3D_SLOT_CATALOG,
  ASSET_3D_SLOT_MAP,
  Asset3DSlotStatus,
  Asset3DStatusMap,
  Custom3DModelSlotId,
  LOCAL_CAVALRY_GLB_URL,
  LOCAL_RODIN_CASTLE_GLB_URL,
  clearCustomAssetGlb,
  loadAllCustomAssetRecords,
  loadCustomAssetGlb,
  loadCustomCastleGlb,
  loadCustomCavalryGlb,
  saveCustomAssetGlb,
  saveCustomAssetGlbFromUrl,
} from '../services/customCastleModelStore';
import {
  getEnemyCastleMaxHp,
  loadAllianceIdentity,
  MAGAR_PROGRESSION_SPECS,
  TroopLevel,
} from './NepaleseBalanceConfig';
import {
  getMonsterArtConfig,
  MonsterArchetypeKey,
} from './MonsterArtwork';
import {
  CombatUnitClass,
  createUnitMaterialPool,
  resolveCameraRelativeDirection8,
  UNIT_FRAME_SPECS,
  UnitAnimState,
  UnitMaterialPool,
} from './UnitSpriteAtlases';
import { getSharedHeroDirectionalTextures } from './HeroArtwork';
import {
  CavalryGateGuardFactory,
  CavalryGateGuardInstance,
  GateGuardFaction,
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
  Monster3DFactory,
  Monster3DInstance,
  updateMonster3DRig,
} from './vfx/Monster3DRig';
import {
  disposeNormalized3DSubtree,
  isValidGlbOrGltfBuffer,
  normalizeCustom3DScene,
} from './vfx/CustomModelNormalizer';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  createStoneBrickTexture,
  createWoodPlankTexture,
  createRoofTileTexture,
  createIceSpikeTexture,
  createDragonBannerTexture,
  createPrayerFlagTexture,
  createGraniteQuarryTexture,
  createTimberBarkTexture,
  createLogEndGrainTexture,
  createFarmlandSoilTexture,
  createWheatCropTexture,
  createGoldOreRockTexture,
  createCastlePlasterTexture,
  createHimalayanAshlarStoneTexture,
  createHimalayanAshlarNormalMap,
  createPagodaShingleRoofTexture,
  createPagodaRoofNormalMap,
  createNewariWhitePlasterTexture,
  createNewariCarvedWoodDoorTexture,
  createNepaleseCrestBannerTexture,
  createNepaleseDoublePennantTexture,
  createCrimsonTempleDrapeTexture,
} from './proceduralTextures';
import {
  InsideKingdom3D,
  InsideKingdomSnapshot,
  InsideKingdomState,
  MergeBuildingCategory,
  KingdomMergePlot,
} from './InsideKingdom3D';
import { VFXManager } from './vfx/VFXManager';
import { EnvironmentAnimationManager, TimeOfDayMode } from './vfx/EnvironmentAnimationManager';
import {
  BarrierFactionColorKey,
  ProtectionBarrierInstance,
  createProtectionBarrier,
  disposeProtectionBarrier,
  setBarrierFaction,
  triggerBarrierImpact,
  updateProtectionBarrier,
} from './vfx/ProtectionBarrierShader';
import { BuiltUnitRig, createProceduralUnitRig } from './vfx/ProceduralRigLibrary';
import type { ZoomLodLevel } from './vfx/AnimationController';
import {
  ContactShadowEntry,
  ShadowProjectionState,
  createContactShadowMaterial,
  createFlatContactShadow,
  createTerrainConformedContactShadow,
  syncContactShadowEntries,
} from './shadows';

export interface WorldMapOptions {
  container: HTMLElement;
  onCameraUpdate?: (info: {
    x: number;
    y: number;
    z: number;
    zoom: number;
    yaw: number;
    minZoom?: number;
    maxZoom?: number;
  }) => void;
  onSelectEntity?: (entity: WorldEntity | null, screenPos: { x: number; y: number } | null) => void;
  onAddCombatFloater?: (text: string, color: string, x: number, y: number) => void;
  onArmyStatusUpdate?: (desc: string, progress: number, timerText: string, armyPos?: [number, number, number]) => void;
  onHarvestReward?: (resourceType: string, amount: number) => void;
  onMonsterDefeated?: (monster: WorldEntity) => void;
  onStructureConquered?: (entity: WorldEntity, buffLabel: string) => void;
  onEnemyCastleDefeated?: (castleEntity: WorldEntity) => void;
  onBulletNotify?: (msg: { text: string; category: 'attack' | 'conquest' | 'monster' | 'rally' }) => void;
  onEnterKingdom?: () => void;
  onInsideKingdomStateChange?: (state: InsideKingdomState) => void;
  onInnerKingdomPlotActivate?: (plotId: string, category: MergeBuildingCategory | 'keep') => void;
  onCastlesUpdated?: (castles: CastleSpawnData[]) => void;
  onCastleModelStatusChange?: (status: { source: 'custom' | 'local' | 'procedural'; fileName?: string }) => void;
  onCavalryModelStatusChange?: (status: { source: 'custom' | 'local' | 'procedural'; fileName?: string }) => void;
  onAsset3DStatusChange?: (statusMap: Asset3DStatusMap) => void;
  onSceneReady?: () => void;
  initialSceneMode?: 'world' | 'kingdom';
  initialPowerSaveMode?: boolean;
}

let cachedSoftwareWebGL: boolean | null = null;
function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareWebGL !== null) return cachedSoftwareWebGL;
  try {
    const probeCanvas = document.createElement('canvas');
    const probe =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!probe) {
      cachedSoftwareWebGL = true;
      return true;
    }
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param) || '');
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareWebGL = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    cachedSoftwareWebGL = false;
  }
  return cachedSoftwareWebGL;
}

/**
 * Procedural Painted Himalayan Mountain Skyline Texture
 */
function createHimalayanSkylineTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  // 1. Sky Gradient: Crisp azure to warm golden horizon
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 380);
  skyGrad.addColorStop(0, '#0f2942');
  skyGrad.addColorStop(0.35, '#1d4ed8');
  skyGrad.addColorStop(0.68, '#38bdf8');
  skyGrad.addColorStop(0.88, '#bae6fd');
  skyGrad.addColorStop(1.0, '#fef08a');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Morning sun disk
  const sunGrad = ctx.createRadialGradient(750, 160, 5, 750, 160, 80);
  sunGrad.addColorStop(0, '#fffbeb');
  sunGrad.addColorStop(0.3, '#fef08a');
  sunGrad.addColorStop(0.8, 'rgba(253, 224, 71, 0.25)');
  sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(750, 160, 80, 0, Math.PI * 2);
  ctx.fill();

  // 2. Distant Lush Emerald Highland Ridges (No snow)
  ctx.fillStyle = '#3b6e4c';
  ctx.beginPath();
  ctx.moveTo(0, 360);
  for (let x = 0; x <= 1024; x += 16) {
    const peak1 = Math.sin(x * 0.014) * 78;
    const peak2 = Math.cos(x * 0.036) * 44;
    const peak3 = Math.sin(x * 0.09) * 18;
    const y = 250 - (peak1 + peak2 + peak3);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(1024, 512);
  ctx.lineTo(0, 512);
  ctx.closePath();
  ctx.fill();

  // Shaded emerald slopes
  ctx.fillStyle = 'rgba(29, 78, 52, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, 360);
  for (let x = 0; x <= 1024; x += 16) {
    const y = 268 - (Math.sin(x * 0.014 + 0.5) * 68 + Math.cos(x * 0.04) * 34);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(1024, 512);
  ctx.lineTo(0, 512);
  ctx.closePath();
  ctx.fill();

  // 3. Mid-range Forested Ridges
  ctx.fillStyle = '#1b4332';
  ctx.beginPath();
  ctx.moveTo(0, 390);
  for (let x = 0; x <= 1024; x += 24) {
    const y = 328 - (Math.sin(x * 0.024) * 42 + Math.cos(x * 0.056) * 22);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(1024, 512);
  ctx.lineTo(0, 512);
  ctx.closePath();
  ctx.fill();

  // 4. Warm Horizon Atmospheric Haze
  const mistGrad = ctx.createLinearGradient(0, 320, 0, 512);
  mistGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
  mistGrad.addColorStop(0.55, 'rgba(198, 223, 238, 0.5)');
  mistGrad.addColorStop(1, 'rgba(184, 216, 235, 0.92)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, 320, 1024, 192);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

export class WorldMap {
  public scene!: THREE.Scene;
  public renderer!: THREE.WebGLRenderer;
  public terrainGenerator: TerrainGenerator | null = null;
  public cameraController!: CameraController;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private container: HTMLElement;
  private animFrameId = 0;
  private clock = new THREE.Clock();

  // Object Groups
  public buildingsGroup = new THREE.Group();
  public castlesGroup = new THREE.Group();
  public strategicLinesGroup = new THREE.Group();
  public monstersGroup = new THREE.Group();
  public resourcesGroup = new THREE.Group();
  public armyGroup = new THREE.Group();
  public alliedRallyGroup = new THREE.Group();
  public atmosphereGroup = new THREE.Group();

  // Dynamic Animated Combined-Arms Sprite Battalion (Magar Infantry, Limbu Archer, Thakuri Cavalry)
  private playerUnitPools: Partial<Record<CombatUnitClass, UnitMaterialPool>> = {};
  private alliedUnitPools: Partial<Record<CombatUnitClass, UnitMaterialPool>> = {};
  private courtyardWorldUnitPools: Partial<Record<CombatUnitClass, UnitMaterialPool>> = {};
  private warriorPlaceholderMat: THREE.SpriteMaterial | null = null;
  private armyBattalionRingMat: THREE.MeshBasicMaterial | null = null;
  private armyBattalionChevronMat: THREE.MeshBasicMaterial | null = null;
  private victoryRallyTimer = 0;
  private armyWarriorSprites: Array<{
    warriorGroup: THREE.Group;
    sprite: THREE.Sprite;
    cavalryRig: CavalryGateGuardInstance | null;
    troopRig: TroopUnit3DInstance | null;
    isFrontVanguard: boolean;
    baseHeight: number;
    idx: number;
    unitClass: CombatUnitClass;
  }> = [];
  private currentArmyTroopKey = '';
  private armyFacingEast = false;
  private currentArmyTier: TroopLevel = 3;
  private currentArmyHeroId: string | null = null;
  private currentArmyHeroCrestColor = '#facc15';
  private armyHeroGroup: THREE.Group | null = null;
  private armyHeroSprite: THREE.Sprite | null = null;
  private armyHeroSpriteMatWest: THREE.SpriteMaterial | null = null;
  private armyHeroSpriteMatEast: THREE.SpriteMaterial | null = null;
  private armyHeroAspect = 0.78;
  private armyBannerBeaconMat: THREE.MeshStandardMaterial | null = null;
  private armyCommanderRingMat: THREE.MeshBasicMaterial | null = null;
  private armyCommanderRing: THREE.Mesh | null = null;
  private alliedWarriorSprites: Array<{
    sprite: THREE.Sprite;
    baseHeight: number;
    unitClass: CombatUnitClass;
  }> = [];

  // Randomized Castles (My Castle + 10 Alliance Member Castles + 6 Enemy Castles)
  public castlesList: CastleSpawnData[] = [];
  private castlePickables: THREE.Object3D[] = [];
  private starterResourcePickables: THREE.Object3D[] = [];
  private starterResourceGroups: THREE.Group[] = [];
  private starterResourceIds: string[] = [];

  // Shared realistic PBR materials cache for castles and resource sites
  private sharedMats: Record<string, THREE.Material> | null = null;

  // Pickables & Entities map
  private pickableObjects: THREE.Object3D[] = [];
  public entitiesMap = new Map<string, WorldEntity>();
  private monsterMeshesMap = new Map<string, THREE.Group>();
  private resourceMeshesMap = new Map<string, THREE.Group>();
  private buildingMeshesMap = new Map<string, THREE.Group>();
  private barrierMeshesMap = new Map<string, THREE.Mesh>();
  private shaderBarrierMap = new Map<string, ProtectionBarrierInstance>();
  public vfxManager!: VFXManager;
  public environmentManager!: EnvironmentAnimationManager;
  private vanguard3DRig: BuiltUnitRig | null = null;
  private lastVanguardState: 'IDLE' | 'MARCH' | 'ATTACK' | 'MINE' = 'IDLE';

  // Synchronized Real-Time + Ground Contact Shadow System
  private worldRadialShadowMat: THREE.MeshBasicMaterial = createContactShadowMaterial('radial', 0.7);
  private worldOctagonalShadowMat: THREE.MeshBasicMaterial = createContactShadowMaterial('octagonal', 0.72);
  private monsterContactShadowMat: THREE.MeshBasicMaterial | null = null;
  private monsterDirectionalShadowMat: THREE.MeshBasicMaterial | null = null;
  private unitShadowMat: THREE.MeshBasicMaterial | null = null;
  private worldBuildingShadowEntries: ContactShadowEntry[] = [];
  private castleShadowEntries: ContactShadowEntry[] = [];
  private currentShadowHalfExtent = 136;
  private readonly _shadowDir = new THREE.Vector3();
  private readonly _shadowSnapVec = new THREE.Vector3();
  private readonly _shadowSnapInv = new THREE.Matrix4();
  private readonly _shadowDummyCam = new THREE.Object3D();

  // External App-driven march visual override (when Nepalese Balance Simulation drives marches)
  private externalMarchVisual: {
    from: [number, number, number];
    to: [number, number, number];
    progress01: number;
    label: string;
    targetId?: string;
    phaseStartedAt?: number;
    phaseDurationMs?: number;
    isReturning?: boolean;
    inCombatOrGathering?: boolean;
    resourceType?: string;
    troopCounts?: Partial<Record<CombatUnitClass, number>>;
  } | null = null;
  private alliedRallyColumns = new Map<
    string,
    {
      group: THREE.Group;
      line: THREE.Line;
      pts: [THREE.Vector3, THREE.Vector3];
      isActive: boolean;
      isInCombat: boolean;
      sprites: Array<{ sprite: THREE.Sprite; unitClass: CombatUnitClass; baseHeight: number }>;
      cavalryRigs: Array<{ rig: CavalryGateGuardInstance; phase: number }>;
      troopRigs: Array<{ rig: TroopUnit3DInstance; phase: number }>;
      from: [number, number, number];
      to: [number, number, number];
      progress01: number;
      targetId?: string;
      phaseStartedAt?: number;
      phaseDurationMs?: number;
      colIndex: number;
      totalCols: number;
      isReturning: boolean;
      inCombatOrGathering: boolean;
    }
  >();
  private externalMiningTimer = 0;
  private armyMoveSpeed = 20;
  private readonly _prevArmyPos = new THREE.Vector3();
  private readonly _marchWaypoints: Array<{ x: number; z: number }> = Array.from(
    { length: 24 },
    () => ({ x: 0, z: 0 })
  );
  private _lastWaypointCount = 0;
  private readonly _tacticalLinePointPool: THREE.Vector3[] = Array.from(
    { length: 26 },
    () => new THREE.Vector3()
  );
  private readonly _alliedLinePointPool: THREE.Vector3[] = Array.from(
    { length: 26 },
    () => new THREE.Vector3()
  );
  private readonly _marchSample = {
    x: 0,
    y: 0,
    z: 0,
    dirX: 0,
    dirZ: 1,
    endX: 0,
    endZ: 0,
    totalLen: 0,
    curDist: 0,
    segIdx: 0,
  };

  // Selection ring indicator
  private selectionIndicator!: THREE.Mesh;
  private selectedEntity: WorldEntity | null = null;

  // Tactical path line
  private tacticalLine!: THREE.Line;

  // Army State - Troops originate from User's "My Castle" gate
  public armyState: 'IDLE' | 'MARCHING' | 'PATROL' | 'ATTACKING' | 'GATHERING' | 'RETURNING' = 'IDLE';
  public armyHomePos = new THREE.Vector3(1600, 10.0, 1551);
  public armyPos = new THREE.Vector3(1600, 10.0, 1551);
  private armyRouteFrom: [number, number, number] = [1600, 10, 1551];
  private armyRouteTo: [number, number, number] = [1600, 10, 1551];
  private armyRouteDistTraveled = 0;
  private armyRouteTotalLen = 1;
  private activeTarget: WorldEntity | null = null;
  private totalMarchDist = 0;
  private combatTimer = 0;
  private gatherTimer = 0;
  private miningChipTimer = 0;

  // Particle systems
  private activeSmokeParticles: Array<{
    mesh: THREE.Mesh;
    velocity: THREE.Vector3;
    rotSpeed: THREE.Vector3;
    life: number;
    maxLife: number;
    initialScale: number;
    targetScale: number;
  }> = [];

  private activeMiningChips: Array<{
    mesh: THREE.Mesh;
    velocity: THREE.Vector3;
    rotSpeed: number;
    life: number;
    maxLife: number;
  }> = [];

  private activeHitFlashes: Array<{
    mesh: THREE.Mesh;
    timer: number;
    maxTimer: number;
  }> = [];

  // Enhanced Damage VFX: High-velocity impact sparks
  private activeSparks: Array<{
    mesh: THREE.Mesh;
    velocity: THREE.Vector3;
    life: number;
    maxLife: number;
  }> = [];

  // Flinch Shake System (Monsters & Buildings)
  private activeFlinchShakes: Array<{
    group: THREE.Group;
    basePos: THREE.Vector3;
    timer: number;
    maxTimer: number;
  }> = [];

  // Marching dust puff particle trail
  private activeDustPuffs: Array<{
    mesh: THREE.Mesh;
    velocity: THREE.Vector3;
    life: number;
    maxLife: number;
    initialScale: number;
  }> = [];
  private dustTimer = 0;

  // Shared particle geometries & pre-allocated vectors for Zero-GC 60FPS performance
  private isSoftwareGl = false;
  private isDisposed = false;
  private isContextLost = false;
  private hasCompiledScene = false;
  private sharedSparkGeo = new THREE.SphereGeometry(0.12, 5, 5);
  private sharedSparkMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  private sharedChipGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  private sharedDustGeo = new THREE.DodecahedronGeometry(0.32, 0);
  private sharedSmokeGeo = new THREE.DodecahedronGeometry(0.55, 1);
  private sharedArrowGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.1, 5);
  private sharedBoulderGeo = new THREE.DodecahedronGeometry(0.58, 0);
  private sharedShockwaveGeo = new THREE.TorusGeometry(1.0, 0.14, 6, 24);
  private sharedPillarGeo = new THREE.CylinderGeometry(1.6, 3.0, 72, 14, 1, true);
  private sharedArrowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private sharedBoulderMat = new THREE.MeshStandardMaterial({
    color: 0xff6b2b,
    emissive: 0xff3b00,
    emissiveIntensity: 2.6,
    roughness: 0.45,
  });

  // Combat & Conquest VFX pools
  private activeProjectiles: Array<{
    mesh: THREE.Mesh;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    arcHeight: number;
    life: number;
    maxLife: number;
    isBoulder: boolean;
  }> = [];

  private activeShockwaves: Array<{
    mesh: THREE.Mesh;
    life: number;
    maxLife: number;
    maxScale: number;
  }> = [];

  private activeConquestBeams: Array<{
    mesh: THREE.Mesh;
    life: number;
    maxLife: number;
  }> = [];

  // Atmospheric living world elements (clouds & high-altitude birds)
  private atmosphericClouds: Array<{
    group: THREE.Group;
    baseX: number;
    baseY: number;
    baseZ: number;
    speedX: number;
    speedZ: number;
    bobAmp: number;
    phase: number;
  }> = [];
  private soaringEagles: Array<{
    group: THREE.Group;
    cx: number;
    cz: number;
    baseY: number;
    radius: number;
    speed: number;
    flapSpeed: number;
    bankTilt: number;
    phase: number;
  }> = [];

  // Animated Floating Crystal Shrines (hover crystal, twin gold orbit rings, rising flames, crackling lightning)
  private animatedShrines: Array<{
    crystalGroup: THREE.Group;
    crystalBaseY: number;
    orbitRing1: THREE.Mesh;
    orbitRing2: THREE.Mesh;
    portalBeam: THREE.Mesh;
    portalDisc: THREE.Mesh;
    flameTongues: Array<{
      mesh: THREE.Mesh;
      baseX: number;
      baseY: number;
      baseZ: number;
      phase: number;
      speed: number;
    }>;
    waterfallFoams: THREE.Mesh[];
    banners: THREE.Mesh[];
    lightningBolts: Array<{
      line: THREE.Line;
      positions: Float32Array;
      startX: number;
      startY: number;
      startZ: number;
      endX: number;
      endY: number;
      endZ: number;
      jitter: number;
      phase: number;
    }>;
    lightningMat: THREE.LineBasicMaterial;
    lastBoltBucket: number;
    phase: number;
  }> = [];

  // Dynamic Player Alliance Identity ([TAG] + 4-word Alias)
  private playerAlliance: PlayerAllianceIdentity = loadAllianceIdentity();
  private castleBadgeRefs = new Map<
    string,
    {
      castle: CastleSpawnData;
      group: THREE.Group;
      badgeSprite: THREE.Sprite;
      badgeY: number;
    }
  >();

  private castleBurningMap = new Map<
    string,
    {
      group: THREE.Group;
      flamesGroup: THREE.Group;
      isBurning: boolean;
      intensity: number;
      smokeTimer: number;
    }
  >();

  // Conquest references for Shrine C/B/A & The Congress ownership swapping
  private conqueredCrystalMat!: THREE.MeshStandardMaterial;
  private conqueredRingMat!: THREE.MeshStandardMaterial;
  private buildingConquestRefs = new Map<
    string,
    {
      crystalMeshes: THREE.Mesh[];
      neutralCrystalMats: THREE.Material[];
      ringMesh?: THREE.Mesh;
      neutralRingMat?: THREE.Material;
      badgeSprite: THREE.Sprite;
      group: THREE.Group;
      badgeY: number;
      neutralBadge: {
        title: string;
        subtitle: string;
        starsText: string;
        borderColor: string;
        accentColor: string;
        scaleW: number;
        scaleH: number;
      };
    }
  >();

  private readonly _tempDest = new THREE.Vector3();
  private readonly _tempDir = new THREE.Vector3();
  private readonly _tempProj = new THREE.Vector3();
  private readonly _tempVecA = new THREE.Vector3();
  private readonly _tempVecB = new THREE.Vector3();
  private readonly _linePts = [new THREE.Vector3(), new THREE.Vector3()];

  // Callbacks
  private onSelectEntity?: (entity: WorldEntity | null, screenPos: { x: number; y: number } | null) => void;
  private onAddCombatFloater?: (text: string, color: string, x: number, y: number) => void;
  private onArmyStatusUpdate?: (desc: string, progress: number, timerText: string, armyPos?: [number, number, number]) => void;
  private onHarvestReward?: (resourceType: string, amount: number) => void;
  private onMonsterDefeated?: (monster: WorldEntity) => void;
  private onStructureConquered?: (entity: WorldEntity, buffLabel: string) => void;
  private onEnemyCastleDefeated?: (castleEntity: WorldEntity) => void;
  private onBulletNotify?: (msg: { text: string; category: 'attack' | 'conquest' | 'monster' | 'rally' }) => void;
  private onEnterKingdom?: () => void;
  private onInsideKingdomStateChange?: (state: InsideKingdomState) => void;
  private onInnerKingdomPlotActivate?: (plotId: string, category: MergeBuildingCategory | 'keep') => void;
  private onCastlesUpdated?: (castles: CastleSpawnData[]) => void;
  private onCastleModelStatusChange?: (status: { source: 'custom' | 'local' | 'procedural'; fileName?: string }) => void;
  private onCavalryModelStatusChange?: (status: { source: 'custom' | 'local' | 'procedural'; fileName?: string }) => void;
  private onAsset3DStatusChange?: (statusMap: Asset3DStatusMap) => void;
  private onSceneReady?: () => void;
  private hasNotifiedReady = false;

  // 3D Inside Kingdom Walled Courtyard & Merge System (Lazily initialized on first enter)
  public insideKingdom3D: InsideKingdom3D | null = null;
  private pendingInsideKingdomSnapshot: Partial<InsideKingdomSnapshot> | null = null;
  public currentSceneMode: 'world' | 'kingdom' = 'world';
  private resizeObserver: ResizeObserver | null = null;
  private lastRendererWidth = 0;
  private lastRendererHeight = 0;
  private worldMapBuilt = false;
  private worldBuildStage = 0;
  private worldBuildRafId: number | null = null;
  private isBuildingWorldNow = false;

  // Flat animation object caches (eliminates nested group child scans every frame)
  private animResBelowTags: Array<{ obj: THREE.Object3D; dist: number; y: number }> = [];
  private animWaterwheels: THREE.Object3D[] = [];
  private animWindmills: THREE.Object3D[] = [];
  private animSawBlades: THREE.Object3D[] = [];
  private animMineWheels: THREE.Object3D[] = [];
  private animFoliageCanopies: Array<{ obj: THREE.Object3D; idx: number }> = [];
  private animGoldGlints: Array<{ obj: THREE.Object3D; phase: number }> = [];
  private animCastleDragonBanners: Array<{ obj: THREE.Object3D; phase: number }> = [];
  private animCastleBrazierFlames: Array<{ obj: THREE.Object3D; phase: number }> = [];
  private animCastleBodies: Array<{
    obj: THREE.Object3D;
    phase: number;
    breathAmp: number;
    swayAmp: number;
    speed: number;
  }> = [];
  private animBuildingBanners: Array<{ obj: THREE.Object3D; idx: number }> = [];
  private animBuildingDragonBanners: Array<{ obj: THREE.Object3D; phase: number }> = [];
  private animBuildingPrayerFlags: Array<{ obj: THREE.Object3D; idx: number }> = [];
  private animBuildingWardRings: THREE.Object3D[] = [];
  private animBuildingBlessingRings: THREE.Object3D[] = [];
  private animBuildingWardOrbs: Array<{ obj: THREE.Object3D; radius: number; speed: number; phase: number }> = [];
  private animBuildingBodies: Array<{
    obj: THREE.Object3D;
    baseScale: number;
    phase: number;
    breathAmp: number;
    swayAmp: number;
    speed: number;
  }> = [];
  private animCrownJewels: Array<{ obj: THREE.Object3D; baseY: number }> = [];
  private animResourceBuildings: Array<{
    obj: THREE.Object3D;
    phase: number;
    breathAmp: number;
    swayAmp: number;
    speed: number;
  }> = [];

  // Living World My Castle & Shrines (Gate Patrols, Train Squad, Portcullis, Dust, Smithy Smoke, Fireflies)
  private myCastleAnchor: { x: number; y: number; z: number; scale: number } | null = null;
  private myCastlePortcullisGroup: THREE.Group | null = null;
  private myCastlePortcullisLift = 0;
  private myCastleArchParent: THREE.Group | null = null;
  private myCastleProceduralKeepGroup: THREE.Group | null = null;
  private myCastleCustomGlbGroup: THREE.Group | null = null;
  private castleArchSlots: Array<{
    castleId: string;
    faction: 'my' | 'alliance' | 'enemy';
    scale: number;
    archParent: THREE.Group;
    proceduralKeepGroup: THREE.Group;
    customGlbGroup: THREE.Group | null;
  }> = [];
  private myCastleLoadToken = 0;
  private myCastleModelStatus: { source: 'custom' | 'local' | 'procedural'; fileName?: string } = {
    source: 'procedural',
  };
  private cavalryLoadToken = 0;
  private cavalryModelStatus: { source: 'custom' | 'local' | 'procedural'; fileName?: string } = {
    source: 'procedural',
  };
  private cachedCavalryGlbBuffer: { buffer: ArrayBuffer; basePath: string } | null = null;
  private troopUnit3DFactory: TroopUnit3DFactory | null = null;
  private monster3DFactory: Monster3DFactory | null = null;
  private asset3DStatusMap: Asset3DStatusMap = {};
  private cachedAssetGlbBuffers = new Map<Custom3DModelSlotId, { buffer: ArrayBuffer; basePath: string }>();
  private assetLoadTokens = new Map<Custom3DModelSlotId, number>();
  private worldSlotTargets = new Map<
    | 'congress'
    | 'shrine_a'
    | 'shrine_b'
    | 'shrine_c'
    | 'res_food'
    | 'res_gold'
    | 'res_stone'
    | 'res_wood'
    | 'res_iron'
    | 'res_crystal',
    Array<{ proceduralGroup: THREE.Group; customSlot: THREE.Group; scale?: number }>
  >();
  private worldCustomAssetTemplates = new Map<Custom3DModelSlotId, THREE.Group>();
  private gltfLoader: GLTFLoader | null = null;
  private dracoLoader: DRACOLoader | null = null;
  private myCastleLivingGroup = new THREE.Group();
  private castleGarrisonGroup = new THREE.Group();
  private cavalryGateGuardFactory: CavalryGateGuardFactory | null = null;
  private castleCavalryGateGuards: Array<{
    rig: CavalryGateGuardInstance;
    phase: number;
  }> = [];
  private castleStationaryGarrison: Array<{
    group: THREE.Group;
    troopRig: TroopUnit3DInstance;
    unitClass: FootUnitClass;
    forwardX: number;
    forwardZ: number;
    phase: number;
  }> = [];
  private castleGarrisonPickables: THREE.Object3D[] = [];
  private castleGarrisonHitGeo: THREE.BufferGeometry | null = null;
  private castleGarrisonHitMat: THREE.MeshBasicMaterial | null = null;
  private cavalryGuardParentCastleMap = new Map<string, string>();
  private castleGarrisonSubgroups = new Map<string, THREE.Group>();
  private castleGarrisonGuardsMeta = new Map<
    string,
    Array<{
      entity: WorldEntity;
      cavGroup: THREE.Group;
      shadowMesh: THREE.Mesh;
      ox: number;
      oz: number;
    }>
  >();
  private entityTagSprites = new Map<string, THREE.Sprite>();
  private worldGatePatrolGuards: Array<{
    group: THREE.Group;
    sprite: THREE.Sprite;
    banner: THREE.Object3D | null;
    unitClass: CombatUnitClass;
    waypoints: Array<[number, number]>;
    speed: number;
    progress: number;
    phase: number;
  }> = [];
  private worldTrainSquad: {
    active: boolean;
    progress: number;
    waypoints: Array<[number, number]>;
    soldiers: Array<{
      group: THREE.Group;
      sprite: THREE.Sprite | null;
      cavalryRig: CavalryGateGuardInstance | null;
      troopRig: TroopUnit3DInstance | null;
      banner: THREE.Object3D | null;
      unitClass: CombatUnitClass;
      offsetX: number;
      offsetZ: number;
      phase: number;
    }>;
  } | null = null;
  private pendingWorldGateTrainDispatch = false;
  private myCastleDustPool: Array<{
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
  private myCastleDustTimer = 0;
  private myCastleDustSeed = 0;
  private externalMarchTargetPos = new THREE.Vector3();
  private externalMarchTargetYaw = 0;
  private hasExternalMarchTarget = false;
  private myCastleSmithySmokePool: Array<{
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
  private myCastleSmithySmokeTimer = 0;
  private myCastleSmokeSeed = 0;
  private worldFireflyPoints: THREE.Points | null = null;
  private worldFireflyMat: THREE.PointsMaterial | null = null;
  private worldFireflyBasePos: Float32Array = new Float32Array(0);
  private worldFireflyPhase: Float32Array = new Float32Array(0);
  private worldFireflyPosAttr: THREE.BufferAttribute | null = null;
  private monsterHomeRegistry = new Map<string, { homeX: number; homeZ: number }>();
  private monsterAiMap = new Map<
    string,
    {
      homeX: number;
      homeZ: number;
      idleYaw: number;
      phase: number;
      patrolRadius: number;
      leashRadius: number;
      aggroRadius: number;
      attackRange: number;
      moveSpeed: number;
      attackCooldown: number;
      provokedTimer: number;
      attackerX: number | null;
      attackerZ: number | null;
      state: 'idle' | 'patrol' | 'chase' | 'attack' | 'return';
      patrolAngle: number;
      lungeTimer: number;
    }
  >();
  private towerDefenseCooldowns = new Map<string, number>();
  private towerScanTimer = 0;
  private readonly _towerPos = new THREE.Vector3();
  private readonly _towerTargetPos = new THREE.Vector3();
  private readonly _aiProj = new THREE.Vector3();

  // Adaptive 60fps Quality Governor + Mobile Power Save Mode
  private qualityTier: 'high' | 'balanced' | 'performance' = 'high';
  private powerSaveMode = false;
  private lastPowerSaveRenderMs = 0;
  private perfEmaMs = 16.7;
  private lastPerfTickMs = 0;
  private perfCooldownFrames = 0;
  private shadowFrameSkip = 0;
  private forceShadowUpdate = true;
  private shrineLightningHz = 16;

  // Queued state updates received while World Map is deferred in Kingdom mode
  private pendingBarrierStates = new Map<string, boolean>();
  private pendingConqueredStructures = new Set<string>();
  private pendingNeutralStructures = new Set<string>();
  private pendingEntityLivePatches = new Map<
    string,
    Partial<Pick<WorldEntity, 'health' | 'maxHealth' | 'yieldAmount' | 'isDefeated' | 'respawnAt' | 'ownerFaction'>>
  >();
  private pendingBurningCastles = new Map<
    string,
    { isBurning: boolean; currentHp?: number; maxHp?: number }
  >();
  private pendingArmyEquipmentTier: {
    tier: number;
    ranks: { weapon: number; shield: number; armor: number };
    heroCrestColor?: string;
    heroId?: string | null;
  } | null = null;
  private pendingMarchVisual: Parameters<WorldMap['setMarchVisual']>[0] | undefined = undefined;
  private pendingAlliedColumns: Parameters<WorldMap['setAlliedRallyColumns']>[0] | null = null;
  private pendingConstructionPlots: { activePlotId: string | null; queuedPlotIds: string[] } | null = null;

  constructor(options: WorldMapOptions) {
    this.container = options.container;
    this.onSelectEntity = options.onSelectEntity;
    this.onAddCombatFloater = options.onAddCombatFloater;
    this.onArmyStatusUpdate = options.onArmyStatusUpdate;
    this.onHarvestReward = options.onHarvestReward;
    this.onMonsterDefeated = options.onMonsterDefeated;
    this.onStructureConquered = options.onStructureConquered;
    this.onEnemyCastleDefeated = options.onEnemyCastleDefeated;
    this.onBulletNotify = options.onBulletNotify;
    this.onEnterKingdom = options.onEnterKingdom;
    this.onInsideKingdomStateChange = options.onInsideKingdomStateChange;
    this.onInnerKingdomPlotActivate = options.onInnerKingdomPlotActivate;
    this.onCastlesUpdated = options.onCastlesUpdated;
    this.onCastleModelStatusChange = options.onCastleModelStatusChange;
    this.onCavalryModelStatusChange = options.onCavalryModelStatusChange;
    this.onAsset3DStatusChange = options.onAsset3DStatusChange;
    this.onSceneReady = options.onSceneReady;

    this.sharedArrowGeo.rotateX(Math.PI / 2);
    this.sharedShockwaveGeo.rotateX(Math.PI / 2);

    this.initScene();
    this.initLighting();
    const isMobileEnv = typeof window !== 'undefined' && window.innerWidth < 768;
    this.vfxManager = new VFXManager(this.scene, isMobileEnv);
    this.environmentManager = new EnvironmentAnimationManager();
    this.environmentManager.attachLights(this.scene, this.sunLight, this.hemiLight, null, this.vfxManager);
    this.initTacticalLine();
    this.initSelectionIndicator();
    this.initCameraController(options.onCameraUpdate);
    this.powerSaveMode = Boolean(options.initialPowerSaveMode);
    if (this.powerSaveMode) {
      this.setPowerSaveMode(true);
    } else {
      this.applyQualityTier(this.isSoftwareGl ? 'performance' : isMobileEnv ? 'balanced' : 'high');
    }

    if (options.initialSceneMode === 'kingdom') {
      // Fast Kingdom-first startup: render only the walled citadel until player enters World Map
      this.setSceneMode('kingdom', true);
    } else {
      this.ensureWorldMapBuilt();
    }

    this.startLoop();
  }

  public setPowerSaveMode(enabled: boolean) {
    this.powerSaveMode = enabled;
    this.lastPowerSaveRenderMs = 0;
    const isMobileEnv = typeof window !== 'undefined' && window.innerWidth < 768;

    if (enabled) {
      this.applyQualityTier('performance');
      if (this.sunLight) {
        this.sunLight.castShadow = false;
      }
      if (this.renderer) {
        this.renderer.shadowMap.enabled = false;
        this.renderer.shadowMap.autoUpdate = false;
      }
    } else {
      const targetTier = this.isSoftwareGl ? 'performance' : isMobileEnv ? 'balanced' : 'high';
      if (this.sunLight) {
        this.sunLight.castShadow = !this.isSoftwareGl;
      }
      if (this.renderer) {
        this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      }
      this.applyQualityTier(targetTier);
      this.forceShadowUpdate = true;
    }
  }

  public isPowerSaveMode(): boolean {
    return this.powerSaveMode;
  }

  private applyQualityTier(tier: 'high' | 'balanced' | 'performance') {
    this.qualityTier = tier;

    // Never call renderer.setPixelRatio or renderer.setSize mid-gameplay:
    // reallocating the WebGL drawing buffer clears preserveDrawingBuffer=false canvases and causes screen blinking.
    if (this.renderer) {
      if (tier === 'high' && !this.isSoftwareGl && !this.powerSaveMode) {
        this.renderer.shadowMap.autoUpdate = true;
      } else {
        this.renderer.shadowMap.autoUpdate = false;
        this.forceShadowUpdate = !this.powerSaveMode;
      }
    }

    if (this.terrainGenerator) {
      this.terrainGenerator.setAdaptiveLodBias(
        tier === 'high' ? 1.0 : tier === 'balanced' ? 0.82 : 0.62
      );
    }

    this.shrineLightningHz = tier === 'high' ? 16 : tier === 'balanced' ? 10 : 6;
  }

  private getGroundHeight(x: number, z: number): number {
    return this.terrainGenerator ? this.terrainGenerator.getHeightAt(x, z) : 10.0;
  }

  /**
   * Unified walkable elevation for troops, gate patrols, tactical lines, and dust:
   * respects terrain, all 8 Nile River stone arch bridges + approach ramps,
   * and castle courtyard / south gatehouse / oak drawbridge / stone apron ramps.
   */
  private getWalkableGroundHeight(x: number, z: number): number {
    let h = this.terrainGenerator ? this.terrainGenerator.getWalkableHeightAt(x, z) : 10.0;

    for (let i = 0; i < this.castlesList.length; i++) {
      const c = this.castlesList[i];
      const cx = c.position[0];
      const cz = c.position[2];
      const s = c.isMyCastle ? 0.74 : c.faction === 'enemy' ? 0.65 : 0.6;
      const relX = Math.abs(x - cx);
      const relZ = z - cz;

      if (relX > 9.4 * s || relZ < -8.8 * s || relZ > 14.4 * s) continue;

      const cy = c.position[1];
      let castleDeckY = h;
      if (relZ <= 8.2 * s) {
        // Inner courtyard cobble deck top (0.8*s + 0.65*s = 1.45*s)
        castleDeckY = cy + 1.45 * s;
      } else if (relX <= 4.1 * s) {
        const tSide = 1 - THREE.MathUtils.smoothstep(relX, 2.6 * s, 4.1 * s);
        if (relZ <= 11.4 * s) {
          // Gatehouse threshold down onto lowered oak drawbridge planks (top = cy + 1.17*s)
          const tThreshold = THREE.MathUtils.clamp((relZ - 8.2 * s) / (0.9 * s), 0, 1);
          const bridgeTop = THREE.MathUtils.lerp(cy + 1.45 * s, cy + 1.17 * s, tThreshold);
          castleDeckY = THREE.MathUtils.lerp(h, Math.max(h, bridgeTop), tSide);
        } else {
          // South stone approach apron smoothly descending from drawbridge (1.17*s) -> ground
          const tRamp = THREE.MathUtils.clamp((relZ - 11.4 * s) / (3.0 * s), 0, 1);
          const smoothRamp = tRamp * tRamp * (3 - 2 * tRamp);
          const rampTop = THREE.MathUtils.lerp(cy + 1.17 * s, h, smoothRamp);
          castleDeckY = THREE.MathUtils.lerp(h, Math.max(h, rampTop), tSide);
        }
      }
      if (castleDeckY > h) {
        h = castleDeckY;
      }
    }

    return h;
  }

  private runWorldBuildStage(stage: number) {
    switch (stage) {
      case 0:
        this.initTerrain();
        this.cameraController.setTerrainGenerator(this.terrainGenerator);
        this.terrainGenerator?.setAdaptiveLodBias(
          this.qualityTier === 'high' ? 1.0 : this.qualityTier === 'balanced' ? 0.82 : 0.62
        );
        break;
      case 1:
        this.initAtmosphere();
        break;
      case 2:
        this.initKingdomBuildings();
        break;
      case 3:
        this.initStrategicDistanceLines();
        break;
      case 4:
        this.initRandomCastles();
        break;
      case 5:
        this.initMonsters();
        break;
      case 6:
        this.initResources();
        break;
      case 7:
        this.initArmyBattalion();
        break;
    }
  }

  private finalizeWorldMapBuild() {
    this.worldMapBuilt = true;
    this.isBuildingWorldNow = false;
    this.hasCompiledScene = false;
    this.forceShadowUpdate = true;

    const myCastle = this.castlesList.find((c) => c.isMyCastle);
    if (myCastle) {
      if (this.currentSceneMode === 'kingdom') {
        this.cameraController.updateHomeCoordsOnly(myCastle.position[0], myCastle.position[2]);
      } else {
        this.cameraController.setHomeCoordinates(myCastle.position[0], myCastle.position[2], true);
      }
    }

    if (this.currentSceneMode === 'kingdom' && this.terrainGenerator) {
      this.buildingsGroup.visible = false;
      this.castlesGroup.visible = false;
      this.strategicLinesGroup.visible = false;
      this.monstersGroup.visible = false;
      this.resourcesGroup.visible = false;
      this.atmosphereGroup.visible = false;
      this.armyGroup.visible = false;
      this.alliedRallyGroup.visible = false;
      this.terrainGenerator.plotMarkersGroup.visible = false;
      this.terrainGenerator.mesh.visible = false;
      this.terrainGenerator.vegetationGroup.visible = false;
      this.terrainGenerator.waterfallsGroup.visible = false;
      this.terrainGenerator.mistPuffsGroup.visible = false;
      this.terrainGenerator.leylineStreamsGroup.visible = false;
    } else if (this.currentSceneMode === 'world') {
      if (this.terrainGenerator) {
        this.terrainGenerator.mesh.visible = true;
        this.terrainGenerator.vegetationGroup.visible = true;
        this.terrainGenerator.waterfallsGroup.visible = true;
        this.terrainGenerator.mistPuffsGroup.visible = true;
        this.terrainGenerator.leylineStreamsGroup.visible = true;
        this.terrainGenerator.plotMarkersGroup.visible = true;
      }
      this.buildingsGroup.visible = true;
      this.castlesGroup.visible = true;
      this.strategicLinesGroup.visible = true;
      this.atmosphereGroup.visible = true;
      this.monstersGroup.visible = true;
      this.resourcesGroup.visible = true;
      this.armyGroup.visible = this.armyState !== 'IDLE';
      this.alliedRallyGroup.visible = true;
      this.cameraController.setPickables(this.pickableObjects);
    }

    // Flush queued mutations that arrived before World Map was initialized
    if (this.pendingArmyEquipmentTier) {
      const q = this.pendingArmyEquipmentTier;
      this.pendingArmyEquipmentTier = null;
      this.setArmyEquipmentTier(q.tier, q.ranks, q.heroCrestColor, q.heroId);
    }
    if (this.pendingBarrierStates.size > 0) {
      const entries = Array.from(this.pendingBarrierStates.entries());
      this.pendingBarrierStates.clear();
      for (const [id, active] of entries) {
        this.setStructureBarrierActive(id, active);
      }
    }
    if (this.pendingConqueredStructures.size > 0) {
      const ids = Array.from(this.pendingConqueredStructures.values());
      this.pendingConqueredStructures.clear();
      for (const id of ids) {
        this.conquerStructureById(id, true);
      }
    }
    if (this.pendingNeutralStructures.size > 0) {
      const ids = Array.from(this.pendingNeutralStructures.values());
      this.pendingNeutralStructures.clear();
      for (const id of ids) {
        this.setStructureNeutral(id);
      }
    }
    if (this.pendingEntityLivePatches.size > 0) {
      const entries = Array.from(this.pendingEntityLivePatches.entries());
      this.pendingEntityLivePatches.clear();
      for (const [id, patch] of entries) {
        this.updateEntityLiveState(id, patch);
      }
    }
    if (this.pendingBurningCastles.size > 0) {
      const entries = Array.from(this.pendingBurningCastles.entries());
      this.pendingBurningCastles.clear();
      for (const [id, st] of entries) {
        this.setCastleBurningState(id, st.isBurning, st.currentHp, st.maxHp);
      }
    }
    if (this.pendingMarchVisual !== undefined) {
      const mv = this.pendingMarchVisual;
      this.pendingMarchVisual = undefined;
      this.setMarchVisual(mv);
    }
    if (this.pendingAlliedColumns) {
      const cols = this.pendingAlliedColumns;
      this.pendingAlliedColumns = null;
      this.setAlliedRallyColumns(cols);
    }

    this.syncSelectedTagVisibility();
    void this.loadAllCustomAssetGlbSlots();
    this.onCastlesUpdated?.([...this.castlesList]);
  }

  private startAsyncWorldMapBuild() {
    if (this.worldMapBuilt || this.isDisposed || this.isBuildingWorldNow || this.worldBuildRafId !== null) {
      return;
    }
    this.isBuildingWorldNow = true;
    const step = () => {
      this.worldBuildRafId = null;
      if (this.isDisposed || this.worldMapBuilt) {
        this.isBuildingWorldNow = false;
        return;
      }
      if (this.worldBuildStage <= 7) {
        this.runWorldBuildStage(this.worldBuildStage);
        this.worldBuildStage++;
        this.worldBuildRafId = requestAnimationFrame(step);
      } else {
        this.finalizeWorldMapBuild();
      }
    };
    this.worldBuildRafId = requestAnimationFrame(step);
  }

  public ensureWorldMapBuilt() {
    if (this.worldMapBuilt || this.isDisposed) return;
    if (this.worldBuildRafId !== null) {
      cancelAnimationFrame(this.worldBuildRafId);
      this.worldBuildRafId = null;
    }
    this.isBuildingWorldNow = true;
    while (this.worldBuildStage <= 7) {
      this.runWorldBuildStage(this.worldBuildStage);
      this.worldBuildStage++;
    }
    this.finalizeWorldMapBuild();
  }

  private ensureInsideKingdom3D(): InsideKingdom3D {
    if (this.insideKingdom3D) return this.insideKingdom3D;
    this.insideKingdom3D = new InsideKingdom3D({
      onStateChange: (state) => {
        this.onInsideKingdomStateChange?.(state);
      },
      onMergeEffect: (worldPos, text, color) => {
        this.spawnImpactSparks(worldPos);
        this.spawnDebrisChips(worldPos, 'gold');
        const proj = worldPos.clone().project(this.cameraController.camera);
        const screenX = ((proj.x + 1) * this.container.clientWidth) / 2;
        const screenY = ((-proj.y + 1) * this.container.clientHeight) / 2;
        this.onAddCombatFloater?.(text, color, screenX, screenY - 24);
      },
      onInnerPlotActivate: (plotId, category) => {
        this.onInnerKingdomPlotActivate?.(plotId, category);
      },
    });
    this.insideKingdom3D.rootGroup.visible = false;
    this.scene.add(this.insideKingdom3D.rootGroup);
    if (this.pendingInsideKingdomSnapshot) {
      this.insideKingdom3D.restoreState(this.pendingInsideKingdomSnapshot);
      this.pendingInsideKingdomSnapshot = null;
    }
    if (this.pendingConstructionPlots) {
      const pc = this.pendingConstructionPlots;
      this.pendingConstructionPlots = null;
      this.insideKingdom3D.syncConstructionPlots(pc.activePlotId, pc.queuedPlotIds);
    }
    if (this.cachedCavalryGlbBuffer) {
      const maxAniso = Math.min(8, this.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
      void this.insideKingdom3D.applyCavalryGlbBuffer(
        this.getGltfLoader(),
        this.cachedCavalryGlbBuffer.buffer,
        this.cachedCavalryGlbBuffer.basePath,
        maxAniso
      );
    }
    if (this.cachedAssetGlbBuffers.size > 0) {
      const maxAniso = Math.min(8, this.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
      const loader = this.getGltfLoader();
      this.cachedAssetGlbBuffers.forEach((entry, slotId) => {
        if (slotId === 'infantry' || slotId === 'archer') {
          void this.insideKingdom3D?.applyFootTroopGlbBuffer(
            loader,
            slotId,
            entry.buffer,
            entry.basePath,
            maxAniso
          );
        } else if (ASSET_3D_SLOT_MAP[slotId]?.category === 'kingdom_buildings') {
          void this.insideKingdom3D?.applyBuildingCategoryGlbBuffer(
            loader,
            slotId as MergeBuildingCategory,
            entry.buffer,
            entry.basePath,
            maxAniso
          );
        }
      });
    }
    return this.insideKingdom3D;
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.isContextLost = true;
    cancelAnimationFrame(this.animFrameId);
    clearTimeout(this.animFrameId);
  };

  private onContextRestored = () => {
    if (this.isDisposed) return;
    this.isContextLost = false;
    this.hasCompiledScene = false;
    try {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      const prevEnv = this.scene.environment;
      this.scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      roomEnv.dispose();
      pmremGenerator.dispose();
      prevEnv?.dispose();
    } catch {
      // Ignore transient restore errors
    }
    this.startLoop();
  };

  private initScene() {
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#b8d8eb');
    this.scene.fog = new THREE.FogExp2('#c6dfee', 0.0001);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const initW = Math.max(1, this.container.clientWidth);
    const initH = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(initW, initH);
    this.lastRendererWidth = initW;
    this.lastRendererHeight = initH;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    // Realistic Studio Environment Map for metallic gold spires, water, and armor
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    this.container.appendChild(this.renderer.domElement);

    // Panoramic Emerald Highland Mountain Skyline Background Dome
    const skyTex = createHimalayanSkylineTexture();
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyGeo = new THREE.CylinderGeometry(10500, 10500, 4800, 64, 1, true);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.position.set(WORLD_BOUNDS.CENTER_X, 500, WORLD_BOUNDS.CENTER_Z);
    this.scene.add(skyMesh);
  }

  private initLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x3a4d34, 1.05);
    this.scene.add(this.hemiLight);

    const isMobileShadow = typeof window !== 'undefined' && window.innerWidth < 768;
    const shadowRes = isMobileShadow ? 1024 : 2048;

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 2.35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.left = -this.currentShadowHalfExtent;
    this.sunLight.shadow.camera.right = this.currentShadowHalfExtent;
    this.sunLight.shadow.camera.top = this.currentShadowHalfExtent;
    this.sunLight.shadow.camera.bottom = -this.currentShadowHalfExtent;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 520;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.022;
    this.sunLight.shadow.radius = 2.2;
    this.sunLight.target.position.set(WORLD_BOUNDS.CENTER_X, 10, WORLD_BOUNDS.CENTER_Z);
    this.sunLight.position.set(WORLD_BOUNDS.CENTER_X - 85, 148, WORLD_BOUNDS.CENTER_Z + 72);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.sunLight.target.updateMatrixWorld();
  }

  private initTerrain() {
    this.terrainGenerator = new TerrainGenerator();

    // Cap terrain anisotropy to 4x for crisp grazing detail without mobile fill-rate stalls
    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    if (this.terrainGenerator.terrainMaterial.map) {
      this.terrainGenerator.terrainMaterial.map.anisotropy = maxAniso;
    }
    if (this.terrainGenerator.terrainMaterial.normalMap) {
      this.terrainGenerator.terrainMaterial.normalMap.anisotropy = maxAniso;
    }

    this.scene.add(this.terrainGenerator.mesh);
    this.scene.add(this.terrainGenerator.vegetationGroup);
    this.scene.add(this.terrainGenerator.plotMarkersGroup);
    this.scene.add(this.terrainGenerator.waterfallsGroup);
    this.scene.add(this.terrainGenerator.mistPuffsGroup);
    this.scene.add(this.terrainGenerator.leylineStreamsGroup);
  }

  /**
   * High-altitude drifting cumulus clouds and soaring Himalayan birds (raptors + V-formation flocks)
   */
  private initAtmosphere() {
    this.scene.add(this.atmosphereGroup);

    const cloudGeo = new THREE.DodecahedronGeometry(1, 1);
    const cloudTopMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    const cloudShadeMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    // 38 sculpted multi-puff cumulus clouds spread across all 4 quadrants, Nile corridor & outer peaks
    const cloudSpots: Array<[number, number, number, number]> = [
      // Outer highlands & corners
      [220, 92, 240, 1.75], [760, 102, 210, 1.45], [1420, 108, 190, 1.65], [2180, 104, 230, 1.55], [2920, 96, 290, 1.8],
      [240, 98, 880, 1.5], [2980, 100, 920, 1.6], [260, 104, 1620, 1.7], [2950, 98, 1680, 1.65],
      [290, 96, 2380, 1.55], [2910, 102, 2340, 1.6], [310, 98, 2940, 1.85], [960, 106, 2980, 1.55],
      [1620, 104, 2940, 1.75], [2320, 100, 2960, 1.6], [2900, 94, 2890, 1.7],
      // Mid-continent rings & Nile valley corridor
      [680, 88, 680, 1.35], [1180, 92, 620, 1.25], [1920, 90, 640, 1.4], [2520, 94, 720, 1.45],
      [640, 90, 1280, 1.3], [1140, 86, 1180, 1.2], [2080, 88, 1040, 1.35], [2580, 92, 1260, 1.4],
      [740, 96, 1820, 1.5], [1220, 90, 1980, 1.25], [2020, 88, 1920, 1.35], [2540, 94, 1860, 1.45],
      [680, 94, 2460, 1.4], [1240, 92, 2480, 1.3], [2120, 90, 2320, 1.45], [2580, 96, 2520, 1.5],
      // High-altitude wisps around the central basin (kept high so Citadel & battles stay clear)
      [1480, 118, 1340, 1.15], [1780, 122, 1460, 1.2], [1420, 120, 1780, 1.15], [1760, 124, 1820, 1.2],
      [1590, 126, 980, 1.35], [1610, 126, 2220, 1.35],
    ];

    cloudSpots.forEach(([cx, cy, cz, scale], i) => {
      const cGrp = new THREE.Group();
      cGrp.position.set(cx, cy, cz);
      cGrp.rotation.y = (i * 0.73) % (Math.PI * 2);

      // Lower cool-tinted base puffs
      const baseCount = 2 + (i % 2);
      for (let b = 0; b < baseCount; b++) {
        const basePuff = new THREE.Mesh(cloudGeo, cloudShadeMat);
        basePuff.position.set(
          (b - (baseCount - 1) * 0.5) * 17 * scale,
          -1.6 * scale,
          ((b % 2) - 0.5) * 7 * scale
        );
        basePuff.scale.set(20 * scale, 4.2 * scale, 13 * scale);
        cGrp.add(basePuff);
      }

      // Upper warm-lit cumulus crown puffs (4 puffs)
      const puffOffsets: Array<[number, number, number, number, number, number]> = [
        [-19, 1.2, -3, 18, 5.2, 12],
        [-5, 3.6, 2, 21, 6.8, 14],
        [9, 2.8, -2, 19, 6.0, 13],
        [21, 0.8, 4, 15, 4.4, 11],
      ];
      for (let p = 0; p < puffOffsets.length; p++) {
        const [ox, oy, oz, sx, sy, sz] = puffOffsets[p];
        const puff = new THREE.Mesh(cloudGeo, cloudTopMat);
        puff.position.set(ox * scale, oy * scale, oz * scale);
        puff.scale.set(sx * scale, sy * scale, sz * scale);
        cGrp.add(puff);
      }

      this.atmosphereGroup.add(cGrp);
      this.atmosphericClouds.push({
        group: cGrp,
        baseX: cx,
        baseY: cy,
        baseZ: cz,
        speedX: 2.6 + (i % 5) * 0.85,
        speedZ: ((i % 3) - 1) * 0.45,
        bobAmp: 1.1 + (i % 3) * 0.45,
        phase: i * 0.92,
      });
    });

    // Composite 5-part procedural 3D bird silhouettes (body, head/beak, fanned tail, swept tapered L/R wings)
    const birdBodyGeo = new THREE.ConeGeometry(0.36, 2.2, 6);
    birdBodyGeo.rotateX(Math.PI / 2);

    const birdBeakGeo = new THREE.ConeGeometry(0.16, 0.68, 5);
    birdBeakGeo.rotateX(Math.PI / 2);

    const birdTailGeo = new THREE.ConeGeometry(0.55, 1.15, 4);
    birdTailGeo.rotateX(-Math.PI / 2);
    birdTailGeo.scale(1.25, 0.16, 1.0);

    // Swept tapered wing airfoil pivoted at shoulder x=0
    const buildWingGeo = (side: -1 | 1): THREE.BufferGeometry => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.44);
      shape.lineTo(side * 1.15, 0.36);
      shape.lineTo(side * 2.55, -0.18);
      shape.lineTo(side * 2.2, -0.48);
      shape.lineTo(side * 0.9, -0.22);
      shape.lineTo(0, -0.32);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.06,
        bevelEnabled: false,
        curveSegments: 2,
      });
      geo.rotateX(Math.PI / 2);
      return geo;
    };
    const leftWingGeo = buildWingGeo(-1);
    const rightWingGeo = buildWingGeo(1);

    const speciesPalettes = [
      {
        // Himalayan Golden Eagle
        wing: new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.82 }),
        body: new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.8 }),
        accent: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 }),
      },
      {
        // Highland Peregrine Falcon
        wing: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 }),
        body: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 }),
        accent: new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 }),
      },
      {
        // Alpine Snow Crane
        wing: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 }),
        body: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }),
        accent: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 }),
      },
    ];

    const createBirdGroup = (speciesIdx: number, scale: number): THREE.Group => {
      const pal = speciesPalettes[speciesIdx % speciesPalettes.length];
      const bird = new THREE.Group();

      const body = new THREE.Mesh(birdBodyGeo, pal.body);
      bird.add(body);

      const beak = new THREE.Mesh(birdBeakGeo, pal.accent);
      beak.position.set(0, 0.04, 1.32);
      bird.add(beak);

      const tail = new THREE.Mesh(birdTailGeo, pal.wing);
      tail.position.set(0, 0.02, -1.25);
      bird.add(tail);

      const leftWing = new THREE.Mesh(leftWingGeo, pal.wing);
      leftWing.position.set(-0.2, 0.08, 0.05);
      leftWing.userData = { isEagleWingLeft: true };
      bird.add(leftWing);

      const rightWing = new THREE.Mesh(rightWingGeo, pal.wing);
      rightWing.position.set(0.2, 0.08, 0.05);
      rightWing.userData = { isEagleWingRight: true };
      bird.add(rightWing);

      bird.scale.setScalar(scale);
      return bird;
    };

    // 14 circling raptors over mountain peaks, Nile delta, shrines & castles
    const raptorPeaks: Array<[number, number, number, number, number]> = [
      [240, 64, 240, 42, 0], [2960, 66, 240, 46, 0], [240, 68, 2960, 44, 0], [2960, 70, 2960, 48, 0],
      [1600, 62, 1600, 56, 0], [1320, 58, 1480, 38, 1], [1960, 60, 1480, 38, 1],
      [820, 56, 2120, 40, 1], [2340, 58, 860, 44, 0], [920, 54, 1180, 36, 2],
      [2180, 60, 2240, 46, 1], [620, 62, 740, 42, 0], [2540, 64, 1520, 40, 2], [1560, 64, 2680, 48, 0],
    ];

    raptorPeaks.forEach(([ex, ey, ez, radius, speciesIdx], idx) => {
      const bird = createBirdGroup(speciesIdx, 1.05 + (idx % 3) * 0.14);
      bird.position.set(ex, ey, ez);
      this.atmosphereGroup.add(bird);
      this.soaringEagles.push({
        group: bird,
        cx: ex,
        cz: ez,
        baseY: ey,
        radius,
        speed: 0.30 + (idx % 4) * 0.06,
        flapSpeed: 6.4 + (idx % 3) * 1.1,
        bankTilt: -0.22,
        phase: idx * 1.15,
      });
    });

    // 6 gliding V-formation flocks (4 birds each = 24 birds) cruising across the valley & rivers
    const flockRoutes: Array<[number, number, number, number, number]> = [
      [1100, 50, 980, 155, 2],
      [2080, 54, 1280, 175, 1],
      [1520, 58, 2040, 190, 2],
      [880, 52, 2360, 165, 1],
      [2340, 56, 2420, 170, 2],
      [1620, 60, 740, 185, 1],
    ];

    flockRoutes.forEach(([fx, fy, fz, baseRadius, speciesIdx], fIdx) => {
      const baseSpeed = 0.16 + (fIdx % 3) * 0.03;
      const basePhase = fIdx * 1.7;
      for (let m = 0; m < 4; m++) {
        const bird = createBirdGroup(speciesIdx, m === 0 ? 0.94 : 0.82);
        const wingOffset = m === 0 ? 0 : (m % 2 === 1 ? -1 : 1) * Math.ceil(m / 2) * 11;
        bird.position.set(fx, fy, fz);
        this.atmosphereGroup.add(bird);
        this.soaringEagles.push({
          group: bird,
          cx: fx,
          cz: fz,
          baseY: fy + (m === 0 ? 1.2 : -m * 0.45),
          radius: baseRadius + wingOffset,
          speed: baseSpeed,
          flapSpeed: 7.4 + m * 0.45,
          bankTilt: -0.16,
          phase: basePhase - m * 0.09,
        });
      }
    });

    this.initWorldShrineFireflies();
  }

  private initWorldShrineFireflies() {
    if (this.worldFireflyPoints) return;
    const shrineCenters: Array<[number, number, number]> = [];
    for (let i = 0; i < RESERVED_PLOTS.length; i++) {
      const p = RESERVED_PLOTS[i];
      if (p.type === 'shrine_a' || p.type === 'shrine_b' || p.type === 'shrine_c') {
        const y = this.getGroundHeight(p.position[0], p.position[2]);
        shrineCenters.push([p.position[0], y + 3.2, p.position[2]]);
      }
    }
    if (shrineCenters.length === 0) return;

    const totalCount = Math.min(144, shrineCenters.length * 4);
    const positions = new Float32Array(totalCount * 3);
    this.worldFireflyBasePos = new Float32Array(totalCount * 3);
    this.worldFireflyPhase = new Float32Array(totalCount);

    for (let i = 0; i < totalCount; i++) {
      const anchor = shrineCenters[i % shrineCenters.length];
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 5.5 + ((i * 11) % 7) * 1.1;
      const bx = anchor[0] + Math.cos(ang) * rad;
      const by = anchor[1] + ((i % 4) - 1) * 1.1;
      const bz = anchor[2] + Math.sin(ang) * rad;
      this.worldFireflyBasePos[i * 3] = bx;
      this.worldFireflyBasePos[i * 3 + 1] = by;
      this.worldFireflyBasePos[i * 3 + 2] = bz;
      positions[i * 3] = bx;
      positions[i * 3 + 1] = by;
      positions[i * 3 + 2] = bz;
      this.worldFireflyPhase[i] = i * 0.91;
    }

    const geo = new THREE.BufferGeometry();
    this.worldFireflyPosAttr = new THREE.BufferAttribute(positions, 3);
    geo.setAttribute('position', this.worldFireflyPosAttr);

    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 64;
    glowCanvas.height = 64;
    const gCtx = glowCanvas.getContext('2d');
    if (gCtx) {
      const grad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255, 252, 210, 1)');
      grad.addColorStop(0.35, 'rgba(234, 248, 120, 0.85)');
      grad.addColorStop(1, 'rgba(190, 242, 100, 0)');
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, 64, 64);
    }
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    this.worldFireflyMat = new THREE.PointsMaterial({
      map: glowTex,
      color: 0xfef08a,
      size: 2.2,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.worldFireflyPoints = new THREE.Points(geo, this.worldFireflyMat);
    this.worldFireflyPoints.renderOrder = 12;
    this.atmosphereGroup.add(this.worldFireflyPoints);
  }

  private ensureCavalryGateGuardFactory(): CavalryGateGuardFactory {
    if (!this.cavalryGateGuardFactory) {
      this.cavalryGateGuardFactory = new CavalryGateGuardFactory();
    }
    return this.cavalryGateGuardFactory;
  }

  private ensureTroopUnit3DFactory(): TroopUnit3DFactory {
    if (!this.troopUnit3DFactory) {
      this.troopUnit3DFactory = new TroopUnit3DFactory();
    }
    return this.troopUnit3DFactory;
  }

  private ensureMonster3DFactory(): Monster3DFactory {
    if (!this.monster3DFactory) {
      this.monster3DFactory = new Monster3DFactory();
    }
    return this.monster3DFactory;
  }

  private registerWorldSlotTarget(
    slotId:
      | 'congress'
      | 'shrine_a'
      | 'shrine_b'
      | 'shrine_c'
      | 'res_food'
      | 'res_gold'
      | 'res_stone'
      | 'res_wood'
      | 'res_iron'
      | 'res_crystal',
    proceduralGroup: THREE.Group,
    customSlot: THREE.Group,
    scale = 1
  ) {
    let list = this.worldSlotTargets.get(slotId);
    if (!list) {
      list = [];
      this.worldSlotTargets.set(slotId, list);
    }
    // Prune detached groups if starter resources rebuilt
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].proceduralGroup.parent) {
        list.splice(i, 1);
      }
    }
    list.push({ proceduralGroup, customSlot, scale });
    const tmpl = this.worldCustomAssetTemplates.get(slotId);
    if (tmpl) {
      while (customSlot.children.length > 0) {
        customSlot.remove(customSlot.children[0]);
      }
      const cloned = SkeletonUtils.clone(tmpl);
      cloned.scale.setScalar(scale);
      customSlot.add(cloned);
      customSlot.visible = true;
      proceduralGroup.visible = false;
    }
  }

  private rebuildMyCastleLivingDetails() {
    if (!this.myCastleAnchor) return;
    if (this.myCastleLivingGroup.parent !== this.atmosphereGroup) {
      this.atmosphereGroup.add(this.myCastleLivingGroup);
    }
    if (this.worldTrainSquad) {
      for (let i = 0; i < this.worldTrainSquad.soldiers.length; i++) {
        const s = this.worldTrainSquad.soldiers[i];
        if (s.cavalryRig) {
          this.cavalryGateGuardFactory?.removeInstance(s.cavalryRig);
        }
        if (s.troopRig) {
          this.troopUnit3DFactory?.removeInstance(s.troopRig);
        }
      }
    }
    while (this.myCastleLivingGroup.children.length > 0) {
      this.myCastleLivingGroup.remove(this.myCastleLivingGroup.children[0]);
    }
    this.worldGatePatrolGuards = [];
    this.myCastleSmithySmokePool = [];
    this.myCastleDustPool = [];
    this.worldTrainSquad = null;

    const { x: cx, y: cy, z: cz, scale: s } = this.myCastleAnchor;
    const mats = this.ensureRealisticMaterials();
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.85 });
    const unitShadowMat = this.ensureUnitShadowMat();
    const guardShadowGeo = new THREE.CircleGeometry(0.85, 14);
    const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 3.2, 5);
    const bannerGeo = new THREE.PlaneGeometry(0.95, 1.3);

    const buildGuard = (unitClass: CombatUnitClass, isOfficer: boolean, withBanner = false) => {
      const g = new THREE.Group();

      const shadowDisc = new THREE.Mesh(guardShadowGeo, unitShadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.025;
      if (unitClass === 'cavalry') shadowDisc.scale.set(1.22, 1.4, 1);
      g.add(shadowDisc);

      let cavalryRig: CavalryGateGuardInstance | null = null;
      let troopRig: TroopUnit3DInstance | null = null;
      if (unitClass === 'cavalry') {
        cavalryRig = this.ensureCavalryGateGuardFactory().createGuard('my', isOfficer ? 1.05 : 0.94);
        g.add(cavalryRig.group);
      } else {
        troopRig = this.ensureTroopUnit3DFactory().createUnit(
          unitClass,
          'my',
          isOfficer ? 1.18 : 1.08
        );
        g.add(troopRig.group);
      }

      let banner: THREE.Object3D | null = null;
      if (withBanner) {
        const pole = new THREE.Mesh(poleGeo, brassMat);
        pole.position.set(-0.55, 1.75, 0.12);
        g.add(pole);

        const flag = new THREE.Mesh(bannerGeo, mats.dragonBanner);
        flag.position.set(-0.55, 2.75, -0.35);
        flag.rotation.y = Math.PI / 2;
        flag.castShadow = true;
        g.add(flag);
        banner = flag;
      }

      return { group: g, sprite: null as THREE.Sprite | null, cavalryRig, troopRig, banner, unitClass };
    };

    // 1. No troops wander outside any castle: gate guards & garrison are stationed inside/at the gate by rebuildAllCastleGarrisons()
    // 2. Train-Triggered 5-Unit Combined-Arms Reinforcement Column musters inside courtyard up to South Gate (never wandering outside)
    const squadSoldiers: Array<{
      group: THREE.Group;
      sprite: THREE.Sprite | null;
      cavalryRig: CavalryGateGuardInstance | null;
      troopRig: TroopUnit3DInstance | null;
      banner: THREE.Object3D | null;
      unitClass: CombatUnitClass;
      offsetX: number;
      offsetZ: number;
      phase: number;
    }> = [];
    const squadOffsets: Array<{ x: number; z: number; unitClass: CombatUnitClass }> = [
      { x: 0, z: 0, unitClass: 'infantry' },
      { x: -1.45, z: -1.35, unitClass: 'cavalry' },
      { x: 1.45, z: -1.35, unitClass: 'cavalry' },
      { x: -1.25, z: -2.6, unitClass: 'archer' },
      { x: 1.25, z: -2.6, unitClass: 'archer' },
    ];
    for (let i = 0; i < squadOffsets.length; i++) {
      const so = squadOffsets[i];
      const g = buildGuard(so.unitClass, i === 0, i === 0);
      g.group.visible = false;
      this.myCastleLivingGroup.add(g.group);
      squadSoldiers.push({
        ...g,
        offsetX: so.x,
        offsetZ: so.z,
        phase: i * 1.15,
      });
    }
    this.worldTrainSquad = {
      active: false,
      progress: 0,
      waypoints: [
        [cx, cz + 4.4 * s],
        [cx, cz + 7.2 * s],
        [cx, cz + 9.2 * s],
      ],
      soldiers: squadSoldiers,
    };

    // 3. Pre-allocated Footstep Dust Puff Pool for My Castle Gatehouse Marches
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xe7dfd1,
        roughness: 0.96,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedDustGeo, mat);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.myCastleLivingGroup.add(mesh);
      this.myCastleDustPool.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.85,
        vx: 0,
        vy: 0.9,
        vz: 0,
        baseScale: 0.75,
      });
    }

    // 4. My Castle Courtyard Smithy Chimney Warm Smoke Pool
    const smokeGeo = new THREE.DodecahedronGeometry(0.5, 1);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xf5efe6 : 0xe2e8f0,
        roughness: 0.95,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.myCastleLivingGroup.add(mesh);
      this.myCastleSmithySmokePool.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 2.5,
        vx: 0.3,
        vy: 1.8,
        vz: -0.2,
        baseScale: 0.75,
      });
    }
  }

  /**
   * Station 2 Mounted 3D Cavalry Gate Guards (horse + armored rider + shield + lance weapon)
   * and stationary Infantry + Archer garrison guards at EVERY castle gatehouse (My Castle, Alliance & Enemy).
   * Troops remain vigilantly at their gate/courtyard posts and never wander outside.
   */
  private rebuildAllCastleGarrisons() {
    if (this.castleGarrisonGroup.parent !== this.castlesGroup) {
      this.castlesGroup.add(this.castleGarrisonGroup);
    }

    // Remove previous garrison pickables, unit entities, and tag sprites cleanly
    for (const oldPick of this.castleGarrisonPickables) {
      const idx = this.pickableObjects.indexOf(oldPick);
      if (idx !== -1) this.pickableObjects.splice(idx, 1);
    }
    this.castleGarrisonPickables = [];
    for (const guardId of this.cavalryGuardParentCastleMap.keys()) {
      this.entitiesMap.delete(guardId);
      const oldTag = this.entityTagSprites.get(guardId);
      if (oldTag) {
        oldTag.material.map?.dispose();
        oldTag.material.dispose();
        this.entityTagSprites.delete(guardId);
      }
    }
    this.cavalryGuardParentCastleMap.clear();
    this.castleGarrisonSubgroups.clear();
    this.castleGarrisonGuardsMeta.clear();

    while (this.castleGarrisonGroup.children.length > 0) {
      this.castleGarrisonGroup.remove(this.castleGarrisonGroup.children[0]);
    }
    for (let i = 0; i < this.castleCavalryGateGuards.length; i++) {
      this.cavalryGateGuardFactory?.removeInstance(this.castleCavalryGateGuards[i].rig);
    }
    this.castleCavalryGateGuards = [];
    for (let i = 0; i < this.castleStationaryGarrison.length; i++) {
      this.troopUnit3DFactory?.removeInstance(this.castleStationaryGarrison[i].troopRig);
    }
    this.castleStationaryGarrison = [];

    this.ensureCavalryGateGuardFactory();
    this.ensureTroopUnit3DFactory();
    if (!this.castleGarrisonHitGeo) {
      this.castleGarrisonHitGeo = new THREE.CylinderGeometry(1.35, 1.35, 4.1, 8);
    }
    if (!this.castleGarrisonHitMat) {
      this.castleGarrisonHitMat = new THREE.MeshBasicMaterial({
        visible: false,
        transparent: true,
        opacity: 0,
      });
    }

    const unitShadowMat = this.ensureUnitShadowMat();
    const guardShadowGeo = new THREE.CircleGeometry(0.85, 14);
    const horseShadowGeo = new THREE.CircleGeometry(1.18, 16);

    for (let cIdx = 0; cIdx < this.castlesList.length; cIdx++) {
      const castle = this.castlesList[cIdx];
      const cx = castle.position[0];
      const cz = castle.position[2];
      const isMine = castle.isMyCastle;
      const isEnemy = castle.faction === 'enemy';
      const s = isMine ? 0.74 : isEnemy ? 0.65 : 0.60;
      const faction: GateGuardFaction = isMine ? 'my' : isEnemy ? 'enemy' : 'alliance';

      const castleSubgroup = new THREE.Group();
      castleSubgroup.position.set(cx, 0, cz);
      this.castleGarrisonGroup.add(castleSubgroup);
      this.castleGarrisonSubgroups.set(castle.id, castleSubgroup);
      const guardMetaList: Array<{
        entity: WorldEntity;
        cavGroup: THREE.Group;
        shadowMesh: THREE.Mesh;
        ox: number;
        oz: number;
      }> = [];

      // 1. Two 3D Mounted Cavalry Warriors facing straight outward (+Z) guarding the Front Gate
      const cavGuardOffsets: Array<[number, number, number, 'west' | 'east']> = [
        [-3.45 * s, 11.95 * s, 0, 'west'],
        [3.45 * s, 11.95 * s, 0, 'east'],
      ];
      for (let gi = 0; gi < cavGuardOffsets.length; gi++) {
        const [ox, oz, yaw, sideKey] = cavGuardOffsets[gi];
        const gx = cx + ox;
        const gz = cz + oz;
        const gy = this.getWalkableGroundHeight(gx, gz);
        const guardId = `${castle.id}-gate-cav-${sideKey}`;
        const sideTitle = sideKey === 'west' ? 'West Gate Cavalry' : 'East Gate Cavalry';

        const guardEntity: WorldEntity = {
          id: guardId,
          name: `${castle.name} · ${sideTitle}`,
          category: 'unit',
          type: 'cavalry_gate_guard',
          subtype: 'thakuri_cavalry',
          faction,
          ownerFaction: isEnemy ? 'enemy' : 'alliance',
          level: castle.level,
          position: [gx, gy, gz],
          radius: Math.max(1.8, 2.2 * s),
          power: Math.round((castle.power || 120000) * 0.08),
          description: `Mounted Thakuri Gate Cavalry armed with war lance, embossed shield, and waist khukuri guarding ${castle.name}.`,
          actions: isEnemy ? ['scout', 'inspect'] : ['inspect'],
        };
        this.entitiesMap.set(guardId, guardEntity);
        this.cavalryGuardParentCastleMap.set(guardId, castle.id);

        const cavRig = this.cavalryGateGuardFactory.createGuard(faction, 1.22 * s);
        cavRig.group.position.set(ox, gy, oz);
        cavRig.group.rotation.y = yaw;
        cavRig.group.userData = { gameEntity: guardEntity, parentCastleId: castle.id };
        castleSubgroup.add(cavRig.group);
        this.castleCavalryGateGuards.push({
          rig: cavRig,
          phase: cIdx * 1.13 + gi * 1.7,
        });

        const guardHit = new THREE.Mesh(this.castleGarrisonHitGeo, this.castleGarrisonHitMat);
        guardHit.position.set(0, 2.05, 0);
        guardHit.userData = {
          gameEntity: guardEntity,
          isGateGuardHit: true,
          parentCastleId: castle.id,
        };
        cavRig.group.add(guardHit);
        this.pickableObjects.push(guardHit);
        this.castleGarrisonPickables.push(guardHit);

        const guardBadge = this.createFloatingBadgeSprite(
          `🐴 ${sideTitle.toUpperCase()}`,
          `${castle.allianceTag} · LANCE & SHIELD · LV.${castle.level}`,
          isMine
            ? '🛡️ ROYAL GATE GUARD'
            : isEnemy
              ? '⚔️ HOSTILE GATE SENTINEL'
              : '🛡️ ALLIED GATE GUARD',
          isMine ? '#10b981' : isEnemy ? '#ef4444' : '#38bdf8',
          isMine ? '#fde047' : isEnemy ? '#fca5a5' : '#93c5fd',
          6.8,
          2.1
        );
        guardBadge.position.set(0, 4.9, 0);
        guardBadge.visible = false;
        cavRig.group.add(guardBadge);
        this.entityTagSprites.set(guardId, guardBadge);

        const hShadow = new THREE.Mesh(horseShadowGeo, unitShadowMat);
        hShadow.rotation.x = -Math.PI / 2;
        hShadow.position.set(ox, gy + 0.04, oz);
        hShadow.scale.set(0.95 * s, 1.35 * s, 1);
        castleSubgroup.add(hShadow);

        guardMetaList.push({
          entity: guardEntity,
          cavGroup: cavRig.group,
          shadowMesh: hShadow,
          ox,
          oz,
        });
      }
      this.castleGarrisonGuardsMeta.set(castle.id, guardMetaList);

      // 2. Stationary 3D Infantry & Archer Garrison Troops guarding the outer gate flanks (never wandering outside)
      const garrisonSlots: Array<{ ox: number; oz: number; unitClass: FootUnitClass; scaleFactor: number }> = [
        { ox: -5.65 * s, oz: 11.35 * s, unitClass: 'infantry', scaleFactor: 1.08 },
        { ox: 5.65 * s, oz: 11.35 * s, unitClass: 'infantry', scaleFactor: 1.08 },
        { ox: -7.35 * s, oz: 10.45 * s, unitClass: 'archer', scaleFactor: 1.06 },
        { ox: 7.35 * s, oz: 10.45 * s, unitClass: 'archer', scaleFactor: 1.06 },
      ];

      for (let si = 0; si < garrisonSlots.length; si++) {
        const slot = garrisonSlots[si];
        const gx = cx + slot.ox;
        const gz = cz + slot.oz;
        const gy = this.getWalkableGroundHeight(gx, gz);

        const g = new THREE.Group();
        g.position.set(slot.ox, gy, slot.oz);

        const shadowDisc = new THREE.Mesh(guardShadowGeo, unitShadowMat);
        shadowDisc.rotation.x = -Math.PI / 2;
        shadowDisc.position.y = 0.03;
        shadowDisc.scale.setScalar(0.9 * s);
        g.add(shadowDisc);

        const troopRig = this.ensureTroopUnit3DFactory().createUnit(
          slot.unitClass,
          faction,
          slot.scaleFactor * (s / 0.74)
        );
        troopRig.group.rotation.y = 0;
        g.add(troopRig.group);

        castleSubgroup.add(g);
        this.castleStationaryGarrison.push({
          group: g,
          troopRig,
          unitClass: slot.unitClass,
          forwardX: 0,
          forwardZ: 1,
          phase: cIdx * 0.87 + si * 1.31,
        });
      }
    }
  }

  private spawnWorldCastleDustPuff(x: number, y: number, z: number) {
    if (this.myCastleDustPool.length === 0) return;
    for (let i = 0; i < this.myCastleDustPool.length; i++) {
      const p = this.myCastleDustPool[i];
      if (!p.active) {
        this.myCastleDustSeed++;
        const jx = ((this.myCastleDustSeed * 37) % 100) / 100 - 0.5;
        const jz = ((this.myCastleDustSeed * 73) % 100) / 100 - 0.5;
        p.active = true;
        p.life = 0;
        p.maxLife = 0.75 + (this.myCastleDustSeed % 4) * 0.1;
        p.vx = jx * 0.9;
        p.vy = 0.85 + (this.myCastleDustSeed % 3) * 0.25;
        p.vz = jz * 0.9;
        p.baseScale = 0.7 + (this.myCastleDustSeed % 3) * 0.16;
        p.mesh.position.set(x + jx * 1.1, y + 0.18, z + jz * 1.1);
        p.mesh.scale.setScalar(p.baseScale);
        p.mat.opacity = 0.48;
        p.mesh.visible = true;
        break;
      }
    }
  }

  private sampleCastleWaypoint(
    waypoints: Array<[number, number]>,
    progress: number,
    outObj: THREE.Object3D
  ) {
    const segCount = waypoints.length - 1;
    if (segCount <= 0 || !this.myCastleAnchor) return;
    const clamped = Math.max(0, Math.min(0.9999, progress));
    const scaled = clamped * segCount;
    const idx = Math.min(segCount - 1, Math.floor(scaled));
    const localT = scaled - idx;
    const p0 = waypoints[idx];
    const p1 = waypoints[idx + 1];
    const nx = p0[0] + (p1[0] - p0[0]) * localT;
    const nz = p0[1] + (p1[1] - p0[1]) * localT;
    const ny = this.getWalkableGroundHeight(nx, nz);

    outObj.position.set(nx, ny, nz);
    const dx = p1[0] - p0[0];
    const dz = p1[1] - p0[1];
    if (dx * dx + dz * dz > 0.0001) {
      outObj.rotation.y = Math.atan2(dx, dz);
    }
  }

  // ============================================================
  // 1. ARCANE BLUE CRYSTAL & GOLD STRATEGIC STRUCTURES + RANDOM CASTLES
  //    (Matching Uploaded Reference Strategy Map)
  // ============================================================
  private createFloatingBadgeSprite(
    title: string,
    subtitle: string,
    starsText: string,
    borderColor: string,
    accentColor: string,
    scaleWidth = 14,
    scaleHeight = 4.6
  ): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 168;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 168);

      // Dark translucent glass pill
      ctx.fillStyle = 'rgba(8, 15, 30, 0.88)';
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(12, 12, 488, 144, 24);
      ctx.fill();
      ctx.stroke();

      // Inner accent glow line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(18, 18, 476, 132, 18);
      ctx.stroke();

      // Stars or Icon header
      if (starsText) {
        ctx.font = "900 32px 'Barlow Condensed', sans-serif";
        ctx.fillStyle = accentColor;
        ctx.textAlign = 'center';
        ctx.fillText(starsText, 256, 52, 452);
      }

      // Main Title
      ctx.font = "800 34px 'Barlow Condensed', sans-serif";
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(title, 256, starsText ? 94 : 76, 452);

      // Subtitle
      ctx.font = "700 24px 'Inter', sans-serif";
      ctx.fillStyle = accentColor;
      ctx.textAlign = 'center';
      ctx.fillText(subtitle, 256, starsText ? 132 : 118, 452);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scaleWidth, scaleHeight, 1);
    sprite.visible = false;
    return sprite;
  }

  private syncSelectedTagVisibility(): void {
    const selectedId = this.selectedEntity && !this.selectedEntity.isDefeated ? this.selectedEntity.id : null;
    this.entityTagSprites.forEach((sprite, id) => {
      if (selectedId === null) {
        sprite.visible = false;
        return;
      }
      const parentCastleId = this.cavalryGuardParentCastleMap.get(id);
      sprite.visible =
        id === selectedId || (parentCastleId !== undefined && parentCastleId === selectedId);
    });
  }

  private initKingdomBuildings() {
    this.scene.add(this.buildingsGroup);

    const stoneTex = createStoneBrickTexture();
    const stoneMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0xe2e8f0,
      roughness: 0.55,
      metalness: 0.25,
    });
    const darkSlateMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.35,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.22,
      metalness: 0.92,
      emissive: 0x92400e,
      emissiveIntensity: 0.45,
    });
    // Arcane Blue Crystal Material (matching the glowing sapphire/cyan crystal spires in the reference image)
    const arcaneCrystalMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 2.2,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.94,
    });
    const deepCrystalMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 1.6,
      roughness: 0.18,
      metalness: 0.4,
    });
    const cyanRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 2.0,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    const goldRingMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xd97706,
      emissiveIntensity: 2.2,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    this.conqueredCrystalMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 2.4,
      roughness: 0.12,
      metalness: 0.38,
      transparent: true,
      opacity: 0.95,
    });
    this.conqueredRingMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 2.3,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });

    const addMesh = (
      parent: THREE.Group,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x = 0,
      y = 0,
      z = 0,
      cast = true
    ) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    const registerEntity = (group: THREE.Group, entity: WorldEntity) => {
      group.userData = { gameEntity: entity };
      this.entitiesMap.set(entity.id, entity);
      this.buildingMeshesMap.set(entity.id, group);

      const hitCollider = new THREE.Mesh(
        new THREE.CylinderGeometry(entity.radius, entity.radius, 18, 8),
        new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0 })
      );
      hitCollider.position.y = 9;
      hitCollider.userData = { gameEntity: entity };
      group.add(hitCollider);

      this.pickableObjects.push(hitCollider);
    };

    // =====================================================================
    // 1. CENTRAL THE CONGRESS ("Emperor Congress Citadel of Crystal and Gold")
    //    Coordinate: [1600, 10.0, 1600]
    // =====================================================================
    const congressPlot = RESERVED_PLOTS.find((p) => p.type === 'congress');
    if (congressPlot) {
      const citadelGroup = new THREE.Group();
      const cY = this.terrainGenerator.getHeightAt(congressPlot.position[0], congressPlot.position[2]);
      congressPlot.position[1] = cY;
      citadelGroup.position.set(congressPlot.position[0], cY, congressPlot.position[2]);
      citadelGroup.scale.setScalar(0.46);

      const congressShadow = createTerrainConformedContactShadow({
        width: 52,
        depth: 52,
        worldX: congressPlot.position[0],
        worldZ: congressPlot.position[2],
        baseGroundY: cY,
        yOffset: 0.08,
        getHeightAt: (x, z) => this.terrainGenerator.getHeightAt(x, z),
        material: this.worldOctagonalShadowMat,
        shiftAmount: 2.35,
        renderOrder: 2,
      });
      citadelGroup.add(congressShadow.mesh);
      this.worldBuildingShadowEntries.push(congressShadow.entry);

      const congressBodyGroup = new THREE.Group();
      congressBodyGroup.rotation.set(0, 0, 0);
      congressBodyGroup.userData = {
        isBuildingBody: true,
        baseScale: 1,
        phase: 0.35,
        breathAmp: 0,
        swayAmp: 0,
        speed: 0.95,
      };
      citadelGroup.add(congressBodyGroup);

      // Grand Octagonal White-Marble & Gold Congress Podium
      addMesh(congressBodyGroup, new THREE.CylinderGeometry(18.5, 20.5, 3.2, 8), stoneMat, 0, 1.6, 0);
      addMesh(congressBodyGroup, new THREE.CylinderGeometry(19.2, 19.2, 0.55, 8), goldMat, 0, 3.3, 0);
      addMesh(congressBodyGroup, new THREE.CylinderGeometry(14.5, 16.0, 3.8, 8), darkSlateMat, 0, 5.2, 0);
      addMesh(congressBodyGroup, new THREE.CylinderGeometry(15.2, 15.2, 0.5, 8), goldMat, 0, 7.2, 0);

      // 4 Cardinal Golden Stairways
      const stairGeo = new THREE.BoxGeometry(6.5, 2.6, 4.2);
      for (const [sx, sz, rotY] of [
        [0, 19.2, 0],
        [0, -19.2, Math.PI],
        [19.2, 0, Math.PI / 2],
        [-19.2, 0, -Math.PI / 2],
      ]) {
        const stair = addMesh(congressBodyGroup, stairGeo, goldMat, sx, 1.3, sz);
        stair.rotation.y = rotY;
      }

      // 4 Corner Golden & Crystal Bastion Turrets
      const cTurretBaseGeo = new THREE.CylinderGeometry(2.8, 3.4, 9.5, 8);
      const cTurretCollarGeo = new THREE.CylinderGeometry(3.3, 3.3, 0.7, 8);
      const cTurretSpireGeo = new THREE.ConeGeometry(2.3, 6.8, 6);
      const cTurretOrbGeo = new THREE.OctahedronGeometry(0.9, 0);
      for (const [tx, tz] of [
        [-12.5, -12.5],
        [12.5, -12.5],
        [-12.5, 12.5],
        [12.5, 12.5],
      ]) {
        addMesh(congressBodyGroup, cTurretBaseGeo, stoneMat, tx, 4.75, tz);
        addMesh(congressBodyGroup, cTurretCollarGeo, goldMat, tx, 9.6, tz);
        addMesh(congressBodyGroup, cTurretSpireGeo, arcaneCrystalMat, tx, 13.3, tz);
        addMesh(congressBodyGroup, cTurretOrbGeo, goldMat, tx, 17.2, tz);
      }

      // Central Colossal Arcane Blue Crystal Spire & Golden Collar
      addMesh(congressBodyGroup, new THREE.CylinderGeometry(8.2, 9.5, 5.5, 8), goldMat, 0, 9.8, 0);
      const mainCrystal = addMesh(
        congressBodyGroup,
        new THREE.ConeGeometry(6.2, 21.0, 6),
        arcaneCrystalMat,
        0,
        22.5,
        0
      );
      mainCrystal.userData = { isCrownJewel: true, baseY: 22.5 };

      const cShardGeo = new THREE.ConeGeometry(2.4, 11.5, 5);
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        const shard = addMesh(
          congressBodyGroup,
          cShardGeo,
          deepCrystalMat,
          Math.cos(ang) * 5.8,
          15.0,
          Math.sin(ang) * 5.8
        );
        shard.rotation.x = Math.sin(ang) * 0.28;
        shard.rotation.z = -Math.cos(ang) * 0.28;
      }

      const haloRing = addMesh(
        congressBodyGroup,
        new THREE.TorusGeometry(8.5, 0.35, 10, 32),
        goldMat,
        0,
        20.5,
        0
      );
      haloRing.rotation.x = Math.PI / 2;
      haloRing.userData = { isBlessingRing: true };

      const citadelGroundRing = new THREE.Mesh(new THREE.RingGeometry(19.5, 21.5, 32), goldRingMat);
      citadelGroundRing.rotation.x = -Math.PI / 2;
      citadelGroundRing.position.y = 0.22;
      citadelGroundRing.renderOrder = 4;
      citadelGroundRing.userData = { isBlessingRing: true };
      citadelGroup.add(citadelGroundRing);

      const cTitle = 'THE CONGRESS';
      const cSub = `Continent 1 Citadel · [${Math.round(congressPlot.position[0])}, ${Math.round(congressPlot.position[2])}]`;
      const cStars = '👑 ★★★ CONGRESS (2C+1B+1A REQ) ★★★';
      const citadelBadge = this.createFloatingBadgeSprite(
        cTitle,
        cSub,
        cStars,
        '#facc15',
        '#fde047',
        18.5,
        5.8
      );
      citadelBadge.position.set(0, 36.5, 0);
      citadelGroup.add(citadelBadge);

      const congressCrystalMeshes: THREE.Mesh[] = [mainCrystal];
      citadelGroup.traverse((ch) => {
        const m = ch as THREE.Mesh;
        if (m.isMesh && (m.material === arcaneCrystalMat || m.material === deepCrystalMat) && m !== mainCrystal) {
          congressCrystalMeshes.push(m);
        }
      });

      this.buildingsGroup.add(citadelGroup);
      const congressCustomSlot = new THREE.Group();
      congressCustomSlot.visible = false;
      citadelGroup.add(congressCustomSlot);
      this.registerWorldSlotTarget('congress', congressBodyGroup, congressCustomSlot, 1.0);
      this.entityTagSprites.set(congressPlot.id, citadelBadge);
      this.buildingConquestRefs.set(congressPlot.id, {
        crystalMeshes: congressCrystalMeshes,
        neutralCrystalMats: congressCrystalMeshes.map((m) => m.material as THREE.Material),
        ringMesh: citadelGroundRing,
        neutralRingMat: goldRingMat,
        badgeSprite: citadelBadge,
        group: citadelGroup,
        badgeY: 36.5,
        neutralBadge: {
          title: cTitle,
          subtitle: cSub,
          starsText: cStars,
          borderColor: '#facc15',
          accentColor: '#fde047',
          scaleW: 18.5,
          scaleH: 5.8,
        },
      });
      registerEntity(citadelGroup, {
        id: congressPlot.id,
        name: congressPlot.name,
        category: 'building',
        type: 'congress',
        subtype: 'congress',
        level: 25,
        position: congressPlot.position,
        radius: 10.5,
        health: 15000,
        maxHealth: 15000,
        tier: 3,
        ownerFaction: 'neutral',
        buffLabel: '+20% All Kingdom Stats',
        description: congressPlot.description,
        actions: ['attack', 'rally', 'scout', 'inspect'],
      });
    }

    // =====================================================================
    // 2, 3 & 4. FLOATING CRYSTAL SHRINES (C = Purple, B = Red, A = Blue)
    //   Modeled after the Floating Crystal Shrine Reference Architecture:
    //   Outer mossy stone rim + moat + twin waterfalls + lotus stair runner +
    //   4 gold-capped bastion towers w/ blue banners + inner portal basin +
    //   hovering faceted crystal + 2 tilted gold rings + colored flames + lightning
    // =====================================================================

    // Procedural Royal Blue Banner & Carpet Texture with Golden Lotus Crest
    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 256;
    bannerCanvas.height = 512;
    const bCtx = bannerCanvas.getContext('2d');
    if (bCtx) {
      const bGrad = bCtx.createLinearGradient(0, 0, 0, 512);
      bGrad.addColorStop(0, '#1e3a8a');
      bGrad.addColorStop(0.55, '#1d4ed8');
      bGrad.addColorStop(1, '#172554');
      bCtx.fillStyle = bGrad;
      bCtx.fillRect(0, 0, 256, 512);

      // Gold side borders & top/bottom trim
      bCtx.strokeStyle = '#facc15';
      bCtx.lineWidth = 14;
      bCtx.strokeRect(10, 10, 236, 492);
      bCtx.strokeStyle = '#fef08a';
      bCtx.lineWidth = 4;
      bCtx.strokeRect(22, 22, 212, 468);

      // Golden 5-petal Lotus Emblem
      bCtx.save();
      bCtx.translate(128, 256);
      bCtx.fillStyle = '#facc15';
      bCtx.strokeStyle = '#fef08a';
      bCtx.lineWidth = 3;
      const drawPetal = (angle: number, len: number, wid: number) => {
        bCtx.save();
        bCtx.rotate(angle);
        bCtx.beginPath();
        bCtx.moveTo(0, 14);
        bCtx.quadraticCurveTo(wid, -len * 0.45, 0, -len);
        bCtx.quadraticCurveTo(-wid, -len * 0.45, 0, 14);
        bCtx.fill();
        bCtx.stroke();
        bCtx.restore();
      };
      drawPetal(0, 74, 24);
      drawPetal(-0.46, 62, 20);
      drawPetal(0.46, 62, 20);
      drawPetal(-0.92, 46, 16);
      drawPetal(0.92, 46, 16);
      bCtx.fillStyle = '#fde047';
      bCtx.beginPath();
      bCtx.ellipse(0, 24, 34, 10, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    }
    const blueLotusTex = new THREE.CanvasTexture(bannerCanvas);
    blueLotusTex.colorSpace = THREE.SRGBColorSpace;
    blueLotusTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const blueBannerMat = new THREE.MeshStandardMaterial({
      map: blueLotusTex,
      roughness: 0.48,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const moatWaterMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.95,
      roughness: 0.1,
      metalness: 0.3,
    });
    const waterfallMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.35,
      roughness: 0.15,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const foamMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x7dd3fc,
      emissiveIntensity: 1.5,
      roughness: 0.35,
      transparent: true,
      opacity: 0.85,
    });
    const mossRockMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.85,
      metalness: 0.08,
    });
    const shrubMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.88,
      metalness: 0.04,
    });

    // Shared Sanctuary Geometries (reused cleanly across all 36 shrines)
    const shOuterFloorGeo = new THREE.CylinderGeometry(7.2, 7.5, 0.36, 32);
    const shOuterRimGeo = new THREE.TorusGeometry(7.1, 0.24, 6, 32);
    const shMoatGeo = new THREE.RingGeometry(4.78, 6.92, 32);
    const shInnerBaseGeo = new THREE.CylinderGeometry(4.86, 5.18, 2.1, 24);
    const shInnerGoldBandGeo = new THREE.CylinderGeometry(4.94, 4.94, 0.18, 24);
    const shInnerWaterGeo = new THREE.CylinderGeometry(4.32, 4.32, 0.1, 24);
    const shWalkNSGeo = new THREE.BoxGeometry(1.45, 0.3, 4.35);
    const shWalkEWGeo = new THREE.BoxGeometry(4.35, 0.3, 1.45);
    const shParapetArcGeo = new THREE.CylinderGeometry(4.65, 4.72, 1.05, 8, 1, false, 0, Math.PI * 0.36);
    const shParapetWallBackGeo = new THREE.CylinderGeometry(4.65, 4.72, 1.05, 10, 1, false, Math.PI * 0.72, Math.PI * 0.56);

    const shStairStepGeo = new THREE.BoxGeometry(2.2, 0.34, 0.45);
    const shStairRailGeo = new THREE.BoxGeometry(0.22, 0.48, 2.75);
    const shCarpetGeo = new THREE.PlaneGeometry(1.46, 2.65);

    const shWaterfallLipGeo = new THREE.BoxGeometry(1.45, 0.26, 0.55);
    const shWaterfallSheetGeo = new THREE.PlaneGeometry(1.38, 2.35, 1, 4);
    const shWaterfallFoamGeo = new THREE.TorusGeometry(0.76, 0.15, 6, 16);

    const shTowerLowerGeo = new THREE.BoxGeometry(1.36, 3.65, 1.36);
    const shTowerUpperGeo = new THREE.BoxGeometry(1.12, 0.72, 1.12);
    const shTowerGoldGeo = new THREE.BoxGeometry(1.26, 0.22, 1.26);
    const shTowerFinialGeo = new THREE.ConeGeometry(0.45, 0.92, 4);
    const shBannerGeo = new THREE.PlaneGeometry(0.74, 1.48);

    const shGatePillarGeo = new THREE.BoxGeometry(0.95, 3.15, 0.95);
    const shGateGoldGeo = new THREE.BoxGeometry(1.06, 0.2, 1.06);
    const shGateFinialGeo = new THREE.ConeGeometry(0.36, 0.78, 4);

    const shBeaconBaseGeo = new THREE.CylinderGeometry(0.42, 0.52, 0.62, 8);
    const shBeaconGoldGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.14, 8);
    const shBeaconCrystalGeo = new THREE.ConeGeometry(0.32, 1.18, 6);

    const shRockGeo = new THREE.DodecahedronGeometry(0.52, 0);
    const shShrubGeo = new THREE.IcosahedronGeometry(0.44, 0);

    const shAltarDrumGeo = new THREE.CylinderGeometry(1.92, 2.15, 0.46, 16);
    const shAltarGoldRingGeo = new THREE.TorusGeometry(1.42, 0.14, 10, 28);
    const shAltarPoolGeo = new THREE.CircleGeometry(1.32, 24);
    const shRunePadGeo = new THREE.BoxGeometry(0.56, 0.16, 0.56);

    // Faceted Floating Hero Crystal (double-pointed jewel bipyramid matching reference silhouette)
    const shHeroCrystalGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -2.55),
        new THREE.Vector2(1.08, -0.58),
        new THREE.Vector2(1.38, 0.65),
        new THREE.Vector2(0.82, 1.95),
        new THREE.Vector2(0.0, 2.9),
      ],
      7
    );
    shHeroCrystalGeo.computeVertexNormals();
    const shHeroCoreGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -1.45),
        new THREE.Vector2(0.58, -0.32),
        new THREE.Vector2(0.74, 0.38),
        new THREE.Vector2(0.0, 1.65),
      ],
      7
    );
    const shGoldOrbitGeo1 = new THREE.TorusGeometry(2.05, 0.068, 8, 36);
    const shGoldOrbitGeo2 = new THREE.TorusGeometry(2.58, 0.056, 8, 36);
    const shPortalBeamGeo = new THREE.CylinderGeometry(0.32, 0.96, 4.4, 12, 1, true);
    const shFlameGeo = new THREE.ConeGeometry(0.28, 1.65, 5);
    shFlameGeo.translate(0, 0.82, 0);

    // Tier visual presets (Purple for C, Red for B, Blue for A — banners/stairs/outer crystals stay blue+gold)
    interface ShrineTierVisualPreset {
      scale: number;
      crystalColor: number;
      crystalEmissive: number;
      coreColor: number;
      flameColor: number;
      lightningColor: number;
      ringColor: number;
      ringEmissive: number;
      badgeBorder: string;
      badgeAccent: string;
      starsText: string;
      subRegion: string;
      level: number;
      health: number;
      tier: number;
      buffLabel: string;
      ringRadiusInner: number;
      ringRadiusOuter: number;
    }

    const tierPresets: Record<'shrine_c' | 'shrine_b' | 'shrine_a', ShrineTierVisualPreset> = {
      shrine_c: {
        scale: 0.78,
        crystalColor: 0xa855f7,
        crystalEmissive: 0x7e22ce,
        coreColor: 0xf0abfc,
        flameColor: 0xd946ef,
        lightningColor: 0xe879f9,
        ringColor: 0xc084fc,
        ringEmissive: 0x9333ea,
        badgeBorder: '#a855f7',
        badgeAccent: '#e9d5ff',
        starsText: '✦ TIER C · PURPLE CRYSTAL ✦',
        subRegion: 'Frontier',
        level: 12,
        health: 3200,
        tier: 1,
        buffLabel: '+5% Resource Yield',
        ringRadiusInner: 5.9,
        ringRadiusOuter: 6.5,
      },
      shrine_b: {
        scale: 0.88,
        crystalColor: 0xef4444,
        crystalEmissive: 0xb91c1c,
        coreColor: 0xfca5a5,
        flameColor: 0xff4d4f,
        lightningColor: 0xfb7185,
        ringColor: 0xf87171,
        ringEmissive: 0xdc2626,
        badgeBorder: '#ef4444',
        badgeAccent: '#fecaca',
        starsText: '★★ TIER B · RED CRYSTAL ★★',
        subRegion: 'Mid Ring',
        level: 16,
        health: 4600,
        tier: 2,
        buffLabel: '+8% March Speed',
        ringRadiusInner: 6.65,
        ringRadiusOuter: 7.3,
      },
      shrine_a: {
        scale: 0.98,
        crystalColor: 0x38bdf8,
        crystalEmissive: 0x0284c7,
        coreColor: 0xbae6fd,
        flameColor: 0x22d3ee,
        lightningColor: 0x7dd3fc,
        ringColor: 0x38bdf8,
        ringEmissive: 0x0284c7,
        badgeBorder: '#38bdf8',
        badgeAccent: '#bae6fd',
        starsText: '★★★ TIER A · BLUE CRYSTAL ★★★',
        subRegion: 'Inner Sanctum',
        level: 20,
        health: 6500,
        tier: 3,
        buffLabel: '+12% Attack Power',
        ringRadiusInner: 7.45,
        ringRadiusOuter: 8.15,
      },
    };

    const tierMaterials = (Object.keys(tierPresets) as Array<'shrine_c' | 'shrine_b' | 'shrine_a'>).reduce(
      (acc, k) => {
        const p = tierPresets[k];
        acc[k] = {
          crystalMat: new THREE.MeshStandardMaterial({
            color: p.crystalColor,
            emissive: p.crystalEmissive,
            emissiveIntensity: 1.85,
            roughness: 0.14,
            metalness: 0.35,
            flatShading: true,
            transparent: true,
            opacity: 0.9,
          }),
          coreMat: new THREE.MeshBasicMaterial({
            color: p.coreColor,
            transparent: true,
            opacity: 0.82,
          }),
          beamMat: new THREE.MeshBasicMaterial({
            color: p.flameColor,
            transparent: true,
            opacity: 0.38,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
          flameMat: new THREE.MeshBasicMaterial({
            color: p.flameColor,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
          poolMat: new THREE.MeshStandardMaterial({
            color: p.coreColor,
            emissive: p.flameColor,
            emissiveIntensity: 2.1,
            roughness: 0.15,
          }),
          ringMat: new THREE.MeshStandardMaterial({
            color: p.ringColor,
            emissive: p.ringEmissive,
            emissiveIntensity: 2.0,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88,
          }),
          wardGeo: new THREE.RingGeometry(p.ringRadiusInner, p.ringRadiusOuter, 32),
        };
        return acc;
      },
      {} as Record<
        'shrine_c' | 'shrine_b' | 'shrine_a',
        {
          crystalMat: THREE.MeshStandardMaterial;
          coreMat: THREE.MeshBasicMaterial;
          beamMat: THREE.MeshBasicMaterial;
          flameMat: THREE.MeshBasicMaterial;
          poolMat: THREE.MeshStandardMaterial;
          ringMat: THREE.MeshStandardMaterial;
          wardGeo: THREE.RingGeometry;
        }
      >
    );

    const buildFloatingCrystalShrine = (
      site: (typeof RESERVED_PLOTS)[number],
      tierKey: 'shrine_c' | 'shrine_b' | 'shrine_a',
      idx: number
    ) => {
      const preset = tierPresets[tierKey];
      const mats = tierMaterials[tierKey];
      const groundY = this.terrainGenerator.getHeightAt(site.position[0], site.position[2]);
      site.position[1] = groundY;

      const rootGroup = new THREE.Group();
      rootGroup.position.set(site.position[0], groundY, site.position[2]);

      const shrineShadow = createTerrainConformedContactShadow({
        width: 19.4 * preset.scale,
        depth: 19.4 * preset.scale,
        worldX: site.position[0],
        worldZ: site.position[2],
        baseGroundY: groundY,
        yOffset: 0.06,
        getHeightAt: (x, z) => this.terrainGenerator.getHeightAt(x, z),
        material: this.worldRadialShadowMat,
        shiftAmount: 1.2 * preset.scale,
        renderOrder: 2,
      });
      rootGroup.add(shrineShadow.mesh);
      this.worldBuildingShadowEntries.push(shrineShadow.entry);

      // Scaled architectural container matching reference proportions (kept straight and upright)
      const archGroup = new THREE.Group();
      archGroup.scale.setScalar(preset.scale);
      archGroup.rotation.set(0, 0, 0);
      archGroup.userData = {
        isBuildingBody: true,
        baseScale: preset.scale,
        phase: idx * 0.95,
        breathAmp: 0,
        swayAmp: 0,
        speed: 1.3,
      };
      rootGroup.add(archGroup);

      // 1. Outer Stone Floor, Rim & Moat
      addMesh(archGroup, shOuterFloorGeo, stoneMat, 0, 0.18, 0);
      const outerRim = addMesh(archGroup, shOuterRimGeo, stoneMat, 0, 0.44, 0);
      outerRim.rotation.x = -Math.PI / 2;
      const moat = addMesh(archGroup, shMoatGeo, moatWaterMat, 0, 0.37, 0, false);
      moat.rotation.x = -Math.PI / 2;

      // Outer mossy rocks & green foliage shrubs along rim & waterfall banks
      for (const [rx, rz, rs] of [
        [-5.3, 4.4, 1.1], [5.3, 4.4, 1.1],
        [-6.3, 2.2, 0.9], [6.3, 2.2, 0.9],
        [-5.8, -3.5, 1.0], [5.8, -3.5, 1.0],
        [-3.2, -6.2, 0.95], [3.2, -6.2, 0.95],
      ]) {
        const rock = addMesh(archGroup, shRockGeo, mossRockMat, rx, 0.55, rz);
        rock.scale.setScalar(rs);
        rock.rotation.set(rx * 0.4, rz * 0.5, 0.3);
        const shrub = addMesh(archGroup, shShrubGeo, shrubMat, rx * 1.04, 0.72, rz * 1.02);
        shrub.scale.setScalar(rs * 0.9);
      }

      // 2. Inner Raised Circular Sanctuary Platform & Cross Walkways
      addMesh(archGroup, shInnerBaseGeo, stoneMat, 0, 1.05, 0);
      addMesh(archGroup, shInnerGoldBandGeo, goldMat, 0, 2.04, 0);
      addMesh(archGroup, shInnerWaterGeo, moatWaterMat, 0, 2.15, 0, false);
      addMesh(archGroup, shWalkNSGeo, stoneMat, 0, 2.22, 0);
      addMesh(archGroup, shWalkEWGeo, stoneMat, 0, 2.22, 0);

      // Curved stone colonnade parapet walls (left, right, and rear) leaving front stair open
      const leftParapet = addMesh(archGroup, shParapetArcGeo, stoneMat, 0, 2.65, 0);
      leftParapet.rotation.y = Math.PI * 0.28;
      const rightParapet = addMesh(archGroup, shParapetArcGeo, stoneMat, 0, 2.65, 0);
      rightParapet.rotation.y = -Math.PI * 0.64;
      addMesh(archGroup, shParapetWallBackGeo, stoneMat, 0, 2.65, 0);

      // 3. Front Grand Staircase (+Z) + Royal Blue & Gold Lotus Carpet Runner
      for (let step = 0; step < 6; step++) {
        const frac = step / 5;
        const sy = 0.45 + frac * 1.65;
        const sz = 6.7 - frac * 2.15;
        addMesh(archGroup, shStairStepGeo, stoneMat, 0, sy, sz);
      }
      const stairSlopeAngle = Math.atan2(1.75, 2.25);
      for (const side of [-1, 1]) {
        const rail = addMesh(archGroup, shStairRailGeo, goldMat, side * 1.15, 1.48, 5.65);
        rail.rotation.x = stairSlopeAngle;
      }
      const carpet = addMesh(archGroup, shCarpetGeo, blueBannerMat, 0, 1.46, 5.65, false);
      carpet.rotation.x = -Math.PI / 2 + stairSlopeAngle;

      // 4. Twin Cascading Waterfalls Flanking the Front Stairs
      const waterfallFoams: THREE.Mesh[] = [];
      for (const side of [-1, 1]) {
        addMesh(archGroup, shWaterfallLipGeo, stoneMat, side * 2.75, 2.1, 4.45);
        const sheet = addMesh(archGroup, shWaterfallSheetGeo, waterfallMat, side * 2.85, 1.28, 5.25, false);
        sheet.rotation.x = -0.58;
        sheet.rotation.z = side * -0.06;
        const foam = addMesh(archGroup, shWaterfallFoamGeo, foamMat, side * 2.95, 0.42, 5.88, false);
        foam.rotation.x = -Math.PI / 2;
        waterfallFoams.push(foam);
      }

      // 5. Four Corner Bastion Towers + 2 Front Gate Pillars (Gold Caps, Sapphire Pyramid Finials, Blue Lotus Banners)
      const banners: THREE.Mesh[] = [];
      const towerCoords: Array<[number, number, number]> = [
        [-3.25, 3.15, -0.55],
        [3.25, 3.15, 0.55],
        [-3.25, -3.15, -2.35],
        [3.25, -3.15, 2.35],
      ];
      for (const [tx, tz, rotY] of towerCoords) {
        addMesh(archGroup, shTowerLowerGeo, stoneMat, tx, 1.85, tz);
        addMesh(archGroup, shTowerUpperGeo, stoneMat, tx, 4.02, tz);
        addMesh(archGroup, shTowerGoldGeo, goldMat, tx, 4.48, tz);
        const finial = addMesh(archGroup, shTowerFinialGeo, arcaneCrystalMat, tx, 5.05, tz);
        finial.rotation.y = Math.PI / 4;

        // Vertical Royal Blue Golden Lotus Banner on outward face of tower
        const bGroup = new THREE.Group();
        bGroup.position.set(tx + Math.sin(rotY) * 0.72, 2.55, tz + Math.cos(rotY) * 0.72);
        bGroup.rotation.y = rotY;
        const bMesh = addMesh(bGroup, shBannerGeo, blueBannerMat, 0, -0.55, 0);
        archGroup.add(bGroup);
        banners.push(bMesh);
      }
      // 2 Front Stair Gate Pillars (Blue & Gold matching reference)
      for (const side of [-1, 1]) {
        addMesh(archGroup, shGatePillarGeo, stoneMat, side * 1.48, 1.62, 4.55);
        addMesh(archGroup, shGateGoldGeo, goldMat, side * 1.48, 3.26, 4.55);
        const gateFinial = addMesh(archGroup, shGateFinialGeo, arcaneCrystalMat, side * 1.48, 3.75, 4.55);
        gateFinial.rotation.y = Math.PI / 4;
      }

      // 6. Four Small Glowing Blue Perimeter Crystal Beacons (2 stair foot + 2 outer moat sides)
      for (const [bx, by, bz] of [
        [-1.68, 0.45, 6.48],
        [1.68, 0.45, 6.48],
        [-6.45, 0.5, 0.0],
        [6.45, 0.5, 0.0],
      ]) {
        addMesh(archGroup, shBeaconBaseGeo, stoneMat, bx, by + 0.3, bz);
        addMesh(archGroup, shBeaconGoldGeo, goldMat, bx, by + 0.65, bz);
        addMesh(archGroup, shBeaconCrystalGeo, arcaneCrystalMat, bx, by + 1.26, bz);
      }

      // 7. Central Golden Portal Basin & 4 Rune Pads
      addMesh(archGroup, shAltarDrumGeo, stoneMat, 0, 2.42, 0);
      const altarGoldRing = addMesh(archGroup, shAltarGoldRingGeo, goldMat, 0, 2.7, 0);
      altarGoldRing.rotation.x = -Math.PI / 2;
      const portalDisc = addMesh(archGroup, shAltarPoolGeo, mats.poolMat, 0, 2.64, 0, false);
      portalDisc.rotation.x = -Math.PI / 2;
      for (const [rx, rz] of [
        [-1.85, 0],
        [1.85, 0],
        [0, -1.85],
        [0, 1.85],
      ]) {
        addMesh(archGroup, shRunePadGeo, arcaneCrystalMat, rx, 2.38, rz);
      }

      // 8. Huge Faceted Floating Hero Crystal + Glow Core + Twin Tilted Gold Orbit Rings
      const crystalGroup = new THREE.Group();
      const crystalBaseY = 6.95;
      crystalGroup.position.set(0, crystalBaseY, 0);
      addMesh(crystalGroup, shHeroCrystalGeo, mats.crystalMat, 0, 0, 0);
      addMesh(crystalGroup, shHeroCoreGeo, mats.coreMat, 0, 0, 0, false);

      const orbitRing1 = addMesh(crystalGroup, shGoldOrbitGeo1, goldMat, 0, -0.35, 0, true);
      orbitRing1.rotation.set(Math.PI / 2 + 0.38, 0.25, 0);
      const orbitRing2 = addMesh(crystalGroup, shGoldOrbitGeo2, goldMat, 0, 0.3, 0, true);
      orbitRing2.rotation.set(Math.PI / 2 - 0.42, -0.3, 0);
      archGroup.add(crystalGroup);

      // 9. Vertical Rising Energy Beam + 6 Rising Tier-Colored Flame Tongues
      const portalBeam = addMesh(archGroup, shPortalBeamGeo, mats.beamMat, 0, 4.75, 0, false);
      const flameTongues: Array<{
        mesh: THREE.Mesh;
        baseX: number;
        baseY: number;
        baseZ: number;
        phase: number;
        speed: number;
      }> = [];
      for (let f = 0; f < 6; f++) {
        const ang = (f * Math.PI * 2) / 6;
        const rad = f % 2 === 0 ? 1.15 : 0.72;
        const fx = Math.cos(ang) * rad;
        const fz = Math.sin(ang) * rad;
        const fy = 2.68;
        const flameMesh = addMesh(archGroup, shFlameGeo, mats.flameMat, fx, fy, fz, false);
        flameTongues.push({
          mesh: flameMesh,
          baseX: fx,
          baseY: fy,
          baseZ: fz,
          phase: idx * 0.7 + f * 1.15,
          speed: 5.5 + (f % 3) * 1.4,
        });
      }

      // 10. Crackling 3D Lightning Arcs (4 pre-allocated bolts spanning corner spires -> floating crystal)
      const lightningMat = new THREE.LineBasicMaterial({
        color: preset.lightningColor,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const lightningBolts: Array<{
        line: THREE.Line;
        positions: Float32Array;
        startX: number;
        startY: number;
        startZ: number;
        endX: number;
        endY: number;
        endZ: number;
        jitter: number;
        phase: number;
      }> = [];
      const boltAnchors: Array<[number, number, number, number, number, number]> = [
        [-3.25, 5.15, 3.15, -0.65, 6.95, 0.55],
        [3.25, 5.15, 3.15, 0.65, 7.35, 0.55],
        [-3.25, 5.15, -3.15, -0.55, 7.65, -0.55],
        [3.25, 5.15, -3.15, 0.55, 6.55, -0.55],
      ];
      boltAnchors.forEach(([sx, sy, sz, ex, ey, ez], bIdx) => {
        const positions = new Float32Array(7 * 3);
        const geo = new THREE.BufferGeometry();
        const attr = new THREE.BufferAttribute(positions, 3);
        attr.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('position', attr);
        const line = new THREE.Line(geo, lightningMat);
        line.frustumCulled = false;
        archGroup.add(line);
        lightningBolts.push({
          line,
          positions,
          startX: sx,
          startY: sy,
          startZ: sz,
          endX: ex,
          endY: ey,
          endZ: ez,
          jitter: 0.52,
          phase: idx * 1.3 + bIdx * 1.7,
        });
      });

      this.animatedShrines.push({
        crystalGroup,
        crystalBaseY,
        orbitRing1,
        orbitRing2,
        portalBeam,
        portalDisc,
        flameTongues,
        waterfallFoams,
        banners,
        lightningBolts,
        lightningMat,
        lastBoltBucket: -1,
        phase: idx * 0.85,
      });

      // 11. Outer Ground Sovereignty Ring (Tier-colored when neutral -> Emerald when captured)
      const outerRing = new THREE.Mesh(mats.wardGeo, mats.ringMat);
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.y = 0.22;
      outerRing.renderOrder = 4;
      outerRing.userData = { isWardRing: true };
      rootGroup.add(outerRing);

      // 12. Floating HUD Badge Sprite
      const sTitle = site.name.toUpperCase();
      const sSub = `[${Math.round(site.position[0])}, ${Math.round(site.position[2])}] · ${preset.subRegion}`;
      const badgeW = tierKey === 'shrine_a' ? 14.5 : tierKey === 'shrine_b' ? 13.2 : 12.0;
      const badgeH = tierKey === 'shrine_a' ? 4.6 : tierKey === 'shrine_b' ? 4.3 : 4.0;
      const badgeY = (crystalBaseY + 3.4) * preset.scale + 4.4;
      const badge = this.createFloatingBadgeSprite(
        sTitle,
        sSub,
        preset.starsText,
        preset.badgeBorder,
        preset.badgeAccent,
        badgeW,
        badgeH
      );
      badge.position.set(0, badgeY, 0);
      rootGroup.add(badge);

      this.buildingsGroup.add(rootGroup);
      const shrineCustomSlot = new THREE.Group();
      shrineCustomSlot.visible = false;
      rootGroup.add(shrineCustomSlot);
      this.registerWorldSlotTarget(tierKey, archGroup, shrineCustomSlot, preset.scale);
      this.entityTagSprites.set(site.id, badge);
      // Keep crystalMeshes empty on shrines so captured shrines preserve Purple/Red/Blue crystals
      // while turning the ground ring & floating badge emerald green.
      this.buildingConquestRefs.set(site.id, {
        crystalMeshes: [],
        neutralCrystalMats: [],
        ringMesh: outerRing,
        neutralRingMat: mats.ringMat,
        badgeSprite: badge,
        group: rootGroup,
        badgeY,
        neutralBadge: {
          title: sTitle,
          subtitle: sSub,
          starsText: preset.starsText,
          borderColor: preset.badgeBorder,
          accentColor: preset.badgeAccent,
          scaleW: badgeW,
          scaleH: badgeH,
        },
      });

      registerEntity(rootGroup, {
        id: site.id,
        name: site.name,
        category: 'building',
        type: tierKey,
        subtype: tierKey,
        level: preset.level,
        position: site.position,
        radius: site.radius,
        health: preset.health,
        maxHealth: preset.health,
        tier: preset.tier,
        ownerFaction: 'neutral',
        buffLabel: preset.buffLabel,
        description: site.description,
        actions: ['attack', 'rally', 'scout', 'inspect'],
      });
    };

    RESERVED_PLOTS.filter((p) => p.type === 'shrine_a').forEach((site, idx) =>
      buildFloatingCrystalShrine(site, 'shrine_a', idx)
    );
    RESERVED_PLOTS.filter((p) => p.type === 'shrine_b').forEach((site, idx) =>
      buildFloatingCrystalShrine(site, 'shrine_b', idx + 10)
    );
    RESERVED_PLOTS.filter((p) => p.type === 'shrine_c').forEach((site, idx) =>
      buildFloatingCrystalShrine(site, 'shrine_c', idx + 30)
    );
    this.rebuildBuildingAnimCache();
  }

  private rebuildBuildingAnimCache() {
    this.animBuildingBanners = [];
    this.animBuildingDragonBanners = [];
    this.animBuildingPrayerFlags = [];
    this.animBuildingWardRings = [];
    this.animBuildingBlessingRings = [];
    this.animBuildingWardOrbs = [];
    this.animBuildingBodies = [];
    this.animCrownJewels = [];
    const registerChild = (child: THREE.Object3D, idx: number) => {
      const ud = child.userData;
      if (!ud) return;
      if (ud.isBanner) {
        this.animBuildingBanners.push({ obj: child, idx });
      } else if (ud.isDragonBanner) {
        this.animBuildingDragonBanners.push({ obj: child, phase: Number(ud.phase || 0) });
      } else if (ud.isPrayerFlag) {
        this.animBuildingPrayerFlags.push({ obj: child, idx });
      } else if (ud.isWardRing) {
        this.animBuildingWardRings.push(child);
      } else if (ud.isBlessingRing) {
        this.animBuildingBlessingRings.push(child);
      } else if (ud.isWardOrb) {
        this.animBuildingWardOrbs.push({
          obj: child,
          radius: Number(ud.orbitRadius || 7.5),
          speed: Number(ud.orbitSpeed || 1.6),
          phase: Number(ud.orbitPhase || 0),
        });
      } else if (ud.isCrownJewel) {
        this.animCrownJewels.push({
          obj: child,
          baseY: Number(ud.baseY ?? child.position.y),
        });
      } else if (ud.isBuildingBody) {
        this.animBuildingBodies.push({
          obj: child,
          baseScale: Number(ud.baseScale ?? 1),
          phase: Number(ud.phase ?? 0),
          breathAmp: Number(ud.breathAmp ?? 0.013),
          swayAmp: Number(ud.swayAmp ?? 0.006),
          speed: Number(ud.speed ?? 1.25),
        });
      }
    };
    const bGroups = this.buildingsGroup.children;
    for (let idx = 0; idx < bGroups.length; idx++) {
      const bChildren = bGroups[idx].children;
      for (let j = 0; j < bChildren.length; j++) {
        const child = bChildren[j];
        registerChild(child, idx);
        if (child.userData?.isBuildingBody) {
          const bodyChildren = child.children;
          for (let k = 0; k < bodyChildren.length; k++) {
            registerChild(bodyChildren[k], idx);
          }
        }
      }
    }
  }

  /**
   * Draws 3D tactical leyline connectors representing the Continent 1 lattice
   * between Shrine C1–C20 -> Shrine B1–B12 -> Shrine A1–A4 -> The Congress
   */
  private initStrategicDistanceLines() {
    this.scene.add(this.strategicLinesGroup);

    const plotMap = new Map<string, [number, number, number]>();
    for (const p of RESERVED_PLOTS) {
      plotMap.set(p.id, p.position);
    }

    const goldLineMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
    });
    const cyanLineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });

    for (const link of STRATEGIC_DISTANCE_LINKS) {
      const fromPos = plotMap.get(link.fromId);
      const toPos = plotMap.get(link.toId);
      if (!fromPos || !toPos) continue;

      const pts: THREE.Vector3[] = [];
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = THREE.MathUtils.lerp(fromPos[0], toPos[0], t);
        const z = THREE.MathUtils.lerp(fromPos[2], toPos[2], t);
        const y = this.terrainGenerator.getHeightAt(x, z) + 0.65;
        pts.push(new THREE.Vector3(x, y, z));
      }

      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(geo, link.color === 'gold' ? goldLineMat : cyanLineMat);
      this.strategicLinesGroup.add(line);
    }
  }

  private ensureRealisticMaterials() {
    if (this.sharedMats) return this.sharedMats;

    const ashlarStoneTex = createHimalayanAshlarStoneTexture();
    const ashlarNormalTex = createHimalayanAshlarNormalMap();
    const woodTex = createWoodPlankTexture();
    const roofTex = createRoofTileTexture();
    const pagodaRoofTex = createPagodaShingleRoofTexture();
    const pagodaRoofNormTex = createPagodaRoofNormalMap();
    const graniteTex = createGraniteQuarryTexture();
    const barkTex = createTimberBarkTexture();
    const logEndTex = createLogEndGrainTexture();
    const soilTex = createFarmlandSoilTexture();
    const wheatTex = createWheatCropTexture();
    const goldRockTex = createGoldOreRockTexture();
    const plasterTex = createCastlePlasterTexture();
    const newariPlasterTex = createNewariWhitePlasterTexture();
    const newariDoorTex = createNewariCarvedWoodDoorTexture();
    const dragonBannerTex = createDragonBannerTexture();
    const nepaleseCrestBannerTex = createNepaleseCrestBannerTexture();
    const nepalesePennantTex = createNepaleseDoublePennantTexture();
    const crimsonDrapeTex = createCrimsonTempleDrapeTexture();
    const prayerFlagTex = createPrayerFlagTexture();

    const maxAniso = this.renderer ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy()) : 4;
    for (const tex of [
      ashlarStoneTex,
      ashlarNormalTex,
      woodTex,
      roofTex,
      pagodaRoofTex,
      pagodaRoofNormTex,
      graniteTex,
      barkTex,
      logEndTex,
      soilTex,
      wheatTex,
      goldRockTex,
      plasterTex,
      newariPlasterTex,
      newariDoorTex,
      dragonBannerTex,
      nepaleseCrestBannerTex,
      nepalesePennantTex,
      crimsonDrapeTex,
      prayerFlagTex,
    ]) {
      tex.anisotropy = maxAniso;
    }

    this.sharedMats = {
      castleStone: new THREE.MeshStandardMaterial({
        map: ashlarStoneTex,
        normalMap: ashlarNormalTex,
        normalScale: new THREE.Vector2(1.2, 1.2),
        color: 0xe6e1d6,
        roughness: 0.88,
        metalness: 0.03,
        envMapIntensity: 0.22,
      }),
      castleDarkStone: new THREE.MeshStandardMaterial({
        map: ashlarStoneTex,
        normalMap: ashlarNormalTex,
        normalScale: new THREE.Vector2(1.05, 1.05),
        color: 0x9c968b,
        roughness: 0.9,
        metalness: 0.04,
        envMapIntensity: 0.2,
      }),
      castlePlaster: new THREE.MeshStandardMaterial({
        map: plasterTex,
        color: 0xdfd8ca,
        roughness: 0.86,
        metalness: 0.02,
        envMapIntensity: 0.24,
      }),
      newariPlaster: new THREE.MeshStandardMaterial({
        map: newariPlasterTex,
        color: 0xeae2d2,
        roughness: 0.84,
        metalness: 0.02,
        envMapIntensity: 0.24,
      }),
      castleTimber: new THREE.MeshStandardMaterial({
        map: woodTex,
        color: 0x7e5028,
        roughness: 0.8,
        metalness: 0.04,
        envMapIntensity: 0.26,
      }),
      newariDarkTimber: new THREE.MeshStandardMaterial({
        map: woodTex,
        color: 0x5c3319,
        roughness: 0.76,
        metalness: 0.05,
        envMapIntensity: 0.26,
      }),
      myCastleRoof: new THREE.MeshStandardMaterial({
        map: roofTex,
        color: 0xb43b2a,
        roughness: 0.62,
        metalness: 0.12,
        envMapIntensity: 0.35,
      }),
      pagodaShingleRoof: new THREE.MeshStandardMaterial({
        map: pagodaRoofTex,
        normalMap: pagodaRoofNormTex,
        normalScale: new THREE.Vector2(1.15, 1.15),
        color: 0xebe4da,
        roughness: 0.74,
        metalness: 0.05,
        envMapIntensity: 0.25,
      }),
      allianceRoof: new THREE.MeshStandardMaterial({
        map: roofTex,
        normalMap: pagodaRoofNormTex,
        normalScale: new THREE.Vector2(0.65, 0.65),
        color: 0x3b6ea5,
        roughness: 0.58,
        metalness: 0.16,
        envMapIntensity: 0.4,
      }),
      enemyRoof: new THREE.MeshStandardMaterial({
        map: roofTex,
        normalMap: pagodaRoofNormTex,
        normalScale: new THREE.Vector2(0.65, 0.65),
        color: 0x991b1b,
        roughness: 0.56,
        metalness: 0.2,
        envMapIntensity: 0.4,
      }),
      wroughtIron: new THREE.MeshStandardMaterial({
        color: 0x2a3038,
        roughness: 0.42,
        metalness: 0.86,
      }),
      agedBrass: new THREE.MeshStandardMaterial({
        color: 0xd4a438,
        roughness: 0.28,
        metalness: 0.88,
      }),
      gildedGoldTrim: new THREE.MeshStandardMaterial({
        color: 0xebb634,
        emissive: 0x7c4a03,
        emissiveIntensity: 0.34,
        roughness: 0.32,
        metalness: 0.65,
        envMapIntensity: 0.95,
      }),
      crimsonTempleDrape: new THREE.MeshStandardMaterial({
        map: crimsonDrapeTex,
        color: 0xf1ece6,
        roughness: 0.72,
        metalness: 0.04,
        side: THREE.DoubleSide,
        envMapIntensity: 0.26,
      }),
      newariGateDoor: new THREE.MeshStandardMaterial({
        map: newariDoorTex,
        color: 0xf5efe6,
        roughness: 0.66,
        metalness: 0.1,
        envMapIntensity: 0.3,
      }),
      stupaWhitewash: new THREE.MeshStandardMaterial({
        color: 0xe4ddd0,
        roughness: 0.84,
        metalness: 0.02,
        envMapIntensity: 0.24,
      }),
      courtyardBlossom: new THREE.MeshStandardMaterial({
        color: 0xec4899,
        emissive: 0x831843,
        emissiveIntensity: 0.16,
        roughness: 0.84,
        metalness: 0.02,
        envMapIntensity: 0.25,
      }),
      warmWindow: new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.95,
        roughness: 0.35,
      }),
      flameEmber: new THREE.MeshStandardMaterial({
        color: 0xff922b,
        emissive: 0xff5400,
        emissiveIntensity: 2.8,
        roughness: 0.4,
      }),
      darkCavern: new THREE.MeshStandardMaterial({
        color: 0x090b10,
        roughness: 0.98,
        metalness: 0.0,
      }),
      dragonBanner: new THREE.MeshStandardMaterial({
        map: dragonBannerTex,
        side: THREE.DoubleSide,
        roughness: 0.65,
        envMapIntensity: 0.3,
      }),
      nepaleseWallBanner: new THREE.MeshStandardMaterial({
        map: nepaleseCrestBannerTex,
        color: 0xf5f0eb,
        side: THREE.DoubleSide,
        roughness: 0.7,
        envMapIntensity: 0.28,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      nepalesePennantFlag: new THREE.MeshStandardMaterial({
        map: nepalesePennantTex,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.66,
        envMapIntensity: 0.3,
      }),
      prayerFlagStrip: new THREE.MeshStandardMaterial({
        map: prayerFlagTex,
        side: THREE.DoubleSide,
        roughness: 0.74,
        envMapIntensity: 0.28,
      }),
      allianceBanner: new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        side: THREE.DoubleSide,
        roughness: 0.65,
      }),
      enemyBanner: new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.62,
      }),
      graniteRock: new THREE.MeshStandardMaterial({
        map: graniteTex,
        color: 0x9ca3af,
        roughness: 0.9,
        metalness: 0.05,
      }),
      cutStoneBlock: new THREE.MeshStandardMaterial({
        map: ashlarStoneTex,
        normalMap: ashlarNormalTex,
        normalScale: new THREE.Vector2(0.75, 0.75),
        color: 0xd8dce2,
        roughness: 0.82,
        metalness: 0.05,
      }),
      timberBark: new THREE.MeshStandardMaterial({
        map: barkTex,
        roughness: 0.92,
        metalness: 0.02,
      }),
      logEndGrain: new THREE.MeshStandardMaterial({
        map: logEndTex,
        roughness: 0.84,
        metalness: 0.02,
      }),
      sawSteel: new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.22,
        metalness: 0.94,
      }),
      pineFoliageDark: new THREE.MeshStandardMaterial({
        color: 0x1f4729,
        roughness: 0.88,
        metalness: 0.02,
      }),
      pineFoliageMid: new THREE.MeshStandardMaterial({
        color: 0x2c5e34,
        roughness: 0.86,
        metalness: 0.02,
      }),
      farmlandSoil: new THREE.MeshStandardMaterial({
        map: soilTex,
        roughness: 0.95,
        metalness: 0.02,
      }),
      wheatCrop: new THREE.MeshStandardMaterial({
        map: wheatTex,
        roughness: 0.88,
        metalness: 0.02,
      }),
      hayStraw: new THREE.MeshStandardMaterial({
        color: 0xd4a742,
        roughness: 0.92,
        metalness: 0.02,
      }),
      farmWater: new THREE.MeshStandardMaterial({
        color: 0x0e7490,
        roughness: 0.12,
        metalness: 0.35,
        transparent: true,
        opacity: 0.86,
      }),
      sailCanvas: new THREE.MeshStandardMaterial({
        color: 0xf1ead8,
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
      goldOreRock: new THREE.MeshStandardMaterial({
        map: goldRockTex,
        roughness: 0.82,
        metalness: 0.18,
      }),
      pureGold: new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        metalness: 0.95,
        roughness: 0.16,
        emissive: 0x854d0e,
        emissiveIntensity: 0.35,
      }),
      ironOreMat: new THREE.MeshStandardMaterial({
        color: 0x525d6d,
        metalness: 0.78,
        roughness: 0.42,
      }),
      burlapSack: new THREE.MeshStandardMaterial({
        color: 0xa18864,
        roughness: 0.94,
        metalness: 0.02,
      }),
      crystalOreMat: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.45,
        roughness: 0.14,
        metalness: 0.25,
        transparent: true,
        opacity: 0.92,
      }),
      crystalCoreMat: new THREE.MeshStandardMaterial({
        color: 0xa5f3fc,
        emissive: 0x22d3ee,
        emissiveIntensity: 2.1,
        roughness: 0.08,
        metalness: 0.3,
      }),
    };

    return this.sharedMats;
  }

  /**
   * Spawns User's "My Castle" and 10 Alliance Member Castles at random non-overlapping locations
   */
  private initRandomCastles() {
    this.scene.add(this.castlesGroup);
    this.populateCastles(false);
  }

  public relocateCastles(focusMyCastle = true): CastleSpawnData[] {
    if (!this.worldMapBuilt) {
      this.ensureWorldMapBuilt();
      if (!focusMyCastle) return this.castlesList;
    }
    return this.populateCastles(focusMyCastle);
  }

  private populateCastles(focusMyCastle = true): CastleSpawnData[] {
    // 1. Clean up old castle meshes, entities, and pickables
    for (const oldPick of this.castlePickables) {
      const idx = this.pickableObjects.indexOf(oldPick);
      if (idx !== -1) this.pickableObjects.splice(idx, 1);
    }
    this.castlePickables = [];

    for (const c of this.castlesList) {
      this.entitiesMap.delete(c.id);
      this.buildingMeshesMap.delete(c.id);
      this.castleBadgeRefs.delete(c.id);
      this.entityTagSprites.delete(c.id);
      this.castleBurningMap.delete(c.id);
    }
    this.castleShadowEntries.length = 0;
    this.myCastlePortcullisGroup = null;
    this.myCastlePortcullisLift = 0;
    this.disposeCustomCastleGlbGroup();
    this.castleArchSlots.length = 0;
    this.myCastleArchParent = null;
    this.myCastleProceduralKeepGroup = null;

    while (this.castlesGroup.children.length > 0) {
      const child = this.castlesGroup.children[0];
      this.castlesGroup.remove(child);
    }

    // 2. Generate new non-overlapping random coordinates for My Castle + 10 Alliance Castles + 6 Enemy Castles
    this.castlesList = generateRandomCastles(
      (x, z) => this.terrainGenerator.getHeightAt(x, z),
      this.playerAlliance
    );

    const mats = this.ensureRealisticMaterials();

    const addPart = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x = 0,
      y = 0,
      z = 0
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    for (let castleIdx = 0; castleIdx < this.castlesList.length; castleIdx++) {
      const castle = this.castlesList[castleIdx];
      const cGroup = new THREE.Group();
      const groundY = this.terrainGenerator.getHeightAt(castle.position[0], castle.position[2]);
      castle.position[1] = groundY;
      cGroup.position.set(castle.position[0], groundY, castle.position[2]);

      const isMine = castle.isMyCastle;
      const isEnemy = castle.faction === 'enemy';
      const s = isMine ? 0.74 : isEnemy ? 0.65 : 0.60;
      const roofMat = isMine ? mats.myCastleRoof : isEnemy ? mats.enemyRoof : mats.allianceRoof;
      const bannerMat = isMine ? mats.dragonBanner : isEnemy ? mats.enemyBanner : mats.allianceBanner;

      // Ground contact shadow conformed to castle terrain slope
      const castleShadow = createTerrainConformedContactShadow({
        width: 31 * s,
        depth: 31 * s,
        worldX: castle.position[0],
        worldZ: castle.position[2],
        baseGroundY: groundY,
        yOffset: 0.07,
        getHeightAt: (x, z) => this.terrainGenerator.getHeightAt(x, z),
        material: this.worldOctagonalShadowMat,
        shiftAmount: 1.65 * s,
        renderOrder: 2,
      });
      cGroup.add(castleShadow.mesh);
      this.castleShadowEntries.push(castleShadow.entry);

      // Architectural body wrapper anchored at ground base (keeps shadow, ring, flames & badge steady)
      const castleBodyGroup = new THREE.Group();
      castleBodyGroup.userData = {
        isCastleBody: true,
        phase: castleIdx * 1.27,
        breathAmp: 0,
        swayAmp: 0,
        speed: isMine ? 1.1 : 1.25,
      };
      cGroup.add(castleBodyGroup);

      // Keep the octagonal plinth, South drawbridge, portcullis, fire braziers & faction banners
      // separate from the procedural keep + walls so an uploaded/local GLB replaces every castle cleanly.
      const keepArchGroup = new THREE.Group();
      castleBodyGroup.add(keepArchGroup);
      this.castleArchSlots.push({
        castleId: castle.id,
        faction: isMine ? 'my' : isEnemy ? 'enemy' : 'alliance',
        scale: s,
        archParent: castleBodyGroup,
        proceduralKeepGroup: keepArchGroup,
        customGlbGroup: null,
      });
      if (isMine) {
        this.myCastleArchParent = castleBodyGroup;
        this.myCastleProceduralKeepGroup = keepArchGroup;
      }

      // Architectural helper builders for the Himalayan Pagoda Fortress Citadel
      const addPagodaRoofTier = (
        parent: THREE.Object3D,
        radius: number,
        height: number,
        y: number,
        x = 0,
        z = 0
      ) => {
        const eavesTrim = addPart(
          parent,
          new THREE.BoxGeometry(radius * 1.54, 0.22 * s, radius * 1.54),
          mats.gildedGoldTrim,
          x,
          y - height * 0.46,
          z
        );
        eavesTrim.castShadow = true;
        const bracketCollar = addPart(
          parent,
          new THREE.BoxGeometry(radius * 1.24, 0.34 * s, radius * 1.24),
          mats.newariDarkTimber,
          x,
          y - height * 0.56,
          z
        );
        bracketCollar.castShadow = true;
        const skirt = addPart(
          parent,
          new THREE.ConeGeometry(radius * 1.12, height * 0.52, 4),
          mats.pagodaShingleRoof,
          x,
          y - height * 0.2,
          z
        );
        skirt.rotation.y = Math.PI / 4;
        const crown = addPart(
          parent,
          new THREE.ConeGeometry(radius * 0.86, height * 0.82, 4),
          mats.pagodaShingleRoof,
          x,
          y + height * 0.16,
          z
        );
        crown.rotation.y = Math.PI / 4;
      };

      const addGoldenGajur = (
        parent: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        gScale = 1
      ) => {
        addPart(
          parent,
          new THREE.BoxGeometry(0.68 * s * gScale, 0.28 * s * gScale, 0.68 * s * gScale),
          mats.gildedGoldTrim,
          x,
          y,
          z
        );
        addPart(
          parent,
          new THREE.SphereGeometry(0.32 * s * gScale, 10, 8),
          mats.gildedGoldTrim,
          x,
          y + 0.34 * s * gScale,
          z
        );
        addPart(
          parent,
          new THREE.CylinderGeometry(0.04 * s * gScale, 0.16 * s * gScale, 0.85 * s * gScale, 8),
          mats.gildedGoldTrim,
          x,
          y + 0.85 * s * gScale,
          z
        );
      };

      const addPennantFlag = (
        parent: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        poleH: number,
        flagW: number,
        flagH: number,
        phase: number
      ) => {
        addPart(
          parent,
          new THREE.CylinderGeometry(0.05 * s, 0.07 * s, poleH, 6),
          mats.gildedGoldTrim,
          x,
          y + poleH * 0.5,
          z
        );
        const fGeo = new THREE.PlaneGeometry(flagW, flagH);
        fGeo.translate(flagW * 0.5, 0, 0);
        const flagMesh = new THREE.Mesh(fGeo, mats.nepalesePennantFlag);
        flagMesh.position.set(x, y + poleH - flagH * 0.52, z);
        flagMesh.castShadow = true;
        flagMesh.userData = { isDragonBanner: true, phase };
        parent.add(flagMesh);
      };

      const addWallCrestBanner = (
        parent: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        rotY = 0
      ) => {
        const bMesh = addPart(parent, new THREE.PlaneGeometry(w, h), mats.nepaleseWallBanner, x, y, z);
        bMesh.rotation.y = rotY;
        bMesh.castShadow = false;
        addPart(parent, new THREE.BoxGeometry(w * 1.12, 0.12 * s, 0.12 * s), mats.gildedGoldTrim, x, y + h * 0.5, z).rotation.y = rotY;
      };

      const addGuardianLion = (parent: THREE.Object3D, x: number, z: number, lScale = 1) => {
        const p = s * lScale;
        addPart(parent, new THREE.BoxGeometry(1.45 * p, 0.42 * p, 1.45 * p), mats.castleDarkStone, x, 0.35 * p, z);
        addPart(parent, new THREE.BoxGeometry(1.15 * p, 0.65 * p, 1.15 * p), mats.castleStone, x, 0.86 * p, z);
        // Sculpted pale stone guardian lion seated atop pedestal
        addPart(parent, new THREE.BoxGeometry(0.68 * p, 0.72 * p, 0.85 * p), mats.stupaWhitewash, x, 1.54 * p, z - 0.04 * p);
        addPart(parent, new THREE.SphereGeometry(0.42 * p, 8, 8), mats.stupaWhitewash, x, 2.04 * p, z + 0.16 * p);
        addPart(parent, new THREE.BoxGeometry(0.32 * p, 0.24 * p, 0.32 * p), mats.stupaWhitewash, x, 1.98 * p, z + 0.48 * p);
        for (const px of [-0.2 * p, 0.2 * p]) {
          addPart(parent, new THREE.CylinderGeometry(0.11 * p, 0.12 * p, 0.68 * p, 6), mats.stupaWhitewash, x + px, 1.5 * p, z + 0.34 * p);
        }
      };

      const addCourtyardStupa = (parent: THREE.Object3D, x: number, y: number, z: number, stScale = 1) => {
        const p = s * stScale;
        addPart(parent, new THREE.BoxGeometry(2.3 * p, 0.48 * p, 2.3 * p), mats.castleDarkStone, x, y + 0.24 * p, z);
        addPart(parent, new THREE.BoxGeometry(1.85 * p, 0.45 * p, 1.85 * p), mats.stupaWhitewash, x, y + 0.7 * p, z);
        addPart(parent, new THREE.SphereGeometry(0.84 * p, 12, 10), mats.stupaWhitewash, x, y + 1.42 * p, z);
        addPart(parent, new THREE.CylinderGeometry(0.88 * p, 0.88 * p, 0.2 * p, 12), mats.crimsonTempleDrape, x, y + 1.04 * p, z);
        addGoldenGajur(parent, x, y + 2.24 * p, z, 1.15 * stScale);
      };

      // 1. Terrain-flush stepped stone foundation plinth + courtyard cobble deck
      addPart(castleBodyGroup, new THREE.CylinderGeometry(12.6 * s, 14.2 * s, 2.2 * s, 8), mats.castleDarkStone, 0, 0.1 * s, 0);
      addPart(keepArchGroup, new THREE.BoxGeometry(17.2 * s, 1.3 * s, 17.2 * s), mats.castleStone, 0, 0.8 * s, 0);

      // South entrance stepped stone stairs + bridge approach apron
      if (isMine) {
        addPart(castleBodyGroup, new THREE.BoxGeometry(5.6 * s, 0.9 * s, 3.0 * s), mats.castleDarkStone, 0, 0.45 * s, 9.7 * s);
        addPart(castleBodyGroup, new THREE.BoxGeometry(4.8 * s, 0.68 * s, 1.1 * s), mats.castleStone, 0, 0.36 * s, 11.15 * s);
        addPart(castleBodyGroup, new THREE.BoxGeometry(4.6 * s, 0.42 * s, 1.0 * s), mats.castleStone, 0, 0.21 * s, 12.05 * s);
        // Perimeter mossy boulders & alpine pine clusters framing the stone fortress plinth
        for (const [bx, bz, br] of [
          [-10.4, 8.8, 1.05],
          [10.4, 8.8, 1.0],
          [-10.6, -8.6, 1.15],
          [10.6, -8.6, 1.1],
          [-10.8, 0.8, 0.95],
          [10.8, 0.8, 0.95],
        ]) {
          addPart(castleBodyGroup, new THREE.DodecahedronGeometry(br * s, 0), mats.graniteRock, bx * s, 0.55 * s, bz * s);
          const pTrunkX = (bx + (bx > 0 ? 0.9 : -0.9)) * s;
          const pTrunkZ = (bz + 1.0) * s;
          addPart(castleBodyGroup, new THREE.CylinderGeometry(0.16 * s, 0.24 * s, 1.1 * s, 6), mats.timberBark, pTrunkX, 0.65 * s, pTrunkZ);
          addPart(castleBodyGroup, new THREE.ConeGeometry(0.95 * s, 1.7 * s, 7), mats.pineFoliageDark, pTrunkX, 1.85 * s, pTrunkZ);
          addPart(castleBodyGroup, new THREE.ConeGeometry(0.68 * s, 1.35 * s, 7), mats.pineFoliageMid, pTrunkX, 2.75 * s, pTrunkZ);
        }
      } else {
        addPart(castleBodyGroup, new THREE.BoxGeometry(5.6 * s, 0.9 * s, 3.2 * s), mats.castleDarkStone, 0, 0.45 * s, 9.8 * s);
        addPart(castleBodyGroup, new THREE.BoxGeometry(4.4 * s, 0.45 * s, 2.4 * s), mats.castleStone, 0, 0.22 * s, 11.6 * s);
      }

      // 2. Perimeter Stone Curtain Walls + Timber Hoarding + Individual Crenellation Merlons
      const wallH = 3.8 * s;
      const wallThick = 1.45 * s;
      const wallSpan = 14.8 * s;
      const halfSpan = 7.4 * s;

      // North, West, East full curtain walls
      addPart(keepArchGroup, new THREE.BoxGeometry(wallSpan, wallH, wallThick), mats.castleStone, 0, 1.45 * s + wallH / 2, -halfSpan);
      addPart(keepArchGroup, new THREE.BoxGeometry(wallThick, wallH, wallSpan), mats.castleStone, -halfSpan, 1.45 * s + wallH / 2, 0);
      addPart(keepArchGroup, new THREE.BoxGeometry(wallThick, wallH, wallSpan), mats.castleStone, halfSpan, 1.45 * s + wallH / 2, 0);
      // South curtain wall split left & right of Gatehouse
      addPart(keepArchGroup, new THREE.BoxGeometry(4.6 * s, wallH, wallThick), mats.castleStone, -5.1 * s, 1.45 * s + wallH / 2, halfSpan);
      addPart(keepArchGroup, new THREE.BoxGeometry(4.6 * s, wallH, wallThick), mats.castleStone, 5.1 * s, 1.45 * s + wallH / 2, halfSpan);

      // Timber parapet walkway ledges inside walls
      addPart(keepArchGroup, new THREE.BoxGeometry(13.6 * s, 0.28 * s, 1.1 * s), mats.castleTimber, 0, 4.9 * s, -6.4 * s);
      addPart(keepArchGroup, new THREE.BoxGeometry(1.1 * s, 0.28 * s, 13.6 * s), mats.castleTimber, -6.4 * s, 4.9 * s, 0);
      addPart(keepArchGroup, new THREE.BoxGeometry(1.1 * s, 0.28 * s, 13.6 * s), mats.castleTimber, 6.4 * s, 4.9 * s, 0);

      // Stone merlons (battlement teeth) along curtain wall tops
      for (let m = -5.2; m <= 5.2; m += 2.6) {
        addPart(keepArchGroup, new THREE.BoxGeometry(1.1 * s, 0.9 * s, 0.85 * s), mats.castleDarkStone, m * s, 5.65 * s, -halfSpan);
        addPart(keepArchGroup, new THREE.BoxGeometry(0.85 * s, 0.9 * s, 1.1 * s), mats.castleDarkStone, -halfSpan, 5.65 * s, m * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(0.85 * s, 0.9 * s, 1.1 * s), mats.castleDarkStone, halfSpan, 5.65 * s, m * s);
      }
      if (isMine) {
        for (const sx of [-5.2 * s, 5.2 * s]) {
          addPart(keepArchGroup, new THREE.BoxGeometry(1.1 * s, 0.9 * s, 0.85 * s), mats.castleDarkStone, sx, 5.65 * s, halfSpan);
        }
        // Hanging vertical crimson Nepalese crest banners along outer stone curtain walls
        addWallCrestBanner(keepArchGroup, -4.9 * s, 3.45 * s, halfSpan + 0.78 * s, 1.35 * s, 2.55 * s, 0);
        addWallCrestBanner(keepArchGroup, 4.9 * s, 3.45 * s, halfSpan + 0.78 * s, 1.35 * s, 2.55 * s, 0);
        addWallCrestBanner(keepArchGroup, -halfSpan - 0.78 * s, 3.45 * s, 0, 1.35 * s, 2.55 * s, -Math.PI / 2);
        addWallCrestBanner(keepArchGroup, halfSpan + 0.78 * s, 3.45 * s, 0, 1.35 * s, 2.55 * s, Math.PI / 2);
      }

      // 3. Grand Twin-Tower South Gatehouse + Recessed Archway / Carved Doors + Iron Portcullis + Oak Drawbridge
      if (isMine) {
        // Square ashlar stone gate bastions flanking the gilded arched portal
        for (const gx of [-2.65 * s, 2.65 * s]) {
          addPart(keepArchGroup, new THREE.BoxGeometry(2.1 * s, 6.2 * s, 2.3 * s), mats.castleStone, gx, 3.6 * s, 8.0 * s);
          addPart(keepArchGroup, new THREE.BoxGeometry(2.3 * s, 0.55 * s, 2.5 * s), mats.castleDarkStone, gx, 6.95 * s, 8.0 * s);
          addWallCrestBanner(keepArchGroup, gx, 3.8 * s, 9.2 * s, 1.15 * s, 2.15 * s, 0);
        }
        // Gilded golden portal frame & carved dark-walnut double wooden doors
        addPart(keepArchGroup, new THREE.BoxGeometry(2.9 * s, 3.2 * s, 0.25 * s), mats.newariGateDoor, 0, 2.8 * s, 8.42 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(0.32 * s, 3.4 * s, 0.45 * s), mats.gildedGoldTrim, -1.55 * s, 2.85 * s, 8.5 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(0.32 * s, 3.4 * s, 0.45 * s), mats.gildedGoldTrim, 1.55 * s, 2.85 * s, 8.5 * s);
        addPart(keepArchGroup, new THREE.TorusGeometry(1.55 * s, 0.22 * s, 8, 18, Math.PI), mats.gildedGoldTrim, 0, 3.95 * s, 8.5 * s);
        // Crimson temple drape valance + Newari white plaster upper gate gallery + 2-tier dark pagoda roof
        addPart(keepArchGroup, new THREE.BoxGeometry(4.4 * s, 0.72 * s, 0.3 * s), mats.crimsonTempleDrape, 0, 5.15 * s, 8.95 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(4.6 * s, 1.85 * s, 2.6 * s), mats.newariPlaster, 0, 5.75 * s, 7.9 * s);
        addPagodaRoofTier(keepArchGroup, 4.1 * s, 1.35 * s, 7.25 * s, 0, 7.9 * s);
        addPagodaRoofTier(keepArchGroup, 2.75 * s, 1.15 * s, 8.55 * s, 0, 7.9 * s);
        addGoldenGajur(keepArchGroup, 0, 9.35 * s, 7.9 * s, 0.9);
      } else {
        addPart(keepArchGroup, new THREE.CylinderGeometry(1.45 * s, 1.65 * s, 6.8 * s, 8), mats.castleStone, -2.55 * s, 3.8 * s, 8.0 * s);
        addPart(keepArchGroup, new THREE.CylinderGeometry(1.45 * s, 1.65 * s, 6.8 * s, 8), mats.castleStone, 2.55 * s, 3.8 * s, 8.0 * s);
        addPart(keepArchGroup, new THREE.ConeGeometry(1.9 * s, 2.5 * s, 8), roofMat, -2.55 * s, 8.3 * s, 8.0 * s);
        addPart(keepArchGroup, new THREE.ConeGeometry(1.9 * s, 2.5 * s, 8), roofMat, 2.55 * s, 8.3 * s, 8.0 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(4.2 * s, 2.2 * s, 2.2 * s), mats.castlePlaster, 0, 5.5 * s, 7.9 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(4.8 * s, 0.7 * s, 2.8 * s), roofMat, 0, 6.95 * s, 7.9 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(2.8 * s, 3.1 * s, 1.4 * s), mats.darkCavern, 0, 2.75 * s, 7.6 * s);
      }

      const portcullisParent = isMine ? new THREE.Group() : castleBodyGroup;
      if (isMine) {
        castleBodyGroup.add(portcullisParent);
        this.myCastlePortcullisGroup = portcullisParent;
      }
      const gateZ = isMine ? 9.15 * s : 8.35 * s;
      for (let bar = -1.0; bar <= 1.0; bar += 0.5) {
        addPart(portcullisParent, new THREE.CylinderGeometry(0.06 * s, 0.06 * s, 2.6 * s, 5), mats.wroughtIron, bar * s, 2.4 * s, gateZ);
      }
      addPart(portcullisParent, new THREE.BoxGeometry(2.6 * s, 0.1 * s, 0.1 * s), mats.wroughtIron, 0, 1.85 * s, gateZ);
      addPart(portcullisParent, new THREE.BoxGeometry(2.6 * s, 0.1 * s, 0.1 * s), mats.wroughtIron, 0, 2.85 * s, gateZ);
      // Lowered oak drawbridge planks over front stone approach
      addPart(castleBodyGroup, new THREE.BoxGeometry(3.2 * s, 0.24 * s, 3.6 * s), mats.castleTimber, 0, 1.05 * s, 10.1 * s);

      // Twin stone guardian lions flanking the South entrance stairs on My Castle
      if (isMine) {
        addGuardianLion(castleBodyGroup, -2.95 * s, 9.85 * s, 1.0);
        addGuardianLion(castleBodyGroup, 2.95 * s, 9.85 * s, 1.0);
      }

      // Twin wrought-iron gatehouse fire braziers
      for (const bx of [isMine ? -4.35 * s : -3.9 * s, isMine ? 4.35 * s : 3.9 * s]) {
        addPart(castleBodyGroup, new THREE.CylinderGeometry(0.35 * s, 0.45 * s, 1.2 * s, 6), mats.castleDarkStone, bx, 1.4 * s, 10.1 * s);
        addPart(castleBodyGroup, new THREE.CylinderGeometry(0.45 * s, 0.25 * s, 0.35 * s, 8), mats.wroughtIron, bx, 2.1 * s, 10.1 * s);
        const flame = addPart(castleBodyGroup, new THREE.ConeGeometry(0.28 * s, 0.75 * s, 6), mats.flameEmber, bx, 2.55 * s, 10.1 * s);
        flame.castShadow = false;
        flame.userData = { isBrazierFlame: true, phase: bx };
      }

      // 4. Four Corner Bastion Watchtowers (Nepalese Pagoda Towers for My Castle, Corbelled Towers for others)
      const cornerCoords: Array<[number, number, number]> = [
        [-7.6 * s, -7.6 * s, 0.4],
        [7.6 * s, -7.6 * s, 1.7],
        [-7.6 * s, 7.6 * s, 2.9],
        [7.6 * s, 7.6 * s, 4.1],
      ];
      for (const [tx, tz, flagPhase] of cornerCoords) {
        if (isMine) {
          // Square tapered ashlar stone bastion base + cap cornice
          const baseTower = addPart(
            keepArchGroup,
            new THREE.CylinderGeometry(2.3 * s, 2.65 * s, 6.2 * s, 4),
            mats.castleStone,
            tx,
            4.0 * s,
            tz
          );
          baseTower.rotation.y = Math.PI / 4;
          addPart(keepArchGroup, new THREE.BoxGeometry(3.6 * s, 0.45 * s, 3.6 * s), mats.castleDarkStone, tx, 7.25 * s, tz);

          // Hanging crimson Nepalese crest banners on outward faces
          const signX = tx < 0 ? -1 : 1;
          const signZ = tz < 0 ? -1 : 1;
          addWallCrestBanner(keepArchGroup, tx + signX * 1.82 * s, 4.35 * s, tz, 1.25 * s, 2.35 * s, (signX * Math.PI) / 2);
          addWallCrestBanner(keepArchGroup, tx, 4.35 * s, tz + signZ * 1.82 * s, 1.25 * s, 2.35 * s, signZ < 0 ? Math.PI : 0);

          // Upper Newari white-plaster chamber + dark timber trim + crimson cloth valance
          addPart(keepArchGroup, new THREE.BoxGeometry(2.9 * s, 1.9 * s, 2.9 * s), mats.newariPlaster, tx, 8.4 * s, tz);
          addPart(keepArchGroup, new THREE.BoxGeometry(3.15 * s, 0.35 * s, 3.15 * s), mats.newariDarkTimber, tx, 9.35 * s, tz);
          addPart(keepArchGroup, new THREE.BoxGeometry(3.05 * s, 0.42 * s, 3.05 * s), mats.crimsonTempleDrape, tx, 7.65 * s, tz);

          // Two-tier flared dark-shingle pagoda roof + golden gajur spire + fluttering Nepalese double-pennant flag
          addPagodaRoofTier(keepArchGroup, 2.8 * s, 1.3 * s, 10.0 * s, tx, tz);
          addPart(keepArchGroup, new THREE.BoxGeometry(2.0 * s, 1.15 * s, 2.0 * s), mats.newariPlaster, tx, 11.15 * s, tz);
          addPagodaRoofTier(keepArchGroup, 2.15 * s, 1.2 * s, 12.15 * s, tx, tz);
          addGoldenGajur(keepArchGroup, tx, 12.9 * s, tz, 0.92);
          addPennantFlag(keepArchGroup, tx + 0.35 * s, 13.0 * s, tz, 1.95 * s, 1.25 * s, 1.55 * s, flagPhase);
        } else {
          addPart(keepArchGroup, new THREE.CylinderGeometry(2.05 * s, 2.4 * s, 8.2 * s, 10), mats.castleStone, tx, 4.6 * s, tz);
          addPart(keepArchGroup, new THREE.CylinderGeometry(2.4 * s, 2.1 * s, 0.85 * s, 10), mats.castleDarkStone, tx, 8.9 * s, tz);
          addPart(keepArchGroup, new THREE.CylinderGeometry(2.25 * s, 2.25 * s, 0.45 * s, 10), mats.castleTimber, tx, 9.5 * s, tz);
          addPart(keepArchGroup, new THREE.ConeGeometry(2.7 * s, 3.3 * s, 10), roofMat, tx, 11.3 * s, tz);
          addPart(keepArchGroup, new THREE.CylinderGeometry(0.08 * s, 0.14 * s, 1.1 * s, 6), mats.agedBrass, tx, 13.2 * s, tz);
        }
      }

      // 5. Courtyard Support Buildings, Stupas, Side Pavilions & Himalayan Greenery
      if (isMine) {
        // Raised inner stone terrace & grand central stepped stone staircase
        addPart(keepArchGroup, new THREE.BoxGeometry(10.6 * s, 1.65 * s, 8.8 * s), mats.castleStone, 0, 2.25 * s, -1.3 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(11.0 * s, 0.32 * s, 9.2 * s), mats.castleDarkStone, 0, 3.1 * s, -1.3 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(3.4 * s, 0.55 * s, 1.2 * s), mats.castleStone, 0, 1.72 * s, 4.6 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(3.2 * s, 1.05 * s, 1.2 * s), mats.castleStone, 0, 2.15 * s, 3.8 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(3.0 * s, 1.55 * s, 1.1 * s), mats.castleStone, 0, 2.45 * s, 3.05 * s);

        // Two Whitewashed Courtyard Stupas / Chortens flanking the grand stairs
        addCourtyardStupa(keepArchGroup, -4.45 * s, 1.45 * s, 3.1 * s, 1.0);
        addCourtyardStupa(keepArchGroup, 4.45 * s, 1.45 * s, 3.1 * s, 1.0);

        // Side Courtyard Pagoda Shrines (left & right wings)
        for (const sx of [-5.2 * s, 5.2 * s]) {
          addPart(keepArchGroup, new THREE.BoxGeometry(2.7 * s, 1.75 * s, 2.7 * s), mats.newariPlaster, sx, 2.35 * s, -1.6 * s);
          addPagodaRoofTier(keepArchGroup, 2.35 * s, 1.15 * s, 3.7 * s, sx, -1.6 * s);
          addGoldenGajur(keepArchGroup, sx, 4.42 * s, -1.6 * s, 0.65);
        }

        // Lush Courtyard Cedar & Pink Himalayan Blossom Trees (matching right-side blossom tree in reference)
        for (const [cx, cz, isBlossom] of [
          [-5.4, -4.6, false],
          [5.4, -4.4, true],
          [5.1, 0.8, false],
        ] as Array<[number, number, boolean]>) {
          addPart(keepArchGroup, new THREE.CylinderGeometry(0.15 * s, 0.22 * s, 1.25 * s, 6), mats.timberBark, cx * s, 2.05 * s, cz * s);
          if (isBlossom) {
            addPart(keepArchGroup, new THREE.DodecahedronGeometry(1.05 * s, 1), mats.courtyardBlossom, cx * s, 3.15 * s, cz * s);
            addPart(keepArchGroup, new THREE.DodecahedronGeometry(0.75 * s, 1), mats.courtyardBlossom, (cx - 0.5) * s, 2.85 * s, (cz + 0.4) * s);
          } else {
            addPart(keepArchGroup, new THREE.ConeGeometry(0.9 * s, 1.65 * s, 7), mats.pineFoliageDark, cx * s, 3.0 * s, cz * s);
            addPart(keepArchGroup, new THREE.ConeGeometry(0.65 * s, 1.25 * s, 7), mats.pineFoliageMid, cx * s, 3.85 * s, cz * s);
          }
        }

        // 5-Color Himalayan Prayer Flag Garlands linking corner towers to the central pagoda keep
        for (const [fx, fz] of [
          [-7.6 * s, -7.6 * s],
          [7.6 * s, -7.6 * s],
          [-7.6 * s, 7.6 * s],
          [7.6 * s, 7.6 * s],
        ]) {
          const dx = 0 - fx;
          const dz = -1.3 * s - fz;
          const len = Math.hypot(dx, dz) * 0.72;
          const ang = Math.atan2(dx, dz);
          const garland = addPart(
            keepArchGroup,
            new THREE.PlaneGeometry(len, 0.42 * s),
            mats.prayerFlagStrip,
            fx * 0.54,
            10.7 * s,
            (fz - 1.3 * s) * 0.5
          );
          garland.rotation.y = ang + Math.PI / 2;
          garland.rotation.x = 0.08;
          garland.castShadow = false;
        }
      }

      // 6. Grand Multi-Story Central Royal Citadel Keep (3-Tier Himalayan Pagoda for My Castle, Medieval Keep for others)
      if (isMine) {
        // Lower Sanctuary Hall atop raised ashlar terrace + Ornate Golden Portico
        addPart(keepArchGroup, new THREE.BoxGeometry(7.8 * s, 3.15 * s, 7.0 * s), mats.newariPlaster, 0, 4.8 * s, -1.3 * s);
        for (const [px, pz] of [
          [-3.85 * s, -4.75 * s],
          [3.85 * s, -4.75 * s],
          [-3.85 * s, 2.15 * s],
          [3.85 * s, 2.15 * s],
        ]) {
          addPart(keepArchGroup, new THREE.BoxGeometry(0.55 * s, 3.25 * s, 0.55 * s), mats.newariDarkTimber, px, 4.85 * s, pz);
        }
        // Ornate Golden Portico Entrance facing the grand courtyard stairs
        addPart(keepArchGroup, new THREE.BoxGeometry(2.1 * s, 2.45 * s, 0.3 * s), mats.newariGateDoor, 0, 4.45 * s, 2.28 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(2.65 * s, 0.42 * s, 0.65 * s), mats.gildedGoldTrim, 0, 5.75 * s, 2.38 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(0.28 * s, 2.6 * s, 0.45 * s), mats.gildedGoldTrim, -1.18 * s, 4.45 * s, 2.38 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(0.28 * s, 2.6 * s, 0.45 * s), mats.gildedGoldTrim, 1.18 * s, 4.45 * s, 2.38 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(8.1 * s, 0.48 * s, 7.3 * s), mats.crimsonTempleDrape, 0, 6.22 * s, -1.3 * s);

        // Tier 1 Wide Flared Pagoda Roof
        addPagodaRoofTier(keepArchGroup, 7.1 * s, 2.3 * s, 7.3 * s, 0, -1.3 * s);

        // Tier 2 Clerestory & Medium Pagoda Roof
        addPart(keepArchGroup, new THREE.BoxGeometry(5.3 * s, 2.35 * s, 4.9 * s), mats.newariPlaster, 0, 9.45 * s, -1.3 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(5.55 * s, 0.35 * s, 5.15 * s), mats.newariDarkTimber, 0, 10.65 * s, -1.3 * s);
        addPagodaRoofTier(keepArchGroup, 5.2 * s, 2.0 * s, 11.45 * s, 0, -1.3 * s);

        // Tier 3 Upper Shrine Clerestory & Top Pagoda Roof
        addPart(keepArchGroup, new THREE.BoxGeometry(3.3 * s, 1.95 * s, 3.3 * s), mats.newariPlaster, 0, 13.3 * s, -1.3 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(3.55 * s, 0.3 * s, 3.55 * s), mats.crimsonTempleDrape, 0, 14.22 * s, -1.3 * s);
        addPagodaRoofTier(keepArchGroup, 3.5 * s, 1.85 * s, 15.15 * s, 0, -1.3 * s);

        // Grand Golden Royal Gajur Spire + Large Fluttering Nepalese Double-Pennant Flag
        addGoldenGajur(keepArchGroup, 0, 16.25 * s, -1.3 * s, 1.75);
        addPennantFlag(keepArchGroup, 0.6 * s, 16.5 * s, -1.3 * s, 2.9 * s, 1.85 * s, 2.3 * s, 0.8);
      } else {
        addPart(keepArchGroup, new THREE.BoxGeometry(8.2 * s, 6.2 * s, 7.6 * s), mats.castleStone, 0, 4.5 * s, -1.0 * s);
        for (const [px, pz] of [
          [-4.1 * s, -4.8 * s],
          [4.1 * s, -4.8 * s],
          [-4.1 * s, 2.8 * s],
          [4.1 * s, 2.8 * s],
        ]) {
          addPart(keepArchGroup, new THREE.BoxGeometry(1.1 * s, 6.6 * s, 1.1 * s), mats.castleDarkStone, px, 4.7 * s, pz);
        }
        addPart(keepArchGroup, new THREE.BoxGeometry(8.8 * s, 0.65 * s, 8.2 * s), mats.castleTimber, 0, 7.8 * s, -1.0 * s);
        addPart(keepArchGroup, new THREE.BoxGeometry(7.2 * s, 3.6 * s, 6.6 * s), mats.castlePlaster, 0, 9.8 * s, -1.0 * s);

        for (const wx of [-1.8 * s, 0, 1.8 * s]) {
          addPart(keepArchGroup, new THREE.BoxGeometry(0.65 * s, 1.15 * s, 0.25 * s), mats.warmWindow, wx, 9.9 * s, 2.32 * s);
          addPart(keepArchGroup, new THREE.BoxGeometry(0.65 * s, 1.15 * s, 0.25 * s), mats.warmWindow, wx, 9.9 * s, -4.32 * s);
        }
        for (const wz of [-2.4 * s, 0.4 * s]) {
          addPart(keepArchGroup, new THREE.BoxGeometry(0.25 * s, 1.15 * s, 0.65 * s), mats.warmWindow, -3.62 * s, 9.9 * s, wz);
          addPart(keepArchGroup, new THREE.BoxGeometry(0.25 * s, 1.15 * s, 0.65 * s), mats.warmWindow, 3.62 * s, 9.9 * s, wz);
        }

        const keepEaveRoof = addPart(keepArchGroup, new THREE.ConeGeometry(7.3 * s, 2.6 * s, 4), roofMat, 0, 12.6 * s, -1.0 * s);
        keepEaveRoof.rotation.y = Math.PI / 4;
        addPart(keepArchGroup, new THREE.BoxGeometry(3.8 * s, 2.4 * s, 3.8 * s), mats.castlePlaster, 0, 14.1 * s, -1.0 * s);
        const upperPeakRoof = addPart(keepArchGroup, new THREE.ConeGeometry(3.5 * s, 3.2 * s, 4), roofMat, 0, 16.7 * s, -1.0 * s);
        upperPeakRoof.rotation.y = Math.PI / 4;
        addPart(keepArchGroup, new THREE.CylinderGeometry(0.1 * s, 0.22 * s, 2.0 * s, 8), mats.agedBrass, 0, 18.8 * s, -1.0 * s);
        addPart(keepArchGroup, new THREE.OctahedronGeometry(0.45 * s, 0), mats.agedBrass, 0, 19.9 * s, -1.0 * s);
      }

      // 7. Fluttering Entrance Standards (Nepalese Double-Pennant for My Castle, Faction Standards for others)
      const bannerPoleY = isMine ? 4.4 * s : 3.2 * s;
      const bannerFlagY = isMine ? 5.2 * s : 4.2 * s;
      const bannerZ = isMine ? 9.4 * s : 10.9 * s;
      const bannerPoleZ = isMine ? 8.7 * s : 10.2 * s;
      for (const [bx, ph] of [
        [isMine ? -5.1 * s : -4.7 * s, 0],
        [isMine ? 5.1 * s : 4.7 * s, 1.8],
      ]) {
        if (isMine) {
          addPennantFlag(castleBodyGroup, bx, 1.5 * s, bannerPoleZ, 5.4 * s, 1.45 * s, 1.8 * s, ph);
        } else {
          addPart(castleBodyGroup, new THREE.CylinderGeometry(0.06 * s, 0.08 * s, 4.4 * s, 6), mats.agedBrass, bx, bannerPoleY, bannerPoleZ);
          const flagMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.25 * s, 2.3 * s), bannerMat);
          flagMesh.position.set(bx, bannerFlagY, bannerZ);
          flagMesh.castShadow = true;
          flagMesh.userData = { isDragonBanner: true, phase: ph };
          castleBodyGroup.add(flagMesh);
        }
      }

      // Ground Aura Ring (Emerald for My Castle, Crimson for Enemy Citadel, Royal Blue for Alliance Castle)
      const ringMat = new THREE.MeshBasicMaterial({
        color: isMine ? 0x10b981 : isEnemy ? 0xef4444 : 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isEnemy ? 0.85 : 0.78,
      });
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(12.8 * s, 14.1 * s, 32),
        ringMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.25;
      ring.renderOrder = 4;
      cGroup.add(ring);

      // Floating 3D Identification Badge (displays 4-char Tag + 4-word Alliance Alias)
      const badge = this.createFloatingBadgeSprite(
        isMine
          ? '🏰 MY CASTLE (LORD DANGOL)'
          : isEnemy
            ? `⚔️ ${castle.name.toUpperCase()}`
            : `🛡️ ${castle.owner.toUpperCase()}`,
        `${castle.allianceTag} ${castle.allianceAlias || ''} · Lv.${castle.level}`,
        isMine ? '👑 MY CASTLE 👑' : isEnemy ? '☠️ ENEMY CITADEL · ATTACK' : `⚔️ [${castle.position[0]}, ${castle.position[2]}] ALLIANCE`,
        isMine ? '#10b981' : isEnemy ? '#ef4444' : '#38bdf8',
        isMine ? '#fde047' : isEnemy ? '#fca5a5' : '#93c5fd',
        isMine ? 13.0 : isEnemy ? 12.0 : 11.4,
        isMine ? 3.9 : 3.5
      );
      badge.position.set(0, 22.8 * s, 0);
      cGroup.add(badge);
      this.entityTagSprites.set(castle.id, badge);
      this.castleBadgeRefs.set(castle.id, {
        castle,
        group: cGroup,
        badgeSprite: badge,
        badgeY: 22.8 * s,
      });

      // Update Army Home Position & Living Castle Anchor when placing My Castle
      if (isMine) {
        this.myCastleAnchor = {
          x: castle.position[0],
          y: groundY,
          z: castle.position[2],
          scale: s,
        };
        this.rebuildMyCastleLivingDetails();
        const gateZ = castle.position[2] + 6.4 * s;
        const gateY = Math.max(groundY + 1.15 * s, this.terrainGenerator.getHeightAt(castle.position[0], gateZ));
        this.armyHomePos.set(castle.position[0], gateY, gateZ);
        if (this.armyState === 'IDLE') {
          this.armyPos.copy(this.armyHomePos);
          this.armyGroup.position.copy(this.armyHomePos);
        }
      }

      // Reusable Burning Citadel Flame Cones for Enemy Castles (zero shader recompilation at runtime)
      if (isEnemy) {
        const flamesGroup = new THREE.Group();
        flamesGroup.visible = false;
        const flameCoords: Array<[number, number, number, number, number]> = [
          [0, 12.2 * s, -1.0 * s, 2.2 * s, 4.8 * s],
          [-2.9 * s, 9.6 * s, 1.4 * s, 1.45 * s, 3.4 * s],
          [3.1 * s, 9.6 * s, -2.4 * s, 1.45 * s, 3.4 * s],
          [-2.55 * s, 7.6 * s, 8.0 * s, 1.15 * s, 2.9 * s],
          [2.55 * s, 7.6 * s, 8.0 * s, 1.15 * s, 2.9 * s],
          [0, 5.8 * s, 7.8 * s, 1.25 * s, 2.7 * s],
        ];
        flameCoords.forEach(([fx, fy, fz, radius, height], fIdx) => {
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry(radius, height, 6),
            mats.flameEmber
          );
          cone.position.set(fx, fy, fz);
          cone.userData = {
            isCastleFireCone: true,
            baseY: fy,
            baseScale: 1,
            phase: fIdx * 1.37,
          };
          flamesGroup.add(cone);
        });
        cGroup.add(flamesGroup);
        this.castleBurningMap.set(castle.id, {
          group: cGroup,
          flamesGroup,
          isBurning: false,
          intensity: 1.0,
          smokeTimer: 0,
        });
      }

      const enemyMaxHp = isEnemy ? getEnemyCastleMaxHp(castle.power, castle.level) : isMine ? 10000 : 7500;
      const entity: WorldEntity = {
        id: castle.id,
        name: castle.name,
        category: 'building',
        type: isMine ? 'my_castle' : isEnemy ? 'enemy_castle' : 'alliance_castle',
        subtype: isMine ? 'my_castle' : isEnemy ? 'enemy_castle' : 'alliance_castle',
        faction: castle.faction || (isMine ? 'my' : 'alliance'),
        ownerFaction: isEnemy ? 'enemy' : 'alliance',
        level: castle.level,
        position: castle.position,
        radius: Math.max(8, Math.round(castle.radius * s * 10) / 10),
        health: enemyMaxHp,
        maxHealth: enemyMaxHp,
        power: castle.power,
        tier: 3,
        description: castle.description,
        actions: isMine
          ? ['garrison', 'upgrade', 'inspect']
          : isEnemy
            ? ['attack', 'rally', 'scout']
            : ['garrison', 'scout', 'inspect'],
      };

      cGroup.userData = { gameEntity: entity };
      this.entitiesMap.set(entity.id, entity);
      this.buildingMeshesMap.set(entity.id, cGroup);

      const hitCollider = new THREE.Mesh(
        new THREE.CylinderGeometry(entity.radius, entity.radius, 20, 8),
        new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0 })
      );
      hitCollider.position.y = 10;
      hitCollider.userData = { gameEntity: entity };
      cGroup.add(hitCollider);

      this.pickableObjects.push(hitCollider);
      this.castlePickables.push(hitCollider);
      this.castlesGroup.add(cGroup);
    }

    // 3. Ensure 4 realistic starter resources (Stone Quarry, Farm Food, Wooden Lumber, Gold Mine) flank My Castle cleanly
    const myCastle = this.castlesList.find((c) => c.isMyCastle);
    if (myCastle) {
      this.spawnStarterResourcesAroundMyCastle(myCastle);
    }
    // 4. Station 2 Mounted 3D Cavalry Gate Guards + Infantry/Archer Garrison at ALL Castles
    this.rebuildAllCastleGarrisons();
    this.syncSelectedTagVisibility();
    this.rebuildCastleAnimCache();
    void this.reloadMyCastleGlbModel();
    void this.reloadCavalryGlbModel();
    this.terrainGenerator?.excludeCastlesFromVegetation(this.castlesList);

    this.onCastlesUpdated?.(this.castlesList);

    if (focusMyCastle && this.cameraController && myCastle) {
      this.cameraController.setHomeCoordinates(myCastle.position[0], myCastle.position[2], false);
      this.cameraController.panTo(myCastle.position[0], myCastle.position[2]);
    }

    return this.castlesList;
  }

  private getGltfLoader(): GLTFLoader {
    if (!this.gltfLoader) {
      this.gltfLoader = new GLTFLoader();
      this.dracoLoader = new DRACOLoader();
      this.dracoLoader.setDecoderPath('/draco/gltf/');
      this.gltfLoader.setDRACOLoader(this.dracoLoader);
      this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    }
    return this.gltfLoader;
  }

  private disposeCustomCastleGlbGroup() {
    const groupsToDispose: THREE.Group[] = [];
    if (this.myCastleCustomGlbGroup) {
      groupsToDispose.push(this.myCastleCustomGlbGroup);
    }
    for (let i = 0; i < this.castleArchSlots.length; i++) {
      const slot = this.castleArchSlots[i];
      if (slot.customGlbGroup && !groupsToDispose.includes(slot.customGlbGroup)) {
        groupsToDispose.push(slot.customGlbGroup);
      }
      slot.customGlbGroup = null;
    }
    this.myCastleCustomGlbGroup = null;
    if (groupsToDispose.length === 0) return;

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const disposedTexs = new Set<THREE.Texture>();

    for (let gIdx = 0; gIdx < groupsToDispose.length; gIdx++) {
      const grp = groupsToDispose[gIdx];
      if (grp.parent) {
        grp.parent.remove(grp);
      }
      grp.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
          disposedGeos.add(mesh.geometry);
          mesh.geometry.dispose();
        }
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (let i = 0; i < mats.length; i++) {
            const mat = mats[i];
            if (disposedMats.has(mat)) continue;
            disposedMats.add(mat);
            const rec = mat as unknown as Record<string, unknown>;
            for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap']) {
              const val = rec[key];
              if (val && typeof val === 'object' && 'isTexture' in val) {
                const tex = val as THREE.Texture;
                if (!disposedTexs.has(tex)) {
                  disposedTexs.add(tex);
                  tex.dispose();
                }
              }
            }
            mat.dispose();
          }
        }
      });
    }
  }

  private applyParsedMyCastleGlb(modelRoot: THREE.Object3D, source: 'custom' | 'local', fileName?: string) {
    if (this.castleArchSlots.length === 0 || this.isDisposed) return;

    // Ensure world matrices & bounds are accurate before fitting
    modelRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelRoot);
    if (box.isEmpty()) {
      throw new Error('The loaded GLB contains no visible 3D mesh geometry.');
    }

    this.disposeCustomCastleGlbGroup();

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Normalize modelRoot to canonical s = 1 footprint so every castle slot shares geometry & textures via clone(true)
    const horizSpan = Math.max(size.x, size.z, 0.001);
    const targetSpan = 22.0;
    const xzScale = targetSpan / horizSpan;
    const heightRatio = size.y / horizSpan;
    const yBoost = heightRatio > 0 && heightRatio < 0.62 ? Math.min(1.42, 0.62 / heightRatio) : 1.0;
    let yScale = xzScale * yBoost;
    if (size.y * yScale > 22.5) {
      yScale = 22.5 / Math.max(size.y, 0.001);
    }

    modelRoot.scale.set(
      modelRoot.scale.x * xzScale,
      modelRoot.scale.y * yScale,
      modelRoot.scale.z * xzScale
    );
    modelRoot.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(modelRoot);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    // Center X/Z over the octagonal foundation right behind the South Gate portcullis & drawbridge (scaled by slot.scale)
    modelRoot.position.x -= scaledCenter.x;
    modelRoot.position.z -= scaledCenter.z + 0.35;
    modelRoot.position.y += 1.12 - scaledBox.min.y;

    const maxAniso = this.renderer?.capabilities?.getMaxAnisotropy?.() || 1;
    modelRoot.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if (!mesh.geometry.attributes.normal) {
          mesh.geometry.computeVertexNormals();
        }
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats: THREE.Material[] = [];
        let replacedFallback = false;

        for (let i = 0; i < mats.length; i++) {
          const m = mats[i] as THREE.MeshStandardMaterial | undefined;
          const isUntexturedFallback =
            !m ||
            (!m.map &&
              !m.vertexColors &&
              !mesh.geometry.attributes.color &&
              m.metalness >= 0.95 &&
              m.roughness >= 0.95 &&
              m.color?.getHex?.() === 0xffffff);

          if (isUntexturedFallback) {
            // Paint crisp architectural Himalayan stone/roof vertex colors on raw untextured PLY/trimesh GLBs
            const posAttr = mesh.geometry.attributes.position;
            const normAttr = mesh.geometry.attributes.normal;
            const gBox = mesh.geometry.boundingBox;
            if (posAttr && gBox && !mesh.geometry.attributes.color) {
              const minY = gBox.min.y;
              const spanY = Math.max(0.001, gBox.max.y - minY);
              const colors = new Float32Array(posAttr.count * 3);
              for (let v = 0; v < posAttr.count; v++) {
                const py = posAttr.getY(v);
                const ny = THREE.MathUtils.clamp((py - minY) / spanY, 0, 1);
                const upNorm = normAttr ? Math.abs(normAttr.getY(v)) : 0.3;
                let r = 0.82;
                let g = 0.77;
                let b = 0.68;

                if (ny < 0.16) {
                  // Weathered granite plinth & bedrock skirt
                  r = 0.42 + ny * 0.6;
                  g = 0.45 + ny * 0.55;
                  b = 0.49 + ny * 0.5;
                } else if (ny > 0.86) {
                  // Gilded royal spire crown
                  r = 0.88;
                  g = 0.71;
                  b = 0.32;
                } else if (upNorm > 0.52 && ny > 0.28) {
                  // Terracotta / crimson palace roofs & battlements
                  r = 0.72;
                  g = 0.28;
                  b = 0.22;
                } else {
                  // Sculpted Himalayan limestone walls & towers with subtle vertical warmth
                  const shade = 0.76 + ny * 0.14;
                  r = shade * 1.03;
                  g = shade * 0.97;
                  b = shade * 0.87;
                }

                colors[v * 3] = r;
                colors[v * 3 + 1] = g;
                colors[v * 3 + 2] = b;
              }
              mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            }
            const stoneMat = new THREE.MeshStandardMaterial({
              vertexColors: Boolean(mesh.geometry.attributes.color),
              color: mesh.geometry.attributes.color ? 0xffffff : 0xd6cbb8,
              roughness: 0.72,
              metalness: 0.14,
              envMapIntensity: 0.72,
            });
            if (m) m.dispose();
            nextMats.push(stoneMat);
            replacedFallback = true;
          } else {
            if ('envMapIntensity' in m) {
              m.envMapIntensity = 0.72;
            }
            if (m.map) {
              m.map.colorSpace = THREE.SRGBColorSpace;
              m.map.anisotropy = maxAniso;
            }
            if (m.emissiveMap) {
              m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
            }
            m.needsUpdate = true;
            nextMats.push(m);
          }
        }
        if (replacedFallback) {
          mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
        }
      }
    });

    // Instantiate the same uploaded 3D castle design across ALL castles (My Castle, Alliance Friends & Enemies)
    for (let i = 0; i < this.castleArchSlots.length; i++) {
      const slot = this.castleArchSlots[i];
      const wrapper = new THREE.Group();
      wrapper.name = `CastleRodinGlbRoot_${slot.castleId}`;
      wrapper.scale.setScalar(slot.scale);

      const instanceRoot = i === 0 ? modelRoot : modelRoot.clone(true);
      wrapper.add(instanceRoot);
      slot.archParent.add(wrapper);
      slot.customGlbGroup = wrapper;
      slot.proceduralKeepGroup.visible = false;

      if (slot.faction === 'my') {
        this.myCastleCustomGlbGroup = wrapper;
      }
    }

    this.myCastleModelStatus = { source, fileName };
    this.forceShadowUpdate = true;
    if (this.renderer && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public getMyCastleModelStatus(): { source: 'custom' | 'local' | 'procedural'; fileName?: string } {
    return { ...this.myCastleModelStatus };
  }

  public async reloadMyCastleGlbModel(): Promise<{ source: 'custom' | 'local' | 'procedural'; fileName?: string }> {
    const token = ++this.myCastleLoadToken;
    const loader = this.getGltfLoader();

    // 1. Check user-uploaded IndexedDB GLB first
    try {
      const customRec = await loadCustomCastleGlb();
      if (token !== this.myCastleLoadToken || this.isDisposed) {
        return this.getMyCastleModelStatus();
      }
      if (customRec?.buffer) {
        const gltf = await loader.parseAsync(customRec.buffer.slice(0), '');
        if (token !== this.myCastleLoadToken || this.isDisposed) {
          return this.getMyCastleModelStatus();
        }
        this.applyParsedMyCastleGlb(gltf.scene, 'custom', customRec.fileName);
        const st = this.getMyCastleModelStatus();
        this.onCastleModelStatusChange?.(st);
        return st;
      }
    } catch (err) {
      console.warn('Failed to parse custom uploaded castle GLB, checking local model slot:', err);
    }

    // 2. Check optional drop-in /assets/models/my_castle_rodin.glb (ignoring SPA HTML fallback)
    try {
      const resp = await fetch(LOCAL_RODIN_CASTLE_GLB_URL, { cache: 'no-store' });
      if (token !== this.myCastleLoadToken || this.isDisposed) {
        return this.getMyCastleModelStatus();
      }
      if (resp.ok) {
        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('text/html')) {
          const buf = await resp.arrayBuffer();
          const view = new DataView(buf);
          const isGlbMagic = buf.byteLength >= 4 && view.getUint32(0, true) === 0x46546c67;
          const isGltfJson = buf.byteLength >= 2 && new Uint8Array(buf)[0] === 0x7b;
          if (isGlbMagic || isGltfJson) {
            const gltf = await loader.parseAsync(buf, '/assets/models/');
            if (token !== this.myCastleLoadToken || this.isDisposed) {
              return this.getMyCastleModelStatus();
            }
            this.applyParsedMyCastleGlb(gltf.scene, 'local', 'my_castle_rodin.glb');
            const st = this.getMyCastleModelStatus();
            this.onCastleModelStatusChange?.(st);
            return st;
          }
        }
      }
    } catch {
      // Optional local Rodin GLB not present; keep procedural citadel cleanly
    }

    // 3. Fallback to sculpted procedural castles across all slots
    if (token === this.myCastleLoadToken && !this.isDisposed) {
      this.disposeCustomCastleGlbGroup();
      for (let i = 0; i < this.castleArchSlots.length; i++) {
        const slot = this.castleArchSlots[i];
        slot.proceduralKeepGroup.visible = true;
        slot.proceduralKeepGroup.updateMatrixWorld(true);
        slot.archParent.visible = true;
        slot.archParent.updateMatrixWorld(true);
      }
      if (this.myCastleProceduralKeepGroup) {
        this.myCastleProceduralKeepGroup.visible = true;
        this.myCastleProceduralKeepGroup.updateMatrixWorld(true);
      }
      if (this.myCastleArchParent) {
        this.myCastleArchParent.visible = true;
        this.myCastleArchParent.updateMatrixWorld(true);
      }
      this.myCastleModelStatus = { source: 'procedural' };
      this.forceShadowUpdate = true;
      if (this.renderer && this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.onCastleModelStatusChange?.(this.getMyCastleModelStatus());
    }
    return this.getMyCastleModelStatus();
  }

  public getCavalryModelStatus(): { source: 'custom' | 'local' | 'procedural'; fileName?: string } {
    return { ...this.cavalryModelStatus };
  }

  public getAsset3DStatusMap(): Asset3DStatusMap {
    const out: Asset3DStatusMap = {};
    for (let i = 0; i < ASSET_3D_SLOT_CATALOG.length; i++) {
      const id = ASSET_3D_SLOT_CATALOG[i].slotId;
      out[id] = this.asset3DStatusMap[id] ?? { source: 'procedural' };
    }
    return out;
  }

  private emitAsset3DStatusChange() {
    this.onAsset3DStatusChange?.(this.getAsset3DStatusMap());
  }

  private static monsterSlotFromArchetype(key: MonsterArchetypeKey): Custom3DModelSlotId {
    switch (key) {
      case 'rabbit':
        return 'monster_rabbit';
      case 'wolf':
        return 'monster_wolf';
      case 'bear':
        return 'monster_bear';
      case 'goblin':
        return 'monster_goblin';
      case 'skeleton':
        return 'monster_skeleton';
      case 'orc':
        return 'monster_orc';
      case 'death_knight':
        return 'monster_death_knight';
      case 'boss':
      default:
        return 'monster_boss';
    }
  }

  private static monsterArchetypeFromSlot(slotId: Custom3DModelSlotId): MonsterArchetypeKey | null {
    switch (slotId) {
      case 'monster_rabbit':
        return 'rabbit';
      case 'monster_wolf':
        return 'wolf';
      case 'monster_bear':
        return 'bear';
      case 'monster_goblin':
        return 'goblin';
      case 'monster_skeleton':
        return 'skeleton';
      case 'monster_orc':
        return 'orc';
      case 'monster_death_knight':
        return 'death_knight';
      case 'monster_boss':
        return 'boss';
      default:
        return null;
    }
  }

  private applyWorldSlotTemplate(
    slotId:
      | 'congress'
      | 'shrine_a'
      | 'shrine_b'
      | 'shrine_c'
      | 'res_food'
      | 'res_gold'
      | 'res_stone'
      | 'res_wood'
      | 'res_iron'
      | 'res_crystal',
    template: THREE.Group | null
  ) {
    const prev = this.worldCustomAssetTemplates.get(slotId);
    if (prev && prev !== template) {
      disposeNormalized3DSubtree(prev);
      this.worldCustomAssetTemplates.delete(slotId);
    }
    if (template) {
      this.worldCustomAssetTemplates.set(slotId, template);
    }
    const targets = this.worldSlotTargets.get(slotId);
    if (!targets) return;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      while (t.customSlot.children.length > 0) {
        t.customSlot.remove(t.customSlot.children[0]);
      }
      if (template) {
        const cloned = SkeletonUtils.clone(template);
        cloned.scale.setScalar(t.scale ?? 1);
        t.customSlot.add(cloned);
        t.customSlot.visible = true;
        t.proceduralGroup.visible = false;
      } else {
        t.customSlot.visible = false;
        t.proceduralGroup.visible = true;
      }
    }
  }

  private async applyAsset3DBuffer(
    slotId: Custom3DModelSlotId,
    buf: ArrayBuffer | null,
    basePath: string,
    source: 'custom' | 'local' | 'procedural',
    fileName?: string
  ): Promise<void> {
    const loader = this.getGltfLoader();
    const maxAniso = Math.min(8, this.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
    const spec = ASSET_3D_SLOT_MAP[slotId];

    if (slotId === 'cavalry') {
      if (buf && source !== 'procedural') {
        const gltf = await loader.parseAsync(buf.slice(0), basePath);
        const normalized = normalizeCustomCavalryScene(gltf.scene, maxAniso);
        this.cachedCavalryGlbBuffer = { buffer: buf.slice(0), basePath };
        this.cavalryGateGuardFactory?.applyCustomTemplate(normalized, gltf.animations);
        if (this.insideKingdom3D) {
          await this.insideKingdom3D.applyCavalryGlbBuffer(loader, buf, basePath, maxAniso);
        }
        this.cavalryModelStatus = { source, fileName };
      } else {
        this.cachedCavalryGlbBuffer = null;
        this.cavalryGateGuardFactory?.applyCustomTemplate(null, []);
        if (this.insideKingdom3D) {
          await this.insideKingdom3D.applyCavalryGlbBuffer(loader, null, '', maxAniso);
        }
        this.cavalryModelStatus = { source: 'procedural' };
      }
      this.asset3DStatusMap[slotId] = { ...this.cavalryModelStatus };
      this.onCavalryModelStatusChange?.(this.getCavalryModelStatus());
      this.forceShadowUpdate = true;
      if (this.renderer?.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
      this.emitAsset3DStatusChange();
      return;
    }

    if (slotId === 'infantry' || slotId === 'archer') {
      if (buf && source !== 'procedural') {
        const gltf = await loader.parseAsync(buf.slice(0), basePath);
        const normalized = normalizeCustom3DScene(gltf.scene, {
          targetHeight: spec.targetHeight,
          maxFootprint: spec.maxFootprint,
          fallbackColorHex: spec.fallbackColorHex,
          maxAniso,
        });
        this.cachedAssetGlbBuffers.set(slotId, { buffer: buf.slice(0), basePath });
        this.ensureTroopUnit3DFactory().applyCustomTemplate(slotId, normalized, gltf.animations);
        if (this.insideKingdom3D) {
          await this.insideKingdom3D.applyFootTroopGlbBuffer(loader, slotId, buf, basePath, maxAniso);
        }
        this.asset3DStatusMap[slotId] = { source, fileName };
      } else {
        this.cachedAssetGlbBuffers.delete(slotId);
        this.troopUnit3DFactory?.applyCustomTemplate(slotId, null, []);
        if (this.insideKingdom3D) {
          await this.insideKingdom3D.applyFootTroopGlbBuffer(loader, slotId, null, '', maxAniso);
        }
        this.asset3DStatusMap[slotId] = { source: 'procedural' };
      }
      this.forceShadowUpdate = true;
      if (this.renderer?.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
      this.emitAsset3DStatusChange();
      return;
    }

    const monsterArch = WorldMap.monsterArchetypeFromSlot(slotId);
    if (monsterArch) {
      if (buf && source !== 'procedural') {
        const gltf = await loader.parseAsync(buf.slice(0), basePath);
        const normalized = normalizeCustom3DScene(gltf.scene, {
          targetHeight: spec.targetHeight,
          maxFootprint: spec.maxFootprint,
          fallbackColorHex: spec.fallbackColorHex,
          maxAniso,
          alignLongAxisToZ: monsterArch === 'wolf' || monsterArch === 'bear',
        });
        this.ensureMonster3DFactory().applyCustomTemplate(monsterArch, normalized, gltf.animations);
        this.asset3DStatusMap[slotId] = { source, fileName };
      } else {
        this.monster3DFactory?.applyCustomTemplate(monsterArch, null, []);
        this.asset3DStatusMap[slotId] = { source: 'procedural' };
      }
      this.forceShadowUpdate = true;
      if (this.renderer?.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
      this.emitAsset3DStatusChange();
      return;
    }

    if (spec.category === 'kingdom_buildings') {
      if (buf && source !== 'procedural') {
        this.cachedAssetGlbBuffers.set(slotId, { buffer: buf.slice(0), basePath });
        if (this.insideKingdom3D) {
          await this.insideKingdom3D.applyBuildingCategoryGlbBuffer(
            loader,
            slotId as MergeBuildingCategory,
            buf,
            basePath,
            maxAniso
          );
        }
        this.asset3DStatusMap[slotId] = { source, fileName };
      } else {
        this.cachedAssetGlbBuffers.delete(slotId);
        if (this.insideKingdom3D) {
          await this.insideKingdom3D.applyBuildingCategoryGlbBuffer(
            loader,
            slotId as MergeBuildingCategory,
            null,
            '',
            maxAniso
          );
        }
        this.asset3DStatusMap[slotId] = { source: 'procedural' };
      }
      this.forceShadowUpdate = true;
      if (this.renderer?.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
      this.emitAsset3DStatusChange();
      return;
    }

    // World buildings (congress, shrine_a/b/c) & Mainland resources (res_*)
    const worldSlot = slotId as
      | 'congress'
      | 'shrine_a'
      | 'shrine_b'
      | 'shrine_c'
      | 'res_food'
      | 'res_gold'
      | 'res_stone'
      | 'res_wood'
      | 'res_iron'
      | 'res_crystal';
    if (buf && source !== 'procedural') {
      const gltf = await loader.parseAsync(buf.slice(0), basePath);
      const normalized = normalizeCustom3DScene(gltf.scene, {
        targetHeight: spec.targetHeight,
        maxFootprint: spec.maxFootprint,
        fallbackColorHex: spec.fallbackColorHex,
        maxAniso,
      });
      this.applyWorldSlotTemplate(worldSlot, normalized);
      this.asset3DStatusMap[slotId] = { source, fileName };
    } else {
      this.applyWorldSlotTemplate(worldSlot, null);
      this.asset3DStatusMap[slotId] = { source: 'procedural' };
    }
    this.forceShadowUpdate = true;
    if (this.renderer?.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
    this.emitAsset3DStatusChange();
  }

  public async reloadAsset3DSlot(slotId: Custom3DModelSlotId): Promise<Asset3DSlotStatus> {
    if (slotId === 'cavalry') {
      return this.reloadCavalryGlbModel();
    }
    const nextToken = (this.assetLoadTokens.get(slotId) ?? 0) + 1;
    this.assetLoadTokens.set(slotId, nextToken);
    const spec = ASSET_3D_SLOT_MAP[slotId];

    // 1. Check IndexedDB user-uploaded custom GLB
    try {
      const rec = await loadCustomAssetGlb(slotId);
      if (this.assetLoadTokens.get(slotId) !== nextToken || this.isDisposed) {
        return this.asset3DStatusMap[slotId] ?? { source: 'procedural' };
      }
      if (rec?.buffer) {
        await this.applyAsset3DBuffer(slotId, rec.buffer, '', 'custom', rec.fileName);
        return this.asset3DStatusMap[slotId] ?? { source: 'custom', fileName: rec.fileName };
      }
    } catch (err) {
      console.warn(`Failed to parse custom uploaded GLB for ${slotId}:`, err);
    }

    // 2. Check optional local drop-in URL if non-empty
    if (spec.localDropInUrl) {
      try {
        const resp = await fetch(spec.localDropInUrl, { cache: 'no-store' });
        if (this.assetLoadTokens.get(slotId) !== nextToken || this.isDisposed) {
          return this.asset3DStatusMap[slotId] ?? { source: 'procedural' };
        }
        if (resp.ok) {
          const ct = (resp.headers.get('content-type') || '').toLowerCase();
          if (!ct.includes('text/html')) {
            const buf = await resp.arrayBuffer();
            if (isValidGlbOrGltfBuffer(buf)) {
              const fileName = spec.localDropInUrl.split('/').pop() || `${slotId}.glb`;
              await this.applyAsset3DBuffer(slotId, buf, '/assets/models/', 'local', fileName);
              return this.asset3DStatusMap[slotId] ?? { source: 'local', fileName };
            }
          }
        }
      } catch {
        // Optional drop-in GLB absent; fall back to procedural 3D model
      }
    }

    // 3. Fallback to procedural 3D asset
    if (this.assetLoadTokens.get(slotId) === nextToken && !this.isDisposed) {
      await this.applyAsset3DBuffer(slotId, null, '', 'procedural');
    }
    return this.asset3DStatusMap[slotId] ?? { source: 'procedural' };
  }

  public async loadAllCustomAssetGlbSlots(): Promise<Asset3DStatusMap> {
    const records = await loadAllCustomAssetRecords();
    const promises: Promise<unknown>[] = [];
    for (let i = 0; i < ASSET_3D_SLOT_CATALOG.length; i++) {
      const slotId = ASSET_3D_SLOT_CATALOG[i].slotId;
      if (slotId === 'cavalry') continue;
      const rec = records[slotId];
      if (rec?.buffer) {
        promises.push(
          this.applyAsset3DBuffer(slotId, rec.buffer, '', 'custom', rec.fileName).catch((err) => {
            console.warn(`Failed applying saved custom GLB for ${slotId}:`, err);
          })
        );
      } else if (!this.asset3DStatusMap[slotId]) {
        this.asset3DStatusMap[slotId] = { source: 'procedural' };
      }
    }
    await Promise.all(promises);
    this.emitAsset3DStatusChange();
    return this.getAsset3DStatusMap();
  }

  public async uploadCustomAssetGlb(slotId: Custom3DModelSlotId, file: File): Promise<Asset3DSlotStatus> {
    await saveCustomAssetGlb(slotId, file);
    return this.reloadAsset3DSlot(slotId);
  }

  public async importCustomAssetGlbUrl(slotId: Custom3DModelSlotId, rawUrl: string): Promise<Asset3DSlotStatus> {
    await saveCustomAssetGlbFromUrl(slotId, rawUrl);
    return this.reloadAsset3DSlot(slotId);
  }

  public async resetCustomAssetGlb(slotId: Custom3DModelSlotId): Promise<Asset3DSlotStatus> {
    await clearCustomAssetGlb(slotId);
    return this.reloadAsset3DSlot(slotId);
  }

  public async reloadCavalryGlbModel(): Promise<{ source: 'custom' | 'local' | 'procedural'; fileName?: string }> {
    const token = ++this.cavalryLoadToken;
    const loader = this.getGltfLoader();
    const maxAniso = Math.min(8, this.renderer?.capabilities?.getMaxAnisotropy?.() || 1);

    const applyBuffer = async (
      buf: ArrayBuffer,
      basePath: string,
      source: 'custom' | 'local',
      fileName: string
    ) => {
      const gltf = await loader.parseAsync(buf.slice(0), basePath);
      if (token !== this.cavalryLoadToken || this.isDisposed) return false;

      const normalized = normalizeCustomCavalryScene(gltf.scene, maxAniso);
      this.cachedCavalryGlbBuffer = { buffer: buf.slice(0), basePath };
      this.cavalryGateGuardFactory?.applyCustomTemplate(normalized, gltf.animations);
      if (this.insideKingdom3D) {
        await this.insideKingdom3D.applyCavalryGlbBuffer(loader, buf, basePath, maxAniso);
      }
      this.cavalryModelStatus = { source, fileName };
      this.asset3DStatusMap.cavalry = { source, fileName };
      this.forceShadowUpdate = true;
      if (this.renderer && this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.onCavalryModelStatusChange?.(this.getCavalryModelStatus());
      this.emitAsset3DStatusChange();
      return true;
    };

    // 1. Check user-uploaded IndexedDB GLB first
    try {
      const customRec = await loadCustomCavalryGlb();
      if (token !== this.cavalryLoadToken || this.isDisposed) {
        return this.getCavalryModelStatus();
      }
      if (customRec?.buffer) {
        const applied = await applyBuffer(customRec.buffer, '', 'custom', customRec.fileName);
        if (applied) return this.getCavalryModelStatus();
      }
    } catch (err) {
      console.warn('Failed to parse custom uploaded cavalry GLB, checking local model slot:', err);
    }

    // 2. Check optional drop-in /assets/models/cavalry_guard.glb (ignoring SPA HTML fallback)
    try {
      const resp = await fetch(LOCAL_CAVALRY_GLB_URL, { cache: 'no-store' });
      if (token !== this.cavalryLoadToken || this.isDisposed) {
        return this.getCavalryModelStatus();
      }
      if (resp.ok) {
        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('text/html')) {
          const buf = await resp.arrayBuffer();
          const view = new DataView(buf);
          const isGlbMagic = buf.byteLength >= 4 && view.getUint32(0, true) === 0x46546c67;
          const isGltfJson = buf.byteLength >= 2 && new Uint8Array(buf)[0] === 0x7b;
          if (isGlbMagic || isGltfJson) {
            const applied = await applyBuffer(buf, '/assets/models/', 'local', 'cavalry_guard.glb');
            if (applied) return this.getCavalryModelStatus();
          }
        }
      }
    } catch {
      // Optional local cavalry_guard.glb not present; keep procedural Thakuri Cavalry cleanly
    }

    // 3. Fallback to procedural 3D Thakuri Cavalry guards
    if (token === this.cavalryLoadToken && !this.isDisposed) {
      this.cachedCavalryGlbBuffer = null;
      this.cavalryGateGuardFactory?.applyCustomTemplate(null, []);
      if (this.insideKingdom3D) {
        await this.insideKingdom3D.applyCavalryGlbBuffer(loader, null, '', maxAniso);
      }
      this.cavalryModelStatus = { source: 'procedural' };
      this.asset3DStatusMap.cavalry = { source: 'procedural' };
      this.forceShadowUpdate = true;
      if (this.renderer && this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.onCavalryModelStatusChange?.(this.getCavalryModelStatus());
      this.emitAsset3DStatusChange();
    }
    return this.getCavalryModelStatus();
  }

  private rebuildCastleAnimCache() {
    this.animCastleDragonBanners = [];
    this.animCastleBrazierFlames = [];
    this.animCastleBodies = [];
    const inspectChild = (child: THREE.Object3D) => {
      const ud = child.userData;
      if (!ud) return;
      if (ud.isDragonBanner) {
        this.animCastleDragonBanners.push({ obj: child, phase: Number(ud.phase || 0) });
      } else if (ud.isBrazierFlame) {
        this.animCastleBrazierFlames.push({ obj: child, phase: Number(ud.phase || 0) });
      } else if (ud.isCastleBody) {
        this.animCastleBodies.push({
          obj: child,
          phase: Number(ud.phase ?? 0),
          breathAmp: Number(ud.breathAmp ?? 0.013),
          swayAmp: Number(ud.swayAmp ?? 0.006),
          speed: Number(ud.speed ?? 1.2),
        });
      }
    };
    const castleGroups = this.castlesGroup.children;
    for (let idx = 0; idx < castleGroups.length; idx++) {
      const cChildren = castleGroups[idx].children;
      for (let j = 0; j < cChildren.length; j++) {
        const child = cChildren[j];
        inspectChild(child);
        if (child.userData?.isCastleBody) {
          child.traverse((descendant) => {
            if (descendant !== child) {
              inspectChild(descendant);
            }
          });
        }
      }
    }
  }

  private spawnStarterResourcesAroundMyCastle(myCastle: CastleSpawnData) {
    // Clean up any previous dynamic starter resources around My Castle
    for (const oldPick of this.starterResourcePickables) {
      const idx = this.pickableObjects.indexOf(oldPick);
      if (idx !== -1) this.pickableObjects.splice(idx, 1);
    }
    this.starterResourcePickables = [];

    for (const grp of this.starterResourceGroups) {
      this.resourcesGroup.remove(grp);
    }
    this.starterResourceGroups = [];

    for (const id of this.starterResourceIds) {
      this.entitiesMap.delete(id);
      this.resourceMeshesMap.delete(id);
      this.entityTagSprites.delete(id);
    }
    this.starterResourceIds = [];

    const specs: Array<{
      id: string;
      name: string;
      subtype: 'stone' | 'farm' | 'wood' | 'gold';
      resourceType: 'stone' | 'food' | 'wood' | 'gold';
      yieldAmount: number;
      dx: number;
      dz: number;
      description: string;
    }> = [
      {
        id: 'starter_stone_quarry',
        name: 'Royal Granite Stone Quarry',
        subtype: 'stone',
        resourceType: 'stone',
        yieldAmount: 1200,
        dx: -32,
        dz: -24,
        description: 'Terraced granite quarry with heavy timber jib crane and cut masonry blocks right outside My Castle.',
      },
      {
        id: 'starter_farm_food',
        name: 'Imperial Terraced Farmstead',
        subtype: 'farm',
        resourceType: 'food',
        yieldAmount: 1200,
        dx: 32,
        dz: 22,
        description: 'Irrigated golden wheat terraces, granary barn, and waterwheel nourishing My Castle garrison.',
      },
      {
        id: 'starter_wooden_lumber',
        name: 'Cedar Sawmill & Lumber Camp',
        subtype: 'wood',
        resourceType: 'wood',
        yieldAmount: 1200,
        dx: -32,
        dz: 22,
        description: 'Active Himalayan cedar sawmill with stacked timber logs, circular saw bench, and log wagon.',
      },
      {
        id: 'starter_gold_mine',
        name: 'Crown Aurum Gold Mine',
        subtype: 'gold',
        resourceType: 'gold',
        yieldAmount: 1800,
        dx: 32,
        dz: -24,
        description: 'Timber-shored mountain gold shaft with iron ore rails, loaded minecart, and gleaming aurum veins.',
      },
    ];

    for (const sp of specs) {
      let wx = Math.round(myCastle.position[0] + sp.dx);
      let wz = Math.round(myCastle.position[2] + sp.dz);
      // Avoid intersecting nearby reserved towers/citadel or other castles if spawn angle is tight
      for (let shift = 0; shift < 4; shift++) {
        const overlapsCastle = this.castlesList.some(
          (c) => Math.hypot(wx - c.position[0], wz - c.position[2]) < (c.isMyCastle ? 22 : 20)
        );
        const overlapsPlot = RESERVED_PLOTS.some(
          (p) => Math.hypot(wx - p.position[0], wz - p.position[2]) < p.radius + 10
        );
        if (!overlapsCastle && !overlapsPlot) break;
        wx += sp.dx > 0 ? 6 : -6;
        wz += sp.dz > 0 ? 6 : -6;
      }
      wx = Math.max(80, Math.min(3120, wx));
      wz = Math.max(80, Math.min(3120, wz));

      const groundY = this.terrainGenerator.getHeightAt(wx, wz);
      const entity: WorldEntity = {
        id: sp.id,
        name: sp.name,
        category: 'resource',
        type: 'resource',
        subtype: sp.subtype,
        level: 3,
        position: [wx, groundY, wz],
        radius: 5.5,
        yieldAmount: sp.yieldAmount,
        resourceType: sp.resourceType,
        description: sp.description,
        actions: ['mine', 'scout'],
      };

      const rGroup = this.buildRealisticResourceGroup(entity);
      rGroup.userData = { gameEntity: entity };
      this.entitiesMap.set(entity.id, entity);
      this.resourceMeshesMap.set(entity.id, rGroup);

      const hitCollider = new THREE.Mesh(
        new THREE.CylinderGeometry(entity.radius, entity.radius, 9, 8),
        new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0 })
      );
      hitCollider.position.y = 4.5;
      hitCollider.userData = { gameEntity: entity };
      rGroup.add(hitCollider);

      const resTag = this.createResourceBelowTag(entity);
      rGroup.add(resTag);
      this.entityTagSprites.set(entity.id, resTag);

      this.pickableObjects.push(hitCollider);
      this.starterResourcePickables.push(hitCollider);
      this.starterResourceGroups.push(rGroup);
      this.starterResourceIds.push(entity.id);
      this.resourcesGroup.add(rGroup);
    }
    this.rebuildResourceAnimCache();
  }

  private createResourceBelowTag(entity: WorldEntity): THREE.Sprite {
    const sub = (entity.resourceType || entity.subtype || 'wood').toLowerCase();
    const lvl = entity.level ?? 1;
    const yieldVal = entity.yieldAmount ?? 0;
    const yieldText =
      yieldVal >= 1000
        ? `${(yieldVal / 1000).toFixed(yieldVal % 1000 === 0 ? 0 : 1)}K YIELD`
        : `${yieldVal} YIELD`;

    let borderCol = '#22c55e';
    let accentCol = '#86efac';
    let headerLabel = '🌲 TIMBER CAMP';
    if (sub === 'crystal') {
      borderCol = '#38bdf8';
      accentCol = '#bae6fd';
      headerLabel = '💎 CRYSTAL VEIN';
    } else if (sub === 'gold') {
      borderCol = '#facc15';
      accentCol = '#fef08a';
      headerLabel = '🪙 GOLD MINE';
    } else if (sub === 'iron') {
      borderCol = '#94a3b8';
      accentCol = '#e2e8f0';
      headerLabel = '⚒️ IRON QUARRY';
    } else if (sub === 'stone') {
      borderCol = '#a8a29e';
      accentCol = '#e7e5e4';
      headerLabel = '🪨 STONE QUARRY';
    } else if (sub === 'farm' || sub === 'food') {
      borderCol = '#84cc16';
      accentCol = '#d9f99d';
      headerLabel = '🌾 WHEAT FARM';
    }

    const badge = this.createFloatingBadgeSprite(
      entity.name.toUpperCase(),
      `LV.${lvl} · ${yieldText}`,
      headerLabel,
      borderCol,
      accentCol,
      10.2,
      3.1
    );
    const dist = 5.8;
    badge.center.set(0.5, 0);
    badge.position.set(0, 0.25, dist);
    badge.renderOrder = 15;
    badge.userData = { belowTagDist: dist, belowTagY: 0.25 };
    return badge;
  }

  // ============================================================
  // 2. MONSTERS (Uploaded Cutout Sprites + Elemental Aura Rings)
  // ============================================================
  private getMonster3DScale(key: MonsterArchetypeKey, spriteHeight: number): number {
    switch (key) {
      case 'rabbit':
        return Math.max(0.95, spriteHeight / 1.9);
      case 'wolf':
        return Math.max(1.05, spriteHeight / 2.2);
      case 'bear':
        return Math.max(1.1, spriteHeight / 2.5);
      case 'goblin':
        return Math.max(1.05, spriteHeight / 2.4);
      case 'skeleton':
        return Math.max(1.1, spriteHeight / 2.7);
      case 'orc':
        return Math.max(1.12, spriteHeight / 3.0);
      case 'death_knight':
        return Math.max(1.15, spriteHeight / 3.4);
      case 'boss':
      default:
        return Math.max(1.22, spriteHeight / 6.0);
    }
  }

  private initMonsters() {
    this.scene.add(this.monstersGroup);
    this.ensureMonster3DFactory();

    // Shared soft radial contact & directional cast shadow materials across all monsters
    const contactShadowMat = createContactShadowMaterial('radial', 0.72);
    const directionalShadowMat = createContactShadowMaterial('radial', 0.42);
    this.monsterContactShadowMat = contactShadowMat;
    this.monsterDirectionalShadowMat = directionalShadowMat;

    // Cache aura ring geometries, directional chevron geometries & materials by archetype
    const auraGeoCache = new Map<string, THREE.RingGeometry>();
    const auraMatCache = new Map<string, THREE.MeshBasicMaterial>();
    const shadowGeoCache = new Map<string, THREE.CircleGeometry>();
    const chevronGeoCache = new Map<string, THREE.ConeGeometry>();
    const chevronMatCache = new Map<string, THREE.MeshBasicMaterial>();
    const bossOuterGeo = new THREE.RingGeometry(6.8, 8.15, 36);
    const bossOuterMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });

    const registerMonster = (group: THREE.Group, entity: WorldEntity, belowTagDist: number) => {
      group.userData = { ...group.userData, gameEntity: entity };
      this.entitiesMap.set(entity.id, entity);
      this.monsterMeshesMap.set(entity.id, group);

      const isBoss = entity.subtype === 'boss' || (entity.level ?? 1) >= 10;
      const colliderHeight = isBoss ? 14 : 10;
      const hitCollider = new THREE.Mesh(
        new THREE.CylinderGeometry(entity.radius, entity.radius, colliderHeight, 8),
        new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0 })
      );
      hitCollider.position.y = colliderHeight * 0.5;
      hitCollider.userData = { gameEntity: entity };
      group.add(hitCollider);

      // Floating 3D Monster Nameplate Badge positioned cleanly BELOW the monster
      const lvl = entity.level ?? 1;
      const hpVal = entity.maxHealth || entity.health || 2000;
      const hpText = hpVal >= 1000 ? `${(hpVal / 1000).toFixed(hpVal % 1000 === 0 ? 0 : 1)}K HP` : `${hpVal} HP`;
      const isGoblin = entity.subtype === 'goblin';
      const isBear = entity.subtype === 'bear';
      const isWolf = entity.subtype === 'wolf';
      const isRabbit = entity.subtype === 'rabbit';
      const borderCol = isBoss
        ? '#ef4444'
        : isGoblin
          ? '#facc15'
          : isBear
            ? '#f59e0b'
            : isWolf
              ? '#60a5fa'
              : isRabbit
                ? '#4ade80'
                : lvl >= 7
                  ? '#38bdf8'
                  : lvl >= 4
                    ? '#fb923c'
                    : '#22c55e';
      const accentCol = isBoss
        ? '#e9d5ff'
        : isGoblin
          ? '#fef08a'
          : isBear
            ? '#fde68a'
            : isWolf
              ? '#bfdbfe'
              : isRabbit
                ? '#bbf7d0'
                : lvl >= 7
                  ? '#bae6fd'
                  : lvl >= 4
                    ? '#fed7aa'
                    : '#86efac';
      const headerLabel = isBoss
        ? '★ DRAGO WORLD BOSS ★'
        : isGoblin
          ? '💰 TREASURE RALLY'
          : isBear
            ? '🐻 BEAR · WILDLIFE'
            : isWolf
              ? '🐺 WOLF · PACK'
              : isRabbit
                ? '🐇 RABBIT · WILDLIFE'
                : entity.subtype === 'death_knight'
                  ? '❄ DEATH KNIGHT · RALLY'
                  : entity.subtype === 'skeleton'
                    ? '☠ SKELETON · RALLY'
                    : '⚔ ORC · RALLY';
      const badgeW = isBoss ? 14.2 : 11.0;
      const badgeH = isBoss ? 4.1 : 3.3;

      const monsterBadge = this.createFloatingBadgeSprite(
        entity.name.toUpperCase(),
        `LV.${lvl} · ${hpText}`,
        headerLabel,
        borderCol,
        accentCol,
        badgeW,
        badgeH
      );
      const tagY = 0.25;
      monsterBadge.center.set(0.5, 0);
      monsterBadge.position.set(0, tagY, belowTagDist);
      monsterBadge.renderOrder = 15;
      monsterBadge.userData = { belowTagDist, belowTagY: tagY };
      group.add(monsterBadge);
      this.entityTagSprites.set(entity.id, monsterBadge);

      this.pickableObjects.push(hitCollider);
      this.monstersGroup.add(group);
      this.monsterHomeRegistry.set(entity.id, {
        homeX: entity.position[0],
        homeZ: entity.position[2],
      });
    };

    for (let mIdx = 0; mIdx < WORLD_MONSTERS.length; mIdx++) {
      const mData = WORLD_MONSTERS[mIdx];
      const groundY = this.terrainGenerator.getHeightAt(mData.position[0], mData.position[2]);
      mData.position[1] = groundY;
      const mGroup = new THREE.Group();
      mGroup.position.set(mData.position[0], groundY, mData.position[2]);

      const artCfg = getMonsterArtConfig(mData.subtype, mData.level, mData.name);

      // Deterministic full 360° varied idle direction per monster spawn
      const yawHash = Math.sin(mData.position[0] * 0.173 + mData.position[2] * 0.317 + mIdx * 1.618) * 43758.5453;
      const yawFrac = yawHash - Math.floor(yawHash);
      const initialFacingYaw = ((yawFrac * Math.PI * 2 + mIdx * 2.399963) % (Math.PI * 2)) - Math.PI;
      const initialFacingEast = Math.sin(initialFacingYaw) >= 0;

      // 1. Soft radial contact shadow grounded beneath monster feet + sun-synced directional shadow oval
      let sGeo = shadowGeoCache.get(artCfg.key);
      if (!sGeo) {
        sGeo = new THREE.CircleGeometry(artCfg.shadowRadius * 1.15, 24);
        shadowGeoCache.set(artCfg.key, sGeo);
      }
      const contactShadow = new THREE.Mesh(sGeo, contactShadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = 0.08;
      contactShadow.renderOrder = 2;
      contactShadow.userData = { isContactShadow: true };
      mGroup.add(contactShadow);

      const dirShadow = new THREE.Mesh(sGeo, directionalShadowMat);
      dirShadow.rotation.order = 'YXZ';
      dirShadow.rotation.x = -Math.PI / 2;
      dirShadow.position.y = 0.07;
      dirShadow.renderOrder = 2;
      dirShadow.userData = {
        isDirectionalMonsterShadow: true,
        spriteHeight: artCfg.spriteHeight,
      };
      mGroup.add(dirShadow);

      // 2. Archetype elemental ground aura ring + directional facing chevron (+Z in auraDirGroup)
      const auraDirGroup = new THREE.Group();
      auraDirGroup.rotation.y = initialFacingYaw;
      auraDirGroup.userData = { isMonsterFacingRing: true };

      let aGeo = auraGeoCache.get(artCfg.key);
      if (!aGeo) {
        aGeo = new THREE.RingGeometry(artCfg.ringInner, artCfg.ringOuter, 32);
        auraGeoCache.set(artCfg.key, aGeo);
      }
      let aMat = auraMatCache.get(artCfg.key);
      if (!aMat) {
        aMat = new THREE.MeshBasicMaterial({
          color: artCfg.auraHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: artCfg.key === 'boss' ? 0.62 : 0.48,
          depthWrite: false,
        });
        auraMatCache.set(artCfg.key, aMat);
      }
      const auraRing = new THREE.Mesh(aGeo, aMat);
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.13;
      auraRing.renderOrder = 4;
      auraRing.userData = { isMonsterAuraRing: true };
      auraDirGroup.add(auraRing);

      let cGeo = chevronGeoCache.get(artCfg.key);
      if (!cGeo) {
        const chevSize = artCfg.key === 'boss' ? 1.45 : 0.95;
        cGeo = new THREE.ConeGeometry(chevSize * 0.72, chevSize * 1.4, 3);
        chevronGeoCache.set(artCfg.key, cGeo);
      }
      let cMat = chevronMatCache.get(artCfg.key);
      if (!cMat) {
        cMat = new THREE.MeshBasicMaterial({
          color: artCfg.auraHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        });
        chevronMatCache.set(artCfg.key, cMat);
      }
      const facingChevron = new THREE.Mesh(cGeo, cMat);
      facingChevron.rotation.x = Math.PI / 2; // +Y tip maps strictly to +Z forward
      facingChevron.scale.set(1, 1, 0.14);
      facingChevron.position.set(0, 0.15, (artCfg.key === 'boss' ? 8.15 : artCfg.ringOuter) + 0.65);
      facingChevron.renderOrder = 4;
      auraDirGroup.add(facingChevron);

      if (artCfg.key === 'boss') {
        const outerBossRing = new THREE.Mesh(bossOuterGeo, bossOuterMat);
        outerBossRing.rotation.x = -Math.PI / 2;
        outerBossRing.position.y = 0.16;
        outerBossRing.renderOrder = 4;
        outerBossRing.userData = { isBossAuraRing: true };
        auraDirGroup.add(outerBossRing);
      }
      mGroup.add(auraDirGroup);

      // 3. Articulated 3D Monster Model (feet firmly planted at y = 0, facing monsterYaw)
      const bodyRoot = new THREE.Group();
      bodyRoot.position.set(0, 0, 0);
      bodyRoot.userData = {
        isMonsterBodyRoot: true,
        baseY: 0,
      };

      const monsterScale = this.getMonster3DScale(artCfg.key, artCfg.spriteHeight);
      const monsterRig = this.ensureMonster3DFactory().createMonster(artCfg.key, monsterScale);
      monsterRig.group.rotation.y = initialFacingYaw;
      bodyRoot.add(monsterRig.group);

      mGroup.add(bodyRoot);
      mGroup.userData = {
        idleYaw: initialFacingYaw,
        facingYaw: initialFacingYaw,
        facingEast: initialFacingEast,
        monsterRig,
        auraDirGroup,
      };
      registerMonster(mGroup, mData, artCfg.belowTagDist);
      const monPhase = Math.abs((mData.position[0] * 0.037 + mData.position[2] * 0.053) % (Math.PI * 2));
      this.monsterAiMap.set(mData.id, {
        homeX: mData.position[0],
        homeZ: mData.position[2],
        idleYaw: initialFacingYaw,
        phase: monPhase,
        patrolRadius: mData.subtype === 'boss' ? 8.5 : 6.2,
        leashRadius: 28,
        aggroRadius: 20,
        attackRange: Math.max(4.8, (mData.radius || 3.4) + 2.4),
        moveSpeed:
          mData.subtype === 'wolf'
            ? 8.2
            : mData.subtype === 'boss'
              ? 7.0
              : mData.subtype === 'rabbit'
                ? 6.4
                : 5.4,
        attackCooldown: 0,
        provokedTimer: 0,
        attackerX: null,
        attackerZ: null,
        state: 'idle',
        patrolAngle: monPhase,
        lungeTimer: 0,
      });
    }
  }

  // ============================================================
  // 3. PROCEDURAL 3D RESOURCE NODES (Realistic Quarries, Farms, Lumber & Mines)
  // ============================================================
  private buildRealisticResourceGroup(rData: WorldEntity): THREE.Group {
    const mats = this.ensureRealisticMaterials();
    const logMats = [mats.timberBark, mats.logEndGrain, mats.logEndGrain];

    const groundY = this.terrainGenerator.getHeightAt(rData.position[0], rData.position[2]);
    rData.position[1] = groundY;
    const rGroup = new THREE.Group();
    rGroup.position.set(rData.position[0], groundY, rData.position[2]);

    const addPart = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material | THREE.Material[],
      x = 0,
      y = 0,
      z = 0
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    const sub = rData.subtype;
    const resProceduralRoot = new THREE.Group();
    const resCustomSlot = new THREE.Group();
    resCustomSlot.visible = false;
    rGroup.add(resProceduralRoot);
    rGroup.add(resCustomSlot);

    if (sub === 'wood') {
      // WOODEN LUMBER CAMP: Sawmill pavilion, spinning saw bench, pyramidal log stacks (bark + end-grain),
      // freshly cut stump with embedded felling axe, log wagon, and living swaying cedar trees.
      addPart(resProceduralRoot, new THREE.CylinderGeometry(4.8, 5.4, 0.35, 10), mats.farmlandSoil, 0, -0.05, 0);

      const resPhase = rData.position[0] * 0.017 + rData.position[2] * 0.013;

      // Open-sided cedar sawmill shed (gently breathes)
      const shedGroup = new THREE.Group();
      shedGroup.position.set(-1.6, 0.1, -1.4);
      shedGroup.userData = {
        isResourceBuildingBody: true,
        phase: resPhase,
        breathAmp: 0.014,
        swayAmp: 0.007,
        speed: 1.5,
      };
      for (const [px, pz] of [
        [-1.2, -1.1],
        [1.2, -1.1],
        [-1.2, 1.1],
        [1.2, 1.1],
      ]) {
        addPart(shedGroup, new THREE.CylinderGeometry(0.14, 0.16, 2.3, 6), mats.castleTimber, px, 1.05, pz);
      }
      const shedRoof = addPart(shedGroup, new THREE.BoxGeometry(3.2, 0.22, 2.9), mats.myCastleRoof, 0, 2.35, 0);
      shedRoof.rotation.x = 0.22;
      rGroup.add(shedGroup);

      // Saw bench & animated spinning steel circular saw blade
      addPart(rGroup, new THREE.BoxGeometry(1.9, 0.65, 0.9), mats.castleTimber, -1.6, 0.48, -1.4);
      const sawBlade = addPart(rGroup, new THREE.CylinderGeometry(0.52, 0.52, 0.06, 16), mats.sawSteel, -1.6, 0.95, -1.4);
      sawBlade.rotation.z = Math.PI / 2;
      sawBlade.userData = { isSawBlade: true };
      // Half-cut log resting on saw bench
      const benchLog = addPart(rGroup, new THREE.CylinderGeometry(0.24, 0.26, 2.2, 10), logMats, -1.6, 0.92, -1.4);
      benchLog.rotation.x = Math.PI / 2;

      // Neatly stacked pyramidal timber logs (bark sides + concentric growth-ring ends!)
      const logOffsets: Array<[number, number]> = [
        [1.1, 0.36],
        [1.62, 0.36],
        [2.14, 0.36],
        [1.36, 0.8],
        [1.88, 0.8],
        [1.62, 1.24],
      ];
      for (const [lx, ly] of logOffsets) {
        const log = addPart(rGroup, new THREE.CylinderGeometry(0.25, 0.26, 2.7, 10), logMats, lx, ly, 1.1);
        log.rotation.x = Math.PI / 2;
      }

      // Sawn wooden plank stack beside sawmill
      for (let p = 0; p < 3; p++) {
        addPart(rGroup, new THREE.BoxGeometry(2.1, 0.14, 1.1), mats.castleTimber, -1.5, 0.2 + p * 0.18, 1.5);
      }

      // Tree stump with embedded steel axe
      addPart(rGroup, new THREE.CylinderGeometry(0.45, 0.58, 0.72, 10), logMats, 0.1, 0.36, -1.6);
      const axeHandle = addPart(rGroup, new THREE.CylinderGeometry(0.05, 0.05, 1.15, 6), mats.castleTimber, 0.2, 0.95, -1.55);
      axeHandle.rotation.z = -0.45;
      const axeHead = addPart(rGroup, new THREE.BoxGeometry(0.36, 0.24, 0.08), mats.sawSteel, 0.05, 0.78, -1.55);
      axeHead.rotation.z = -0.45;

      // Living Himalayan Cedar trees framing the lumber clearing
      for (const [tx, tz, tScale] of [
        [-2.8, 2.3, 1.05],
        [2.4, -2.1, 0.92],
      ]) {
        addPart(rGroup, new THREE.CylinderGeometry(0.34 * tScale, 0.52 * tScale, 2.8 * tScale, 8), mats.timberBark, tx, 1.4 * tScale, tz);
        const canopyGroup = new THREE.Group();
        canopyGroup.position.set(tx, 2.5 * tScale, tz);
        canopyGroup.userData = { isFoliageCanopy: true };
        addPart(canopyGroup, new THREE.ConeGeometry(1.9 * tScale, 2.3 * tScale, 8), mats.pineFoliageDark, 0, 1.0 * tScale, 0);
        addPart(canopyGroup, new THREE.ConeGeometry(1.45 * tScale, 2.0 * tScale, 8), mats.pineFoliageMid, 0, 2.2 * tScale, 0);
        addPart(canopyGroup, new THREE.ConeGeometry(0.95 * tScale, 1.7 * tScale, 8), mats.pineFoliageDark, 0, 3.3 * tScale, 0);
        rGroup.add(canopyGroup);
      }
    } else if (sub === 'farm') {
      // FARM FOOD: Terraced plowed soil plots, golden wheat crop furrows, stone irrigation channel,
      // rotating wooden waterwheel, rustic timber-and-stone granary barn, hay bales & optional windmill.
      addPart(rGroup, new THREE.BoxGeometry(6.8, 0.48, 6.2), mats.farmlandSoil, 0, 0.14, 0);
      addPart(rGroup, new THREE.BoxGeometry(4.6, 0.36, 3.6), mats.farmlandSoil, -0.9, 0.45, -1.0);

      // Dry-stone terrace retaining borders
      addPart(rGroup, new THREE.BoxGeometry(7.0, 0.36, 0.32), mats.castleDarkStone, 0, 0.25, 3.1);
      addPart(rGroup, new THREE.BoxGeometry(0.32, 0.36, 6.4), mats.castleDarkStone, -3.4, 0.25, 0);

      // Raised crop furrow ridges with golden wheat / barley stalks
      for (let row = 0; row < 5; row++) {
        const rz = -1.6 + row * 0.95;
        addPart(rGroup, new THREE.BoxGeometry(3.8, 0.55, 0.52), mats.wheatCrop, -0.9, 0.72, rz);
      }

      // Stone-lined irrigation water trough & animated wooden waterwheel
      addPart(rGroup, new THREE.BoxGeometry(1.4, 0.28, 5.2), mats.castleDarkStone, 2.1, 0.32, 0);
      addPart(rGroup, new THREE.BoxGeometry(1.05, 0.12, 4.9), mats.farmWater, 2.1, 0.48, 0);

      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(2.9, 1.35, 0.5);
      wheelGroup.rotation.y = Math.PI / 2;
      wheelGroup.userData = { isWaterwheel: true };
      addPart(wheelGroup, new THREE.TorusGeometry(1.05, 0.1, 6, 14), mats.castleTimber, 0, 0, 0);
      for (let sp = 0; sp < 6; sp++) {
        const ang = (sp * Math.PI) / 3;
        const spoke = addPart(wheelGroup, new THREE.BoxGeometry(0.1, 2.1, 0.36), mats.castleTimber, 0, 0, 0);
        spoke.rotation.z = ang;
      }
      rGroup.add(wheelGroup);
      // Timber A-frame wheel support
      addPart(rGroup, new THREE.CylinderGeometry(0.1, 0.12, 1.8, 6), mats.castleTimber, 2.9, 0.85, 0.5);

      const farmPhase = rData.position[0] * 0.019 + rData.position[2] * 0.011;

      // Rustic Granary Barn / Farmhouse with pitched terracotta roof & burlap grain sacks
      const barnGroup = new THREE.Group();
      barnGroup.position.set(2.0, 0.25, -2.0);
      barnGroup.userData = {
        isResourceBuildingBody: true,
        phase: farmPhase,
        breathAmp: 0.015,
        swayAmp: 0.0065,
        speed: 1.45,
      };
      addPart(barnGroup, new THREE.BoxGeometry(2.3, 0.6, 2.2), mats.castleStone, 0, 0.3, 0);
      addPart(barnGroup, new THREE.BoxGeometry(2.15, 1.4, 2.05), mats.castleTimber, 0, 1.25, 0);
      const barnRoof = addPart(barnGroup, new THREE.ConeGeometry(1.85, 1.3, 4), mats.myCastleRoof, 0, 2.55, 0);
      barnRoof.rotation.y = Math.PI / 4;
      rGroup.add(barnGroup);

      // Stacked hay bales & grain sacks
      const bale1 = addPart(rGroup, new THREE.CylinderGeometry(0.4, 0.4, 0.72, 10), mats.hayStraw, -2.4, 0.62, 2.2);
      bale1.rotation.z = Math.PI / 2;
      const bale2 = addPart(rGroup, new THREE.CylinderGeometry(0.4, 0.4, 0.72, 10), mats.hayStraw, -1.5, 0.62, 2.2);
      bale2.rotation.z = Math.PI / 2;
      addPart(rGroup, new THREE.SphereGeometry(0.32, 7, 7), mats.burlapSack, 1.1, 0.52, -1.4);
      addPart(rGroup, new THREE.SphereGeometry(0.28, 7, 7), mats.burlapSack, 1.5, 0.48, -1.1);

      // Animated Timber Windmill on Lv.2+ farms
      if ((rData.level ?? 1) >= 2) {
        const millTowerGroup = new THREE.Group();
        millTowerGroup.position.set(-2.4, 0.2, -2.1);
        millTowerGroup.userData = {
          isResourceBuildingBody: true,
          phase: farmPhase + 1.1,
          breathAmp: 0.013,
          swayAmp: 0.008,
          speed: 1.35,
        };
        addPart(millTowerGroup, new THREE.CylinderGeometry(0.7, 1.05, 3.0, 8), mats.castlePlaster, 0, 1.5, 0);
        addPart(millTowerGroup, new THREE.ConeGeometry(0.92, 1.1, 8), mats.myCastleRoof, 0, 3.45, 0);
        const sailHub = new THREE.Group();
        sailHub.position.set(0, 2.65, 0.85);
        sailHub.userData = { isWindmillBlades: true };
        for (let b = 0; b < 4; b++) {
          const arm = new THREE.Group();
          arm.rotation.z = (b * Math.PI) / 2;
          addPart(arm, new THREE.BoxGeometry(0.08, 1.7, 0.08), mats.castleTimber, 0, 0.85, 0);
          addPart(arm, new THREE.BoxGeometry(0.45, 1.3, 0.04), mats.sailCanvas, 0.26, 0.95, 0.03);
          sailHub.add(arm);
        }
        millTowerGroup.add(sailHub);
        rGroup.add(millTowerGroup);
      }

      // Split-rail wooden fence posts
      for (const fx of [-2.8, -1.4, 0.0]) {
        addPart(rGroup, new THREE.CylinderGeometry(0.06, 0.07, 0.75, 5), mats.castleTimber, fx, 0.58, 2.85);
      }
      addPart(rGroup, new THREE.BoxGeometry(3.0, 0.08, 0.08), mats.castleTimber, -1.4, 0.76, 2.85);
    } else if (sub === 'stone') {
      // STONE QUARRY: Excavated quarry gravel pad, 3-tier terraced granite cliff face,
      // A-frame timber jib crane with suspended ashlar block, stonecutter pallets & quarry cart.
      addPart(rGroup, new THREE.CylinderGeometry(4.8, 5.4, 0.35, 10), mats.castleDarkStone, 0, -0.04, 0);

      // 3-Tier stepped terraced granite cliff shelves on North/West back wall
      addPart(rGroup, new THREE.BoxGeometry(5.6, 1.3, 3.0), mats.graniteRock, -0.6, 0.65, -1.5);
      addPart(rGroup, new THREE.BoxGeometry(4.6, 1.4, 2.2), mats.graniteRock, -0.8, 1.85, -1.9);
      addPart(rGroup, new THREE.BoxGeometry(3.2, 1.4, 1.5), mats.graniteRock, -1.1, 3.05, -2.2);
      // Faceted jagged quarry rock boulders flanking the cut benches
      addPart(rGroup, new THREE.DodecahedronGeometry(1.35, 0), mats.graniteRock, -2.6, 1.4, -0.4);
      addPart(rGroup, new THREE.DodecahedronGeometry(1.15, 0), mats.graniteRock, 2.2, 1.0, -1.8);

      // A-Frame Heavy Timber Jib Crane lifting a chiseled stone block
      const leg1 = addPart(rGroup, new THREE.CylinderGeometry(0.11, 0.14, 4.4, 6), mats.castleTimber, 0.5, 2.0, -0.3);
      leg1.rotation.z = -0.25;
      const leg2 = addPart(rGroup, new THREE.CylinderGeometry(0.11, 0.14, 4.4, 6), mats.castleTimber, 1.9, 2.0, -0.3);
      leg2.rotation.z = 0.25;
      const boom = addPart(rGroup, new THREE.CylinderGeometry(0.1, 0.12, 3.6, 6), mats.castleTimber, 1.2, 3.55, 0.85);
      boom.rotation.x = 0.82;
      const pulley = addPart(rGroup, new THREE.TorusGeometry(0.32, 0.06, 6, 10), mats.wroughtIron, 1.2, 4.5, 1.95);
      pulley.rotation.y = Math.PI / 2;
      pulley.userData = { isMineWheel: true };
      // Hoist cable & suspended cut granite ashlar block
      addPart(rGroup, new THREE.CylinderGeometry(0.03, 0.03, 2.1, 5), mats.wroughtIron, 1.2, 3.35, 1.95);
      addPart(rGroup, new THREE.BoxGeometry(1.15, 0.85, 0.95), mats.cutStoneBlock, 1.2, 1.95, 1.95);

      // Stacked chiseled stone blocks on wooden pallet
      addPart(rGroup, new THREE.BoxGeometry(2.2, 0.14, 1.4), mats.castleTimber, -1.8, 0.18, 1.6);
      addPart(rGroup, new THREE.BoxGeometry(0.95, 0.65, 0.9), mats.cutStoneBlock, -2.3, 0.56, 1.6);
      addPart(rGroup, new THREE.BoxGeometry(0.95, 0.65, 0.9), mats.cutStoneBlock, -1.25, 0.56, 1.6);
      addPart(rGroup, new THREE.BoxGeometry(0.95, 0.65, 0.9), mats.cutStoneBlock, -1.75, 1.2, 1.6);

      // Wooden quarry cart loaded with crushed rock
      addPart(rGroup, new THREE.BoxGeometry(1.4, 0.6, 1.0), mats.castleTimber, 2.4, 0.65, 0.7);
      addPart(rGroup, new THREE.DodecahedronGeometry(0.45, 0), mats.graniteRock, 2.4, 1.05, 0.7);
      for (const [wx, wz] of [
        [1.9, 1.22],
        [2.9, 1.22],
        [1.9, 0.18],
        [2.9, 0.18],
      ]) {
        const wheel = addPart(rGroup, new THREE.CylinderGeometry(0.28, 0.28, 0.1, 10), mats.wroughtIron, wx, 0.3, wz);
        wheel.rotation.x = Math.PI / 2;
      }
    } else if (sub === 'gold') {
      // GOLD MINE: Rugged gold-veined mountain outcrop with timber-shored mine adit tunnel,
      // warm glowing hanging oil lanterns, iron railway track + sleepers, gold-filled minecart,
      // hoist pulley, exposed aurum quartz veins, and stacked bullion crates.
      addPart(rGroup, new THREE.CylinderGeometry(4.9, 5.5, 0.35, 10), mats.castleDarkStone, 0, -0.04, 0);

      // Sculpted rocky mountain face housing the mine entrance (North side)
      addPart(rGroup, new THREE.DodecahedronGeometry(2.5, 1), mats.goldOreRock, 0, 1.9, -1.8);
      addPart(rGroup, new THREE.DodecahedronGeometry(1.8, 1), mats.goldOreRock, -1.9, 1.35, -1.4);
      addPart(rGroup, new THREE.DodecahedronGeometry(1.75, 1), mats.goldOreRock, 1.9, 1.3, -1.4);
      addPart(rGroup, new THREE.DodecahedronGeometry(1.4, 0), mats.goldOreRock, -0.6, 3.1, -2.1);

      // Dark recessed tunnel portal + heavy timber shoring arch (∏ frame)
      addPart(rGroup, new THREE.BoxGeometry(1.9, 2.2, 1.2), mats.darkCavern, 0, 1.15, -0.55);
      addPart(rGroup, new THREE.BoxGeometry(0.32, 2.5, 0.36), mats.castleTimber, -1.05, 1.25, 0.05);
      addPart(rGroup, new THREE.BoxGeometry(0.32, 2.5, 0.36), mats.castleTimber, 1.05, 1.25, 0.05);
      addPart(rGroup, new THREE.BoxGeometry(2.65, 0.34, 0.44), mats.castleTimber, 0, 2.48, 0.05);

      // Warm hanging iron oil lanterns beside the mine portal
      for (const lx of [-1.18, 1.18]) {
        addPart(rGroup, new THREE.BoxGeometry(0.14, 0.24, 0.14), mats.flameEmber, lx, 1.95, 0.34);
      }

      // Parallel iron minecart rails & wooden sleeper crossties extending out from tunnel
      for (let tieZ = -0.1; tieZ <= 3.3; tieZ += 0.48) {
        addPart(rGroup, new THREE.BoxGeometry(1.45, 0.09, 0.16), mats.castleTimber, 0, 0.14, tieZ);
      }
      addPart(rGroup, new THREE.BoxGeometry(0.08, 0.1, 3.7), mats.sawSteel, -0.48, 0.22, 1.6);
      addPart(rGroup, new THREE.BoxGeometry(0.08, 0.1, 3.7), mats.sawSteel, 0.48, 0.22, 1.6);

      // Riveted steel ore minecart brimming with glittering gold nuggets
      addPart(rGroup, new THREE.BoxGeometry(1.15, 0.68, 1.45), mats.wroughtIron, 0, 0.72, 1.95);
      for (const [wx, wz] of [
        [-0.48, 1.45],
        [0.48, 1.45],
        [-0.48, 2.45],
        [0.48, 2.45],
      ]) {
        const mWheel = addPart(rGroup, new THREE.CylinderGeometry(0.18, 0.18, 0.09, 10), mats.sawSteel, wx, 0.38, wz);
        mWheel.rotation.z = Math.PI / 2;
      }
      // Mound of glittering gold nuggets inside cart
      addPart(rGroup, new THREE.DodecahedronGeometry(0.42, 0), mats.pureGold, 0, 1.14, 1.95);
      addPart(rGroup, new THREE.DodecahedronGeometry(0.28, 0), mats.pureGold, -0.28, 1.08, 1.72);
      addPart(rGroup, new THREE.DodecahedronGeometry(0.28, 0), mats.pureGold, 0.26, 1.08, 2.18);

      // Exposed shimmering gold quartz crystal veins on flank rocks + stacked bullion bars
      for (let g = 0; g < 4; g++) {
        const ang = (g * Math.PI) / 2 + 0.4;
        const shard = addPart(
          rGroup,
          new THREE.ConeGeometry(0.32, 1.05, 5),
          mats.pureGold,
          (g < 2 ? -2.2 : 2.2) + Math.cos(ang) * 0.35,
          1.25,
          -0.2 + Math.sin(ang) * 0.45
        );
        shard.rotation.z = g < 2 ? 0.35 : -0.35;
      }
      // Wooden bullion crate & gleaming cast gold ingots
      addPart(rGroup, new THREE.BoxGeometry(1.1, 0.55, 0.85), mats.castleTimber, 1.95, 0.38, 1.55);
      addPart(rGroup, new THREE.BoxGeometry(0.45, 0.18, 0.24), mats.pureGold, 1.75, 0.74, 1.55);
      addPart(rGroup, new THREE.BoxGeometry(0.45, 0.18, 0.24), mats.pureGold, 2.15, 0.74, 1.55);

      // Overhead hoist pulley wheel & subtle golden glints
      const hoist = addPart(rGroup, new THREE.TorusGeometry(0.42, 0.07, 6, 12), mats.castleTimber, 0, 3.1, -0.3);
      hoist.rotation.y = Math.PI / 2;
      hoist.userData = { isMineWheel: true };

      for (let sp = 0; sp < 3; sp++) {
        const spark = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.2, 0),
          new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        spark.position.set(Math.cos(sp * 2.1) * 2.2, 2.6, Math.sin(sp * 2.1) * 2.2);
        spark.userData = { isGoldGlint: true, phase: sp * 2.1 };
        rGroup.add(spark);
      }
    } else if (sub === 'crystal') {
      // HIMALAYAN ARCANE CRYSTAL VEIN: Basalt crater plinth, towering faceted cyan crystal spires,
      // glowing inner crystal core & orbiting starlight glints.
      addPart(rGroup, new THREE.CylinderGeometry(4.6, 5.4, 0.42, 10), mats.castleDarkStone, 0, -0.02, 0);
      addPart(rGroup, new THREE.DodecahedronGeometry(1.9, 0), mats.graniteRock, -1.6, 0.9, -1.3);
      addPart(rGroup, new THREE.DodecahedronGeometry(1.6, 0), mats.graniteRock, 1.8, 0.75, 1.1);

      const mainSpire = addPart(rGroup, new THREE.CylinderGeometry(0.18, 1.05, 5.2, 6), mats.crystalCoreMat, 0, 2.6, 0);
      mainSpire.rotation.z = 0.08;

      const shardOffsets: Array<[number, number, number, number, number]> = [
        [-1.35, 1.8, 0.65, 3.6, 0.32],
        [1.35, 1.9, -0.55, 3.8, -0.3],
        [0.45, 1.65, 1.4, 3.2, -0.22],
        [-0.6, 1.7, -1.35, 3.4, 0.25],
      ];
      for (const [sx, sy, sz, sh, rot] of shardOffsets) {
        const shard = addPart(rGroup, new THREE.CylinderGeometry(0.12, 0.65, sh, 6), mats.crystalOreMat, sx, sy, sz);
        shard.rotation.z = rot;
        shard.rotation.x = rot * 0.6;
      }

      for (let sp = 0; sp < 4; sp++) {
        const spark = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.24, 0),
          new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
        );
        spark.position.set(Math.cos(sp * 1.57) * 2.3, 3.1, Math.sin(sp * 1.57) * 2.3);
        spark.userData = { isGoldGlint: true, phase: sp * 1.57 };
        rGroup.add(spark);
      }
    } else {
      // IRON & COPPER MINE: Timber-shored mine face, iron ore boulders, brick/stone smelter blast furnace,
      // molten ember glow, iron ingot stacks, and minecart hoist wheel.
      addPart(rGroup, new THREE.CylinderGeometry(4.6, 5.2, 0.35, 10), mats.castleDarkStone, 0, -0.04, 0);
      addPart(rGroup, new THREE.DodecahedronGeometry(2.1, 1), mats.ironOreMat, -1.2, 1.5, -1.2);
      addPart(rGroup, new THREE.DodecahedronGeometry(1.4, 0), mats.graniteRock, -2.3, 1.0, 0.2);

      // Stone blast smelter furnace with glowing ember crucible & chimney
      addPart(rGroup, new THREE.CylinderGeometry(0.95, 1.25, 2.5, 8), mats.castleDarkStone, 1.7, 1.25, -0.9);
      addPart(rGroup, new THREE.CylinderGeometry(0.55, 0.75, 1.1, 8), mats.castleStone, 1.7, 2.9, -0.9);
      addPart(rGroup, new THREE.SphereGeometry(0.42, 8, 8), mats.flameEmber, 1.7, 0.75, 0.15);

      // Timber hoist frame & pulley wheel
      addPart(rGroup, new THREE.CylinderGeometry(0.1, 0.12, 3.8, 6), mats.castleTimber, 0.5, 1.9, 1.2);
      addPart(rGroup, new THREE.CylinderGeometry(0.1, 0.12, 3.8, 6), mats.castleTimber, 2.1, 1.9, 1.2);
      addPart(rGroup, new THREE.BoxGeometry(2.0, 0.2, 0.25), mats.castleTimber, 1.3, 3.7, 1.2);
      const hoistWheel = addPart(rGroup, new THREE.TorusGeometry(0.58, 0.08, 6, 12), mats.wroughtIron, 1.3, 3.7, 1.2);
      hoistWheel.userData = { isMineWheel: true };

      // Stacked forged iron ingots on timber bench
      addPart(rGroup, new THREE.BoxGeometry(1.4, 0.45, 0.85), mats.castleTimber, -0.8, 0.32, 1.7);
      addPart(rGroup, new THREE.BoxGeometry(0.5, 0.18, 0.28), mats.sawSteel, -1.0, 0.64, 1.7);
      addPart(rGroup, new THREE.BoxGeometry(0.5, 0.18, 0.28), mats.sawSteel, -0.5, 0.64, 1.7);
    }

    const footprint =
      sub === 'farm'
        ? 14.8
        : sub === 'wood'
          ? 14.0
          : sub === 'crystal'
            ? 12.8
            : 13.6;
    const resShadow = createTerrainConformedContactShadow({
      width: footprint,
      depth: footprint,
      worldX: rData.position[0],
      worldZ: rData.position[2],
      baseGroundY: groundY,
      yOffset: 0.05,
      getHeightAt: (x, z) => this.terrainGenerator.getHeightAt(x, z),
      material: this.worldRadialShadowMat,
      shiftAmount: sub === 'crystal' ? 1.15 : 0.95,
      renderOrder: 2,
    });
    rGroup.add(resShadow.mesh);
    this.worldBuildingShadowEntries.push(resShadow.entry);

    // Move all procedural children added directly to rGroup inside resProceduralRoot for clean GLB swaps
    for (let i = rGroup.children.length - 1; i >= 0; i--) {
      const ch = rGroup.children[i];
      if (ch !== resProceduralRoot && ch !== resCustomSlot && ch !== resShadow.mesh) {
        resProceduralRoot.add(ch);
      }
    }
    const resSlotId: 'res_food' | 'res_gold' | 'res_stone' | 'res_wood' | 'res_iron' | 'res_crystal' =
      sub === 'farm'
        ? 'res_food'
        : sub === 'gold'
          ? 'res_gold'
          : sub === 'stone'
            ? 'res_stone'
            : sub === 'wood'
              ? 'res_wood'
              : sub === 'crystal'
                ? 'res_crystal'
                : 'res_iron';
    this.registerWorldSlotTarget(resSlotId, resProceduralRoot, resCustomSlot, 1.0);

    return rGroup;
  }

  private initResources() {
    this.scene.add(this.resourcesGroup);

    const registerResource = (group: THREE.Group, entity: WorldEntity) => {
      group.userData = { gameEntity: entity };
      this.entitiesMap.set(entity.id, entity);
      this.resourceMeshesMap.set(entity.id, group);

      const hitCollider = new THREE.Mesh(
        new THREE.CylinderGeometry(entity.radius, entity.radius, 9, 8),
        new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0 })
      );
      hitCollider.position.y = 4.5;
      hitCollider.userData = { gameEntity: entity };
      group.add(hitCollider);

      const resTag = this.createResourceBelowTag(entity);
      group.add(resTag);
      this.entityTagSprites.set(entity.id, resTag);

      this.pickableObjects.push(hitCollider);
      this.resourcesGroup.add(group);
    };

    for (const rData of WORLD_RESOURCES) {
      const rGroup = this.buildRealisticResourceGroup(rData);
      registerResource(rGroup, rData);
    }
    this.rebuildResourceAnimCache();
  }

  private rebuildResourceAnimCache() {
    this.animResBelowTags = [];
    this.animWaterwheels = [];
    this.animWindmills = [];
    this.animSawBlades = [];
    this.animMineWheels = [];
    this.animFoliageCanopies = [];
    this.animGoldGlints = [];
    this.animResourceBuildings = [];
    const registerResMesh = (mesh: THREE.Object3D, idx: number) => {
      const ud = mesh.userData;
      if (!ud) return;
      if (ud.belowTagDist) {
        this.animResBelowTags.push({
          obj: mesh,
          dist: Number(ud.belowTagDist),
          y: Number(ud.belowTagY ?? 0.9),
        });
      } else if (ud.isWaterwheel) {
        this.animWaterwheels.push(mesh);
      } else if (ud.isWindmillBlades) {
        this.animWindmills.push(mesh);
      } else if (ud.isSawBlade) {
        this.animSawBlades.push(mesh);
      } else if (ud.isMineWheel) {
        this.animMineWheels.push(mesh);
      } else if (ud.isFoliageCanopy) {
        this.animFoliageCanopies.push({ obj: mesh, idx });
      } else if (ud.isGoldGlint) {
        this.animGoldGlints.push({ obj: mesh, phase: Number(ud.phase || 0) });
      } else if (ud.isResourceBuildingBody) {
        this.animResourceBuildings.push({
          obj: mesh,
          phase: Number(ud.phase || 0),
          breathAmp: Number(ud.breathAmp || 0.014),
          swayAmp: Number(ud.swayAmp || 0.007),
          speed: Number(ud.speed || 1.45),
        });
      }
    };
    const resGroups = this.resourcesGroup.children;
    for (let idx = 0; idx < resGroups.length; idx++) {
      const rChildren = resGroups[idx].children;
      for (let j = 0; j < rChildren.length; j++) {
        const mesh = rChildren[j];
        registerResMesh(mesh, idx);
        if (mesh.userData?.isResourceBuildingBody) {
          const subChildren = mesh.children;
          for (let k = 0; k < subChildren.length; k++) {
            registerResMesh(subChildren[k], idx);
          }
        }
      }
    }
  }

  // ============================================================
  // 4. MAGAR VANGUARD ARMY BATTALION & HERO-LED FRONT FLAG FORMATION
  // ============================================================
  private initArmyBattalion() {
    this.armyGroup.position.copy(this.armyHomePos);
    this.armyGroup.visible = false;
    this.scene.add(this.armyGroup);

    // Keep procedural rig dormant so the detailed Magar Infantry sprite warriors lead unobstructed
    this.vanguard3DRig = createProceduralUnitRig('magar_infantry');
    this.vanguard3DRig.rootGroup.visible = false;

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    if (!this.warriorPlaceholderMat) {
      this.warriorPlaceholderMat = new THREE.SpriteMaterial({
        transparent: true,
        alphaTest: 0.05,
        depthWrite: true,
        visible: false,
      });
    }
    const combatClasses: CombatUnitClass[] = ['infantry', 'archer'];
    for (const cls of combatClasses) {
      this.playerUnitPools[cls] = createUnitMaterialPool(cls, 'player', maxAniso, () => {
        const pool = this.playerUnitPools[cls];
        const idleMat = pool?.getIdleFallbackMaterial();
        const aspect = UNIT_FRAME_SPECS[cls].aspect;
        for (let i = 0; i < this.armyWarriorSprites.length; i++) {
          const item = this.armyWarriorSprites[i];
          if (item.unitClass === cls) {
            item.sprite.scale.set(item.baseHeight * aspect, item.baseHeight, 1);
            if (idleMat) item.sprite.material = idleMat;
          }
        }
      });
    }

    this.armyCommanderRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    this.armyBannerBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.0,
    });

    const unitShadowGeo = new THREE.PlaneGeometry(1.35, 1.35);
    const unitShadowMat = this.ensureUnitShadowMat();
    const dragonBannerTex = createDragonBannerTexture();
    const dragonBannerMat = new THREE.MeshStandardMaterial({
      map: dragonBannerTex,
      side: THREE.DoubleSide,
      roughness: 0.5,
    });

    // Battalion ground directional facing ring + bright forward chevron (+Z = march direction)
    this.armyBattalionRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const battalionRing = new THREE.Mesh(
      new THREE.RingGeometry(2.85, 3.22, 36),
      this.armyBattalionRingMat
    );
    battalionRing.rotation.x = -Math.PI / 2;
    battalionRing.position.set(0, 0.09, 0.35);
    this.armyGroup.add(battalionRing);

    this.armyBattalionChevronMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const battalionChevron = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 1.35, 3),
      this.armyBattalionChevronMat
    );
    battalionChevron.rotation.x = Math.PI / 2; // +Y tip maps to +Z forward
    battalionChevron.scale.set(1, 1, 0.14);
    battalionChevron.position.set(0, 0.13, 4.35);
    this.armyGroup.add(battalionChevron);

    // 1. Selected Hero Lead Vanguard Slot (apex +Z front, noticeably larger than troops)
    this.armyHeroSpriteMatWest = new THREE.SpriteMaterial({
      transparent: true,
      alphaTest: 0.05,
      depthWrite: true,
      side: THREE.DoubleSide,
      visible: false,
    });
    this.armyHeroSpriteMatEast = new THREE.SpriteMaterial({
      transparent: true,
      alphaTest: 0.05,
      depthWrite: true,
      side: THREE.DoubleSide,
      visible: false,
    });

    this.armyHeroGroup = new THREE.Group();
    this.armyHeroGroup.position.set(0, 0, 3.3);
    this.armyHeroGroup.visible = false;
    this.armyHeroGroup.userData = { idx: 99, isHeroLead: true };

    const heroShadow = new THREE.Mesh(new THREE.CircleGeometry(0.88, 16), unitShadowMat);
    heroShadow.rotation.x = -Math.PI / 2;
    heroShadow.position.y = 0.05;
    this.armyHeroGroup.add(heroShadow);

    this.armyCommanderRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.34, 28),
      this.armyCommanderRingMat
    );
    this.armyCommanderRing.rotation.x = -Math.PI / 2;
    this.armyCommanderRing.position.y = 0.09;
    this.armyHeroGroup.add(this.armyCommanderRing);

    const heroBaseHeight = 3.95; // Larger commander figure leading in front of 2.65 troops
    this.armyHeroSprite = new THREE.Sprite(this.armyHeroSpriteMatWest);
    this.armyHeroSprite.center.set(0.5, 0);
    this.armyHeroSprite.position.y = 0.08;
    this.armyHeroSprite.scale.set(heroBaseHeight * this.armyHeroAspect, heroBaseHeight, 1);
    this.armyHeroSprite.renderOrder = 13;
    this.armyHeroSprite.frustumCulled = false;
    this.armyHeroSprite.userData = { baseHeight: heroBaseHeight };
    this.armyHeroGroup.add(this.armyHeroSprite);
    this.armyGroup.add(this.armyHeroGroup);

    // 2. Front Vanguard Flag-Bearer & Honor Guard (+Z Front Rank) + 13 Ranked Troops Behind (3D Cavalry for Thakuri Cavalry)
    this.armyWarriorSprites = [];
    const slotLayout: Array<{ x: number; z: number; isFrontVanguard: boolean; isFlagBearer?: boolean }> = [
      // Front Flag-Bearer & Honor Guard right behind Hero apex
      { x: -1.05, z: 2.15, isFrontVanguard: true, isFlagBearer: true },
      { x: 1.05, z: 2.15, isFrontVanguard: true },
      // Row 1 (5 troops)
      { x: -2.2, z: 0.85, isFrontVanguard: false },
      { x: -1.1, z: 0.85, isFrontVanguard: false },
      { x: 0, z: 0.85, isFrontVanguard: false },
      { x: 1.1, z: 0.85, isFrontVanguard: false },
      { x: 2.2, z: 0.85, isFrontVanguard: false },
      // Row 2 (5 troops)
      { x: -2.2, z: -0.45, isFrontVanguard: false },
      { x: -1.1, z: -0.45, isFrontVanguard: false },
      { x: 0, z: -0.45, isFrontVanguard: false },
      { x: 1.1, z: -0.45, isFrontVanguard: false },
      { x: 2.2, z: -0.45, isFrontVanguard: false },
      // Row 3 Rear Guard (3 troops)
      { x: -1.1, z: -1.75, isFrontVanguard: false },
      { x: 0, z: -1.75, isFrontVanguard: false },
      { x: 1.1, z: -1.75, isFrontVanguard: false },
    ];

    const defaultSlotClasses: CombatUnitClass[] = [
      'infantry', 'infantry',
      'cavalry', 'infantry', 'infantry', 'infantry', 'cavalry',
      'cavalry', 'infantry', 'archer', 'infantry', 'cavalry',
      'archer', 'archer', 'archer',
    ];

    const cavFactory = this.ensureCavalryGateGuardFactory();
    const troopFactory = this.ensureTroopUnit3DFactory();
    for (let i = 0; i < slotLayout.length; i++) {
      const slot = slotLayout[i];
      const unitClass = defaultSlotClasses[i] || 'infantry';
      const warrior = new THREE.Group();
      warrior.position.set(slot.x, 0, slot.z);
      warrior.userData = {
        idx: i,
        isFrontVanguard: slot.isFrontVanguard,
        isFlagBearer: Boolean(slot.isFlagBearer),
        isWarriorUnit: true,
      };

      const shadowDisc = new THREE.Mesh(unitShadowGeo, unitShadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.025;
      warrior.add(shadowDisc);

      const baseHeight =
        unitClass === 'cavalry'
          ? slot.isFrontVanguard
            ? 3.55
            : 3.35
          : slot.isFrontVanguard
            ? 3.25
            : 3.0;
      const spriteCls: CombatUnitClass = unitClass === 'cavalry' ? 'infantry' : unitClass;
      const startMat =
        this.playerUnitPools[spriteCls]?.getIdleFallbackMaterial() || this.warriorPlaceholderMat!;
      const wSprite = new THREE.Sprite(startMat);
      wSprite.center.set(0.5, 0);
      wSprite.position.y = 0.065;
      wSprite.scale.set(baseHeight * UNIT_FRAME_SPECS[spriteCls].aspect, baseHeight, 1);
      wSprite.renderOrder = slot.isFrontVanguard ? 12 : 11;
      wSprite.frustumCulled = false;
      wSprite.visible = false;
      warrior.add(wSprite);

      let cavalryRig: CavalryGateGuardInstance | null = null;
      let troopRig: TroopUnit3DInstance | null = null;
      if (unitClass === 'cavalry') {
        cavalryRig = cavFactory.createGuard('my', slot.isFrontVanguard ? 1.18 : 1.06);
        warrior.add(cavalryRig.group);
      } else {
        troopRig = troopFactory.createUnit(unitClass, 'my', slot.isFrontVanguard ? 1.24 : 1.14);
        warrior.add(troopRig.group);
      }

      this.armyWarriorSprites.push({
        warriorGroup: warrior,
        sprite: wSprite,
        cavalryRig,
        troopRig,
        isFrontVanguard: slot.isFrontVanguard,
        baseHeight,
        idx: i,
        unitClass,
      });

      // Attach Royal Dragon Silk Standard & Beacon directly onto the Front Flag-Bearer troop
      if (slot.isFlagBearer) {
        const flagRing = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.76, 20),
          new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.65,
            depthWrite: false,
          })
        );
        flagRing.rotation.x = -Math.PI / 2;
        flagRing.position.y = 0.07;
        warrior.add(flagRing);

        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 4.9, 8),
          new THREE.MeshStandardMaterial({ color: 0xdfba6e, metalness: 0.9 })
        );
        pole.position.set(-0.62, 2.45, 0.18);
        warrior.add(pole);

        const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.55), dragonBannerMat);
        bannerMesh.position.set(0.22, 3.55, 0.18);
        bannerMesh.userData = { isArmyBanner: true };
        warrior.add(bannerMesh);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), this.armyBannerBeaconMat);
        beacon.position.set(-0.62, 5.0, 0.18);
        warrior.add(beacon);
      }

      this.armyGroup.add(warrior);
    }

    this.scene.add(this.alliedRallyGroup);
    this.setArmyEquipmentTier(3, { weapon: 0, shield: 0, armor: 0 });
  }

  public setArmyEquipmentTier(
    infantryTier: number,
    ranks: { weapon: number; shield: number; armor: number },
    heroCrestColor?: string,
    heroId?: string | null
  ) {
    if (!this.worldMapBuilt) {
      this.pendingArmyEquipmentTier = {
        tier: infantryTier,
        ranks,
        heroCrestColor,
        heroId,
      };
      return;
    }
    const tier = Math.max(1, Math.min(5, Math.round(infantryTier || 1))) as TroopLevel;
    this.currentArmyTier = tier;
    const totalForgeRank = Math.max(0, (ranks.weapon || 0) + (ranks.shield || 0) + (ranks.armor || 0));
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const tierSpec = MAGAR_PROGRESSION_SPECS[tier];

    const tintHex = totalForgeRank >= 6 ? 0xfef9c3 : totalForgeRank >= 3 ? 0xfffbeb : 0xffffff;
    for (const cls of ['infantry', 'archer', 'cavalry'] as const) {
      this.playerUnitPools[cls]?.setTintHex(tintHex);
    }

    if (this.armyBattalionRingMat && tierSpec) {
      this.armyBattalionRingMat.color.set(tierSpec.rarityColor);
    }
    if (this.armyBattalionChevronMat && tierSpec) {
      this.armyBattalionChevronMat.color.set(tierSpec.rarityColor);
    }

    for (let i = 0; i < this.armyWarriorSprites.length; i++) {
      const item = this.armyWarriorSprites[i];
      item.sprite.scale.set(
        item.baseHeight * UNIT_FRAME_SPECS[item.unitClass].aspect,
        item.baseHeight,
        1
      );
    }

    if (this.armyCommanderRing) {
      const ringScale = 1.0 + Math.min(0.42, totalForgeRank * 0.045);
      this.armyCommanderRing.scale.set(ringScale, ringScale, 1);
    }

    // Hero Commander Cutout, Crest Ring & Banner Beacon Sync
    if (heroCrestColor) {
      this.currentArmyHeroCrestColor = heroCrestColor;
      if (this.armyCommanderRingMat) {
        this.armyCommanderRingMat.color.set(heroCrestColor);
      }
      if (this.armyBannerBeaconMat) {
        this.armyBannerBeaconMat.color.set(heroCrestColor);
        this.armyBannerBeaconMat.emissive.set(heroCrestColor);
      }
    }

    if (heroId !== undefined) {
      this.currentArmyHeroId = heroId;
    }
    const activeHeroId = this.currentArmyHeroId;
    if (this.armyHeroGroup) {
      if (!activeHeroId) {
        this.armyHeroGroup.visible = false;
      } else {
        this.armyHeroGroup.visible = true;
        const requestedCrest = this.currentArmyHeroCrestColor || '#facc15';
        const heroTex = getSharedHeroDirectionalTextures(
          activeHeroId,
          requestedCrest,
          maxAniso,
          (hAspect, hWest, hEast) => {
            if (this.currentArmyHeroId !== activeHeroId) return;
            this.armyHeroAspect = hAspect;
            if (this.armyHeroSpriteMatWest) {
              this.armyHeroSpriteMatWest.map = hWest;
              this.armyHeroSpriteMatWest.visible = true;
              this.armyHeroSpriteMatWest.needsUpdate = true;
            }
            if (this.armyHeroSpriteMatEast) {
              this.armyHeroSpriteMatEast.map = hEast;
              this.armyHeroSpriteMatEast.visible = true;
              this.armyHeroSpriteMatEast.needsUpdate = true;
            }
            if (this.armyHeroSprite) {
              const bh = this.armyHeroSprite.userData?.baseHeight ?? 3.95;
              this.armyHeroSprite.scale.set(bh * hAspect, bh, 1);
            }
          }
        );
        this.armyHeroAspect = heroTex.aspectRatio;
        if (this.armyHeroSpriteMatWest && heroTex.westTexture) {
          this.armyHeroSpriteMatWest.map = heroTex.westTexture;
          this.armyHeroSpriteMatWest.visible = true;
          this.armyHeroSpriteMatWest.needsUpdate = true;
        }
        if (this.armyHeroSpriteMatEast && heroTex.eastTexture) {
          this.armyHeroSpriteMatEast.map = heroTex.eastTexture;
          this.armyHeroSpriteMatEast.visible = true;
          this.armyHeroSpriteMatEast.needsUpdate = true;
        }
        if (this.armyHeroSprite) {
          const bh = this.armyHeroSprite.userData?.baseHeight ?? 3.95;
          this.armyHeroSprite.scale.set(bh * heroTex.aspectRatio, bh, 1);
          this.armyHeroSprite.material =
            this.armyFacingEast && this.armyHeroSpriteMatEast
              ? this.armyHeroSpriteMatEast
              : this.armyHeroSpriteMatWest!;
        }
      }
    }
  }

  private initTacticalLine() {
    const lineMat = new THREE.LineDashedMaterial({
      color: 0xffd700,
      linewidth: 3,
      scale: 1,
      dashSize: 1.2,
      gapSize: 0.8,
    });
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0)]);
    this.tacticalLine = new THREE.Line(geo, lineMat);
    this.tacticalLine.visible = false;
    this.scene.add(this.tacticalLine);
  }

  private initSelectionIndicator() {
    const ringGeo = new THREE.RingGeometry(3.5, 4.2, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd700,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    this.selectionIndicator = new THREE.Mesh(ringGeo, ringMat);
    this.selectionIndicator.rotation.x = -Math.PI / 2;
    this.selectionIndicator.visible = false;
    this.scene.add(this.selectionIndicator);
  }

  private initCameraController(
    onCameraUpdate?: (info: {
      x: number;
      y: number;
      z: number;
      zoom: number;
      yaw: number;
      minZoom?: number;
      maxZoom?: number;
    }) => void
  ) {
    this.cameraController = new CameraController({
      domElement: this.container,
      camera: null as any,
      terrainGenerator: this.terrainGenerator,
      initialTarget: [1600, 10, 1568],
      onUpdate: onCameraUpdate,
      onSelectObject: this.handleObjectSelection,
      onRightClick: this.handleRightClickCommand,
      pickableObjects: this.pickableObjects,
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onOrientationChange);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.onResize();
      });
      this.resizeObserver.observe(this.container);
    }
  }

  private handleObjectSelection = (
    obj: THREE.Object3D | null,
    screenPos: { x: number; y: number } | null
  ) => {
    // When in 3D Inside Kingdom mode, handle 3D courtyard plot or gate unit selection
    if (this.currentSceneMode === 'kingdom') {
      if (!obj) {
        this.insideKingdom3D?.clearSelection();
        return;
      }
      let curObj: THREE.Object3D | null = obj;
      while (curObj) {
        if (curObj.userData?.insideUnitId) {
          this.insideKingdom3D?.handleUnitClick(curObj.userData.insideUnitId as string);
          return;
        }
        if (curObj.userData?.insidePlotId) {
          this.insideKingdom3D?.handlePlotClick(curObj.userData.insidePlotId as string, true);
          return;
        }
        curObj = curObj.parent;
      }
      this.insideKingdom3D?.clearSelection();
      return;
    }

    if (!obj) {
      this.selectionIndicator.visible = false;
      this.selectedEntity = null;
      this.syncSelectedTagVisibility();
      this.onSelectEntity?.(null, null);
      return;
    }

    let cur: THREE.Object3D | null = obj;
    let foundEntity: WorldEntity | null = null;
    while (cur) {
      if (cur.userData?.gameEntity) {
        foundEntity = cur.userData.gameEntity as WorldEntity;
        break;
      }
      cur = cur.parent;
    }

    if (foundEntity && !foundEntity.isDefeated) {
      this.selectedEntity = foundEntity;
      this.syncSelectedTagVisibility();
      if (this.shouldHideSelectionCircle(foundEntity)) {
        this.selectionIndicator.visible = false;
      } else {
        this.selectionIndicator.visible = true;
        this.selectionIndicator.position.set(
          foundEntity.position[0],
          foundEntity.position[1] + 0.18,
          foundEntity.position[2]
        );
        const ringScale = foundEntity.radius * 0.95;
        this.selectionIndicator.scale.set(ringScale, ringScale, ringScale);
      }

      // If the player clicked on My Castle, enter 3D Inside Kingdom view!
      if (foundEntity.id === 'my-castle') {
        this.selectedEntity = null;
        this.syncSelectedTagVisibility();
        this.setSceneMode('kingdom');
        this.onEnterKingdom?.();
        return;
      }

      // Smoothly focus camera onto the selected target so it sits squarely in screen focus
      this.cameraController.focusOn(foundEntity.position[0], foundEntity.position[2]);

      this.onSelectEntity?.(foundEntity, screenPos);
    } else {
      this.selectionIndicator.visible = false;
      this.selectedEntity = null;
      this.syncSelectedTagVisibility();
      this.onSelectEntity?.(null, null);
    }
  };

  private shouldHideSelectionCircle(_entity: WorldEntity): boolean {
    return true;
  }

  public clearSelection(): void {
    this.selectionIndicator.visible = false;
    this.selectedEntity = null;
    this.syncSelectedTagVisibility();
    this.onSelectEntity?.(null, null);
  }

  private handleRightClickCommand = (
    groundPoint: THREE.Vector3 | null,
    hitObject: THREE.Object3D | null,
    screenPos: { x: number; y: number }
  ) => {
    if (this.currentSceneMode !== 'world') return;

    let cur: THREE.Object3D | null = hitObject;
    let foundEntity: WorldEntity | null = null;
    while (cur) {
      if (cur.userData?.gameEntity) {
        foundEntity = cur.userData.gameEntity as WorldEntity;
        break;
      }
      cur = cur.parent;
    }

    if (foundEntity && !foundEntity.isDefeated) {
      if (foundEntity.category === 'monster' || foundEntity.type === 'enemy_castle') {
        this.selectedEntity = foundEntity;
        this.syncSelectedTagVisibility();
        this.onSelectEntity?.(foundEntity, screenPos);
        this.dispatchTroops(foundEntity, 'attack');
        this.spawnShockwave(
          new THREE.Vector3(foundEntity.position[0], foundEntity.position[1], foundEntity.position[2]),
          0xef4444,
          4.2,
          0.5
        );
        return;
      }
      if (foundEntity.category === 'resource') {
        this.selectedEntity = foundEntity;
        this.syncSelectedTagVisibility();
        this.onSelectEntity?.(foundEntity, screenPos);
        this.dispatchTroops(foundEntity, 'mine');
        this.spawnShockwave(
          new THREE.Vector3(foundEntity.position[0], foundEntity.position[1], foundEntity.position[2]),
          0x22c55e,
          3.8,
          0.5
        );
        return;
      }
      if (foundEntity.id === 'my-castle') {
        this.selectedEntity = foundEntity;
        this.syncSelectedTagVisibility();
        this.onSelectEntity?.(foundEntity, screenPos);
        return;
      }
    }

    if (!groundPoint) return;
    const gx = THREE.MathUtils.clamp(groundPoint.x, 40, 3160);
    const gz = THREE.MathUtils.clamp(groundPoint.z, 40, 3160);
    if (!this.isDryWalkablePoint(gx, gz)) {
      this.onAddCombatFloater?.('🌊 BLOCKED BY RIVER', '#38bdf8', screenPos.x, screenPos.y - 16);
      return;
    }

    // Cancel external visual override when commanding direct tactical waypoint patrol
    if (this.externalMarchVisual) return;

    const gy = this.getWalkableGroundHeight(gx, gz);
    const startVec = this.armyGroup.visible ? this.armyGroup.position : this.armyHomePos;
    this.armyGroup.position.copy(startVec);
    this.armyPos.copy(startVec);
    this.armyGroup.visible = true;
    this.activeTarget = null;
    this.armyState = 'PATROL';
    this.armyRouteFrom = [startVec.x, startVec.y, startVec.z];
    this.armyRouteTo = [gx, gy, gz];
    this.armyRouteDistTraveled = 0;

    const preSample = this.computeMarchSample(this.armyRouteFrom, this.armyRouteTo, 0, {});
    this.armyRouteTotalLen = Math.max(1, preSample.totalLen);
    this.totalMarchDist = this.armyRouteTotalLen;

    this._tempDest.set(gx, gy, gz);
    this.spawnShockwave(this._tempDest, 0xfacc15, 3.2, 0.45);
    this.onArmyStatusUpdate?.(
      `Vanguard marching to [${Math.round(gx)}, ${Math.round(gz)}]...`,
      5,
      'Marching',
      [startVec.x, startVec.y, startVec.z]
    );
  };

  // ============================================================
  // 5. TROOP DISPATCH & ACTION EXECUTION
  // ============================================================
  public dispatchTroops(target: WorldEntity, action: EntityAction) {
    this.activeTarget = target;
    const dest = new THREE.Vector3(target.position[0], target.position[1], target.position[2]);

    if (action === 'attack' || action === 'rally') {
      this.armyState = 'ATTACKING';
      this.armyGroup.position.copy(this.armyHomePos);
      this.armyPos.copy(this.armyHomePos);
      this.armyGroup.visible = true;
      this.armyRouteFrom = [this.armyHomePos.x, this.armyHomePos.y, this.armyHomePos.z];
      this.armyRouteTo = [dest.x, dest.y, dest.z];
      this.armyRouteDistTraveled = 0;
      const preSample = this.computeMarchSample(this.armyRouteFrom, this.armyRouteTo, 0, {
        targetId: target.id,
      });
      this.armyRouteTotalLen = Math.max(1, preSample.totalLen);
      this.totalMarchDist = this.armyRouteTotalLen;
      this.combatTimer = 0.55; // Fire initial volley shortly after reaching siege range
      this.onArmyStatusUpdate?.(`Vanguard marching to attack ${target.name}...`, 10, 'Marching', [this.armyPos.x, this.armyPos.y, this.armyPos.z]);
    } else if (action === 'mine') {
      this.armyState = 'GATHERING';
      this.armyGroup.position.copy(this.armyHomePos);
      this.armyPos.copy(this.armyHomePos);
      this.armyGroup.visible = true;
      this.armyRouteFrom = [this.armyHomePos.x, this.armyHomePos.y, this.armyHomePos.z];
      this.armyRouteTo = [dest.x, dest.y, dest.z];
      this.armyRouteDistTraveled = 0;
      const preSample = this.computeMarchSample(this.armyRouteFrom, this.armyRouteTo, 0, {
        targetId: target.id,
        resourceType: target.resourceType || target.subtype,
      });
      this.armyRouteTotalLen = Math.max(1, preSample.totalLen);
      this.totalMarchDist = this.armyRouteTotalLen;
      this.gatherTimer = 0;
      this.onArmyStatusUpdate?.(`Workforce dispatched to harvest ${target.name}...`, 10, 'Marching', [this.armyPos.x, this.armyPos.y, this.armyPos.z]);
    } else if (action === 'scout') {
      this.onArmyStatusUpdate?.(`Falcon scout surveyed ${target.name}.`, 100, 'Recon Complete', [dest.x, dest.y, dest.z]);
    } else if (action === 'garrison' || action === 'upgrade') {
      // Trigger subtle fortification flash VFX on building
      this.triggerStructureEffect(target.id, action);
    }
  }

  // Trigger fortification / inspection effect on buildings
  public triggerStructureEffect(structureId: string, action: string) {
    const meshGroup = this.buildingMeshesMap.get(structureId);
    if (!meshGroup) return;

    const dest = meshGroup.position.clone();
    this.spawnImpactSparks(dest);
    this.spawnDebrisChips(dest, 'gold');
    this.triggerFlinchShake(meshGroup);

    const worldPos = dest.clone();
    worldPos.y += 4.5;
    worldPos.project(this.cameraController.camera);
    const screenX = ((worldPos.x + 1) * this.container.clientWidth) / 2;
    const screenY = ((-worldPos.y + 1) * this.container.clientHeight) / 2;

    if (action === 'upgrade') {
      this.onAddCombatFloater?.('🔨 UPGRADE COMMENCED', '#fef08a', screenX, screenY - 20);
    } else {
      this.onAddCombatFloater?.('🛡️ GARRISON REINFORCED', '#818cf8', screenX, screenY - 20);
    }
  }

  public setTimeOfDay(mode: TimeOfDayMode): void {
    this.environmentManager?.setTimeOfDay(mode);
  }

  public cycleTimeOfDay(): TimeOfDayMode {
    return this.environmentManager ? this.environmentManager.cycleTimeOfDay() : 'day';
  }

  public getTimeOfDay(): TimeOfDayMode {
    return this.environmentManager ? this.environmentManager.getTimeOfDay() : 'day';
  }

  public setStructureBarrierActive(structureId: string, active: boolean) {
    if (!this.worldMapBuilt) {
      this.pendingBarrierStates.set(structureId, active);
      return;
    }
    const group = this.buildingMeshesMap.get(structureId);
    const entity = this.entitiesMap.get(structureId);
    if (!group || !entity) return;

    const factionKey: BarrierFactionColorKey =
      entity.type === 'my_castle'
        ? 'player'
        : entity.ownerFaction === 'enemy'
          ? 'enemy'
          : entity.ownerFaction === 'alliance' || entity.type === 'congress'
            ? 'alliance'
            : 'neutral';

    let shaderBarrier = this.shaderBarrierMap.get(structureId);
    if (!shaderBarrier && active) {
      const radius = Math.max(6.8, (entity.radius || 8) * 1.15);
      shaderBarrier = createProtectionBarrier(radius, factionKey);
      shaderBarrier.group.position.y = 0.2;
      group.add(shaderBarrier.group);
      this.shaderBarrierMap.set(structureId, shaderBarrier);
    }
    if (shaderBarrier) {
      setBarrierFaction(shaderBarrier, factionKey);
      shaderBarrier.targetActivation = active ? 1.0 : 0.0;
    }
  }

  public updateEntityLiveState(
    id: string,
    patch: Partial<Pick<WorldEntity, 'health' | 'maxHealth' | 'yieldAmount' | 'isDefeated' | 'respawnAt' | 'ownerFaction'>>
  ) {
    if (!this.worldMapBuilt) {
      const prev = this.pendingEntityLivePatches.get(id) || {};
      this.pendingEntityLivePatches.set(id, { ...prev, ...patch });
      return;
    }
    const ent = this.entitiesMap.get(id);
    if (!ent) return;
    const prevHealth = ent.health;
    const wasDefeated = Boolean(ent.isDefeated);
    Object.assign(ent, patch);

    if (ent.category === 'monster') {
      const grp = this.monsterMeshesMap.get(id);
      if (grp) {
        if (!wasDefeated && patch.isDefeated) {
          this.dissolveMonsterIntoSmoke(grp, 'monster');
        } else if (wasDefeated && patch.isDefeated === false) {
          const home = this.monsterHomeRegistry.get(id);
          if (home) {
            const hy = this.getWalkableGroundHeight(home.homeX, home.homeZ);
            ent.position[0] = home.homeX;
            ent.position[1] = hy;
            ent.position[2] = home.homeZ;
            grp.position.set(home.homeX, hy, home.homeZ);
          }
          const ai = this.monsterAiMap.get(id);
          if (ai) {
            ai.state = 'idle';
            ai.attackCooldown = 0;
            ai.lungeTimer = 0;
            ai.provokedTimer = 0;
            ai.attackerX = null;
            ai.attackerZ = null;
            grp.userData.facingYaw = ai.idleYaw;
            if (grp.userData.auraDirGroup) {
              grp.userData.auraDirGroup.rotation.y = ai.idleYaw;
            }
            if (grp.userData.monsterRig) {
              grp.userData.monsterRig.group.rotation.y = ai.idleYaw;
            }
          }
          grp.visible = true;
          this.spawnImpactSparks(grp.position);
        } else if (
          typeof patch.health === 'number' &&
          typeof prevHealth === 'number' &&
          patch.health < prevHealth &&
          !ent.isDefeated
        ) {
          const ax = this.armyGroup?.visible
            ? this.armyGroup.position.x
            : this.externalMarchVisual?.from?.[0];
          const az = this.armyGroup?.visible
            ? this.armyGroup.position.z
            : this.externalMarchVisual?.from?.[2];
          this.provokeMonster(id, ax, az, 4.0);
          this.flashEntityHit(grp, 0.16);
        }
      }
    } else if (ent.category === 'resource') {
      const grp = this.resourceMeshesMap.get(id);
      if (grp) {
        if (!wasDefeated && patch.isDefeated) {
          this.dissolveMonsterIntoSmoke(grp, 'resource');
        } else if (wasDefeated && patch.isDefeated === false) {
          grp.visible = true;
          this.spawnImpactSparks(grp.position);
        } else if (patch.isDefeated !== undefined) {
          grp.visible = !patch.isDefeated;
        }
      }
    }
  }

  public setCastleBurningState(castleId: string, isBurning: boolean, currentHp?: number, maxHp?: number) {
    if (!this.worldMapBuilt) {
      this.pendingBurningCastles.set(castleId, { isBurning, currentHp, maxHp });
      return;
    }
    const entity = this.entitiesMap.get(castleId);
    if (entity) {
      if (typeof currentHp === 'number') entity.health = currentHp;
      if (typeof maxHp === 'number') entity.maxHealth = maxHp;
    }
    const burnEntry = this.castleBurningMap.get(castleId);
    if (!burnEntry) return;

    const wasBurning = burnEntry.isBurning;
    burnEntry.isBurning = isBurning;
    burnEntry.flamesGroup.visible = isBurning;
    if (typeof currentHp === 'number' && typeof maxHp === 'number' && maxHp > 0) {
      const ratio = Math.max(0, Math.min(1, currentHp / maxHp));
      burnEntry.intensity = 0.65 + (1 - ratio) * 0.85;
    } else {
      burnEntry.intensity = 1.0;
    }

    if (isBurning) {
      const sb = this.shaderBarrierMap.get(castleId);
      if (sb) {
        triggerBarrierImpact(sb);
        sb.damageCracks = Math.min(1, sb.damageCracks + 0.25);
      }
    }

    if (isBurning && !wasBurning) {
      burnEntry.smokeTimer = 0.16;
      this.spawnSiegeSmokeBurst(burnEntry.group.position, 14);
      this.triggerFlinchShake(burnEntry.group);
    }
  }

  public teleportEnemyCastle(
    castleId: string,
    forcedPos?: [number, number, number]
  ): [number, number, number] | null {
    this.ensureWorldMapBuilt();
    const castle = this.castlesList.find((c) => c.id === castleId && c.faction === 'enemy');
    const cGroup = this.buildingMeshesMap.get(castleId);
    const entity = this.entitiesMap.get(castleId);
    if (!castle || !cGroup || !entity) return null;

    const oldPos: [number, number, number] = [...castle.position];
    const oldVec = new THREE.Vector3(oldPos[0], oldPos[1], oldPos[2]);

    const otherCastlePositions = this.castlesList
      .filter((c) => c.id !== castleId)
      .map((c) => c.position);

    const newPos =
      forcedPos ||
      pickValidCastleCoordinate(otherCastlePositions, {
        minDistFromCenter: 340,
        maxDistFromCenter: 1420,
        minCastleDist: 96,
        oldPos,
        minJumpFromOld: 340,
        getHeightAt: (x, z) => this.getGroundHeight(x, z),
      });

    // Departure destruction + portal shockwave at the fallen citadel coordinates
    this.spawnConquestPillar(oldVec, 0xef4444);
    this.spawnShockwave(oldVec, 0xef4444, entity.radius * 2.2, 0.95);
    this.spawnShockwave(oldVec, 0x38bdf8, entity.radius * 1.75, 0.85);
    this.spawnSiegeSmokeBurst(oldVec, 24);

    // Clear burning fire state & restore full HP at the new stronghold
    this.setCastleBurningState(castleId, false, entity.maxHealth ?? 45000, entity.maxHealth ?? 45000);
    entity.isDefeated = false;
    entity.health = entity.maxHealth ?? 45000;
    castle.position = [...newPos];
    entity.position = [...newPos];
    cGroup.position.set(newPos[0], newPos[1], newPos[2]);
    this.terrainGenerator?.excludeCastlesFromVegetation(this.castlesList);

    // Move that castle's mounted gate cavalry guards & garrison flankers cleanly with the teleported citadel
    const garrisonSubgroup = this.castleGarrisonSubgroups.get(castleId);
    if (garrisonSubgroup) {
      garrisonSubgroup.position.set(newPos[0], 0, newPos[2]);
      const guardsMeta = this.castleGarrisonGuardsMeta.get(castleId);
      if (guardsMeta) {
        for (const gm of guardsMeta) {
          const gx = newPos[0] + gm.ox;
          const gz = newPos[2] + gm.oz;
          const gy = this.getWalkableGroundHeight(gx, gz);
          gm.cavGroup.position.set(gm.ox, gy, gm.oz);
          gm.shadowMesh.position.set(gm.ox, gy + 0.04, gm.oz);
          gm.entity.position = [gx, gy, gz];
        }
      }
    }

    // Refresh floating badge sprite with new [X, Z] coords cleanly
    const badgeRef = this.castleBadgeRefs.get(castleId);
    if (badgeRef) {
      cGroup.remove(badgeRef.badgeSprite);
      if (badgeRef.badgeSprite.material.map) badgeRef.badgeSprite.material.map.dispose();
      badgeRef.badgeSprite.material.dispose();
      const refreshedBadge = this.createFloatingBadgeSprite(
        `⚔️ ${castle.name.toUpperCase()}`,
        `${castle.allianceTag} ${castle.allianceAlias || ''} · Lv.${castle.level}`,
        `☠️ [${Math.round(newPos[0])}, ${Math.round(newPos[2])}] ENEMY CITADEL`,
        '#ef4444',
        '#fca5a5',
        15.5,
        4.4
      );
      refreshedBadge.position.set(0, badgeRef.badgeY, 0);
      cGroup.add(refreshedBadge);
      badgeRef.badgeSprite = refreshedBadge;
      this.entityTagSprites.set(castleId, refreshedBadge);
      this.syncSelectedTagVisibility();
    }

    if (this.selectedEntity?.id === castleId && !this.shouldHideSelectionCircle(this.selectedEntity)) {
      this.selectionIndicator.position.set(newPos[0], newPos[1] + 0.18, newPos[2]);
    }

    // Arrival cyan-gold teleportation portal at the new random area
    const newVec = new THREE.Vector3(newPos[0], newPos[1], newPos[2]);
    this.spawnConquestPillar(newVec, 0x38bdf8);
    this.spawnShockwave(newVec, 0x38bdf8, entity.radius * 2.1, 1.0);
    this.spawnShockwave(newVec, 0xfacc15, entity.radius * 1.5, 0.85);
    this.spawnImpactSparks(newVec);

    this.onCastlesUpdated?.([...this.castlesList]);
    return [...newPos];
  }

  private computeMarchSample(
    from: [number, number, number],
    to: [number, number, number],
    progress01: number,
    options: {
      targetId?: string;
      phaseStartedAt?: number;
      phaseDurationMs?: number;
      isReturning?: boolean;
      inCombatOrGathering?: boolean;
      resourceType?: string;
      flankAngleRad?: number;
      nowMs?: number;
    }
  ) {
    const nowMs = options.nowMs ?? Date.now();
    const isReturning = Boolean(options.isReturning);
    const inCombatOrGathering = Boolean(options.inCombatOrGathering);
    const liveT = inCombatOrGathering
      ? 1
      : options.phaseStartedAt && options.phaseDurationMs
        ? THREE.MathUtils.clamp(
            (nowMs - options.phaseStartedAt) / Math.max(250, options.phaseDurationMs),
            0,
            1
          )
        : THREE.MathUtils.clamp(progress01, 0, 1);

    const targetEnt = options.targetId ? this.entitiesMap.get(options.targetId) : undefined;
    const entRadius = targetEnt?.radius ?? (options.resourceType ? 2.6 : 4.2);
    const standoffDist = options.resourceType
      ? Math.max(2.6, entRadius + 1.8)
      : Math.max(4.4, entRadius + 2.8);

    const rawDx = to[0] - from[0];
    const rawDz = to[2] - from[2];
    const rawDist = Math.hypot(rawDx, rawDz) || 1;
    let ux = rawDx / rawDist;
    let uz = rawDz / rawDist;

    if (options.flankAngleRad && Math.abs(options.flankAngleRad) > 0.001) {
      const cosA = Math.cos(options.flankAngleRad);
      const sinA = Math.sin(options.flankAngleRad);
      const rux = ux * cosA - uz * sinA;
      const ruz = ux * sinA + uz * cosA;
      ux = rux;
      uz = ruz;
    }

    let startX = from[0];
    let startZ = from[2];
    let endX = to[0];
    let endZ = to[2];

    if (!isReturning) {
      if (rawDist > standoffDist + 1.5) {
        endX = to[0] - ux * standoffDist;
        endZ = to[2] - uz * standoffDist;
      }
    } else {
      if (rawDist > standoffDist + 1.5) {
        startX = from[0] + ux * standoffDist;
        startZ = from[2] + uz * standoffDist;
      }
    }

    let wpCount = 0;
    const addWp = (wx: number, wz: number) => {
      if (wpCount < this._marchWaypoints.length) {
        this._marchWaypoints[wpCount].x = wx;
        this._marchWaypoints[wpCount].z = wz;
        wpCount++;
      }
    };

    const insertWaypointAt = (idx: number, wx: number, wz: number) => {
      if (wpCount >= this._marchWaypoints.length) return;
      for (let i = wpCount; i > idx; i--) {
        this._marchWaypoints[i].x = this._marchWaypoints[i - 1].x;
        this._marchWaypoints[i].z = this._marchWaypoints[i - 1].z;
      }
      this._marchWaypoints[idx].x = wx;
      this._marchWaypoints[idx].z = wz;
      wpCount++;
    };

    const isPointOnBridge = (px: number, pz: number): boolean => {
      if (!this.terrainGenerator) return false;
      return this.terrainGenerator.getNileBridgeHeightAt(px, pz) !== null;
    };

    const findWaterCrossing = (
      x0: number,
      z0: number,
      x1: number,
      z1: number
    ): { branch: 'main' | 'delta_west' | 'delta_east'; x: number; z: number } | null => {
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      if (segLen < 6) return null;
      const steps = Math.min(28, Math.max(6, Math.ceil(segLen / 16)));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const sx = x0 + (x1 - x0) * t;
        const sz = z0 + (z1 - z0) * t;
        if (sz < -40 || sz > 3240) continue;
        if (isPointOnBridge(sx, sz)) continue;
        const channels = getNileChannelsAtZ(sz);
        for (let c = 0; c < channels.length; c++) {
          const ch = channels[c];
          if (Math.abs(sx - ch.centerX) < ch.halfWidth + 2.2) {
            return { branch: ch.branch, x: sx, z: sz };
          }
        }
      }
      return null;
    };

    const isPointInWater = (px: number, pz: number): boolean => {
      if (pz < -40 || pz > 3240 || isPointOnBridge(px, pz)) return false;
      const channels = getNileChannelsAtZ(pz);
      for (let c = 0; c < channels.length; c++) {
        if (Math.abs(px - channels[c].centerX) < channels[c].halfWidth + 2.5) return true;
      }
      return false;
    };

    if (this.myCastleAnchor) {
      const { x: cx, z: cz, scale: s } = this.myCastleAnchor;
      const gateX = cx;
      const gateZ = cz + 6.2 * s;
      const bridgeX = cx;
      const bridgeZ = cz + 14.8 * s;

      if (!isReturning && Math.hypot(from[0] - cx, from[2] - cz) < 6.5) {
        addWp(gateX, gateZ);
        addWp(bridgeX, bridgeZ);
        if (endZ < bridgeZ - 2.0 * s) {
          const sign = endX >= cx ? 1 : -1;
          addWp(cx + sign * 14.5 * s, cz + 11.0 * s);
          if (endZ < cz) {
            addWp(cx + sign * 15.5 * s, cz - 1.5 * s);
          }
        }
        addWp(endX, endZ);
      } else if (isReturning && Math.hypot(to[0] - cx, to[2] - cz) < 6.5) {
        addWp(startX, startZ);
        if (startZ < bridgeZ - 2.0 * s) {
          const sign = startX >= cx ? 1 : -1;
          if (startZ < cz) {
            addWp(cx + sign * 15.5 * s, cz - 1.5 * s);
          }
          addWp(cx + sign * 14.5 * s, cz + 11.0 * s);
        }
        addWp(bridgeX, bridgeZ);
        addWp(gateX, gateZ);
      } else {
        addWp(startX, startZ);
        addWp(endX, endZ);
      }
    } else {
      addWp(startX, startZ);
      addWp(endX, endZ);
    }

    // Pass 1: Nile Bridge Routing (snap any river-crossing segment to nearest highway bridge deck & ramps)
    let bridgePass = 0;
    while (bridgePass < 3 && wpCount + 3 < this._marchWaypoints.length) {
      let insertedBridge = false;
      for (let i = 0; i < wpCount - 1; i++) {
        const p0 = this._marchWaypoints[i];
        const p1 = this._marchWaypoints[i + 1];
        const crossing = findWaterCrossing(p0.x, p0.z, p1.x, p1.z);
        if (!crossing) continue;

        let bestBridge = NILE_HIGHWAY_BRIDGES[0];
        let bestScore = Infinity;
        let bestEntryX = bestBridge.x;
        let bestEntryZ = bestBridge.z;
        let bestExitX = bestBridge.x;
        let bestExitZ = bestBridge.z;

        for (let bIdx = 0; bIdx < NILE_HIGHWAY_BRIDGES.length; bIdx++) {
          const br = NILE_HIGHWAY_BRIDGES[bIdx];
          // Prefer bridges matching the river fork branch being crossed
          const branchPenalty =
            crossing.branch === 'main' && br.z < 720
              ? 420
              : crossing.branch === 'delta_west' && br.x > 1640
                ? 420
                : crossing.branch === 'delta_east' && br.x < 1560
                  ? 420
                  : 0;

          let exX = br.x;
          let exZ = br.z;
          let outX = br.x;
          let outZ = br.z;
          if (br.orientation === 'ew_road') {
            const fromWest = p0.x <= br.x;
            exX = fromWest ? br.x - 32 : br.x + 32;
            outX = fromWest ? br.x + 32 : br.x - 32;
          } else {
            const fromNorth = p0.z <= br.z;
            exZ = fromNorth ? br.z - 32 : br.z + 32;
            outZ = fromNorth ? br.z + 32 : br.z - 32;
          }

          const score =
            branchPenalty +
            Math.hypot(p0.x - exX, p0.z - exZ) +
            Math.hypot(outX - p1.x, outZ - p1.z);
          if (score < bestScore) {
            bestScore = score;
            bestBridge = br;
            bestEntryX = exX;
            bestEntryZ = exZ;
            bestExitX = outX;
            bestExitZ = outZ;
          }
        }

        // Avoid redundant zero-length waypoints if start/end already sits on the bridge ramp
        let insertAt = i + 1;
        if (Math.hypot(p0.x - bestEntryX, p0.z - bestEntryZ) > 6) {
          insertWaypointAt(insertAt++, bestEntryX, bestEntryZ);
        }
        insertWaypointAt(insertAt++, bestBridge.x, bestBridge.z);
        if (Math.hypot(p1.x - bestExitX, p1.z - bestExitZ) > 6) {
          insertWaypointAt(insertAt++, bestExitX, bestExitZ);
        }
        insertedBridge = true;
        break;
      }
      if (!insertedBridge) break;
      bridgePass++;
    }

    // Pass 2: Solid Obstacle Avoidance (Citadels, Shrines & The Congress)
    const originX = from[0];
    const originZ = from[2];
    const destX = to[0];
    const destZ = to[2];
    const testObstacleClearance = (
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      ox: number,
      oz: number,
      clearR: number
    ): { detourX: number; detourZ: number; t: number } | null => {
      // Never steer around start/end castles or targets themselves
      if (Math.hypot(ox - originX, oz - originZ) < clearR + 7.5) return null;
      if (Math.hypot(ox - destX, oz - destZ) < clearR + 7.5) return null;
      if (Math.hypot(x0 - ox, z0 - oz) < clearR + 1.2 || Math.hypot(x1 - ox, z1 - oz) < clearR + 1.2) {
        return null;
      }
      const sdx = x1 - x0;
      const sdz = z1 - z0;
      const lenSq = sdx * sdx + sdz * sdz;
      if (lenSq < 25) return null;
      const t = ((ox - x0) * sdx + (oz - z0) * sdz) / lenSq;
      if (t <= 0.04 || t >= 0.96) return null;
      const px = x0 + sdx * t;
      const pz = z0 + sdz * t;
      const dist = Math.hypot(px - ox, pz - oz);
      if (dist >= clearR) return null;

      const segLen = Math.sqrt(lenSq);
      const nx = -sdz / segLen;
      const nz = sdx / segLen;
      const pushR = clearR + 3.6;

      const cand1X = THREE.MathUtils.clamp(ox + nx * pushR, 24, 3176);
      const cand1Z = THREE.MathUtils.clamp(oz + nz * pushR, 24, 3176);
      const cand2X = THREE.MathUtils.clamp(ox - nx * pushR, 24, 3176);
      const cand2Z = THREE.MathUtils.clamp(oz - nz * pushR, 24, 3176);

      const d1Water = isPointInWater(cand1X, cand1Z) ? 500 : 0;
      const d2Water = isPointInWater(cand2X, cand2Z) ? 500 : 0;
      const d1 = d1Water + Math.hypot(cand1X - px, cand1Z - pz);
      const d2 = d2Water + Math.hypot(cand2X - px, cand2Z - pz);

      return d1 <= d2 ? { detourX: cand1X, detourZ: cand1Z, t } : { detourX: cand2X, detourZ: cand2Z, t };
    };

    for (let obsPass = 0; obsPass < 3 && wpCount + 1 < this._marchWaypoints.length; obsPass++) {
      let insertedDetour = false;
      for (let i = 0; i < wpCount - 1; i++) {
        const p0 = this._marchWaypoints[i];
        const p1 = this._marchWaypoints[i + 1];
        // Skip obstacle detour while traversing elevated Nile bridge deck
        if (isPointOnBridge(p0.x, p0.z) && isPointOnBridge(p1.x, p1.z)) continue;

        let bestDetour: { detourX: number; detourZ: number; t: number } | null = null;
        for (let c = 0; c < this.castlesList.length; c++) {
          const castle = this.castlesList[c];
          const hit = testObstacleClearance(
            p0.x,
            p0.z,
            p1.x,
            p1.z,
            castle.position[0],
            castle.position[2],
            (castle.radius || 12) * 0.92 + 2.4
          );
          if (hit && (!bestDetour || hit.t < bestDetour.t)) {
            bestDetour = hit;
          }
        }
        for (let r = 0; r < RESERVED_PLOTS.length; r++) {
          const plot = RESERVED_PLOTS[r];
          const hit = testObstacleClearance(
            p0.x,
            p0.z,
            p1.x,
            p1.z,
            plot.position[0],
            plot.position[2],
            (plot.radius || 10) + 2.6
          );
          if (hit && (!bestDetour || hit.t < bestDetour.t)) {
            bestDetour = hit;
          }
        }
        if (bestDetour) {
          insertWaypointAt(i + 1, bestDetour.detourX, bestDetour.detourZ);
          insertedDetour = true;
          break;
        }
      }
      if (!insertedDetour) break;
    }

    this._lastWaypointCount = wpCount;

    // Arc-length evaluation across polyline
    let totalLen = 0;
    for (let i = 0; i < wpCount - 1; i++) {
      totalLen += Math.hypot(
        this._marchWaypoints[i + 1].x - this._marchWaypoints[i].x,
        this._marchWaypoints[i + 1].z - this._marchWaypoints[i].z
      );
    }

    const sampleAtDist = (d: number): { x: number; z: number; segIdx: number } => {
      if (totalLen <= 0.001 || wpCount < 2) {
        return { x: endX, z: endZ, segIdx: 0 };
      }
      const clamped = Math.max(0, Math.min(totalLen, d));
      let acc = 0;
      for (let i = 0; i < wpCount - 1; i++) {
        const p0 = this._marchWaypoints[i];
        const p1 = this._marchWaypoints[i + 1];
        const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
        if (acc + segLen >= clamped || i === wpCount - 2) {
          const localT = segLen > 0.0001 ? Math.max(0, Math.min(1, (clamped - acc) / segLen)) : 0;
          return {
            x: p0.x + (p1.x - p0.x) * localT,
            z: p0.z + (p1.z - p0.z) * localT,
            segIdx: i,
          };
        }
        acc += segLen;
      }
      return { x: endX, z: endZ, segIdx: Math.max(0, wpCount - 2) };
    };

    const curDist = liveT * totalLen;
    const pt = sampleAtDist(curDist);
    let ax = pt.x;
    let az = pt.z;
    let dirX = rawDx;
    let dirZ = rawDz;

    if (inCombatOrGathering) {
      ax = endX;
      az = endZ;
      dirX = to[0] - ax;
      dirZ = to[2] - az;
    } else if (totalLen > 0.1) {
      const lookAhead = sampleAtDist(Math.min(totalLen, curDist + Math.min(3.5, totalLen * 0.08 + 0.5)));
      const lookBack = sampleAtDist(Math.max(0, curDist - Math.min(1.5, totalLen * 0.04)));
      const ldx = lookAhead.x - lookBack.x;
      const ldz = lookAhead.z - lookBack.z;
      if (Math.hypot(ldx, ldz) > 0.05) {
        dirX = ldx;
        dirZ = ldz;
      } else {
        const segA = this._marchWaypoints[pt.segIdx];
        const segB = this._marchWaypoints[Math.min(wpCount - 1, pt.segIdx + 1)];
        dirX = segB.x - segA.x;
        dirZ = segB.z - segA.z;
      }
    }

    const ay = this.getWalkableGroundHeight(ax, az);

    this._marchSample.x = ax;
    this._marchSample.y = ay;
    this._marchSample.z = az;
    this._marchSample.dirX = dirX;
    this._marchSample.dirZ = dirZ;
    this._marchSample.endX = endX;
    this._marchSample.endZ = endZ;
    this._marchSample.totalLen = totalLen;
    this._marchSample.curDist = curDist;
    this._marchSample.segIdx = pt.segIdx;
    return this._marchSample;
  }

  private updatePolylineFromLastRoute(
    line: THREE.Line,
    pointPool: THREE.Vector3[],
    curX: number,
    curY: number,
    curZ: number,
    segIdx: number,
    endX: number,
    endZ: number,
    yOffset = 0.38
  ) {
    let ptCount = 0;
    const maxPts = pointPool.length;
    pointPool[ptCount++].set(curX, curY + yOffset, curZ);

    const wpTotal = this._lastWaypointCount;
    for (let i = Math.max(1, segIdx + 1); i < wpTotal && ptCount < maxPts - 1; i++) {
      const wp = this._marchWaypoints[i];
      if (Math.hypot(wp.x - curX, wp.z - curZ) < 0.75) continue;
      pointPool[ptCount++].set(wp.x, this.getWalkableGroundHeight(wp.x, wp.z) + yOffset, wp.z);
    }

    if (ptCount === 1) {
      pointPool[ptCount++].set(endX, this.getWalkableGroundHeight(endX, endZ) + yOffset, endZ);
    }

    line.geometry.setFromPoints(pointPool.slice(0, ptCount));
    line.computeLineDistances();
  }

  private applyArmyTroopComposition(troopCounts?: Partial<Record<CombatUnitClass, number>>) {
    const inf = Math.max(0, troopCounts?.infantry ?? 0);
    const arc = Math.max(0, troopCounts?.archer ?? 0);
    const cav = Math.max(0, troopCounts?.cavalry ?? 0);
    const total = inf + arc + cav;
    const key = total > 0 ? `${inf}:${arc}:${cav}` : 'default';
    if (key === this.currentArmyTroopKey) return;
    this.currentArmyTroopKey = key;

    const slotsCount = this.armyWarriorSprites.length;
    if (slotsCount === 0) return;

    const assigned: CombatUnitClass[] = new Array(slotsCount).fill('infantry');
    if (total <= 0) {
      const defaults: CombatUnitClass[] = [
        'infantry', 'infantry',
        'cavalry', 'infantry', 'infantry', 'infantry', 'cavalry',
        'cavalry', 'infantry', 'archer', 'infantry', 'cavalry',
        'archer', 'archer', 'archer',
      ];
      for (let i = 0; i < slotsCount; i++) assigned[i] = defaults[i % defaults.length];
    } else {
      let nCav = Math.round((cav / total) * slotsCount);
      let nArc = Math.round((arc / total) * slotsCount);
      let nInf = slotsCount - nCav - nArc;
      if (cav > 0 && nCav === 0) nCav = 1;
      if (arc > 0 && nArc === 0) nArc = 1;
      nInf = slotsCount - nCav - nArc;
      if (inf > 0 && nInf <= 0) {
        nInf = 1;
        if (nCav >= nArc && nCav > 1) nCav--;
        else if (nArc > 1) nArc--;
      }
      if (nInf < 0) {
        nInf = 0;
        if (nCav > nArc) nCav = slotsCount - nArc;
        else nArc = slotsCount - nCav;
      }

      // Assign Cavalry to outer flank wing slots, Archers to rear ranks, Infantry to vanguard & core
      const cavOrder = [2, 6, 7, 11, 1, 12, 14, 3, 5, 8, 10, 0, 4, 9, 13];
      const arcOrder = [12, 13, 14, 8, 9, 10, 7, 11, 3, 5, 4, 2, 6, 1, 0];
      const used = new Uint8Array(slotsCount);
      let cRem = nCav;
      for (const idx of cavOrder) {
        if (cRem <= 0) break;
        if (idx < slotsCount && !used[idx]) {
          assigned[idx] = 'cavalry';
          used[idx] = 1;
          cRem--;
        }
      }
      let aRem = nArc;
      for (const idx of arcOrder) {
        if (aRem <= 0) break;
        if (idx < slotsCount && !used[idx]) {
          assigned[idx] = 'archer';
          used[idx] = 1;
          aRem--;
        }
      }
      for (let i = 0; i < slotsCount; i++) {
        if (!used[i]) assigned[i] = 'infantry';
      }
    }

    const cavFactory = this.ensureCavalryGateGuardFactory();
    const troopFactory = this.ensureTroopUnit3DFactory();
    for (let i = 0; i < slotsCount; i++) {
      const item = this.armyWarriorSprites[i];
      const cls = assigned[i];
      item.unitClass = cls;
      const isVanguard = item.isFrontVanguard;
      item.sprite.visible = false;
      if (cls === 'cavalry') {
        if (item.troopRig) {
          item.warriorGroup.remove(item.troopRig.group);
          troopFactory.removeInstance(item.troopRig);
          item.troopRig = null;
        }
        if (!item.cavalryRig) {
          item.cavalryRig = cavFactory.createGuard('my', isVanguard ? 1.18 : 1.06);
          item.warriorGroup.add(item.cavalryRig.group);
        }
      } else {
        if (item.cavalryRig) {
          item.warriorGroup.remove(item.cavalryRig.group);
          cavFactory.removeInstance(item.cavalryRig);
          item.cavalryRig = null;
        }
        if (!item.troopRig || item.troopRig.unitClass !== cls) {
          if (item.troopRig) {
            item.warriorGroup.remove(item.troopRig.group);
            troopFactory.removeInstance(item.troopRig);
          }
          item.troopRig = troopFactory.createUnit(cls, 'my', isVanguard ? 1.24 : 1.14);
          item.warriorGroup.add(item.troopRig.group);
        }
      }
    }
  }

  public setMarchVisual(
    visual: {
      from: [number, number, number];
      to: [number, number, number];
      progress01: number;
      label: string;
      targetId?: string;
      phaseStartedAt?: number;
      phaseDurationMs?: number;
      isReturning?: boolean;
      inCombatOrGathering?: boolean;
      resourceType?: string;
      troopCounts?: Partial<Record<CombatUnitClass, number>>;
    } | null
  ) {
    if (!this.worldMapBuilt) {
      this.pendingMarchVisual = visual;
      return;
    }
    this.externalMarchVisual = visual;
    if (!visual) {
      this.hasExternalMarchTarget = false;
      if (this.armyState === 'IDLE') {
        this.armyGroup.visible = false;
        this.tacticalLine.visible = false;
      }
      return;
    }
    this.applyArmyTroopComposition(visual.troopCounts);

    const sample = this.computeMarchSample(visual.from, visual.to, visual.progress01, {
      targetId: visual.targetId,
      phaseStartedAt: visual.phaseStartedAt,
      phaseDurationMs: visual.phaseDurationMs,
      isReturning: visual.isReturning,
      inCombatOrGathering: visual.inCombatOrGathering,
      resourceType: visual.resourceType,
    });

    this.externalMarchTargetPos.set(sample.x, sample.y, sample.z);
    if (Math.hypot(sample.dirX, sample.dirZ) > 0.05) {
      this.externalMarchTargetYaw = Math.atan2(sample.dirX, sample.dirZ);
    }

    const wasVisible = this.armyGroup.visible;
    this.armyGroup.visible = this.currentSceneMode === 'world';

    if (
      !this.hasExternalMarchTarget ||
      !wasVisible ||
      this.armyGroup.position.distanceToSquared(this.externalMarchTargetPos) > 900
    ) {
      this.armyGroup.position.copy(this.externalMarchTargetPos);
      this.armyPos.copy(this.externalMarchTargetPos);
      this.armyGroup.rotation.y = this.externalMarchTargetYaw;
    }
    this.hasExternalMarchTarget = true;

    this.tacticalLine.visible = this.currentSceneMode === 'world';
    this.updatePolylineFromLastRoute(
      this.tacticalLine,
      this._tacticalLinePointPool,
      this.armyGroup.position.x,
      this.armyGroup.position.y,
      this.armyGroup.position.z,
      sample.segIdx,
      sample.endX,
      sample.endZ,
      0.38
    );
  }

  private ensureUnitShadowMat(): THREE.MeshBasicMaterial {
    if (!this.unitShadowMat) {
      this.unitShadowMat = createContactShadowMaterial('radial', 0.58);
    }
    return this.unitShadowMat;
  }

  private syncSunLightAndShadows(camZoom: number, shadowState: ShadowProjectionState) {
    const target = this.cameraController.target;
    const sCam = this.sunLight.shadow.camera;

    // Quantized zoom-aware frustum sizing (prevents shadow edge shimmering while zooming smoothly)
    const rawHalf = THREE.MathUtils.clamp(84 / Math.max(0.22, camZoom), 40, 224);
    const desiredHalf = Math.round(rawHalf / 4) * 4;
    if (Math.abs(desiredHalf - this.currentShadowHalfExtent) >= 4) {
      this.currentShadowHalfExtent = desiredHalf;
      sCam.left = -desiredHalf;
      sCam.right = desiredHalf;
      sCam.top = desiredHalf;
      sCam.bottom = -desiredHalf;
      sCam.updateProjectionMatrix();
    }

    this._shadowDir.copy(shadowState.sunOffset).normalize();

    if (!this.isSoftwareGl && this.sunLight.castShadow) {
      this._shadowDummyCam.position.copy(target).addScaledVector(this._shadowDir, 230);
      this._shadowDummyCam.up.set(0, 1, 0);
      this._shadowDummyCam.lookAt(target);
      this._shadowDummyCam.updateMatrix();
      this._shadowSnapInv.copy(this._shadowDummyCam.matrix).invert();

      const mapW = Math.max(512, this.sunLight.shadow.mapSize.x);
      const texelSize = (this.currentShadowHalfExtent * 2) / mapW;
      this._shadowSnapVec.copy(target).applyMatrix4(this._shadowSnapInv);
      this._shadowSnapVec.x = Math.round(this._shadowSnapVec.x / texelSize) * texelSize;
      this._shadowSnapVec.y = Math.round(this._shadowSnapVec.y / texelSize) * texelSize;
      this._shadowSnapVec.applyMatrix4(this._shadowDummyCam.matrix);

      this.sunLight.target.position.copy(this._shadowSnapVec);
      this.sunLight.position.copy(this._shadowSnapVec).addScaledVector(this._shadowDir, 230);
    } else {
      this.sunLight.target.position.copy(target);
      this.sunLight.position.copy(target).addScaledVector(this._shadowDir, 230);
    }
    this.sunLight.target.updateMatrixWorld();
  }

  private createAlliedColumnGroup(): {
    group: THREE.Group;
    sprites: Array<{ sprite: THREE.Sprite; unitClass: CombatUnitClass; baseHeight: number }>;
    cavalryRigs: Array<{ rig: CavalryGateGuardInstance; phase: number }>;
    troopRigs: Array<{ rig: TroopUnit3DInstance; phase: number }>;
  } {
    const colGroup = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.82 });
    const unitShadowGeo = new THREE.PlaneGeometry(1.25, 1.25);
    const unitShadowMat = this.ensureUnitShadowMat();

    // Allied Sky-Blue Ground Facing Ring + Forward Chevron (+Z forward)
    const alliedRing = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 2.05, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    alliedRing.rotation.x = -Math.PI / 2;
    alliedRing.position.set(0, 0.09, 0.25);
    colGroup.add(alliedRing);

    const alliedChevron = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 1.0, 3),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    alliedChevron.rotation.x = Math.PI / 2;
    alliedChevron.scale.set(1, 1, 0.14);
    alliedChevron.position.set(0, 0.13, 2.75);
    colGroup.add(alliedChevron);

    // 6-troop allied Combined-Arms column (3D Thakuri Cavalry flanks + 3D Magar Infantry + 3D Limbu Archers)
    const alliedClasses: CombatUnitClass[] = [
      'cavalry',
      'infantry',
      'cavalry',
      'archer',
      'archer',
      'archer',
    ];
    const cavFactory = this.ensureCavalryGateGuardFactory();
    const troopFactory = this.ensureTroopUnit3DFactory();
    const columnSprites: Array<{ sprite: THREE.Sprite; unitClass: CombatUnitClass; baseHeight: number }> = [];
    const cavalryRigs: Array<{ rig: CavalryGateGuardInstance; phase: number }> = [];
    const troopRigs: Array<{ rig: TroopUnit3DInstance; phase: number }> = [];
    for (let i = 0; i < 6; i++) {
      const warrior = new THREE.Group();
      const c = i % 3;
      const r = Math.floor(i / 3);
      const isFrontRow = r === 0;
      const unitClass = alliedClasses[i];
      warrior.position.set((c - 1) * 1.25, 0, isFrontRow ? 1.05 : -0.45);
      warrior.userData = { idx: i, isWarriorUnit: true };

      const shadowDisc = new THREE.Mesh(unitShadowGeo, unitShadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.025;
      warrior.add(shadowDisc);

      if (unitClass === 'cavalry') {
        const cavRig = cavFactory.createGuard('alliance', 1.04);
        warrior.add(cavRig.group);
        cavalryRigs.push({ rig: cavRig, phase: i * 1.15 });
      } else {
        const tRig = troopFactory.createUnit(
          unitClass,
          'alliance',
          isFrontRow && c === 1 ? 1.24 : 1.12
        );
        warrior.add(tRig.group);
        troopRigs.push({ rig: tRig, phase: i * 0.95 });
      }

      // Front center Flag-Bearer leads the Allied column
      if (isFrontRow && c === 1) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 4.2, 6), goldMat);
        pole.position.set(-0.55, 2.1, 0.15);
        warrior.add(pole);

        const flag = new THREE.Mesh(
          new THREE.PlaneGeometry(1.4, 2.0),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.45,
            side: THREE.DoubleSide,
          })
        );
        flag.position.set(0.2, 3.1, 0.15);
        flag.userData = { isArmyBanner: true };
        warrior.add(flag);
      }

      colGroup.add(warrior);
    }

    return { group: colGroup, sprites: columnSprites, cavalryRigs, troopRigs };
  }

  public setAlliedRallyColumns(
    columns: Array<{
      id: string;
      from: [number, number, number];
      to: [number, number, number];
      progress01: number;
      targetId?: string;
      phaseStartedAt?: number;
      phaseDurationMs?: number;
      colIndex?: number;
      totalCols?: number;
      isReturning?: boolean;
      inCombatOrGathering?: boolean;
    }>
  ) {
    if (!this.worldMapBuilt) {
      this.pendingAlliedColumns = columns;
      return;
    }
    const activeIds = new Set<string>();
    const nowMs = Date.now();
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      activeIds.add(col.id);
      const colIndex = col.colIndex ?? i;
      const totalCols = col.totalCols ?? columns.length;
      let entry = this.alliedRallyColumns.get(col.id);
      if (!entry) {
        const built = this.createAlliedColumnGroup();
        const pts: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineDashedMaterial({
          color: 0x38bdf8,
          dashSize: 1.4,
          gapSize: 0.9,
          transparent: true,
          opacity: 0.85,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        this.alliedRallyGroup.add(built.group);
        this.alliedRallyGroup.add(line);
        entry = {
          group: built.group,
          line,
          pts,
          isActive: true,
          isInCombat: false,
          sprites: built.sprites,
          cavalryRigs: built.cavalryRigs,
          troopRigs: built.troopRigs,
          from: col.from,
          to: col.to,
          progress01: col.progress01,
          targetId: col.targetId,
          phaseStartedAt: col.phaseStartedAt,
          phaseDurationMs: col.phaseDurationMs,
          colIndex,
          totalCols,
          isReturning: Boolean(col.isReturning),
          inCombatOrGathering: Boolean(col.inCombatOrGathering),
        };
        this.alliedRallyColumns.set(col.id, entry);
      } else {
        entry.from = col.from;
        entry.to = col.to;
        entry.progress01 = col.progress01;
        entry.targetId = col.targetId;
        entry.phaseStartedAt = col.phaseStartedAt;
        entry.phaseDurationMs = col.phaseDurationMs;
        entry.colIndex = colIndex;
        entry.totalCols = totalCols;
        entry.isReturning = Boolean(col.isReturning);
        entry.inCombatOrGathering = Boolean(col.inCombatOrGathering);
      }

      const flankAngle = (colIndex - (totalCols - 1) * 0.5) * 0.36;
      const sample = this.computeMarchSample(col.from, col.to, col.progress01, {
        targetId: col.targetId,
        phaseStartedAt: col.phaseStartedAt,
        phaseDurationMs: col.phaseDurationMs,
        isReturning: col.isReturning,
        inCombatOrGathering: col.inCombatOrGathering,
        flankAngleRad: flankAngle,
        nowMs,
      });

      const liveT = col.inCombatOrGathering
        ? 1
        : col.phaseStartedAt && col.phaseDurationMs
          ? (nowMs - col.phaseStartedAt) / Math.max(250, col.phaseDurationMs)
          : col.progress01;
      entry.isInCombat = Boolean(!col.isReturning && (col.inCombatOrGathering || liveT >= 0.985));
      entry.group.position.set(sample.x, sample.y, sample.z);
      entry.group.visible = this.currentSceneMode === 'world';

      if (Math.hypot(sample.dirX, sample.dirZ) > 0.05) {
        entry.group.rotation.y = Math.atan2(sample.dirX, sample.dirZ);
      }

      this.updatePolylineFromLastRoute(
        entry.line,
        this._alliedLinePointPool,
        sample.x,
        sample.y,
        sample.z,
        sample.segIdx,
        sample.endX,
        sample.endZ,
        0.4
      );
      entry.line.visible = this.currentSceneMode === 'world';
    }

    // Remove inactive allied columns cleanly
    for (const [id, entry] of this.alliedRallyColumns.entries()) {
      if (!activeIds.has(id)) {
        for (let ci = 0; ci < entry.cavalryRigs.length; ci++) {
          this.cavalryGateGuardFactory?.removeInstance(entry.cavalryRigs[ci].rig);
        }
        for (let ti = 0; ti < entry.troopRigs.length; ti++) {
          this.troopUnit3DFactory?.removeInstance(entry.troopRigs[ti].rig);
        }
        for (let si = 0; si < entry.sprites.length; si++) {
          const spIdx = this.alliedWarriorSprites.indexOf(entry.sprites[si]);
          if (spIdx !== -1) this.alliedWarriorSprites.splice(spIdx, 1);
        }
        this.alliedRallyGroup.remove(entry.group);
        this.alliedRallyGroup.remove(entry.line);
        entry.line.geometry.dispose();
        (entry.line.material as THREE.Material).dispose();
        this.alliedRallyColumns.delete(id);
      }
    }
  }

  public triggerCombatVfxAtTarget(targetId: string, damageText: string, color = '#ff4d4f', isHeavy = false) {
    const ent = this.entitiesMap.get(targetId);
    if (!ent) return;
    const meshGroup =
      ent.category === 'monster'
        ? this.monsterMeshesMap.get(targetId)
        : ent.category === 'resource'
          ? this.resourceMeshesMap.get(targetId)
          : this.buildingMeshesMap.get(targetId);
    if (!meshGroup) return;

    const proj = meshGroup.position.clone();
    proj.y += ent.category === 'monster' ? 2.5 : 4.5;
    if (ent.category === 'resource') {
      this.spawnDebrisChips(meshGroup.position, ent.resourceType === 'crystal' ? 'iron' : ent.subtype);
      this.spawnImpactSparks(proj);
    } else {
      this.spawnSiegeVolley(this.armyGroup.position, meshGroup.position, isHeavy);
      let attackerX = this.armyGroup.visible ? this.armyGroup.position.x : undefined;
      let attackerZ = this.armyGroup.visible ? this.armyGroup.position.z : undefined;
      this.alliedRallyColumns.forEach((colEntry) => {
        if (colEntry.group.visible) {
          this.spawnSiegeVolley(colEntry.group.position, meshGroup.position, true);
          if (attackerX === undefined && colEntry.targetId === targetId) {
            attackerX = colEntry.group.position.x;
            attackerZ = colEntry.group.position.z;
          }
        }
      });
      if (ent.category === 'monster') {
        this.provokeMonster(targetId, attackerX, attackerZ, 4.2);
        this.flashEntityHit(meshGroup, 0.16);
      }
      this.triggerFlinchShake(meshGroup);
      this.spawnImpactSparks(proj);
      this.spawnShockwave(meshGroup.position, isHeavy ? 0xfacc15 : 0xf87171, Math.max(4.5, ent.radius * 0.9), 0.5);
    }

    proj.project(this.cameraController.camera);
    const screenX = ((proj.x + 1) * this.container.clientWidth) / 2;
    const screenY = ((-proj.y + 1) * this.container.clientHeight) / 2;
    this.onAddCombatFloater?.(damageText, color, screenX, screenY - 22);
  }

  public conquerStructureById(structureId: string, silent = false) {
    if (!this.worldMapBuilt) {
      this.pendingNeutralStructures.delete(structureId);
      this.pendingConqueredStructures.add(structureId);
      return;
    }
    const ent = this.entitiesMap.get(structureId);
    const meshGroup = this.buildingMeshesMap.get(structureId);
    if (ent && meshGroup) {
      this.conquerStructure(ent, meshGroup, silent);
    }
  }

  // ============================================================
  // 6. ENHANCED DAMAGE VFX (Sparks, Cracks, Flinch Shake, Smoke)
  // ============================================================
  private triggerFlinchShake(group: THREE.Group) {
    this.activeFlinchShakes.push({
      group,
      basePos: group.position.clone(),
      timer: 0.25,
      maxTimer: 0.25,
    });
  }

  private spawnImpactSparks(pos: THREE.Vector3) {
    this.vfxManager?.spawnBurst(pos, 'spark', 8, { speed: 5.5, gravity: -11, life: 0.45 });
    for (let i = 0; i < 10; i++) {
      const spark = new THREE.Mesh(this.sharedSparkGeo, this.sharedSparkMat);
      spark.position.set(
        pos.x + (Math.random() - 0.5) * 0.8,
        pos.y + 1.2 + Math.random() * 1.0,
        pos.z + (Math.random() - 0.5) * 0.8
      );
      this.scene.add(spark);

      this.activeSparks.push({
        mesh: spark,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 6.5,
          4.0 + Math.random() * 5.5,
          (Math.random() - 0.5) * 6.5
        ),
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
      });
    }
  }

  private spawnDebrisChips(pos: THREE.Vector3, type = 'stone') {
    const chipColor = type === 'wood' ? 0x8b5a2b : type === 'gold' ? 0xf59e0b : type === 'iron' ? 0x94a3b8 : 0x475569;
    const mat = new THREE.MeshStandardMaterial({ color: chipColor, roughness: 0.7 });
    for (let i = 0; i < 6; i++) {
      const chip = new THREE.Mesh(this.sharedChipGeo, mat);
      chip.position.set(pos.x + (Math.random() - 0.5) * 1.5, pos.y + 0.8 + Math.random() * 0.8, pos.z + (Math.random() - 0.5) * 1.5);
      this.scene.add(chip);

      this.activeMiningChips.push({
        mesh: chip,
        velocity: new THREE.Vector3((Math.random() - 0.5) * 4.0, 3.8 + Math.random() * 3.5, (Math.random() - 0.5) * 4.0),
        rotSpeed: (Math.random() - 0.5) * 12,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.3,
      });
    }
  }

  private spawnSiegeVolley(from: THREE.Vector3, to: THREE.Vector3, isHeavySiege: boolean) {
    // 1. Arrow Volley (3 glowing arrows arcing into enemy ranks/walls)
    for (let i = 0; i < 3; i++) {
      const arrow = new THREE.Mesh(this.sharedArrowGeo, this.sharedArrowMat);
      const startP = new THREE.Vector3(
        from.x + (Math.random() - 0.5) * 3.0,
        from.y + 1.8,
        from.z + (Math.random() - 0.5) * 3.0
      );
      const endP = new THREE.Vector3(
        to.x + (Math.random() - 0.5) * 4.5,
        to.y + (isHeavySiege ? 6.0 : 2.0),
        to.z + (Math.random() - 0.5) * 4.5
      );
      arrow.position.copy(startP);
      this.scene.add(arrow);
      this.activeProjectiles.push({
        mesh: arrow,
        startPos: startP,
        endPos: endP,
        arcHeight: 4.5 + Math.random() * 2.5,
        life: -i * 0.06,
        maxLife: 0.36,
        isBoulder: false,
      });
    }

    // 2. Flaming Siege Catapult Boulder on structures & heavy bosses
    if (isHeavySiege) {
      const boulder = new THREE.Mesh(this.sharedBoulderGeo, this.sharedBoulderMat);
      const startP = new THREE.Vector3(from.x, from.y + 2.2, from.z);
      const endP = new THREE.Vector3(to.x + (Math.random() - 0.5) * 3.5, to.y + 5.0, to.z + (Math.random() - 0.5) * 3.5);
      boulder.position.copy(startP);
      this.scene.add(boulder);
      this.activeProjectiles.push({
        mesh: boulder,
        startPos: startP,
        endPos: endP,
        arcHeight: 11.5,
        life: 0,
        maxLife: 0.52,
        isBoulder: true,
      });
    }
  }

  private spawnShockwave(pos: THREE.Vector3, colorHex: number, maxScale: number, duration = 0.55) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedShockwaveGeo, mat);
    ring.position.set(pos.x, pos.y + 0.55, pos.z);
    ring.scale.setScalar(0.6);
    this.scene.add(ring);
    this.activeShockwaves.push({
      mesh: ring,
      life: 0,
      maxLife: duration,
      maxScale,
    });
  }

  private spawnConquestPillar(pos: THREE.Vector3, colorHex = 0x10b981) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(this.sharedPillarGeo, mat);
    pillar.position.set(pos.x, pos.y + 36, pos.z);
    this.scene.add(pillar);
    this.activeConquestBeams.push({
      mesh: pillar,
      life: 0,
      maxLife: 3.2,
    });
  }

  private conquerStructure(entity: WorldEntity, meshGroup: THREE.Group, silent = false) {
    const tagBracket = `[${this.playerAlliance.tag}]`;
    entity.ownerFaction = 'alliance';
    entity.conqueredBy = `Lord Dangol ${tagBracket} · ${this.playerAlliance.alias}`;
    entity.health = entity.maxHealth ?? 5000;
    entity.actions = ['garrison', 'upgrade', 'inspect'];

    const refs = this.buildingConquestRefs.get(entity.id);
    if (refs) {
      if (entity.type === 'congress') {
        for (const m of refs.crystalMeshes) {
          m.material = this.conqueredCrystalMat;
        }
      }
      if (refs.ringMesh) {
        refs.ringMesh.material = this.conqueredRingMat;
      }
      // Replace floating badge with Conquered Alliance Sovereign badge
      meshGroup.remove(refs.badgeSprite);
      if (refs.badgeSprite.material.map) refs.badgeSprite.material.map.dispose();
      refs.badgeSprite.material.dispose();
      const isCongress = entity.type === 'congress';
      const newBadge = this.createFloatingBadgeSprite(
        entity.name.toUpperCase(),
        `${tagBracket} ${this.playerAlliance.alias}`,
        isCongress ? '👑 IMPERIAL SOVEREIGNTY 👑' : `⚔️ HELD · ${entity.buffLabel || 'ALLIANCE'}`,
        '#10b981',
        '#fde047',
        isCongress ? 19.5 : 15.0,
        isCongress ? 5.8 : 4.5
      );
      newBadge.position.set(0, refs.badgeY, 0);
      meshGroup.add(newBadge);
      refs.badgeSprite = newBadge;
      this.entityTagSprites.set(entity.id, newBadge);
      this.syncSelectedTagVisibility();
    }

    if (silent) return;

    const origin = meshGroup.position;
    this.spawnConquestPillar(origin, entity.type === 'congress' ? 0xfacc15 : 0x10b981);
    this.spawnShockwave(origin, 0xfacc15, entity.radius * 1.9, 0.9);
    this.spawnShockwave(origin, 0x10b981, entity.radius * 2.5, 1.2);
    this.spawnImpactSparks(origin);

    const buffLabel = entity.buffLabel || '+5% Territory Buff';
    this.onStructureConquered?.(entity, buffLabel);
  }

  public setStructureNeutral(structureId: string) {
    if (!this.worldMapBuilt) {
      this.pendingConqueredStructures.delete(structureId);
      this.pendingNeutralStructures.add(structureId);
      return;
    }
    const entity = this.entitiesMap.get(structureId);
    const meshGroup = this.buildingMeshesMap.get(structureId);
    if (!entity || !meshGroup) return;

    entity.ownerFaction = 'neutral';
    entity.conqueredBy = undefined;
    entity.health = entity.maxHealth ?? 5000;
    entity.actions = ['attack', 'rally', 'scout', 'inspect'];

    const refs = this.buildingConquestRefs.get(structureId);
    if (refs) {
      refs.crystalMeshes.forEach((m, idx) => {
        if (refs.neutralCrystalMats[idx]) {
          m.material = refs.neutralCrystalMats[idx];
        }
      });
      if (refs.ringMesh && refs.neutralRingMat) {
        refs.ringMesh.material = refs.neutralRingMat;
      }
      meshGroup.remove(refs.badgeSprite);
      if (refs.badgeSprite.material.map) refs.badgeSprite.material.map.dispose();
      refs.badgeSprite.material.dispose();

      const nb = refs.neutralBadge;
      const neutralSprite = this.createFloatingBadgeSprite(
        nb.title,
        nb.subtitle,
        nb.starsText,
        nb.borderColor,
        nb.accentColor,
        nb.scaleW,
        nb.scaleH
      );
      neutralSprite.position.set(0, refs.badgeY, 0);
      meshGroup.add(neutralSprite);
      refs.badgeSprite = neutralSprite;
      this.entityTagSprites.set(structureId, neutralSprite);
      this.syncSelectedTagVisibility();
    }

    this.spawnShockwave(meshGroup.position, 0x38bdf8, entity.radius * 1.6, 0.7);
  }

  public setAllianceIdentity(identity: PlayerAllianceIdentity) {
    this.playerAlliance = identity;
    const tagBracket = `[${identity.tag}]`;

    // Update all player & alliance castle data + floating badges
    for (const castle of this.castlesList) {
      if (castle.faction === 'enemy') continue;
      castle.allianceTag = tagBracket;
      castle.allianceAlias = identity.alias;

      const entity = this.entitiesMap.get(castle.id);
      if (entity) {
        entity.description = `${tagBracket} ${identity.alias} · ${castle.owner}'s fortified stronghold.`;
      }

      const ref = this.castleBadgeRefs.get(castle.id);
      if (ref) {
        ref.group.remove(ref.badgeSprite);
        if (ref.badgeSprite.material.map) ref.badgeSprite.material.map.dispose();
        ref.badgeSprite.material.dispose();

        const isMine = castle.isMyCastle;
        const newBadge = this.createFloatingBadgeSprite(
          isMine ? '🏰 MY CASTLE (LORD DANGOL)' : `🛡️ ${castle.owner.toUpperCase()}`,
          `${tagBracket} ${identity.alias} · Lv.${castle.level}`,
          isMine ? '👑 MY CASTLE 👑' : `⚔️ [${castle.position[0]}, ${castle.position[2]}] ALLIANCE`,
          isMine ? '#10b981' : '#38bdf8',
          isMine ? '#fde047' : '#93c5fd',
          isMine ? 17.5 : 14.5,
          isMine ? 5.2 : 4.4
        );
        newBadge.position.set(0, ref.badgeY, 0);
        ref.group.add(newBadge);
        ref.badgeSprite = newBadge;
        this.entityTagSprites.set(castle.id, newBadge);
      }
    }

    // Refresh badges on any already-conquered Shrines or Congress
    this.buildingConquestRefs.forEach((refs, id) => {
      const entity = this.entitiesMap.get(id);
      if (!entity || entity.ownerFaction !== 'alliance') return;
      entity.conqueredBy = `Lord Dangol ${tagBracket} · ${identity.alias}`;
      refs.group.remove(refs.badgeSprite);
      if (refs.badgeSprite.material.map) refs.badgeSprite.material.map.dispose();
      refs.badgeSprite.material.dispose();
      const isCongress = entity.type === 'congress';
      const newBadge = this.createFloatingBadgeSprite(
        entity.name.toUpperCase(),
        `${tagBracket} ${identity.alias}`,
        isCongress ? '👑 IMPERIAL SOVEREIGNTY 👑' : `⚔️ HELD · ${entity.buffLabel || 'ALLIANCE'}`,
        '#10b981',
        '#fde047',
        isCongress ? 19.5 : 15.0,
        isCongress ? 5.8 : 4.5
      );
      newBadge.position.set(0, refs.badgeY, 0);
      refs.group.add(newBadge);
      refs.badgeSprite = newBadge;
      this.entityTagSprites.set(id, newBadge);
    });

    this.syncSelectedTagVisibility();
    this.onCastlesUpdated?.([...this.castlesList]);
  }

  private applyCombatStrike(target: WorldEntity, damage: number) {
    const entity = this.entitiesMap.get(target.id);
    if (!entity || entity.isDefeated) return;

    const isMonster = entity.category === 'monster';
    const isEnemyCastle = entity.type === 'enemy_castle';
    const isConquerableStructure =
      entity.type === 'shrine_c' ||
      entity.type === 'shrine_b' ||
      entity.type === 'shrine_a' ||
      entity.type === 'congress';

    const meshGroup = isMonster
      ? this.monsterMeshesMap.get(entity.id)
      : this.buildingMeshesMap.get(entity.id);
    if (!meshGroup) return;

    const curHp = entity.health ?? 200;
    const newHp = Math.max(0, curHp - damage);
    entity.health = newHp;
    const isZero = newHp <= 0;

    this._tempProj.copy(meshGroup.position);
    this._tempProj.y += isMonster ? 2.5 : 8.5;

    this.spawnSiegeVolley(this.armyGroup.position, meshGroup.position, !isMonster || entity.subtype === 'boss');
    this.triggerFlinchShake(meshGroup);
    this.spawnImpactSparks(this._tempProj);
    this.spawnDebrisChips(this._tempProj, isMonster ? 'stone' : 'gold');
    this.spawnShockwave(meshGroup.position, isMonster ? 0xf87171 : 0xfacc15, isMonster ? 4.5 : entity.radius * 0.95, 0.45);

    this._tempProj.project(this.cameraController.camera);
    const screenX = ((this._tempProj.x + 1) * this.container.clientWidth) / 2;
    const screenY = ((-this._tempProj.y + 1) * this.container.clientHeight) / 2;

    if (!isZero) {
      this.onAddCombatFloater?.(`-${damage.toLocaleString()} HP`, '#ff4d4f', screenX, screenY - 20);
      this.onAddCombatFloater?.(isMonster ? '⚔️ CLASH' : '☄️ SIEGE HIT!', '#dfba6e', screenX, screenY - 45);

      if (isEnemyCastle) {
        this.setCastleBurningState(entity.id, true, newHp, entity.maxHealth ?? 45000);
      }

      if (isMonster) {
        this.provokeMonster(entity.id, this.armyGroup.position.x, this.armyGroup.position.z, 4.5);
        this.flashEntityHit(meshGroup, 0.18);
      }
      return;
    }

    // Target reached 0 HP -> Handle victory by target type!
    if (isMonster) {
      this.onAddCombatFloater?.(`-${damage} HP CRIT!`, '#ff2222', screenX, screenY - 10);
      this.onAddCombatFloater?.('💨 DISSOLVED INTO SMOKE', '#e2e8f0', screenX, screenY - 35);
      this.onAddCombatFloater?.('💀 VANQUISHED!', '#dfba6e', screenX, screenY - 60);

      entity.isDefeated = true;
      this.dissolveMonsterIntoSmoke(meshGroup, 'monster');
      this.onMonsterDefeated?.(entity);
    } else if (isEnemyCastle) {
      this.onAddCombatFloater?.('🔥 CITADEL BREACHED!', '#ff4d4f', screenX, screenY - 15);
      this.onAddCombatFloater?.('🌀 RANDOM TELEPORT!', '#38bdf8', screenX, screenY - 45);

      this.teleportEnemyCastle(entity.id);
      this.onEnemyCastleDefeated?.(entity);
    } else if (isConquerableStructure) {
      this.onAddCombatFloater?.('👑 CONQUERED!', '#10b981', screenX, screenY - 18);
      this.onAddCombatFloater?.(`✨ ${entity.buffLabel || 'ALLIANCE BUFF'}`, '#fde047', screenX, screenY - 48);
      this.conquerStructure(entity, meshGroup);
    }

    this.victoryRallyTimer = 2.2;
    this.armyState = 'RETURNING';
    this.armyRouteFrom = [
      this.armyGroup.position.x,
      this.armyGroup.position.y,
      this.armyGroup.position.z,
    ];
    this.armyRouteTo = [this.armyHomePos.x, this.armyHomePos.y, this.armyHomePos.z];
    this.armyRouteDistTraveled = 0;
    const retSample = this.computeMarchSample(this.armyRouteFrom, this.armyRouteTo, 0, {
      isReturning: true,
    });
    this.armyRouteTotalLen = Math.max(1, retSample.totalLen);
    this.totalMarchDist = this.armyRouteTotalLen;
  }

  private spawnSiegeSmokeBurst(origin: THREE.Vector3, count = 14) {
    const darkShades = [0x1e293b, 0x334155, 0x475569, 0x64748b];
    const maxAllowed = Math.min(count, Math.max(4, 180 - this.activeSmokeParticles.length));
    for (let i = 0; i < maxAllowed; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: darkShades[Math.floor(Math.random() * darkShades.length)],
        roughness: 0.96,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(this.sharedSmokeGeo, mat);
      puff.position.set(
        origin.x + (Math.random() - 0.5) * 9.5,
        origin.y + 4.0 + Math.random() * 6.5,
        origin.z + (Math.random() - 0.5) * 9.5
      );
      this.scene.add(puff);

      this.activeSmokeParticles.push({
        mesh: puff,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 3.0,
          3.4 + Math.random() * 3.6,
          (Math.random() - 0.5) * 3.0
        ),
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 3,
          (Math.random() - 0.5) * 3,
          (Math.random() - 0.5) * 3
        ),
        life: 0,
        maxLife: 2.1 + Math.random() * 0.7,
        initialScale: 0.8 + Math.random() * 0.5,
        targetScale: 4.2 + Math.random() * 1.8,
      });
    }
  }

  private dissolveMonsterIntoSmoke(group: THREE.Group, variant: 'monster' | 'resource' = 'monster') {
    group.visible = false;
    const origin = group.position;

    const smokeShades =
      variant === 'resource'
        ? [0xf5f5f4, 0xe7e5e4, 0xd6d3d1, 0xa8a29e]
        : [0xf1f5f9, 0xe2e8f0, 0xcbd5e1, 0x94a3b8];
    const puffCount = Math.min(28, Math.max(8, 185 - this.activeSmokeParticles.length));
    const spread = variant === 'resource' ? 3.2 : 2.2;
    for (let i = 0; i < puffCount; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: smokeShades[Math.floor(Math.random() * smokeShades.length)],
        roughness: 0.95,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(this.sharedSmokeGeo, mat);
      puff.position.set(
        origin.x + (Math.random() - 0.5) * spread,
        origin.y + 0.5 + Math.random() * 1.8,
        origin.z + (Math.random() - 0.5) * spread
      );
      this.scene.add(puff);

      this.activeSmokeParticles.push({
        mesh: puff,
        velocity: new THREE.Vector3((Math.random() - 0.5) * 2.4, 2.5 + Math.random() * 3.2, (Math.random() - 0.5) * 2.4),
        rotSpeed: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4),
        life: 0,
        maxLife: 2.0 + Math.random() * 0.6,
        initialScale: 0.45 + Math.random() * 0.35,
        targetScale: 2.9 + Math.random() * 1.4,
      });
    }
  }

  private spawnMarchingDustPuff(pos: THREE.Vector3) {
    const dustMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3d1,
      roughness: 0.95,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(this.sharedDustGeo, dustMat);
    puff.position.set(
      pos.x + (Math.random() - 0.5) * 1.4,
      pos.y + 0.15,
      pos.z + (Math.random() - 0.5) * 1.4
    );
    this.scene.add(puff);

    this.activeDustPuffs.push({
      mesh: puff,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 0.6,
        0.9 + Math.random() * 0.8,
        (Math.random() - 0.5) * 0.6
      ),
      life: 0,
      maxLife: 0.85 + Math.random() * 0.35,
      initialScale: 0.4,
    });
  }

  // ============================================================
  // 7. HIGH-PERFORMANCE ANIMATION & RENDER LOOP (Zero-GC + Software-GL Pacing)
  // ============================================================
  private startLoop() {
    if (this.isDisposed || this.isContextLost) return;

    const afterDraw = (cb: () => void) => {
      if (this.isDisposed || this.isContextLost) return;
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || gl.isContextLost() || !gl.fenceSync) {
        this.animFrameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.isDisposed || this.isContextLost || gl.isContextLost()) {
          if (sync) {
            try {
              gl.deleteSync(sync);
            } catch {
              // Ignore on lost context
            }
          }
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.animFrameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.animFrameId = window.setTimeout(cb, 80);
        }
      };
      this.animFrameId = window.setTimeout(poll, 5);
    };

    const loop = () => {
      if (this.isDisposed || this.isContextLost) return;
      const gl = this.renderer.getContext();
      if (!gl || gl.isContextLost()) {
        this.isContextLost = true;
        return;
      }

      if (!this.hasCompiledScene && !this.isSoftwareGl) {
        this.hasCompiledScene = true;
        this.renderer.compile(this.scene, this.cameraController.camera);
        if (gl.isContextLost()) {
          this.isContextLost = true;
          return;
        }
      }

      const nowMs = performance.now();
      if (this.powerSaveMode && !this.isSoftwareGl) {
        if (this.lastPowerSaveRenderMs > 0 && nowMs - this.lastPowerSaveRenderMs < 33) {
          this.animFrameId = requestAnimationFrame(loop);
          return;
        }
        this.lastPowerSaveRenderMs = nowMs;
      }

      if (this.lastPerfTickMs > 0) {
        const frameGap = Math.min(120, Math.max(4, nowMs - this.lastPerfTickMs));
        this.perfEmaMs = this.perfEmaMs * 0.92 + frameGap * 0.08;
        if (this.perfCooldownFrames > 0) {
          this.perfCooldownFrames--;
        } else if (!this.isSoftwareGl && !this.powerSaveMode) {
          if (this.qualityTier === 'high' && this.perfEmaMs > 26) {
            this.applyQualityTier('balanced');
            this.perfCooldownFrames = 120;
          } else if (this.qualityTier === 'balanced' && this.perfEmaMs > 36) {
            this.applyQualityTier('performance');
            this.perfCooldownFrames = 140;
          } else if (this.qualityTier === 'performance' && this.perfEmaMs < 18.2) {
            this.applyQualityTier('balanced');
            this.perfCooldownFrames = 180;
          } else if (this.qualityTier === 'balanced' && this.perfEmaMs < 17.4) {
            this.applyQualityTier('high');
            this.perfCooldownFrames = 200;
          }
        }
      }
      this.lastPerfTickMs = nowMs;

      const delta = Math.min(0.1, this.clock.getDelta());
      const elapsed = this.clock.getElapsedTime();

      this.cameraController.update(delta);

      // Dynamically scale orthographic fog density with zoom so Zoom Out 100 keeps the whole 3200x3200 continent crisp
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = 0.00012 * Math.min(1.0, Math.max(0.18, (this.cameraController.zoom - 0.015) / 0.85));
      }

      const isWorldVisible = this.currentSceneMode === 'world' && this.worldMapBuilt;

      // 0. Update Regional LOD Chunks, Waterfalls, Smooth Rivers & Mist (paused while inside Kingdom)
      if (isWorldVisible && this.terrainGenerator) {
        this.terrainGenerator.updateTerrainOverflow(
          delta,
          elapsed,
          this.cameraController.camera,
          this.cameraController.target,
          this.cameraController.getEffectiveViewDistance()
        );
      }

      // 0b. Update Drifting Clouds & Soaring Himalayan Birds
      if (isWorldVisible && this.atmosphereGroup.visible) {
        for (let i = 0; i < this.atmosphericClouds.length; i++) {
          const c = this.atmosphericClouds[i];
          c.group.position.x += c.speedX * delta;
          c.group.position.z += c.speedZ * delta;
          if (c.group.position.x > 3650) c.group.position.x = -450;
          if (c.group.position.z > 3550) c.group.position.z = -350;
          else if (c.group.position.z < -350) c.group.position.z = 3550;
          c.group.position.y = c.baseY + Math.sin(elapsed * 0.42 + c.phase) * c.bobAmp;
        }
        for (let i = 0; i < this.soaringEagles.length; i++) {
          const e = this.soaringEagles[i];
          const ang = elapsed * e.speed + e.phase;
          const nx = e.cx + Math.cos(ang) * e.radius;
          const nz = e.cz + Math.sin(ang) * e.radius;
          e.group.position.set(nx, e.baseY + Math.sin(elapsed * 1.4 + e.phase) * 1.9, nz);
          e.group.rotation.y = -ang;
          e.group.rotation.z = e.bankTilt;
          const flap = Math.sin(elapsed * e.flapSpeed + e.phase) * 0.44;
          const ch = e.group.children;
          for (let j = 0; j < ch.length; j++) {
            if (ch[j].userData?.isEagleWingLeft) ch[j].rotation.z = flap;
            else if (ch[j].userData?.isEagleWingRight) ch[j].rotation.z = -flap;
          }
        }

        // My Castle Gate Patrols, 5-Unit Train Squad, Dust Puffs, Raising Portcullis & World Shrine Fireflies
        let shouldLiftWorldGate = false;
        const anchorX = this.myCastleAnchor ? this.myCastleAnchor.x : 0;
        const anchorZ = this.myCastleAnchor ? this.myCastleAnchor.z : 0;
        const anchorS = this.myCastleAnchor ? this.myCastleAnchor.scale : 1;
        const gateWorldZ = anchorZ + 8.0 * anchorS;
        const gateHalfX = 6.2 * anchorS;
        const gateHalfZ = 10.5 * anchorS;

        let emitGateDust = false;
        this.myCastleDustTimer += delta;
        if (this.myCastleDustTimer >= 0.18) {
          this.myCastleDustTimer = 0;
          emitGateDust = true;
        }

        const worldCamElems = this.cameraController.camera.matrixWorld.elements;
        const wCamRightX = worldCamElems[0];
        const wCamRightZ = worldCamElems[2];
        const wFwdLen = Math.hypot(worldCamElems[8], worldCamElems[10]) || 1;
        const wCamForwardX = -worldCamElems[8] / wFwdLen;
        const wCamForwardZ = -worldCamElems[10] / wFwdLen;

        for (let i = 0; i < this.castleCavalryGateGuards.length; i++) {
          const cg = this.castleCavalryGateGuards[i];
          updateCavalryGateGuardRig(cg.rig, elapsed, cg.phase, delta);
        }

        for (let i = 0; i < this.castleStationaryGarrison.length; i++) {
          const sg = this.castleStationaryGarrison[i];
          updateTroopUnit3DRig(sg.troopRig, elapsed, sg.phase, delta, 'idle');
        }

        for (let i = 0; i < this.worldGatePatrolGuards.length; i++) {
          const g = this.worldGatePatrolGuards[i];
          g.progress = (g.progress + delta * g.speed) % 1;
          this.sampleCastleWaypoint(g.waypoints, g.progress, g.group);
          const guardPool = this.courtyardWorldUnitPools[g.unitClass];
          if (guardPool) {
            const rotY = g.group.rotation.y;
            const gDir = resolveCameraRelativeDirection8(
              Math.sin(rotY),
              Math.cos(rotY),
              wCamForwardX,
              wCamForwardZ,
              wCamRightX,
              wCamRightZ
            );
            const walkFps = g.unitClass === 'cavalry' ? 10.5 : 9.5;
            const mat = guardPool.getMaterial('walk', gDir, elapsed * walkFps + g.phase);
            if (mat) g.sprite.material = mat;
          }
          if (g.banner) {
            g.banner.rotation.z = Math.sin(elapsed * 6.4 + g.phase) * 0.18;
          }
          if (
            this.myCastleAnchor &&
            Math.abs(g.group.position.x - anchorX) < gateHalfX &&
            Math.abs(g.group.position.z - gateWorldZ) < gateHalfZ
          ) {
            shouldLiftWorldGate = true;
          }
          if (emitGateDust && i === 0) {
            this.spawnWorldCastleDustPuff(g.group.position.x, g.group.position.y, g.group.position.z);
          }
        }

        if (this.pendingWorldGateTrainDispatch && this.worldTrainSquad) {
          this.pendingWorldGateTrainDispatch = false;
          this.worldTrainSquad.active = true;
          this.worldTrainSquad.progress = 0;
          for (let i = 0; i < this.worldTrainSquad.soldiers.length; i++) {
            this.worldTrainSquad.soldiers[i].group.visible = true;
          }
        }

        if (this.worldTrainSquad && this.worldTrainSquad.active) {
          this.worldTrainSquad.progress += delta * 0.135;
          if (this.worldTrainSquad.progress >= 1) {
            this.worldTrainSquad.active = false;
            for (let i = 0; i < this.worldTrainSquad.soldiers.length; i++) {
              this.worldTrainSquad.soldiers[i].group.visible = false;
            }
          } else {
            if (this.worldTrainSquad.progress < 0.62) {
              shouldLiftWorldGate = true;
            }
            for (let i = 0; i < this.worldTrainSquad.soldiers.length; i++) {
              const sld = this.worldTrainSquad.soldiers[i];
              this.sampleCastleWaypoint(this.worldTrainSquad.waypoints, this.worldTrainSquad.progress, sld.group);
              sld.group.position.x += sld.offsetX;
              sld.group.position.z += sld.offsetZ;
              sld.group.position.y = this.getWalkableGroundHeight(
                sld.group.position.x,
                sld.group.position.z
              );
              if (sld.cavalryRig) {
                updateCavalryGateGuardRig(sld.cavalryRig, elapsed, sld.phase, delta, 'walk');
              } else if (sld.troopRig) {
                updateTroopUnit3DRig(sld.troopRig, elapsed, sld.phase, delta, 'walk');
              } else if (sld.sprite) {
                const sldPool = this.courtyardWorldUnitPools[sld.unitClass];
                if (sldPool) {
                  const rotY = sld.group.rotation.y;
                  const sDir = resolveCameraRelativeDirection8(
                    Math.sin(rotY),
                    Math.cos(rotY),
                    wCamForwardX,
                    wCamForwardZ,
                    wCamRightX,
                    wCamRightZ
                  );
                  const mat = sldPool.getMaterial('walk', sDir, elapsed * 10.5 + sld.phase);
                  if (mat) sld.sprite.material = mat;
                }
              }
              if (sld.banner) {
                sld.banner.rotation.z = Math.sin(elapsed * 6.8 + sld.phase) * 0.22;
              }
              if (emitGateDust && (i === 0 || i === 3 || i === 4)) {
                this.spawnWorldCastleDustPuff(sld.group.position.x, sld.group.position.y, sld.group.position.z);
              }
            }
          }
        }

        if (
          this.myCastleAnchor &&
          this.armyGroup.visible &&
          Math.abs(this.armyGroup.position.x - anchorX) < gateHalfX + 1.5 * anchorS &&
          Math.abs(this.armyGroup.position.z - gateWorldZ) < gateHalfZ + 2.0 * anchorS
        ) {
          shouldLiftWorldGate = true;
        }

        if (this.myCastlePortcullisGroup && this.myCastleAnchor) {
          this.myCastlePortcullisLift = THREE.MathUtils.damp(
            this.myCastlePortcullisLift,
            shouldLiftWorldGate ? 1 : 0,
            shouldLiftWorldGate ? 7.5 : 4.2,
            delta
          );
          this.myCastlePortcullisGroup.position.y = this.myCastlePortcullisLift * 2.8 * anchorS;
        }

        for (let i = 0; i < this.myCastleDustPool.length; i++) {
          const p = this.myCastleDustPool[i];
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
          p.mesh.scale.setScalar(p.baseScale + t * 1.45);
          p.mat.opacity = Math.max(0, (1 - t) * 0.45);
        }

        if (this.myCastleAnchor && this.myCastleSmithySmokePool.length > 0) {
          this.myCastleSmithySmokeTimer += delta;
          if (this.myCastleSmithySmokeTimer >= 0.34) {
            this.myCastleSmithySmokeTimer = 0;
            for (let i = 0; i < this.myCastleSmithySmokePool.length; i++) {
              const p = this.myCastleSmithySmokePool[i];
              if (!p.active) {
                const a = this.myCastleAnchor;
                this.myCastleSmokeSeed++;
                p.active = true;
                p.life = 0;
                p.maxLife = 2.5 + (this.myCastleSmokeSeed % 3) * 0.35;
                p.vx = 0.32 + Math.sin(elapsed * 0.9 + this.myCastleSmokeSeed) * 0.15;
                p.vy = 1.65 + (this.myCastleSmokeSeed % 3) * 0.22;
                p.vz = -0.2 + Math.cos(elapsed * 0.8 + this.myCastleSmokeSeed) * 0.14;
                p.baseScale = 0.68;
                p.mesh.position.set(
                  a.x - 5.4 * a.scale,
                  a.y + 5.7 * a.scale,
                  a.z + 2.4 * a.scale
                );
                p.mesh.scale.setScalar(p.baseScale);
                p.mat.opacity = 0.5;
                p.mesh.visible = true;
                break;
              }
            }
          }
          for (let i = 0; i < this.myCastleSmithySmokePool.length; i++) {
            const p = this.myCastleSmithySmokePool[i];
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
            p.mesh.rotation.y += delta * 0.85;
            p.mesh.scale.setScalar(p.baseScale + t * 1.55);
            p.mat.opacity = Math.max(0, Math.sin(t * Math.PI) * 0.48);
          }
        }

        if (this.worldFireflyPosAttr && this.worldFireflyMat) {
          const arr = this.worldFireflyPosAttr.array as Float32Array;
          const count = this.worldFireflyPhase.length;
          for (let i = 0; i < count; i++) {
            const ph = this.worldFireflyPhase[i];
            const i3 = i * 3;
            arr[i3] = this.worldFireflyBasePos[i3] + Math.sin(elapsed * 1.2 + ph) * 1.9;
            arr[i3 + 1] = this.worldFireflyBasePos[i3 + 1] + Math.sin(elapsed * 1.7 + ph * 1.2) * 0.85;
            arr[i3 + 2] = this.worldFireflyBasePos[i3 + 2] + Math.cos(elapsed * 1.05 + ph * 0.7) * 1.9;
          }
          this.worldFireflyPosAttr.needsUpdate = true;
          this.worldFireflyMat.opacity = 0.58 + Math.sin(elapsed * 2.5) * 0.25;
        }
      }

      const shadowState = this.environmentManager.getShadowState();
      const camYaw = this.cameraController.getYaw();
      const sinYaw = Math.sin(camYaw);
      const cosYaw = Math.cos(camYaw);
      const camMatrixElems = this.cameraController.camera.matrixWorld.elements;
      const camRightX = camMatrixElems[0];
      const camRightZ = camMatrixElems[2];

      if (isWorldVisible) {
      // 1. Territorial Monster Patrol, Detection, Chase, Counter-Attack & Return AI
      this.updateMonstersAndAI(delta, elapsed, shadowState, camRightX, camRightZ, sinYaw, cosYaw);
      // 1b. Autonomous Defensive Towers & Conquered Shrines Auto-Attack
      this.updateDefensiveStructures(delta);

      // 2. Resources animations via flat typed caches (zero nested child scans)
      for (let i = 0; i < this.animResBelowTags.length; i++) {
        const t = this.animResBelowTags[i];
        t.obj.position.set(sinYaw * t.dist, t.y, cosYaw * t.dist);
      }
      for (let i = 0; i < this.animWaterwheels.length; i++) {
        this.animWaterwheels[i].rotation.z += delta * 1.8;
      }
      for (let i = 0; i < this.animWindmills.length; i++) {
        this.animWindmills[i].rotation.z -= delta * 1.35;
      }
      for (let i = 0; i < this.animSawBlades.length; i++) {
        this.animSawBlades[i].rotation.x += delta * 9.0;
      }
      for (let i = 0; i < this.animMineWheels.length; i++) {
        this.animMineWheels[i].rotation.z += delta * 2.2;
      }
      for (let i = 0; i < this.animFoliageCanopies.length; i++) {
        const f = this.animFoliageCanopies[i];
        f.obj.rotation.z = Math.sin(elapsed * 1.5 + f.idx) * 0.05;
      }
      for (let i = 0; i < this.animGoldGlints.length; i++) {
        const g = this.animGoldGlints[i];
        g.obj.position.x = Math.cos(elapsed * 2.2 + g.phase) * 2.2;
        g.obj.position.z = Math.sin(elapsed * 2.2 + g.phase) * 2.2;
        g.obj.rotation.y += delta * 2.0;
      }

      for (let i = 0; i < this.animResourceBuildings.length; i++) {
        const rb = this.animResourceBuildings[i];
        const b = Math.sin(elapsed * rb.speed + rb.phase) * rb.breathAmp;
        rb.obj.scale.set(1 - b * 0.5, 1 + b, 1 - b * 0.5);
        rb.obj.rotation.z = Math.sin(elapsed * (rb.speed * 0.78) + rb.phase) * rb.swayAmp;
        rb.obj.rotation.x = Math.cos(elapsed * (rb.speed * 0.62) + rb.phase) * (rb.swayAmp * 0.75);
      }

      // 3. Castles animations via flat caches
      for (let i = 0; i < this.animCastleBodies.length; i++) {
        const cb = this.animCastleBodies[i];
        const b = Math.sin(elapsed * cb.speed + cb.phase) * cb.breathAmp;
        cb.obj.scale.set(1 - b * 0.5, 1 + b, 1 - b * 0.5);
        cb.obj.rotation.z = Math.sin(elapsed * (cb.speed * 0.76) + cb.phase) * cb.swayAmp;
        cb.obj.rotation.x = Math.cos(elapsed * (cb.speed * 0.62) + cb.phase) * (cb.swayAmp * 0.72);
      }
      for (let i = 0; i < this.animCastleDragonBanners.length; i++) {
        const b = this.animCastleDragonBanners[i];
        b.obj.rotation.y = Math.sin(elapsed * 3.2 + b.phase) * 0.22;
      }
      for (let i = 0; i < this.animCastleBrazierFlames.length; i++) {
        const fl = this.animCastleBrazierFlames[i];
        const flicker = 0.88 + Math.sin(elapsed * 14.0 + fl.phase) * 0.2;
        fl.obj.scale.set(1, flicker, 1);
      }

      // 3a. Burning Enemy Castle Destruction Flames & Rising Siege Smoke Plumes
      this.castleBurningMap.forEach((entry) => {
        if (!entry.isBurning) return;
        const cones = entry.flamesGroup.children;
        for (let f = 0; f < cones.length; f++) {
          const cone = cones[f];
          const ph = cone.userData?.phase || 0;
          const flickerY = (0.78 + Math.sin(elapsed * 13.5 + ph) * 0.26) * entry.intensity;
          const flickerXZ = 0.86 + Math.cos(elapsed * 11.2 + ph) * 0.16;
          cone.scale.set(flickerXZ, flickerY, flickerXZ);
          cone.rotation.y = elapsed * 2.6 + ph;
        }
        entry.smokeTimer += delta;
        if (entry.smokeTimer >= 0.22) {
          entry.smokeTimer = 0;
          if (this.activeSmokeParticles.length < 165) {
            const darkShades = [0x1e293b, 0x334155, 0x475569];
            const puffMat = new THREE.MeshStandardMaterial({
              color: darkShades[Math.floor(Math.random() * darkShades.length)],
              roughness: 0.96,
              transparent: true,
              opacity: 0.8,
              depthWrite: false,
            });
            const puff = new THREE.Mesh(this.sharedSmokeGeo, puffMat);
            const origin = entry.group.position;
            puff.position.set(
              origin.x + (Math.random() - 0.5) * 8.0,
              origin.y + 8.5 + Math.random() * 5.0,
              origin.z + (Math.random() - 0.5) * 8.0
            );
            this.scene.add(puff);
            this.activeSmokeParticles.push({
              mesh: puff,
              velocity: new THREE.Vector3((Math.random() - 0.5) * 1.6, 3.2 + Math.random() * 2.2, (Math.random() - 0.5) * 1.6),
              rotSpeed: new THREE.Vector3((Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 2.5),
              life: 0,
              maxLife: 2.2 + Math.random() * 0.6,
              initialScale: 0.9 * entry.intensity,
              targetScale: 3.6 * entry.intensity,
            });
          }
        }
      });

      // Buildings animations via flat caches
      for (let i = 0; i < this.animBuildingBanners.length; i++) {
        const b = this.animBuildingBanners[i];
        b.obj.rotation.y = Math.sin(elapsed * 4.2 + b.idx) * 0.16;
      }
      for (let i = 0; i < this.animBuildingDragonBanners.length; i++) {
        const b = this.animBuildingDragonBanners[i];
        b.obj.rotation.y = Math.sin(elapsed * 3.2 + b.phase) * 0.24;
      }
      for (let i = 0; i < this.animBuildingPrayerFlags.length; i++) {
        const f = this.animBuildingPrayerFlags[i];
        f.obj.rotation.z = Math.sin(elapsed * 3.8 + f.idx) * 0.12;
      }
      for (let i = 0; i < this.animBuildingWardRings.length; i++) {
        this.animBuildingWardRings[i].rotation.z += delta * 0.55;
      }
      for (let i = 0; i < this.animBuildingBlessingRings.length; i++) {
        this.animBuildingBlessingRings[i].rotation.z += delta * 0.45;
      }
      for (let i = 0; i < this.animBuildingBodies.length; i++) {
        const bb = this.animBuildingBodies[i];
        if (bb.breathAmp > 0) {
          const b = Math.sin(elapsed * bb.speed + bb.phase) * bb.breathAmp;
          const sXZ = bb.baseScale * (1 - b * 0.5);
          const sY = bb.baseScale * (1 + b);
          bb.obj.scale.set(sXZ, sY, sXZ);
        } else {
          bb.obj.scale.setScalar(bb.baseScale);
        }
        if (bb.swayAmp > 0) {
          bb.obj.rotation.z = Math.sin(elapsed * (bb.speed * 0.76) + bb.phase) * bb.swayAmp;
          bb.obj.rotation.x = Math.cos(elapsed * (bb.speed * 0.62) + bb.phase) * (bb.swayAmp * 0.72);
        } else {
          bb.obj.rotation.x = 0;
          bb.obj.rotation.z = 0;
        }
      }
      for (let i = 0; i < this.animCrownJewels.length; i++) {
        const cj = this.animCrownJewels[i];
        const hover = Math.sin(elapsed * 1.75) * 0.42;
        const pulse = 1 + Math.sin(elapsed * 2.2) * 0.028;
        cj.obj.position.y = cj.baseY + hover;
        cj.obj.rotation.y += delta * 0.35;
        cj.obj.scale.set(1 + (1 - pulse) * 0.4, pulse, 1 + (1 - pulse) * 0.4);
      }
      for (let i = 0; i < this.animBuildingWardOrbs.length; i++) {
        const orb = this.animBuildingWardOrbs[i];
        orb.obj.position.x = Math.cos(elapsed * orb.speed + orb.phase) * orb.radius;
        orb.obj.position.z = Math.sin(elapsed * orb.speed + orb.phase) * orb.radius;
        orb.obj.position.y = 13.0 + Math.sin(elapsed * 2.5 + orb.phase) * 0.4;
      }

      // 3b. Animated Floating Crystal Shrines (Hover Crystal, Twin Gold Orbit Rings, Colored Flames, Crackling Lightning)
      for (let sIdx = 0; sIdx < this.animatedShrines.length; sIdx++) {
        const sh = this.animatedShrines[sIdx];
        const ph = sh.phase;

        // Hovering crystal vertical bob & graceful axial rotation
        sh.crystalGroup.position.y = sh.crystalBaseY + Math.sin(elapsed * 2.1 + ph) * 0.36;
        sh.crystalGroup.rotation.y += delta * 0.55;

        // Counter-rotating diagonal golden energy rings
        sh.orbitRing1.rotation.z += delta * 1.45;
        sh.orbitRing2.rotation.z -= delta * 1.15;

        // Portal energy beam shimmer
        const beamPulse = 0.88 + Math.sin(elapsed * 5.2 + ph) * 0.14;
        sh.portalBeam.scale.set(beamPulse, 1.0, beamPulse);

        // Rising tier-colored flame tongues around central portal
        for (let f = 0; f < sh.flameTongues.length; f++) {
          const fl = sh.flameTongues[f];
          const tWave = (elapsed * fl.speed + fl.phase) % 1;
          const flicker = 0.72 + Math.sin(elapsed * 13.0 + fl.phase) * 0.28;
          const heightScale = 0.75 + Math.sin(tWave * Math.PI) * 0.95;
          const widthScale = (1.0 - tWave * 0.48) * flicker;
          fl.mesh.position.set(
            fl.baseX * (1.0 - tWave * 0.28) + Math.sin(elapsed * 7.0 + fl.phase) * 0.08,
            fl.baseY + tWave * 0.75,
            fl.baseZ * (1.0 - tWave * 0.28) + Math.cos(elapsed * 6.5 + fl.phase) * 0.08
          );
          fl.mesh.scale.set(widthScale, heightScale, widthScale);
          fl.mesh.rotation.y = elapsed * 2.2 + fl.phase;
        }

        // Waterfall splash foam rings & swaying blue lotus banners
        for (let w = 0; w < sh.waterfallFoams.length; w++) {
          const wf = sh.waterfallFoams[w];
          const s = 0.92 + Math.sin(elapsed * 7.5 + ph + w) * 0.14;
          wf.scale.set(s, s, 1);
        }
        for (let b = 0; b < sh.banners.length; b++) {
          sh.banners[b].rotation.x = 0.05 + Math.sin(elapsed * 3.4 + ph + b) * 0.09;
        }

        // Crackling adaptive-Hz 3D lightning arcs between corner spires and hovering crystal
        const boltBucket = Math.floor(elapsed * this.shrineLightningHz + ph * 3.1);
        const burstPulse = Math.sin(elapsed * 9.5 + ph * 2.1);
        sh.lightningMat.opacity = burstPulse > -0.15 ? 0.55 + Math.abs(Math.sin(elapsed * 29.0 + ph)) * 0.45 : 0.12;

        if (boltBucket !== sh.lastBoltBucket) {
          sh.lastBoltBucket = boltBucket;
          const crystalYOffset = sh.crystalGroup.position.y - sh.crystalBaseY;
          for (let l = 0; l < sh.lightningBolts.length; l++) {
            const bolt = sh.lightningBolts[l];
            const pos = bolt.positions;
            const segs = 6;
            for (let p = 0; p <= segs; p++) {
              const t = p / segs;
              const bx = bolt.startX + (bolt.endX - bolt.startX) * t;
              const by = bolt.startY + ((bolt.endY + crystalYOffset) - bolt.startY) * t;
              const bz = bolt.startZ + (bolt.endZ - bolt.startZ) * t;
              const amp = p === 0 || p === segs ? 0 : bolt.jitter * Math.sin(t * Math.PI);
              // Deterministic pseudo-random crackle seeded by bucket + vertex index (zero allocations)
              const h1 = Math.sin(boltBucket * 12.9898 + p * 78.233 + bolt.phase) * 43758.5453;
              const h2 = Math.sin(boltBucket * 39.3468 + p * 19.137 + bolt.phase) * 21345.6789;
              const h3 = Math.sin(boltBucket * 51.7131 + p * 63.412 + bolt.phase) * 19432.1234;
              const n1 = (h1 - Math.floor(h1)) * 2 - 1;
              const n2 = (h2 - Math.floor(h2)) * 2 - 1;
              const n3 = (h3 - Math.floor(h3)) * 2 - 1;
              pos[p * 3] = bx + n1 * amp;
              pos[p * 3 + 1] = by + n2 * amp * 0.85;
              pos[p * 3 + 2] = bz + n3 * amp;
            }
            (bolt.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          }
        }
      }

      // 4. Animate visible Allied Rally Columns + 4-way camera-relative Magar Infantry sprites
      const camFwdLen = Math.hypot(camMatrixElems[8], camMatrixElems[10]) || 1;
      const camForwardX = -camMatrixElems[8] / camFwdLen;
      const camForwardZ = -camMatrixElems[10] / camFwdLen;

      if (this.alliedRallyColumns.size > 0 && this.alliedRallyGroup.visible) {
        const nowMs = Date.now();
        this.alliedRallyColumns.forEach((entry) => {
          if (!entry.group.visible) return;

          // Smooth 60fps allied rally march interpolation
          if (!entry.inCombatOrGathering && entry.phaseStartedAt && entry.phaseDurationMs) {
            const flankAngle = (entry.colIndex - (entry.totalCols - 1) * 0.5) * 0.36;
            const sample = this.computeMarchSample(entry.from, entry.to, entry.progress01, {
              targetId: entry.targetId,
              phaseStartedAt: entry.phaseStartedAt,
              phaseDurationMs: entry.phaseDurationMs,
              isReturning: entry.isReturning,
              inCombatOrGathering: entry.inCombatOrGathering,
              flankAngleRad: flankAngle,
              nowMs,
            });
            entry.group.position.set(sample.x, sample.y, sample.z);
            if (Math.hypot(sample.dirX, sample.dirZ) > 0.05) {
              const targetYaw = Math.atan2(sample.dirX, sample.dirZ);
              let diff = targetYaw - entry.group.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              entry.group.rotation.y += diff * Math.min(1, delta * 11.0);
            }
            this.updatePolylineFromLastRoute(
              entry.line,
              this._alliedLinePointPool,
              sample.x,
              sample.y,
              sample.z,
              sample.segIdx,
              sample.endX,
              sample.endZ,
              0.4
            );
            const liveT = (nowMs - entry.phaseStartedAt) / Math.max(250, entry.phaseDurationMs);
            entry.isInCombat = Boolean(!entry.isReturning && liveT >= 0.985);
          }

          const colRotY = entry.group.rotation.y;
          const colDir = resolveCameraRelativeDirection8(
            Math.sin(colRotY),
            Math.cos(colRotY),
            camForwardX,
            camForwardZ,
            camRightX,
            camRightZ
          );
          const colState: UnitAnimState = entry.isInCombat ? 'attack' : 'walk';
          const colTroopMode: TroopAnimMode = entry.isInCombat ? 'attack' : 'walk';
          for (let ti = 0; ti < entry.troopRigs.length; ti++) {
            const tr = entry.troopRigs[ti];
            updateTroopUnit3DRig(tr.rig, elapsed, tr.phase, delta, colTroopMode);
          }
          for (let ci = 0; ci < entry.cavalryRigs.length; ci++) {
            const cr = entry.cavalryRigs[ci];
            updateCavalryGateGuardRig(cr.rig, elapsed, cr.phase, delta, colState);
          }

          const cosCol = Math.cos(colRotY);
          const sinCol = Math.sin(colRotY);
          const colBaseY = entry.group.position.y;
          const ch = entry.group.children;
          for (let ci = 0; ci < ch.length; ci++) {
            const child = ch[ci];
            if (child.userData?.idx !== undefined) {
              const wx = entry.group.position.x + child.position.x * cosCol + child.position.z * sinCol;
              const wz = entry.group.position.z - child.position.x * sinCol + child.position.z * cosCol;
              child.position.y = THREE.MathUtils.clamp(
                this.getWalkableGroundHeight(wx, wz) - colBaseY,
                -2.8,
                2.8
              );
              child.rotation.z = 0;
              const uCh = child.children;
              for (let ui = 0; ui < uCh.length; ui++) {
                if (uCh[ui].userData?.isArmyBanner) {
                  uCh[ui].rotation.y = Math.sin(elapsed * 6.2 + ci) * 0.24;
                }
              }
            }
          }
        });
      }

      // 4b. Army marching and interaction loop (App simulation visual OR legacy fallback)
      if (this.armyGroup) {
        this._prevArmyPos.copy(this.armyGroup.position);
      }
      if (this.externalMarchVisual && this.armyGroup) {
        // Compute live 60fps target sample every frame so army glides smoothly without 250ms lurches
        const liveSample = this.computeMarchSample(
          this.externalMarchVisual.from,
          this.externalMarchVisual.to,
          this.externalMarchVisual.progress01,
          {
            targetId: this.externalMarchVisual.targetId,
            phaseStartedAt: this.externalMarchVisual.phaseStartedAt,
            phaseDurationMs: this.externalMarchVisual.phaseDurationMs,
            isReturning: this.externalMarchVisual.isReturning,
            inCombatOrGathering: this.externalMarchVisual.inCombatOrGathering,
            resourceType: this.externalMarchVisual.resourceType,
          }
        );
        this.externalMarchTargetPos.set(liveSample.x, liveSample.y, liveSample.z);
        if (Math.hypot(liveSample.dirX, liveSample.dirZ) > 0.05) {
          this.externalMarchTargetYaw = Math.atan2(liveSample.dirX, liveSample.dirZ);
        }

        if (this.hasExternalMarchTarget) {
          if (this.armyGroup.position.distanceToSquared(this.externalMarchTargetPos) > 625) {
            this.armyGroup.position.copy(this.externalMarchTargetPos);
          } else {
            this.armyGroup.position.x = THREE.MathUtils.damp(
              this.armyGroup.position.x,
              this.externalMarchTargetPos.x,
              22.0,
              delta
            );
            this.armyGroup.position.y = THREE.MathUtils.damp(
              this.armyGroup.position.y,
              this.externalMarchTargetPos.y,
              18.0,
              delta
            );
            this.armyGroup.position.z = THREE.MathUtils.damp(
              this.armyGroup.position.z,
              this.externalMarchTargetPos.z,
              22.0,
              delta
            );
          }
          this.armyPos.copy(this.armyGroup.position);

          // Shortest-angle smooth yaw damping
          let yawDiff = this.externalMarchTargetYaw - this.armyGroup.rotation.y;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          this.armyGroup.rotation.y += yawDiff * Math.min(1, delta * 12.0);

          if (this.tacticalLine.visible) {
            this.updatePolylineFromLastRoute(
              this.tacticalLine,
              this._tacticalLinePointPool,
              this.armyGroup.position.x,
              this.armyGroup.position.y,
              this.armyGroup.position.z,
              liveSample.segIdx,
              liveSample.endX,
              liveSample.endZ,
              0.38
            );
          }
        }

        const curPos = this.armyGroup.position;
        if (!this.externalMarchVisual.inCombatOrGathering) {
          this.dustTimer += delta;
          if (this.dustTimer >= 0.16) {
            this.dustTimer = 0;
            this.spawnMarchingDustPuff(curPos);
          }
        } else {
          this.externalMiningTimer += delta;
          if (this.externalMiningTimer >= 0.45) {
            this.externalMiningTimer = 0;
            this._tempDest.set(
              this.externalMarchVisual.to[0],
              this.getGroundHeight(this.externalMarchVisual.to[0], this.externalMarchVisual.to[2]),
              this.externalMarchVisual.to[2]
            );
            this.spawnDebrisChips(this._tempDest, this.externalMarchVisual.resourceType || 'stone');
            if (this.externalMarchVisual.resourceType === 'crystal' || this.externalMarchVisual.resourceType === 'gold') {
              this.spawnImpactSparks(this._tempDest);
            }
          }
        }
      } else if (this.armyGroup && this.armyState !== 'IDLE') {
        const curPos = this.armyGroup.position;

        if (this.armyState === 'PATROL') {
          const marchSpeed = 22.0;
          this.armyRouteDistTraveled = Math.min(
            this.armyRouteTotalLen,
            this.armyRouteDistTraveled + delta * marchSpeed
          );
          const progress = THREE.MathUtils.clamp(
            this.armyRouteDistTraveled / Math.max(1, this.armyRouteTotalLen),
            0,
            1
          );
          const sample = this.computeMarchSample(this.armyRouteFrom, this.armyRouteTo, progress, {});
          curPos.set(sample.x, sample.y, sample.z);
          this.armyPos.copy(curPos);
          if (Math.hypot(sample.dirX, sample.dirZ) > 0.05) {
            const targetYaw = Math.atan2(sample.dirX, sample.dirZ);
            let diff = targetYaw - this.armyGroup.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.armyGroup.rotation.y += diff * Math.min(1, delta * 12.0);
          }

          if (progress < 0.995) {
            this.tacticalLine.visible = this.currentSceneMode === 'world';
            this.updatePolylineFromLastRoute(
              this.tacticalLine,
              this._tacticalLinePointPool,
              curPos.x,
              curPos.y,
              curPos.z,
              sample.segIdx,
              sample.endX,
              sample.endZ,
              0.38
            );
            this.dustTimer += delta;
            if (this.dustTimer >= 0.14) {
              this.dustTimer = 0;
              this.spawnMarchingDustPuff(curPos);
            }
            const remDist = Math.max(0, this.armyRouteTotalLen - this.armyRouteDistTraveled);
            this.onArmyStatusUpdate?.(
              `Vanguard marching to [${Math.round(this.armyRouteTo[0])}, ${Math.round(this.armyRouteTo[2])}]...`,
              Math.round(progress * 100),
              `${Math.ceil(remDist / marchSpeed)}s`,
              [curPos.x, curPos.y, curPos.z]
            );
          } else {
            this.tacticalLine.visible = false;
            this.onArmyStatusUpdate?.(
              `Vanguard stationed at [${Math.round(curPos.x)}, ${Math.round(curPos.z)}].`,
              100,
              'Stationed',
              [curPos.x, curPos.y, curPos.z]
            );
          }
        } else if (this.armyState === 'ATTACKING' || this.armyState === 'GATHERING') {
          if (this.activeTarget) {
            this._tempDest.set(
              this.activeTarget.position[0],
              this.activeTarget.position[1],
              this.activeTarget.position[2]
            );
            const marchSpeed = this.armyState === 'GATHERING' ? 24.0 : 20.0;
            const remainingRouteDist = Math.max(0, this.armyRouteTotalLen - this.armyRouteDistTraveled);
            const arrived = remainingRouteDist <= 0.35;

            if (!arrived) {
              this.armyRouteDistTraveled = Math.min(
                this.armyRouteTotalLen,
                this.armyRouteDistTraveled + delta * marchSpeed
              );
              const progress = THREE.MathUtils.clamp(
                this.armyRouteDistTraveled / Math.max(1, this.armyRouteTotalLen),
                0,
                1
              );
              const sample = this.computeMarchSample(this.armyRouteFrom, this.armyRouteTo, progress, {
                targetId: this.activeTarget.id,
                resourceType:
                  this.armyState === 'GATHERING'
                    ? this.activeTarget.resourceType || this.activeTarget.subtype
                    : undefined,
              });
              curPos.set(sample.x, sample.y, sample.z);
              if (Math.hypot(sample.dirX, sample.dirZ) > 0.05) {
                const targetYaw = Math.atan2(sample.dirX, sample.dirZ);
                let diff = targetYaw - this.armyGroup.rotation.y;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                this.armyGroup.rotation.y += diff * Math.min(1, delta * 12.0);
              }

              this.tacticalLine.visible = this.currentSceneMode === 'world';
              this.updatePolylineFromLastRoute(
                this.tacticalLine,
                this._tacticalLinePointPool,
                curPos.x,
                curPos.y,
                curPos.z,
                sample.segIdx,
                sample.endX,
                sample.endZ,
                0.38
              );

              this.dustTimer += delta;
              if (this.dustTimer >= 0.12) {
                this.dustTimer = 0;
                this.spawnMarchingDustPuff(curPos);
              }

              const aCh = this.armyGroup.children;
              for (let ci = 0; ci < aCh.length; ci++) {
                const child = aCh[ci];
                if (child.userData?.idx !== undefined) {
                  child.position.y = 0;
                  child.rotation.z = 0;
                  const uCh = child.children;
                  for (let ui = 0; ui < uCh.length; ui++) {
                    if (uCh[ui].userData?.isArmyBanner) {
                      uCh[ui].rotation.y = Math.sin(elapsed * 6.0) * 0.22;
                    }
                  }
                }
              }

              const pct = Math.min(48, Math.round(progress * 48));
              const remDist = Math.max(0, this.armyRouteTotalLen - this.armyRouteDistTraveled);
              this.armyPos.copy(curPos);
              this.onArmyStatusUpdate?.(`Vanguard marching to ${this.activeTarget.name}...`, pct, `${Math.ceil(remDist / marchSpeed)}s`, [curPos.x, curPos.y, curPos.z]);
            } else {
              this.armyPos.copy(curPos);
              this.tacticalLine.visible = false;
              const faceDx = this._tempDest.x - curPos.x;
              const faceDz = this._tempDest.z - curPos.z;
              if (Math.hypot(faceDx, faceDz) > 0.1) {
                this.armyGroup.rotation.y = Math.atan2(faceDx, faceDz);
              }
              if (this.armyState === 'ATTACKING') {
                this.combatTimer += delta;
                if (this.combatTimer >= 0.85) {
                  this.combatTimer = 0;
                  const maxHp = this.activeTarget.maxHealth ?? 300;
                  const curHp = this.activeTarget.health ?? 150;
                  const baseDamage =
                    this.activeTarget.category === 'monster'
                      ? Math.max(55, Math.round(maxHp * 0.28))
                      : Math.max(380, Math.round(maxHp * 0.26));
                  const strikeDamage = Math.min(curHp, baseDamage);
                  this.applyCombatStrike(this.activeTarget, strikeDamage);
                }
                if (this.activeTarget) {
                  this.onArmyStatusUpdate?.(`Vanguard besieging ${this.activeTarget.name}...`, 50, 'In Battle', [curPos.x, curPos.y, curPos.z]);
                }
              } else if (this.armyState === 'GATHERING') {
                this.gatherTimer += delta;
                this.miningChipTimer += delta;

                const isGold = this.activeTarget.subtype === 'gold';
                if (this.miningChipTimer >= 0.28) {
                  this.miningChipTimer = 0;
                  this.spawnDebrisChips(this._tempDest, isGold ? 'gold' : this.activeTarget.subtype);
                  if (isGold) {
                    this.spawnImpactSparks(this._tempDest);
                  }

                  if (Math.random() < 0.45) {
                    this._tempProj.copy(this._tempDest);
                    this._tempProj.y += 2.2;
                    this._tempProj.project(this.cameraController.camera);
                    const screenX = ((this._tempProj.x + 1) * this.container.clientWidth) / 2;
                    const screenY = ((-this._tempProj.y + 1) * this.container.clientHeight) / 2;

                    this.onAddCombatFloater?.(
                      isGold ? '⛏️ +150 GOLD' : `⛏️ +100 ${this.activeTarget.subtype.toUpperCase()}`,
                      isGold ? '#facc15' : '#86efac',
                      screenX + (Math.random() - 0.5) * 36,
                      screenY - 20
                    );
                  }
                }

                const GATHER_DURATION = 2.2;
                const gatherPct = 50 + Math.min(45, Math.round((this.gatherTimer / GATHER_DURATION) * 45));
                this.onArmyStatusUpdate?.(`Harvesting ${this.activeTarget.name}...`, gatherPct, `${Math.ceil(GATHER_DURATION - this.gatherTimer)}s`, [curPos.x, curPos.y, curPos.z]);

                if (this.gatherTimer >= GATHER_DURATION) {
                  this.gatherTimer = 0;
                  const yieldAmt = this.activeTarget.yieldAmount || 500;
                  const resType = this.activeTarget.resourceType || 'wood';

                  this.spawnImpactSparks(this._tempDest);
                  this.spawnDebrisChips(this._tempDest, isGold ? 'gold' : 'stone');

                  this._tempProj.copy(this._tempDest);
                  this._tempProj.y += 2.8;
                  this._tempProj.project(this.cameraController.camera);
                  const screenX = ((this._tempProj.x + 1) * this.container.clientWidth) / 2;
                  const screenY = ((-this._tempProj.y + 1) * this.container.clientHeight) / 2;

                  this.onAddCombatFloater?.(`📦 +${yieldAmt.toLocaleString()} ${resType.toUpperCase()}!`, '#fef08a', screenX, screenY - 30);

                  this.onHarvestReward?.(resType, yieldAmt);
                  this.armyState = 'RETURNING';
                  this.armyRouteFrom = [curPos.x, curPos.y, curPos.z];
                  this.armyRouteTo = [this.armyHomePos.x, this.armyHomePos.y, this.armyHomePos.z];
                  this.armyRouteDistTraveled = 0;
                  const retSample = this.computeMarchSample(this.armyRouteFrom, this.armyRouteTo, 0, {
                    isReturning: true,
                  });
                  this.armyRouteTotalLen = Math.max(1, retSample.totalLen);
                  this.totalMarchDist = this.armyRouteTotalLen;
                  this.onArmyStatusUpdate?.(`Harvested +${yieldAmt} ${resType.toUpperCase()}! Returning to Vanguard Castle...`, 95, 'Returning', [curPos.x, curPos.y, curPos.z]);
                }
              }
            }
          }
        } else if (this.armyState === 'RETURNING') {
          const retSpeed = 24.0;
          const remHome = Math.max(0, this.armyRouteTotalLen - this.armyRouteDistTraveled);

          if (remHome > 0.4) {
            this.armyRouteDistTraveled = Math.min(
              this.armyRouteTotalLen,
              this.armyRouteDistTraveled + delta * retSpeed
            );
            const progress = THREE.MathUtils.clamp(
              this.armyRouteDistTraveled / Math.max(1, this.armyRouteTotalLen),
              0,
              1
            );
            const sample = this.computeMarchSample(this.armyRouteFrom, this.armyRouteTo, progress, {
              isReturning: true,
            });
            curPos.set(sample.x, sample.y, sample.z);
            if (Math.hypot(sample.dirX, sample.dirZ) > 0.05) {
              const targetYaw = Math.atan2(sample.dirX, sample.dirZ);
              let diff = targetYaw - this.armyGroup.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              this.armyGroup.rotation.y += diff * Math.min(1, delta * 12.0);
            }
            this.armyPos.copy(curPos);

            this.tacticalLine.visible = this.currentSceneMode === 'world';
            this.updatePolylineFromLastRoute(
              this.tacticalLine,
              this._tacticalLinePointPool,
              curPos.x,
              curPos.y,
              curPos.z,
              sample.segIdx,
              sample.endX,
              sample.endZ,
              0.38
            );

            this.dustTimer += delta;
            if (this.dustTimer >= 0.12) {
              this.dustTimer = 0;
              this.spawnMarchingDustPuff(curPos);
            }

            const aCh = this.armyGroup.children;
            for (let ci = 0; ci < aCh.length; ci++) {
              const child = aCh[ci];
              if (child.userData?.idx !== undefined) {
                child.position.y = 0;
                child.rotation.z = 0;
                const uCh = child.children;
                for (let ui = 0; ui < uCh.length; ui++) {
                  if (uCh[ui].userData?.isArmyBanner) {
                    uCh[ui].rotation.y = Math.sin(elapsed * 6.0) * 0.22;
                  }
                }
              }
            }

            const retPct = 50 + Math.min(48, Math.round(progress * 48));
            const remDist = Math.max(0, this.armyRouteTotalLen - this.armyRouteDistTraveled);
            this.onArmyStatusUpdate?.('Vanguard returning to Fortress...', retPct, `${Math.ceil(remDist / retSpeed)}s`, [curPos.x, curPos.y, curPos.z]);
          } else {
            curPos.copy(this.armyHomePos);
            this.armyPos.copy(this.armyHomePos);
            this.armyGroup.visible = false;
            this.tacticalLine.visible = false;
            this.armyState = 'IDLE';
            this.activeTarget = null;
            this.onArmyStatusUpdate?.('Vanguard safely garrisoned inside Vanguard Fortress.', 100, 'Garrisoned', [this.armyHomePos.x, this.armyHomePos.y, this.armyHomePos.z]);
          }
        }
      }

      if (this.victoryRallyTimer > 0) {
        this.victoryRallyTimer = Math.max(0, this.victoryRallyTimer - delta);
      }

      // 4c. Sync Player Army 4-Direction Animated Magar Infantry Sprites + Grounding + Speed-Locked Cadence
      if (this.armyGroup && this.armyGroup.visible) {
        const moveDist = Math.hypot(
          this.armyGroup.position.x - this._prevArmyPos.x,
          this.armyGroup.position.z - this._prevArmyPos.z
        );
        const instSpeed = moveDist / Math.max(0.004, delta);
        this.armyMoveSpeed = THREE.MathUtils.damp(this.armyMoveSpeed, instSpeed, 12.0, delta);

        const armyRotY = this.armyGroup.rotation.y;
        const cosArmy = Math.cos(armyRotY);
        const sinArmy = Math.sin(armyRotY);
        const armyBaseY = this.armyGroup.position.y;

        // Per-soldier terrain-conforming Y height & gently waving flag banner
        const aCh = this.armyGroup.children;
        for (let ci = 0; ci < aCh.length; ci++) {
          const child = aCh[ci];
          if (child.userData?.idx !== undefined || child === this.armyHeroGroup) {
            const wx = this.armyGroup.position.x + child.position.x * cosArmy + child.position.z * sinArmy;
            const wz = this.armyGroup.position.z - child.position.x * sinArmy + child.position.z * cosArmy;
            child.position.y = THREE.MathUtils.clamp(
              this.getWalkableGroundHeight(wx, wz) - armyBaseY,
              -2.8,
              2.8
            );
            child.rotation.z = 0;
            const uCh = child.children;
            for (let ui = 0; ui < uCh.length; ui++) {
              if (uCh[ui].userData?.isArmyBanner) {
                uCh[ui].rotation.y = Math.sin(elapsed * 6.0) * 0.22;
              }
            }
          }
        }

        const armyDotRight = sinArmy * camRightX + cosArmy * camRightZ;
        let nextArmyEast = this.armyFacingEast;
        if (armyDotRight > 0.06) nextArmyEast = true;
        else if (armyDotRight < -0.06) nextArmyEast = false;
        if (nextArmyEast !== this.armyFacingEast) {
          this.armyFacingEast = nextArmyEast;
          if (this.armyHeroSprite && this.armyHeroSpriteMatEast && this.armyHeroSpriteMatWest) {
            this.armyHeroSprite.material = nextArmyEast ? this.armyHeroSpriteMatEast : this.armyHeroSpriteMatWest;
          }
        }

        const armyDir = resolveCameraRelativeDirection8(
          sinArmy,
          cosArmy,
          camForwardX,
          camForwardZ,
          camRightX,
          camRightZ
        );

        let armyAnimState: UnitAnimState = 'walk';
        if (this.externalMarchVisual) {
          if (this.externalMarchVisual.inCombatOrGathering) {
            armyAnimState = this.externalMarchVisual.resourceType ? 'mine' : 'attack';
          } else if (this.victoryRallyTimer > 0) {
            armyAnimState = 'rally';
          } else {
            armyAnimState = 'walk';
          }
        } else if (this.victoryRallyTimer > 0) {
          armyAnimState = 'rally';
        } else if (this.armyState === 'IDLE') {
          armyAnimState = 'idle';
        } else if ((this.armyState === 'ATTACKING' || this.armyState === 'GATHERING') && this.activeTarget) {
          const engDist =
            this.armyState === 'ATTACKING'
              ? Math.max(3.5, (this.activeTarget.radius || 4) + 3.8)
              : 2.6;
          const distNow = Math.hypot(
            this.armyGroup.position.x - this.activeTarget.position[0],
            this.armyGroup.position.z - this.activeTarget.position[2]
          );
          armyAnimState =
            distNow <= engDist + 0.35
              ? this.armyState === 'GATHERING'
                ? 'mine'
                : 'attack'
              : 'walk';
        } else {
          armyAnimState = 'walk';
        }

        const walkFps = THREE.MathUtils.clamp(this.armyMoveSpeed * 0.44, 7.6, 12.6);
        const frameRate =
          armyAnimState === 'attack'
            ? 11.8
            : armyAnimState === 'mine'
              ? 8.8
              : armyAnimState === 'walk'
                ? walkFps
                : armyAnimState === 'rally'
                  ? 8.5
                  : 1.4;
        const frameBase = elapsed * frameRate;
        const armyTroopMode: TroopAnimMode =
          armyAnimState === 'attack'
            ? 'attack'
            : armyAnimState === 'mine'
              ? 'mine'
              : armyAnimState === 'rally'
                ? 'rally'
                : armyAnimState === 'walk'
                  ? 'walk'
                  : 'idle';
        for (let wi = 0; wi < this.armyWarriorSprites.length; wi++) {
          const item = this.armyWarriorSprites[wi];
          if (item.cavalryRig) {
            updateCavalryGateGuardRig(item.cavalryRig, elapsed, item.idx * 0.85, delta, armyAnimState);
          } else if (item.troopRig) {
            updateTroopUnit3DRig(item.troopRig, elapsed, item.idx * 0.85, delta, armyTroopMode);
          }
        }
      }
      } // end if (isWorldVisible)

      // Process Marching Dust Trail Puffs
      for (let i = this.activeDustPuffs.length - 1; i >= 0; i--) {
        const d = this.activeDustPuffs[i];
        d.life += delta;
        d.mesh.position.addScaledVector(d.velocity, delta);
        const ratio = d.life / d.maxLife;
        const scale = d.initialScale + ratio * 1.1;
        d.mesh.scale.set(scale, scale * 0.65, scale);
        (d.mesh.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 0.45 * (1 - ratio));

        if (d.life >= d.maxLife) {
          this.scene.remove(d.mesh);
          (d.mesh.material as THREE.Material).dispose();
          this.activeDustPuffs.splice(i, 1);
        }
      }

      // Process Flinch Shakes
      for (let i = this.activeFlinchShakes.length - 1; i >= 0; i--) {
        const s = this.activeFlinchShakes[i];
        s.timer -= delta;
        if (s.timer > 0) {
          const intensity = (s.timer / s.maxTimer) * 0.45;
          s.group.position.x = s.basePos.x + (Math.random() - 0.5) * intensity;
          s.group.position.z = s.basePos.z + (Math.random() - 0.5) * intensity;
        } else {
          s.group.position.copy(s.basePos);
          this.activeFlinchShakes.splice(i, 1);
        }
      }

      // Process Impact Sparks
      for (let i = this.activeSparks.length - 1; i >= 0; i--) {
        const sp = this.activeSparks[i];
        sp.life += delta;
        sp.velocity.y -= delta * 18.0;
        sp.mesh.position.addScaledVector(sp.velocity, delta);
        const ratio = sp.life / sp.maxLife;
        sp.mesh.scale.setScalar(Math.max(0.01, 1 - ratio));

        if (sp.life >= sp.maxLife) {
          this.scene.remove(sp.mesh);
          this.activeSparks.splice(i, 1);
        }
      }

      // Process Debris Chips
      for (let i = this.activeMiningChips.length - 1; i >= 0; i--) {
        const c = this.activeMiningChips[i];
        c.life += delta;
        c.velocity.y -= delta * 12.0;
        c.mesh.position.addScaledVector(c.velocity, delta);
        c.mesh.rotation.x += c.rotSpeed * delta;

        if (c.life >= c.maxLife || c.mesh.position.y <= 0.1) {
          this.scene.remove(c.mesh);
          this.activeMiningChips.splice(i, 1);
        }
      }

      // Process Smoke Particles
      for (let i = this.activeSmokeParticles.length - 1; i >= 0; i--) {
        const p = this.activeSmokeParticles[i];
        p.life += delta;
        const ratio = p.life / p.maxLife;

        p.velocity.y += delta * 0.6;
        p.mesh.position.addScaledVector(p.velocity, delta);
        p.mesh.rotation.x += p.rotSpeed.x * delta;
        p.mesh.rotation.y += p.rotSpeed.y * delta;

        const curScale = THREE.MathUtils.lerp(p.initialScale, p.targetScale, Math.min(1, ratio * 1.3));
        p.mesh.scale.setScalar(curScale);

        const m = p.mesh.material as THREE.MeshStandardMaterial;
        m.opacity = Math.max(0, (1 - ratio) * 0.88);

        if (ratio >= 1.0) {
          this.scene.remove(p.mesh);
          m.dispose();
          this.activeSmokeParticles.splice(i, 1);
        }
      }

      // Process Hit Flashes (restore exact per-mesh original material color/emissive)
      for (let i = this.activeHitFlashes.length - 1; i >= 0; i--) {
        const h = this.activeHitFlashes[i];
        h.timer -= delta;
        if (h.timer <= 0) {
          const mat = h.mesh.material as any;
          const ud = h.mesh.userData;
          if (mat) {
            if (typeof ud?._origColorHex === 'number' && mat.color?.setHex) {
              mat.color.setHex(ud._origColorHex);
            }
            if (typeof ud?._origEmissiveHex === 'number' && mat.emissive?.setHex) {
              mat.emissive.setHex(ud._origEmissiveHex);
            }
            if (typeof ud?._origEmissiveInt === 'number' && typeof mat.emissiveIntensity === 'number') {
              mat.emissiveIntensity = ud._origEmissiveInt;
            }
          }
          this.activeHitFlashes.splice(i, 1);
        }
      }

      // Process Siege Projectiles (Arrows & Parabolic Flaming Boulders)
      for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
        const pr = this.activeProjectiles[i];
        pr.life += delta;
        if (pr.life < 0) continue;
        const t = Math.min(1, pr.life / pr.maxLife);
        this._tempVecA.lerpVectors(pr.startPos, pr.endPos, t);
        this._tempVecA.y += 4 * pr.arcHeight * t * (1 - t);
        pr.mesh.position.copy(this._tempVecA);

        if (pr.isBoulder) {
          pr.mesh.rotation.x += delta * 9.0;
          pr.mesh.rotation.y += delta * 7.0;
        } else {
          const nextT = Math.min(1, t + 0.05);
          this._tempVecB.lerpVectors(pr.startPos, pr.endPos, nextT);
          this._tempVecB.y += 4 * pr.arcHeight * nextT * (1 - nextT);
          pr.mesh.lookAt(this._tempVecB);
        }

        if (t >= 1) {
          if (pr.isBoulder) {
            this.spawnImpactSparks(pr.endPos);
          }
          this.scene.remove(pr.mesh);
          this.activeProjectiles.splice(i, 1);
        }
      }

      // Process Expanding Shockwave Rings
      for (let i = this.activeShockwaves.length - 1; i >= 0; i--) {
        const sw = this.activeShockwaves[i];
        sw.life += delta;
        const ratio = Math.min(1, sw.life / sw.maxLife);
        const s = 0.6 + ratio * sw.maxScale;
        sw.mesh.scale.setScalar(s);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - ratio));
        if (ratio >= 1) {
          this.scene.remove(sw.mesh);
          (sw.mesh.material as THREE.Material).dispose();
          this.activeShockwaves.splice(i, 1);
        }
      }

      // Process Skyward Conquest Light Pillars
      for (let i = this.activeConquestBeams.length - 1; i >= 0; i--) {
        const cb = this.activeConquestBeams[i];
        cb.life += delta;
        const ratio = Math.min(1, cb.life / cb.maxLife);
        const pulse = 1.0 + Math.sin(ratio * Math.PI * 5) * 0.18;
        const widthScale = (1.0 - ratio * 0.45) * pulse;
        cb.mesh.scale.set(widthScale, 0.4 + Math.min(1, ratio * 3.5) * 0.9, widthScale);
        (cb.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(ratio * Math.PI) * 0.72;
        if (ratio >= 1) {
          this.scene.remove(cb.mesh);
          (cb.mesh.material as THREE.Material).dispose();
          this.activeConquestBeams.splice(i, 1);
        }
      }

      // 5. Update Time-of-Day Environment Lighting, Real-Time Sun Shadow Camera & Ground Contact Shadows
      const camZoom = this.cameraController.zoom;
      const worldLod: ZoomLodLevel = camZoom >= 0.42 ? 'Close' : camZoom >= 0.14 ? 'Medium' : 'Far';
      this.environmentManager.update(delta, elapsed);
      const activeShadowState = this.environmentManager.getShadowState();
      this.syncSunLightAndShadows(camZoom, activeShadowState);

      this.worldRadialShadowMat.opacity = activeShadowState.contactOpacity;
      this.worldOctagonalShadowMat.opacity = Math.min(0.84, activeShadowState.contactOpacity * 1.06);
      if (this.monsterContactShadowMat) {
        this.monsterContactShadowMat.opacity = activeShadowState.contactOpacity;
      }
      if (this.monsterDirectionalShadowMat) {
        this.monsterDirectionalShadowMat.opacity = activeShadowState.contactOpacity * 0.56;
      }
      if (this.unitShadowMat) {
        this.unitShadowMat.opacity = activeShadowState.contactOpacity * 0.85;
      }

      if (this.currentSceneMode === 'kingdom' && this.insideKingdom3D) {
        const insideCamElems = this.cameraController.camera.matrixWorld.elements;
        const icFwdLen = Math.hypot(insideCamElems[8], insideCamElems[10]) || 1;
        this.insideKingdom3D.update(delta, elapsed, activeShadowState, {
          camForwardX: -insideCamElems[8] / icFwdLen,
          camForwardZ: -insideCamElems[10] / icFwdLen,
          camRightX: insideCamElems[0],
          camRightZ: insideCamElems[2],
        });
      } else {
        syncContactShadowEntries(this.worldBuildingShadowEntries, activeShadowState);
        syncContactShadowEntries(this.castleShadowEntries, activeShadowState);
      }

      // 6. Section 13 Live VFX, Shader Barriers & 3D Vanguard AnimationMixer
      this.vfxManager.setZoomLod(worldLod);
      this.vfxManager.update(delta);
      if (isWorldVisible) {
        this.shaderBarrierMap.forEach((b) => updateProtectionBarrier(b, delta, elapsed));
      }

      if (isWorldVisible && this.vanguard3DRig && this.armyGroup.visible) {
        this.vanguard3DRig.controller.setZoomLod(worldLod);
        const desiredState: 'IDLE' | 'MARCH' | 'ATTACK' | 'MINE' = this.externalMarchVisual?.inCombatOrGathering
          ? this.externalMarchVisual.resourceType
            ? 'MINE'
            : 'ATTACK'
          : this.armyState === 'ATTACKING' || this.armyState === 'RETURNING' || this.externalMarchVisual
            ? 'MARCH'
            : this.armyState === 'GATHERING'
              ? 'MINE'
              : 'IDLE';
        if (desiredState !== this.lastVanguardState) {
          this.lastVanguardState = desiredState;
          this.vanguard3DRig.controller.playState(desiredState, { force: true, fadeDuration: 0.2 });
        }
        this.vanguard3DRig.controller.update(delta);
      }

      if (!this.powerSaveMode && this.sunLight.castShadow && this.qualityTier !== 'high' && !this.isSoftwareGl) {
        this.shadowFrameSkip++;
        const interval = this.qualityTier === 'balanced' ? 2 : 4;
        if (this.forceShadowUpdate || this.shadowFrameSkip >= interval) {
          this.shadowFrameSkip = 0;
          this.forceShadowUpdate = false;
          this.renderer.shadowMap.needsUpdate = true;
        }
      }

      this.renderer.render(this.scene, this.cameraController.camera);
      if (!this.hasNotifiedReady) {
        this.hasNotifiedReady = true;
        this.onSceneReady?.();
      }

      if (this.isDisposed || this.isContextLost) return;
      if (this.isSoftwareGl) {
        afterDraw(loop);
      } else {
        this.animFrameId = requestAnimationFrame(loop);
      }
    };

    // Schedule first frame asynchronously so React StrictMode unmount can cancel throwaway mounts cleanly
    if (this.isSoftwareGl) {
      this.animFrameId = window.setTimeout(loop, 0);
    } else {
      this.animFrameId = requestAnimationFrame(loop);
    }
  }

  private isDryWalkablePoint(x: number, z: number): boolean {
    if (x < 30 || x > 3170 || z < 30 || z > 3170) return false;
    if (this.terrainGenerator && this.terrainGenerator.getNileBridgeHeightAt(x, z) !== null) {
      return true;
    }
    const channels = getNileChannelsAtZ(z);
    for (let i = 0; i < channels.length; i++) {
      if (Math.abs(x - channels[i].centerX) < channels[i].halfWidth + 2.4) {
        return false;
      }
    }
    return true;
  }

  private flashEntityHit(group: THREE.Group, duration = 0.16, emissiveFlashHex = 0xff6b6b) {
    group.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh || !m.visible || !m.material || Array.isArray(m.material)) return;
      const ud = m.userData;
      if (
        ud?.isContactShadow ||
        ud?.isDirectionalMonsterShadow ||
        ud?.isMonsterAuraRing ||
        ud?.isBossAuraRing
      ) {
        return;
      }

      if (!ud._isolatedFlashMat) {
        const cloned = m.material.clone();
        m.material = cloned;
        ud._isolatedFlashMat = true;
        const cMat = cloned as any;
        if (cMat.color?.getHex) ud._origColorHex = cMat.color.getHex();
        if (cMat.emissive?.getHex) ud._origEmissiveHex = cMat.emissive.getHex();
        if (typeof cMat.emissiveIntensity === 'number') {
          ud._origEmissiveInt = cMat.emissiveIntensity;
        }
      }

      const mat = m.material as any;
      if (mat.emissive?.setHex) {
        mat.emissive.setHex(emissiveFlashHex);
        if (typeof mat.emissiveIntensity === 'number') {
          mat.emissiveIntensity = Math.max(0.75, (ud._origEmissiveInt ?? 0) + 0.65);
        }
      }
      if (mat.color?.setHex) {
        mat.color.setHex(0xffffff);
      }

      for (let i = 0; i < this.activeHitFlashes.length; i++) {
        if (this.activeHitFlashes[i].mesh === m) {
          this.activeHitFlashes[i].timer = duration;
          this.activeHitFlashes[i].maxTimer = duration;
          return;
        }
      }
      this.activeHitFlashes.push({ mesh: m, timer: duration, maxTimer: duration });
    });
  }

  private provokeMonster(
    monsterId: string,
    attackerX?: number,
    attackerZ?: number,
    durationSec = 4.2
  ) {
    const ai = this.monsterAiMap.get(monsterId);
    if (!ai) return;
    ai.provokedTimer = Math.max(ai.provokedTimer, durationSec);
    if (typeof attackerX === 'number' && typeof attackerZ === 'number') {
      ai.attackerX = attackerX;
      ai.attackerZ = attackerZ;
    }
  }

  private turnYawSmooth(current: number, target: number, maxStep: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) <= maxStep) return target;
    return current + Math.sign(diff) * maxStep;
  }

  private updateMonstersAndAI(
    delta: number,
    elapsed: number,
    shadowState: ShadowProjectionState,
    _camRightX: number,
    _camRightZ: number,
    sinYaw: number,
    cosYaw: number
  ) {
    const armyVisible = Boolean(this.armyGroup && this.armyGroup.visible);
    const armyX = armyVisible ? this.armyGroup.position.x : 0;
    const armyZ = armyVisible ? this.armyGroup.position.z : 0;

    this.monsterMeshesMap.forEach((mGroup, id) => {
      const ent = this.entitiesMap.get(id);
      if (!ent || ent.isDefeated) return;

      let ai = this.monsterAiMap.get(id);
      if (!ai) {
        const regHome = this.monsterHomeRegistry.get(id);
        const homeX = regHome ? regHome.homeX : ent.position[0];
        const homeZ = regHome ? regHome.homeZ : ent.position[2];
        const phase = Math.abs((homeX * 0.037 + homeZ * 0.053) % (Math.PI * 2));
        const fallbackYaw = typeof mGroup.userData?.idleYaw === 'number'
          ? mGroup.userData.idleYaw
          : ((phase - Math.PI) as number);
        ai = {
          homeX,
          homeZ,
          idleYaw: fallbackYaw,
          phase,
          patrolRadius: ent.subtype === 'boss' ? 8.5 : 6.2,
          leashRadius: 28,
          aggroRadius: 20,
          attackRange: Math.max(4.8, (ent.radius || 3.4) + 2.4),
          moveSpeed:
            ent.subtype === 'wolf'
              ? 8.2
              : ent.subtype === 'boss'
                ? 7.0
                : ent.subtype === 'rabbit'
                  ? 6.4
                  : 5.4,
          attackCooldown: 0,
          provokedTimer: 0,
          attackerX: null,
          attackerZ: null,
          state: 'idle',
          patrolAngle: phase,
          lungeTimer: 0,
        };
        this.monsterAiMap.set(id, ai);
      }

      if (ai.attackCooldown > 0) ai.attackCooldown = Math.max(0, ai.attackCooldown - delta);
      if (ai.lungeTimer > 0) ai.lungeTimer = Math.max(0, ai.lungeTimer - delta);
      if (ai.provokedTimer > 0) ai.provokedTimer = Math.max(0, ai.provokedTimer - delta);

      const curX = mGroup.position.x;
      const curZ = mGroup.position.z;
      const distHome = Math.hypot(curX - ai.homeX, curZ - ai.homeZ);

      // Monsters remain strictly idle until directly attacked or engaged in combat here
      const playerAttackingHere =
        armyVisible &&
        ((this.activeTarget?.id === id && this.armyState === 'ATTACKING') ||
          (this.externalMarchVisual?.targetId === id && Boolean(this.externalMarchVisual?.inCombatOrGathering)));

      if (playerAttackingHere) {
        ai.attackerX = armyX;
        ai.attackerZ = armyZ;
        ai.provokedTimer = Math.max(ai.provokedTimer, 1.8);
      } else {
        this.alliedRallyColumns.forEach((colEntry) => {
          if (
            colEntry.group.visible &&
            colEntry.targetId === id &&
            colEntry.inCombatOrGathering
          ) {
            ai!.attackerX = colEntry.group.position.x;
            ai!.attackerZ = colEntry.group.position.z;
            ai!.provokedTimer = Math.max(ai!.provokedTimer, 1.8);
          }
        });
      }

      if (ai.provokedTimer > 0 && ai.attackerX !== null && ai.attackerZ !== null) {
        const distToAttacker = Math.hypot(ai.attackerX - curX, ai.attackerZ - curZ);
        const attackerFromHome = Math.hypot(ai.attackerX - ai.homeX, ai.attackerZ - ai.homeZ);
        if (attackerFromHome <= ai.leashRadius + 10) {
          ai.state = distToAttacker <= ai.attackRange + 1.5 ? 'attack' : 'chase';
        } else {
          ai.provokedTimer = 0;
          ai.attackerX = null;
          ai.attackerZ = null;
          ai.state = distHome > 0.45 ? 'return' : 'idle';
        }
      } else {
        ai.attackerX = null;
        ai.attackerZ = null;
        ai.state = distHome > 0.45 ? 'return' : 'idle';
      }

      const mUd = mGroup.userData;
      let monsterYaw = typeof mUd?.facingYaw === 'number' ? mUd.facingYaw : ai.idleYaw;

      if (ai.state === 'idle') {
        monsterYaw = this.turnYawSmooth(monsterYaw, ai.idleYaw, delta * 5.0);
      } else if (ai.state === 'chase' && ai.attackerX !== null && ai.attackerZ !== null) {
        const dx = ai.attackerX - curX;
        const dz = ai.attackerZ - curZ;
        const d = Math.hypot(dx, dz) || 1;
        const step = Math.min(Math.max(0, d - (ai.attackRange - 0.5)), ai.moveSpeed * delta);
        if (step > 0.02) {
          const nx = curX + (dx / d) * step;
          const nz = curZ + (dz / d) * step;
          if (Math.hypot(nx - ai.homeX, nz - ai.homeZ) <= ai.leashRadius && this.isDryWalkablePoint(nx, nz)) {
            const ny = this.getWalkableGroundHeight(nx, nz);
            mGroup.position.set(nx, ny, nz);
            ent.position[0] = nx;
            ent.position[1] = ny;
            ent.position[2] = nz;
          }
        }
        const targetYaw = Math.atan2(dx, dz);
        monsterYaw = this.turnYawSmooth(monsterYaw, targetYaw, delta * 9.0);
      } else if (ai.state === 'return') {
        const dx = ai.homeX - curX;
        const dz = ai.homeZ - curZ;
        const d = Math.hypot(dx, dz);
        if (d <= 0.45) {
          const hy = this.getWalkableGroundHeight(ai.homeX, ai.homeZ);
          mGroup.position.set(ai.homeX, hy, ai.homeZ);
          ent.position[0] = ai.homeX;
          ent.position[1] = hy;
          ent.position[2] = ai.homeZ;
          ai.state = 'idle';
          monsterYaw = this.turnYawSmooth(monsterYaw, ai.idleYaw, delta * 5.0);
        } else {
          const step = Math.min(d, ai.moveSpeed * 0.85 * delta);
          const nx = curX + (dx / d) * step;
          const nz = curZ + (dz / d) * step;
          const ny = this.getWalkableGroundHeight(nx, nz);
          mGroup.position.set(nx, ny, nz);
          ent.position[0] = nx;
          ent.position[1] = ny;
          ent.position[2] = nz;
          monsterYaw = this.turnYawSmooth(monsterYaw, Math.atan2(dx, dz), delta * 7.0);
        }
      } else if (ai.state === 'attack' && ai.attackerX !== null && ai.attackerZ !== null) {
        const targetYaw = Math.atan2(ai.attackerX - curX, ai.attackerZ - curZ);
        monsterYaw = this.turnYawSmooth(monsterYaw, targetYaw, delta * 11.0);
        if (ai.attackCooldown <= 0) {
          ai.attackCooldown = ent.subtype === 'boss' ? 1.45 : 1.75;
          ai.lungeTimer = 0.24;
          const distArmy = armyVisible ? Math.hypot(armyX - curX, armyZ - curZ) : Infinity;
          if (armyVisible && distArmy <= ai.attackRange + 5.5) {
            this.spawnImpactSparks(this.armyGroup.position);
            this._aiProj.copy(this.armyGroup.position);
            this._aiProj.y += 2.6;
            this._aiProj.project(this.cameraController.camera);
            if (Math.abs(this._aiProj.x) <= 1 && Math.abs(this._aiProj.y) <= 1) {
              const sx = ((this._aiProj.x + 1) * this.container.clientWidth) / 2;
              const sy = ((-this._aiProj.y + 1) * this.container.clientHeight) / 2;
              const counterDmg = Math.max(18, Math.round((ent.attackDamage ?? 45) * 0.6));
              this.onAddCombatFloater?.(
                ent.subtype === 'boss' ? `🔥 BOSS STRIKE -${counterDmg}` : `⚔️ COUNTER -${counterDmg}`,
                '#fca5a5',
                sx,
                sy - 18
              );
            }
          }
        }
      }

      if (this.selectedEntity?.id === id && this.selectionIndicator.visible) {
        this.selectionIndicator.position.set(ent.position[0], ent.position[1] + 0.18, ent.position[2]);
      }

      if (mUd) {
        mUd.facingYaw = monsterYaw;
        if (mUd.auraDirGroup) {
          mUd.auraDirGroup.rotation.y = monsterYaw;
        }
        const mRig = mUd.monsterRig as Monster3DInstance | undefined;
        if (mRig) {
          mRig.group.rotation.y = monsterYaw;
          updateMonster3DRig(mRig, elapsed, delta, ai.state);
        }
      }

      const breath = Math.sin(elapsed * 2.2 + ai.phase);
      const lungeBump = ai.lungeTimer > 0 ? Math.sin((ai.lungeTimer / 0.24) * Math.PI) * 0.45 : 0;

      const children = mGroup.children;
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        const ud = child.userData;
        if (!ud) continue;
        if (ud.belowTagDist) {
          child.position.set(sinYaw * ud.belowTagDist, ud.belowTagY ?? 0.25, cosYaw * ud.belowTagDist);
        } else if (ud.isMonsterBodyRoot) {
          child.scale.set(
            1.0 + lungeBump * 0.05,
            1.0 + lungeBump * 0.04,
            1.0 + lungeBump * 0.05
          );
          child.position.set(0, ud.baseY ?? 0, 0);
        } else if (ud.isContactShadow) {
          const sPulse = 1.0 - breath * 0.025;
          child.scale.set(sPulse, sPulse, 1);
        } else if (ud.isDirectionalMonsterShadow) {
          const sPulse = 1.0 - breath * 0.02;
          const spriteH = typeof ud.spriteHeight === 'number' ? ud.spriteHeight : 5.0;
          const shift = spriteH * 0.16 * shadowState.contactOffsetFactor;
          child.position.set(shadowState.fallDirX * shift, 0.07, shadowState.fallDirZ * shift);
          child.rotation.y = shadowState.shadowYaw;
          child.scale.set(sPulse * 0.92, sPulse * shadowState.elongation * 1.15, 1);
        } else if (ud.isMonsterFacingRing) {
          const rCh = child.children;
          for (let ri = 0; ri < rCh.length; ri++) {
            const rChild = rCh[ri];
            if (rChild.userData?.isMonsterAuraRing) {
              const pulse = 1.0 + breath * 0.035;
              rChild.scale.set(pulse, pulse, 1);
            } else if (rChild.userData?.isBossAuraRing) {
              const pulse = 1.0 + breath * 0.045;
              rChild.scale.set(pulse, pulse, 1);
            }
          }
        }
      }
    });
  }

  private updateDefensiveStructures(delta: number) {
    this.towerScanTimer += delta;
    if (this.towerScanTimer < 0.25) return;
    const step = this.towerScanTimer;
    this.towerScanTimer = 0;

    this.towerDefenseCooldowns.forEach((cd, key) => {
      if (cd > 0) {
        this.towerDefenseCooldowns.set(key, Math.max(0, cd - step));
      }
    });

    const fireFromTower = (
      towerId: string,
      tx: number,
      ty: number,
      tz: number,
      defenseRadius: number,
      cooldownSec: number,
      towerAttack: number,
      isHeavy: boolean
    ) => {
      if ((this.towerDefenseCooldowns.get(towerId) ?? 0) > 0) return;

      let bestMonster: WorldEntity | null = null;
      let bestDistSq = defenseRadius * defenseRadius;
      this.monsterMeshesMap.forEach((mGroup, mId) => {
        const mon = this.entitiesMap.get(mId);
        if (!mon || mon.isDefeated) return;
        const dx = mGroup.position.x - tx;
        const dz = mGroup.position.z - tz;
        const dSq = dx * dx + dz * dz;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestMonster = mon;
        }
      });

      if (!bestMonster) return;
      const monEnt = bestMonster as WorldEntity;
      const monGroup = this.monsterMeshesMap.get(monEnt.id);
      if (!monGroup) return;

      this.towerDefenseCooldowns.set(towerId, cooldownSec);
      this._towerPos.set(tx, ty + (isHeavy ? 9.5 : 7.5), tz);
      this._towerTargetPos.copy(monGroup.position);

      this.spawnSiegeVolley(this._towerPos, this._towerTargetPos, isHeavy);
      this.spawnImpactSparks(this._towerTargetPos);
      this.triggerFlinchShake(monGroup);
      this.provokeMonster(monEnt.id, tx, tz, 4.5);

      const damage = Math.max(25, towerAttack - (monEnt.defense ?? 40));
      const curHp = monEnt.health ?? monEnt.maxHealth ?? 300;
      const nextHp = Math.max(0, curHp - damage);
      monEnt.health = nextHp;

      this.flashEntityHit(monGroup, 0.16);

      this._aiProj.copy(monGroup.position);
      this._aiProj.y += 2.6;
      this._aiProj.project(this.cameraController.camera);
      if (Math.abs(this._aiProj.x) <= 1 && Math.abs(this._aiProj.y) <= 1) {
        const sx = ((this._aiProj.x + 1) * this.container.clientWidth) / 2;
        const sy = ((-this._aiProj.y + 1) * this.container.clientHeight) / 2;
        this.onAddCombatFloater?.(`🏹 TOWER -${damage}`, '#38bdf8', sx, sy - 22);
      }

      if (nextHp <= 0 && !monEnt.isDefeated) {
        monEnt.isDefeated = true;
        this.dissolveMonsterIntoSmoke(monGroup, 'monster');
        this.onMonsterDefeated?.(monEnt);
      }
    };

    // Castles do NOT auto-attack monsters directly; only conquered Shrines & The Congress auto-defend.
    this.buildingConquestRefs.forEach((refs, structId) => {
      const ent = this.entitiesMap.get(structId);
      if (!ent || ent.ownerFaction !== 'alliance') return;
      const isHeavy = ent.type === 'congress' || ent.type === 'shrine_a';
      fireFromTower(
        structId,
        refs.group.position.x,
        refs.group.position.y,
        refs.group.position.z,
        isHeavy ? 44 : 36,
        ent.type === 'congress' ? 1.9 : 2.5,
        ent.type === 'congress' ? 240 : ent.type === 'shrine_a' ? 195 : 145,
        isHeavy
      );
    });
  }

  private onOrientationChange = () => {
    setTimeout(this.onResize, 60);
    setTimeout(this.onResize, 220);
  };

  private onResize = () => {
    if (this.isDisposed || this.isContextLost || !this.container || !this.renderer) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    if (w <= 0 || h <= 0) return;
    if (w === this.lastRendererWidth && h === this.lastRendererHeight) return;
    this.lastRendererWidth = w;
    this.lastRendererHeight = h;
    this.renderer.setSize(w, h, false);
    this.cameraController?.syncAfterContainerResize(w, h);
    this.renderer.render(this.scene, this.cameraController.camera);
  };

  public panTo(x: number, z: number) {
    this.ensureWorldMapBuilt();
    this.cameraController.panTo(x, z);
  }

  public selectEntityById(entityId: string): boolean {
    this.ensureWorldMapBuilt();
    for (const obj of this.pickableObjects) {
      const ent = obj.userData?.gameEntity as WorldEntity | undefined;
      if (ent && ent.id === entityId && !ent.isDefeated) {
        this.selectedEntity = ent;
        this.syncSelectedTagVisibility();
        if (this.shouldHideSelectionCircle(ent)) {
          this.selectionIndicator.visible = false;
        } else {
          this.selectionIndicator.visible = true;
          this.selectionIndicator.position.set(
            ent.position[0],
            ent.position[1] + 0.18,
            ent.position[2]
          );
          const ringScale = ent.radius * 0.95;
          this.selectionIndicator.scale.set(ringScale, ringScale, ringScale);
        }
        this.cameraController.focusOn(ent.position[0], ent.position[2]);
        this.onSelectEntity?.(ent, null);
        return true;
      }
    }
    return false;
  }

  public zoomIn() {
    this.cameraController.adjustZoom(0.2);
  }

  public zoomOut() {
    this.cameraController.adjustZoom(-0.2);
  }

  public setZoom(z: number) {
    this.cameraController.setZoom(z);
  }

  public resetCamera() {
    this.setSceneMode('world');
  }

  public resetNorth() {
    this.cameraController.resetOrientationToNorth();
  }

  public focusInsideKingdom() {
    this.setSceneMode('kingdom');
  }

  /**
   * Switch between the 3D World Map and the 3D Walled Inside Kingdom Merge Courtyard
   */
  public setSceneMode(mode: 'world' | 'kingdom', snapImmediately = false) {
    this.currentSceneMode = mode;
    this.cameraController.setInsideKingdomMode(mode === 'kingdom');
    if (mode === 'kingdom') {
      this.buildingsGroup.visible = false;
      this.castlesGroup.visible = false;
      this.strategicLinesGroup.visible = false;
      this.monstersGroup.visible = false;
      this.resourcesGroup.visible = false;
      this.atmosphereGroup.visible = false;
      this.armyGroup.visible = false;
      this.alliedRallyGroup.visible = false;
      this.tacticalLine.visible = false;
      this.selectionIndicator.visible = false;
      if (this.terrainGenerator) {
        this.terrainGenerator.plotMarkersGroup.visible = false;
        this.terrainGenerator.mesh.visible = false;
        this.terrainGenerator.vegetationGroup.visible = false;
        this.terrainGenerator.waterfallsGroup.visible = false;
        this.terrainGenerator.mistPuffsGroup.visible = false;
        this.terrainGenerator.leylineStreamsGroup.visible = false;
      }

      const inside3D = this.ensureInsideKingdom3D();
      inside3D.rootGroup.visible = true;
      this.cameraController.setPickables(inside3D.pickableObjects);
      this.cameraController.focusInsideKingdom(snapImmediately);
      this.onInsideKingdomStateChange?.(inside3D.getState());
    } else {
      this.cameraController.setInsideKingdomMode(false);
      if (this.insideKingdom3D) {
        this.insideKingdom3D.rootGroup.visible = false;
      }
      this.forceShadowUpdate = true;

      if (!this.worldMapBuilt) {
        this.startAsyncWorldMapBuild();
        this.cameraController.resetToHome();
        return;
      }

      if (this.terrainGenerator) {
        this.terrainGenerator.mesh.visible = true;
        this.terrainGenerator.vegetationGroup.visible = true;
        this.terrainGenerator.waterfallsGroup.visible = true;
        this.terrainGenerator.mistPuffsGroup.visible = true;
        this.terrainGenerator.leylineStreamsGroup.visible = true;
        this.terrainGenerator.plotMarkersGroup.visible = true;
      }
      this.buildingsGroup.visible = true;
      this.castlesGroup.visible = true;
      this.strategicLinesGroup.visible = true;
      this.atmosphereGroup.visible = true;
      this.monstersGroup.visible = true;
      this.resourcesGroup.visible = true;
      this.armyGroup.visible = this.armyState !== 'IDLE';
      this.alliedRallyGroup.visible = true;

      this.cameraController.setPickables(this.pickableObjects);
      this.cameraController.resetToHome();
    }
  }

  public getCastlesList(): CastleSpawnData[] {
    return this.castlesList;
  }

  public getInsideKingdomState(): InsideKingdomState | null {
    return this.insideKingdom3D ? this.insideKingdom3D.getState() : null;
  }

  public getInsideKingdomSnapshot(): InsideKingdomSnapshot | null {
    if (this.insideKingdom3D) {
      return this.insideKingdom3D.getSnapshot();
    }
    return this.pendingInsideKingdomSnapshot
      ? (this.pendingInsideKingdomSnapshot as InsideKingdomSnapshot)
      : null;
  }

  public restoreInsideKingdomState(snapshot: Partial<InsideKingdomSnapshot> | null | undefined): void {
    if (!snapshot) return;
    if (this.insideKingdom3D) {
      this.insideKingdom3D.restoreState(snapshot);
    } else {
      this.pendingInsideKingdomSnapshot = snapshot;
    }
  }

  public selectInsidePlot(plotId: string) {
    return this.ensureInsideKingdom3D().handlePlotClick(plotId);
  }

  public mergeSelectedInsideBuilding(): boolean {
    return this.ensureInsideKingdom3D().mergeSelectedWithMatchingTwin();
  }

  public autoMergeInsideKingdom(): number {
    return this.ensureInsideKingdom3D().autoMergeAll();
  }

  public constructInsideBuilding(
    category: MergeBuildingCategory,
    preferredPlotId?: string
  ): KingdomMergePlot | null {
    return this.ensureInsideKingdom3D().constructBuilding(category, preferredPlotId);
  }

  public demolishInsideOuterPlot(plotId: string): boolean {
    return this.ensureInsideKingdom3D().demolishOuterPlot(plotId);
  }

  public upgradeInsideImperialKeep(): boolean {
    return this.ensureInsideKingdom3D().upgradeImperialKeep();
  }

  public dispatchTrainedTroopsFromGate(slotIndex: number, count: number): void {
    this.insideKingdom3D?.dispatchTrainedTroops(slotIndex, count);
    this.pendingWorldGateTrainDispatch = true;
    if (this.currentSceneMode === 'world' && this.worldTrainSquad) {
      this.pendingWorldGateTrainDispatch = false;
      this.worldTrainSquad.active = true;
      this.worldTrainSquad.progress = 0;
      for (let i = 0; i < this.worldTrainSquad.soldiers.length; i++) {
        this.worldTrainSquad.soldiers[i].group.visible = true;
      }
    }
  }

  public syncInsideConstructionPlots(activePlotId: string | null, queuedPlotIds: string[]): void {
    if (this.insideKingdom3D) {
      this.insideKingdom3D.syncConstructionPlots(activePlotId, queuedPlotIds);
    } else {
      this.pendingConstructionPlots = { activePlotId, queuedPlotIds };
    }
  }

  public setInsideCourtyardDrill(mode: 'auto' | UnitAnimState): void {
    this.ensureInsideKingdom3D().setCourtyardDrillState(mode);
  }

  public triggerInsideBattleTest(): void {
    this.ensureInsideKingdom3D().triggerBattleTest();
  }

  public zoomOutTo100() {
    this.ensureWorldMapBuilt();
    this.cameraController.zoomOutTo100();
  }

  public setTerrainLodMode(mode: TerrainLodMode) {
    this.ensureWorldMapBuilt();
    this.terrainGenerator?.setLodMode(mode);
  }

  public setShowHexGrid(show: boolean) {
    this.ensureWorldMapBuilt();
    this.terrainGenerator?.setShowHexGrid(show);
  }

  public setHighlightedBiome(biome: TerrainBiomeType | null) {
    this.ensureWorldMapBuilt();
    this.terrainGenerator?.setHighlightedBiome(biome);
  }

  public getHexTileAt(x: number, z: number): HexTileData | null {
    this.ensureWorldMapBuilt();
    if (!this.terrainGenerator) return null;
    const tile = this.terrainGenerator.getHexTileAt(x, z);
    if (this.terrainGenerator.showHexGrid) {
      this.terrainGenerator.focusHexTile(tile);
    }
    return tile;
  }

  public getTerrainStats() {
    if (!this.terrainGenerator) {
      return {
        biomeCounts: {},
        totalTrianglesByLod: { high: 0, medium: 0, low: 0 },
        totalHexes: 0,
        lodMode: 'auto' as TerrainLodMode,
        showHexGrid: false,
        highlightedBiome: null,
      };
    }
    return {
      biomeCounts: this.terrainGenerator.biomeCounts,
      totalTrianglesByLod: this.terrainGenerator.totalTrianglesByLod,
      totalHexes: this.terrainGenerator.hexTilesMap.size,
      lodMode: this.terrainGenerator.currentLodMode,
      showHexGrid: this.terrainGenerator.showHexGrid,
      highlightedBiome: this.terrainGenerator.highlightedBiome,
    };
  }

  public dispose() {
    this.isDisposed = true;
    this.isBuildingWorldNow = false;
    if (this.worldBuildRafId !== null) {
      cancelAnimationFrame(this.worldBuildRafId);
      this.worldBuildRafId = null;
    }
    cancelAnimationFrame(this.animFrameId);
    clearTimeout(this.animFrameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onOrientationChange);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.cameraController.dispose();

    this.vanguard3DRig?.controller.dispose();
    this.vanguard3DRig = null;
    this.cavalryGateGuardFactory?.dispose();
    this.cavalryGateGuardFactory = null;
    this.troopUnit3DFactory?.dispose();
    this.troopUnit3DFactory = null;
    this.monster3DFactory?.dispose();
    this.monster3DFactory = null;
    this.cachedCavalryGlbBuffer = null;
    this.cachedAssetGlbBuffers.clear();
    this.worldSlotTargets.clear();
    this.worldCustomAssetTemplates.forEach((tmpl) => disposeNormalized3DSubtree(tmpl));
    this.worldCustomAssetTemplates.clear();
    this.castleGarrisonHitGeo?.dispose();
    this.castleGarrisonHitGeo = null;
    this.castleGarrisonHitMat?.dispose();
    this.castleGarrisonHitMat = null;
    this.castleGarrisonPickables = [];
    this.cavalryGuardParentCastleMap.clear();
    this.castleGarrisonSubgroups.clear();
    this.castleGarrisonGuardsMeta.clear();
    this.castleCavalryGateGuards = [];
    this.castleStationaryGarrison = [];
    this.entityTagSprites.clear();
    this.disposeCustomCastleGlbGroup();
    this.castleArchSlots.length = 0;
    this.dracoLoader?.dispose();
    this.dracoLoader = null;
    this.gltfLoader = null;
    this.myCastleArchParent = null;
    this.insideKingdom3D?.dispose();
    for (const cls of ['infantry', 'archer', 'cavalry'] as const) {
      this.playerUnitPools[cls]?.dispose();
      this.alliedUnitPools[cls]?.dispose();
      this.courtyardWorldUnitPools[cls]?.dispose();
    }
    this.playerUnitPools = {};
    this.alliedUnitPools = {};
    this.courtyardWorldUnitPools = {};
    this.warriorPlaceholderMat?.dispose();
    this.warriorPlaceholderMat = null;
    this.shaderBarrierMap.forEach((b) => disposeProtectionBarrier(b));
    this.shaderBarrierMap.clear();
    this.vfxManager?.dispose();
    this.environmentManager?.dispose();

    const domEl = this.renderer?.domElement;
    if (domEl) {
      domEl.removeEventListener('webglcontextlost', this.onContextLost);
      domEl.removeEventListener('webglcontextrestored', this.onContextRestored);
    }

    if (this.scene) {
      if (this.scene.environment) {
        this.scene.environment.dispose();
        this.scene.environment = null;
      }
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      const disposedTexs = new Set<THREE.Texture>();
      const disposeMat = (m: THREE.Material) => {
        if (disposedMats.has(m)) return;
        disposedMats.add(m);
        const rec = m as unknown as Record<string, unknown>;
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap']) {
          const val = rec[key];
          if (val && typeof val === 'object' && 'isTexture' in val) {
            const tex = val as THREE.Texture;
            if (!tex.userData?.preserveSharedCache && !disposedTexs.has(tex)) {
              disposedTexs.add(tex);
              tex.dispose();
            }
          }
        }
        m.dispose();
      };
      this.scene.traverse((obj) => {
        const meshLike = obj as THREE.Mesh;
        if (meshLike.geometry && !disposedGeos.has(meshLike.geometry)) {
          disposedGeos.add(meshLike.geometry);
          meshLike.geometry.dispose();
        }
        if (meshLike.material) {
          if (Array.isArray(meshLike.material)) {
            meshLike.material.forEach(disposeMat);
          } else {
            disposeMat(meshLike.material);
          }
        }
      });
    }

    this.renderer.dispose();
    if (this.container && domEl && this.container.contains(domEl)) {
      this.container.removeChild(domEl);
    }
    try {
      const gl = this.renderer.getContext();
      if (gl && !gl.isContextLost()) {
        this.renderer.forceContextLoss();
      }
    } catch {
      // Ignore context-loss cleanup errors
    }
  }
}
