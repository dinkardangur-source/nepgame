import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { disposeNormalized3DSubtree } from './CustomModelNormalizer';
import { GateGuardFaction } from './CavalryGateGuardRig';

export type FootUnitClass = 'infantry' | 'archer';
export type TroopAnimMode = 'idle' | 'walk' | 'attack' | 'mine' | 'rally';

export interface TroopUnit3DInstance {
  unitClass: FootUnitClass;
  group: THREE.Group;
  proceduralRoot: THREE.Group;
  customModelSlot: THREE.Group;
  bodyGroup: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  legLPivot: THREE.Group;
  kneeLPivot: THREE.Group;
  ankleLPivot: THREE.Group;
  legRPivot: THREE.Group;
  kneeRPivot: THREE.Group;
  ankleRPivot: THREE.Group;
  armLPivot: THREE.Group;
  forearmLPivot: THREE.Group;
  armRPivot: THREE.Group;
  forearmRPivot: THREE.Group;
  weaponPivot: THREE.Group;
  bowArrowGroup: THREE.Group | null;
  bowStringTopPivot: THREE.Group | null;
  bowStringBotPivot: THREE.Group | null;
  mixer: THREE.AnimationMixer | null;
  clipsByMode: Partial<Record<TroopAnimMode, THREE.AnimationAction>>;
  activeAction: THREE.AnimationAction | null;
  activeClipMode: TroopAnimMode;
  phase: number;
}

const FACTION_PALETTES: Record<
  GateGuardFaction,
  {
    infantryTunic: number;
    infantryTrim: number;
    archerTunic: number;
    archerTrim: number;
    topiHex: number;
  }
> = {
  my: {
    infantryTunic: 0x991b1b, // Royal Crimson Gorkha Daura
    infantryTrim: 0xfacc15,  // Saffron Gold Sash & Trim
    archerTunic: 0x065f46,   // Himalayan Pine Emerald
    archerTrim: 0x38bdf8,    // Sky Arcane Feather & Band
    topiHex: 0xb91c1c,
  },
  alliance: {
    infantryTunic: 0x1d4ed8,
    infantryTrim: 0xe2e8f0,
    archerTunic: 0x0e7490,
    archerTrim: 0xfde047,
    topiHex: 0x1e40af,
  },
  enemy: {
    infantryTunic: 0x581c87,
    infantryTrim: 0xf97316,
    archerTunic: 0x7f1d1d,
    archerTrim: 0xfb7185,
    topiHex: 0x3b0764,
  },
};

const HIP_HEIGHT = 0.78;
const THIGH_LEN = 0.38;
const SHIN_LEN = 0.30;
const ANKLE_TO_SOLE = 0.10; // 0.38 + 0.30 + 0.10 === 0.78 exact rest grounding
const BOW_HALF_STRING_LEN = 0.62;

function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerpNum(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function dampAngle(cur: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.damp(cur, target, lambda, dt);
}

export class TroopUnit3DFactory {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly instances: TroopUnit3DInstance[] = [];
  private readonly customTemplates: Record<
    FootUnitClass,
    { root: THREE.Group | null; animations: THREE.AnimationClip[] }
  > = {
    infantry: { root: null, animations: [] },
    archer: { root: null, animations: [] },
  };

  // Shared materials
  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly darkBootMat: THREE.MeshStandardMaterial;
  private readonly trouserMat: THREE.MeshStandardMaterial;
  private readonly steelMat: THREE.MeshStandardMaterial;
  private readonly brassMat: THREE.MeshStandardMaterial;
  private readonly woodMat: THREE.MeshStandardMaterial;
  private readonly leatherShieldMat: THREE.MeshStandardMaterial;
  private readonly quiverMat: THREE.MeshStandardMaterial;
  private readonly fletchMat: THREE.MeshStandardMaterial;
  private readonly bowStringMat: THREE.MeshStandardMaterial;

  private readonly factionMats: Record<
    GateGuardFaction,
    {
      infantryTunic: THREE.MeshStandardMaterial;
      infantryTrim: THREE.MeshStandardMaterial;
      archerTunic: THREE.MeshStandardMaterial;
      archerTrim: THREE.MeshStandardMaterial;
      topi: THREE.MeshStandardMaterial;
    }
  >;

  // Shared articulated humanoid geometries
  private readonly thighGeo: THREE.BufferGeometry;
  private readonly shinGeo: THREE.BufferGeometry;
  private readonly kneeCapGeo: THREE.BufferGeometry;
  private readonly bootGeo: THREE.BufferGeometry;
  private readonly torsoGeo: THREE.BufferGeometry;
  private readonly sashGeo: THREE.BufferGeometry;
  private readonly pauldronGeo: THREE.BufferGeometry;
  private readonly upperArmGeo: THREE.BufferGeometry;
  private readonly forearmGeo: THREE.BufferGeometry;
  private readonly handGeo: THREE.BufferGeometry;
  private readonly headGeo: THREE.BufferGeometry;
  private readonly topiGeo: THREE.BufferGeometry;
  private readonly hoodGeo: THREE.BufferGeometry;
  private readonly featherGeo: THREE.BufferGeometry;

  // Khukuri + Shield (Magar Infantry)
  private readonly khukuriHiltGeo: THREE.BufferGeometry;
  private readonly khukuriBladeGeo: THREE.BufferGeometry;
  private readonly khukuriTipGeo: THREE.BufferGeometry;
  private readonly shieldBodyGeo: THREE.BufferGeometry;
  private readonly shieldRimGeo: THREE.BufferGeometry;
  private readonly shieldBossGeo: THREE.BufferGeometry;

  // Recurve Bow + Segmented String + Quiver + Arrow (Limbu Archery)
  private readonly bowArcGeo: THREE.BufferGeometry;
  private readonly bowStringTopGeo: THREE.BufferGeometry;
  private readonly bowStringBotGeo: THREE.BufferGeometry;
  private readonly quiverGeo: THREE.BufferGeometry;
  private readonly arrowShaftGeo: THREE.BufferGeometry;
  private readonly arrowHeadGeo: THREE.BufferGeometry;
  private readonly arrowFletchGeo: THREE.BufferGeometry;

  constructor() {
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    this.skinMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0xc68b59, roughness: 0.72, metalness: 0.04 })
    );
    this.darkBootMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.8, metalness: 0.12 })
    );
    this.trouserMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78, metalness: 0.08 })
    );
    this.steelMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.28,
        metalness: 0.85,
        envMapIntensity: 0.7,
      })
    );
    this.brassMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.3,
        metalness: 0.82,
        envMapIntensity: 0.7,
      })
    );
    this.woodMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.74, metalness: 0.06 })
    );
    this.leatherShieldMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.65, metalness: 0.14 })
    );
    this.quiverMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x573b26, roughness: 0.75, metalness: 0.08 })
    );
    this.fletchMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6, metalness: 0.05 })
    );
    this.bowStringMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.5, metalness: 0.1 })
    );

    const makeFaction = (f: GateGuardFaction) => {
      const p = FACTION_PALETTES[f];
      return {
        infantryTunic: regMat(
          new THREE.MeshStandardMaterial({ color: p.infantryTunic, roughness: 0.62, metalness: 0.12 })
        ),
        infantryTrim: regMat(
          new THREE.MeshStandardMaterial({
            color: p.infantryTrim,
            roughness: 0.34,
            metalness: 0.65,
            envMapIntensity: 0.65,
          })
        ),
        archerTunic: regMat(
          new THREE.MeshStandardMaterial({ color: p.archerTunic, roughness: 0.68, metalness: 0.1 })
        ),
        archerTrim: regMat(
          new THREE.MeshStandardMaterial({ color: p.archerTrim, roughness: 0.45, metalness: 0.25 })
        ),
        topi: regMat(
          new THREE.MeshStandardMaterial({ color: p.topiHex, roughness: 0.74, metalness: 0.08 })
        ),
      };
    };

    this.factionMats = {
      my: makeFaction('my'),
      alliance: makeFaction('alliance'),
      enemy: makeFaction('enemy'),
    };

    // Articulated Thigh / Shin / Boot (bottom of boot sits exact at y = 0 when rest pose)
    this.thighGeo = regGeo(new THREE.CylinderGeometry(0.112, 0.092, THIGH_LEN, 8));
    this.thighGeo.translate(0, -THIGH_LEN * 0.5, 0);

    this.shinGeo = regGeo(new THREE.CylinderGeometry(0.088, 0.074, SHIN_LEN, 8));
    this.shinGeo.translate(0, -SHIN_LEN * 0.5, 0);

    this.kneeCapGeo = regGeo(new THREE.SphereGeometry(0.092, 8, 6));

    // Boot height 0.16, centered so sole bottom sits at y = -ANKLE_TO_SOLE (-0.10) below ankle
    this.bootGeo = regGeo(new THREE.BoxGeometry(0.175, 0.16, 0.27));
    this.bootGeo.translate(0, -0.02, 0.045);

    this.torsoGeo = regGeo(new THREE.CylinderGeometry(0.28, 0.24, 0.76, 8));
    this.sashGeo = regGeo(new THREE.CylinderGeometry(0.26, 0.27, 0.18, 8));
    this.pauldronGeo = regGeo(new THREE.SphereGeometry(0.155, 8, 6));

    this.upperArmGeo = regGeo(new THREE.CylinderGeometry(0.084, 0.074, 0.30, 7));
    this.upperArmGeo.translate(0, -0.15, 0);

    this.forearmGeo = regGeo(new THREE.CylinderGeometry(0.072, 0.058, 0.28, 7));
    this.forearmGeo.translate(0, -0.14, 0);

    this.handGeo = regGeo(new THREE.SphereGeometry(0.064, 7, 6));

    this.headGeo = regGeo(new THREE.SphereGeometry(0.2, 10, 10));
    this.topiGeo = regGeo(new THREE.CylinderGeometry(0.19, 0.22, 0.2, 8));
    this.hoodGeo = regGeo(new THREE.ConeGeometry(0.24, 0.34, 8));
    this.featherGeo = regGeo(new THREE.ConeGeometry(0.045, 0.34, 5));

    // Curved Khukuri + Round Dhala Shield
    this.khukuriHiltGeo = regGeo(new THREE.CylinderGeometry(0.042, 0.046, 0.22, 6));
    this.khukuriBladeGeo = regGeo(new THREE.BoxGeometry(0.04, 0.42, 0.12));
    this.khukuriTipGeo = regGeo(new THREE.ConeGeometry(0.075, 0.28, 4));
    this.shieldBodyGeo = regGeo(new THREE.CylinderGeometry(0.41, 0.41, 0.065, 14));
    this.shieldRimGeo = regGeo(new THREE.TorusGeometry(0.41, 0.038, 6, 16));
    this.shieldBossGeo = regGeo(new THREE.SphereGeometry(0.115, 8, 6));

    // Recurve Bow + Split Articulated String + Quiver + Arrow
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -BOW_HALF_STRING_LEN, -0.14),
      new THREE.Vector3(0, -0.34, 0.06),
      new THREE.Vector3(0, 0, 0.14),
      new THREE.Vector3(0, 0.34, 0.06),
      new THREE.Vector3(0, BOW_HALF_STRING_LEN, -0.14),
    ]);
    this.bowArcGeo = regGeo(new THREE.TubeGeometry(bowCurve, 16, 0.032, 6, false));

    this.bowStringTopGeo = regGeo(new THREE.CylinderGeometry(0.008, 0.008, BOW_HALF_STRING_LEN, 4));
    this.bowStringTopGeo.translate(0, -BOW_HALF_STRING_LEN * 0.5, 0);

    this.bowStringBotGeo = regGeo(new THREE.CylinderGeometry(0.008, 0.008, BOW_HALF_STRING_LEN, 4));
    this.bowStringBotGeo.translate(0, BOW_HALF_STRING_LEN * 0.5, 0);

    this.quiverGeo = regGeo(new THREE.CylinderGeometry(0.11, 0.085, 0.62, 8));
    this.arrowShaftGeo = regGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.78, 5));
    this.arrowHeadGeo = regGeo(new THREE.ConeGeometry(0.036, 0.1, 4));
    this.arrowFletchGeo = regGeo(new THREE.BoxGeometry(0.06, 0.12, 0.015));
  }

  public createUnit(
    unitClass: FootUnitClass,
    faction: GateGuardFaction = 'my',
    scale = 1.0
  ): TroopUnit3DInstance {
    const fMats = this.factionMats[faction];
    const group = new THREE.Group();
    group.scale.setScalar(scale);

    const customModelSlot = new THREE.Group();
    customModelSlot.visible = false;
    group.add(customModelSlot);

    const proceduralRoot = new THREE.Group();
    group.add(proceduralRoot);

    const bodyGroup = new THREE.Group();
    proceduralRoot.add(bodyGroup);

    // Articulated Legs: Hip -> Thigh -> Knee -> Shin -> Ankle -> Boot
    const makeLeg = (side: -1 | 1) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(side * 0.15, HIP_HEIGHT, 0);
      bodyGroup.add(hipPivot);

      const thighMesh = new THREE.Mesh(this.thighGeo, this.trouserMat);
      thighMesh.castShadow = true;
      hipPivot.add(thighMesh);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -THIGH_LEN, 0);
      hipPivot.add(kneePivot);

      const kneeCap = new THREE.Mesh(this.kneeCapGeo, this.trouserMat);
      kneeCap.castShadow = true;
      kneePivot.add(kneeCap);

      const shinMesh = new THREE.Mesh(this.shinGeo, this.trouserMat);
      shinMesh.castShadow = true;
      kneePivot.add(shinMesh);

      const anklePivot = new THREE.Group();
      anklePivot.position.set(0, -SHIN_LEN, 0);
      kneePivot.add(anklePivot);

      const bootMesh = new THREE.Mesh(this.bootGeo, this.darkBootMat);
      bootMesh.castShadow = true;
      anklePivot.add(bootMesh);

      return { hipPivot, kneePivot, anklePivot };
    };

    const legL = makeLeg(-1);
    const legR = makeLeg(1);

    // Torso
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, HIP_HEIGHT + 0.04, 0);
    bodyGroup.add(torsoPivot);

    const isInfantry = unitClass === 'infantry';
    const tunicMat = isInfantry ? fMats.infantryTunic : fMats.archerTunic;
    const trimMat = isInfantry ? fMats.infantryTrim : fMats.archerTrim;

    const torsoMesh = new THREE.Mesh(this.torsoGeo, tunicMat);
    torsoMesh.position.set(0, 0.36, 0);
    torsoMesh.castShadow = true;
    torsoPivot.add(torsoMesh);

    const sashMesh = new THREE.Mesh(this.sashGeo, trimMat);
    sashMesh.position.set(0, 0.1, 0);
    torsoPivot.add(sashMesh);

    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(this.pauldronGeo, isInfantry ? this.brassMat : trimMat);
      pauldron.position.set(side * 0.32, 0.66, 0);
      pauldron.scale.set(1.1, 0.75, 1.0);
      pauldron.castShadow = true;
      torsoPivot.add(pauldron);
    }

    // Head + Nepalese Dhaka Topi (Infantry) or Feathered Scout Hood (Archer)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.82, 0);
    torsoPivot.add(headPivot);

    const headMesh = new THREE.Mesh(this.headGeo, this.skinMat);
    headMesh.position.set(0, 0.16, 0);
    headMesh.castShadow = true;
    headPivot.add(headMesh);

    if (isInfantry) {
      const topi = new THREE.Mesh(this.topiGeo, fMats.topi);
      topi.position.set(0, 0.34, -0.02);
      topi.rotation.x = -0.12;
      topi.castShadow = true;
      headPivot.add(topi);

      const topiBand = new THREE.Mesh(this.sashGeo, this.brassMat);
      topiBand.scale.set(0.76, 0.25, 0.76);
      topiBand.position.set(0, 0.26, 0);
      headPivot.add(topiBand);
    } else {
      const hood = new THREE.Mesh(this.hoodGeo, fMats.archerTunic);
      hood.position.set(0, 0.36, -0.02);
      hood.castShadow = true;
      headPivot.add(hood);

      const feather = new THREE.Mesh(this.featherGeo, fMats.archerTrim);
      feather.position.set(0.14, 0.44, -0.05);
      feather.rotation.z = -0.45;
      feather.rotation.x = -0.25;
      headPivot.add(feather);
    }

    // Articulated Arms: Shoulder -> UpperArm -> Elbow(forearmPivot) -> Forearm -> Hand
    const makeArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.34, 0.62, 0);
      torsoPivot.add(shoulder);

      const upper = new THREE.Mesh(this.upperArmGeo, tunicMat);
      upper.castShadow = true;
      shoulder.add(upper);

      const forearmPivot = new THREE.Group();
      forearmPivot.position.set(0, -0.29, 0);
      shoulder.add(forearmPivot);

      const lower = new THREE.Mesh(this.forearmGeo, tunicMat);
      lower.castShadow = true;
      forearmPivot.add(lower);

      const hand = new THREE.Mesh(this.handGeo, this.skinMat);
      hand.position.set(0, -0.28, 0);
      hand.castShadow = true;
      forearmPivot.add(hand);

      return { shoulder, forearmPivot };
    };

    const armL = makeArm(-1);
    const armR = makeArm(1);

    const weaponPivot = new THREE.Group();
    let bowArrowGroup: THREE.Group | null = null;
    let bowStringTopPivot: THREE.Group | null = null;
    let bowStringBotPivot: THREE.Group | null = null;

    if (isInfantry) {
      // Left forearm: Studded Round Dhala Shield mounted outward on forearm
      const shieldGroup = new THREE.Group();
      shieldGroup.position.set(-0.08, -0.18, 0.1);
      shieldGroup.rotation.y = -0.32;
      shieldGroup.rotation.x = Math.PI / 2;

      const sBody = new THREE.Mesh(this.shieldBodyGeo, this.leatherShieldMat);
      sBody.castShadow = true;
      shieldGroup.add(sBody);
      const sRim = new THREE.Mesh(this.shieldRimGeo, this.brassMat);
      sRim.rotation.x = Math.PI / 2;
      shieldGroup.add(sRim);
      const sBoss = new THREE.Mesh(this.shieldBossGeo, this.brassMat);
      sBoss.position.set(0, 0.048, 0);
      shieldGroup.add(sBoss);
      armL.forearmPivot.add(shieldGroup);

      // Right hand: Curved Nepalese Khukuri gripped cleanly inside hand
      weaponPivot.position.set(0, -0.27, 0.05);
      weaponPivot.rotation.x = Math.PI * 0.44;
      const hilt = new THREE.Mesh(this.khukuriHiltGeo, this.woodMat);
      weaponPivot.add(hilt);

      const blade = new THREE.Mesh(this.khukuriBladeGeo, this.steelMat);
      blade.position.set(0, 0.28, 0.04);
      blade.rotation.x = 0.22;
      blade.castShadow = true;
      weaponPivot.add(blade);

      const tip = new THREE.Mesh(this.khukuriTipGeo, this.steelMat);
      tip.position.set(0, 0.56, 0.14);
      tip.rotation.x = 0.42;
      tip.scale.set(0.45, 1, 1.15);
      tip.castShadow = true;
      weaponPivot.add(tip);

      armR.forearmPivot.add(weaponPivot);
    } else {
      // Back Quiver with fletched arrows
      const quiverGroup = new THREE.Group();
      quiverGroup.position.set(-0.14, 0.45, -0.26);
      quiverGroup.rotation.z = 0.38;
      quiverGroup.rotation.x = 0.15;
      const qTube = new THREE.Mesh(this.quiverGeo, this.quiverMat);
      qTube.castShadow = true;
      quiverGroup.add(qTube);
      for (let a = 0; a < 3; a++) {
        const fletch = new THREE.Mesh(this.arrowFletchGeo, this.fletchMat);
        fletch.position.set((a - 1) * 0.045, 0.36, 0);
        quiverGroup.add(fletch);
      }
      torsoPivot.add(quiverGroup);

      // Left hand: Himalayan Recurve Bow + Split Articulated Bowstring + Nocked Arrow
      weaponPivot.position.set(0, -0.26, 0.06);
      const bowArc = new THREE.Mesh(this.bowArcGeo, this.woodMat);
      bowArc.castShadow = true;
      weaponPivot.add(bowArc);

      bowStringTopPivot = new THREE.Group();
      bowStringTopPivot.position.set(0, BOW_HALF_STRING_LEN, -0.14);
      bowStringTopPivot.add(new THREE.Mesh(this.bowStringTopGeo, this.bowStringMat));
      weaponPivot.add(bowStringTopPivot);

      bowStringBotPivot = new THREE.Group();
      bowStringBotPivot.position.set(0, -BOW_HALF_STRING_LEN, -0.14);
      bowStringBotPivot.add(new THREE.Mesh(this.bowStringBotGeo, this.bowStringMat));
      weaponPivot.add(bowStringBotPivot);

      bowArrowGroup = new THREE.Group();
      bowArrowGroup.position.set(0, 0.02, 0.25);

      const arrowShaft = new THREE.Mesh(this.arrowShaftGeo, this.woodMat);
      arrowShaft.rotation.x = Math.PI / 2;
      bowArrowGroup.add(arrowShaft);

      const aHead = new THREE.Mesh(this.arrowHeadGeo, this.steelMat);
      aHead.rotation.x = Math.PI / 2;
      aHead.position.set(0, 0, 0.42);
      bowArrowGroup.add(aHead);

      const aFletch = new THREE.Mesh(this.arrowFletchGeo, this.fletchMat);
      aFletch.rotation.x = Math.PI / 2;
      aFletch.position.set(0, 0, -0.33);
      bowArrowGroup.add(aFletch);

      weaponPivot.add(bowArrowGroup);
      armL.forearmPivot.add(weaponPivot);
    }

    const inst: TroopUnit3DInstance = {
      unitClass,
      group,
      proceduralRoot,
      customModelSlot,
      bodyGroup,
      torsoPivot,
      headPivot,
      legLPivot: legL.hipPivot,
      kneeLPivot: legL.kneePivot,
      ankleLPivot: legL.anklePivot,
      legRPivot: legR.hipPivot,
      kneeRPivot: legR.kneePivot,
      ankleRPivot: legR.anklePivot,
      armLPivot: armL.shoulder,
      forearmLPivot: armL.forearmPivot,
      armRPivot: armR.shoulder,
      forearmRPivot: armR.forearmPivot,
      weaponPivot,
      bowArrowGroup,
      bowStringTopPivot,
      bowStringBotPivot,
      mixer: null,
      clipsByMode: {},
      activeAction: null,
      activeClipMode: 'idle',
      phase: this.instances.length * 0.93,
    };

    this.instances.push(inst);

    const custom = this.customTemplates[unitClass];
    if (custom.root) {
      this.attachCustomToInstance(inst, custom.root, custom.animations);
    }
    return inst;
  }

  private attachCustomToInstance(
    inst: TroopUnit3DInstance,
    templateRoot: THREE.Group,
    animations: THREE.AnimationClip[]
  ): void {
    this.clearCustomOnInstance(inst);
    const cloned = SkeletonUtils.clone(templateRoot) as THREE.Group;
    inst.customModelSlot.add(cloned);
    inst.customModelSlot.visible = true;
    inst.proceduralRoot.visible = false;

    if (animations.length > 0) {
      const mixer = new THREE.AnimationMixer(cloned);
      const idleClip =
        animations.find((c) => /idle|stand|guard|breath/i.test(c.name)) ?? animations[0];
      const walkClip =
        animations.find((c) => /walk|march|run|move/i.test(c.name)) ?? idleClip;
      const attackClip =
        animations.find((c) => /attack|slash|shoot|bow|strike|hit/i.test(c.name)) ?? walkClip;
      const mineClip =
        animations.find((c) => /mine|gather|chop|work/i.test(c.name)) ?? attackClip;
      const rallyClip =
        animations.find((c) => /rally|victory|cheer|jump/i.test(c.name)) ?? attackClip;

      const idleAct = mixer.clipAction(idleClip);
      const walkAct = walkClip === idleClip ? idleAct : mixer.clipAction(walkClip);
      const atkAct =
        attackClip === idleClip
          ? idleAct
          : attackClip === walkClip
            ? walkAct
            : mixer.clipAction(attackClip);
      const mineAct =
        mineClip === idleClip
          ? idleAct
          : mineClip === attackClip
            ? atkAct
            : mixer.clipAction(mineClip);
      const rallyAct =
        rallyClip === idleClip
          ? idleAct
          : rallyClip === attackClip
            ? atkAct
            : mixer.clipAction(rallyClip);

      inst.clipsByMode = {
        idle: idleAct,
        walk: walkAct,
        attack: atkAct,
        mine: mineAct,
        rally: rallyAct,
      };
      idleAct.play();
      inst.activeAction = idleAct;
      inst.activeClipMode = 'idle';
      mixer.update(inst.phase * 0.25);
      inst.mixer = mixer;
    }
  }

  private clearCustomOnInstance(inst: TroopUnit3DInstance): void {
    if (inst.mixer) {
      inst.mixer.stopAllAction();
      inst.mixer.uncacheRoot(inst.customModelSlot);
      inst.mixer = null;
    }
    inst.clipsByMode = {};
    inst.activeAction = null;
    inst.activeClipMode = 'idle';
    while (inst.customModelSlot.children.length > 0) {
      inst.customModelSlot.remove(inst.customModelSlot.children[0]);
    }
    inst.customModelSlot.visible = false;
    inst.customModelSlot.position.set(0, 0, 0);
    inst.customModelSlot.rotation.set(0, 0, 0);
    inst.customModelSlot.scale.set(1, 1, 1);
    inst.proceduralRoot.visible = true;
  }

  public applyCustomTemplate(
    unitClass: FootUnitClass,
    templateRoot: THREE.Group | null,
    animations: THREE.AnimationClip[] = []
  ): void {
    for (let i = 0; i < this.instances.length; i++) {
      if (this.instances[i].unitClass === unitClass) {
        this.clearCustomOnInstance(this.instances[i]);
      }
    }
    const prev = this.customTemplates[unitClass].root;
    if (prev && prev !== templateRoot) {
      disposeNormalized3DSubtree(prev);
    }
    this.customTemplates[unitClass] = {
      root: templateRoot,
      animations: templateRoot ? [...animations] : [],
    };
    if (templateRoot) {
      for (let i = 0; i < this.instances.length; i++) {
        if (this.instances[i].unitClass === unitClass) {
          this.attachCustomToInstance(
            this.instances[i],
            templateRoot,
            this.customTemplates[unitClass].animations
          );
        }
      }
    }
  }

  public removeInstance(inst: TroopUnit3DInstance): void {
    this.clearCustomOnInstance(inst);
    const idx = this.instances.indexOf(inst);
    if (idx !== -1) this.instances.splice(idx, 1);
  }

  public dispose(): void {
    for (let i = 0; i < this.instances.length; i++) {
      this.clearCustomOnInstance(this.instances[i]);
    }
    this.instances.length = 0;
    for (const cls of ['infantry', 'archer'] as FootUnitClass[]) {
      const r = this.customTemplates[cls].root;
      if (r) {
        disposeNormalized3DSubtree(r);
        this.customTemplates[cls].root = null;
      }
      this.customTemplates[cls].animations = [];
    }
    for (let i = 0; i < this.geometries.length; i++) this.geometries[i].dispose();
    for (let i = 0; i < this.materials.length; i++) this.materials[i].dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}

/**
 * Sets articulated bowstring flex and nocked arrow alignment for Limbu Archery.
 * draw01 in [0..1] pulls the bowstring nock point smoothly back by up to 0.34 units.
 */
function applyBowDraw(inst: TroopUnit3DInstance, draw01: number, arrowVisible: boolean): void {
  const drawDist = Math.max(0, Math.min(1, draw01)) * 0.34;
  if (inst.bowStringTopPivot && inst.bowStringBotPivot) {
    const angle = Math.atan2(drawDist, BOW_HALF_STRING_LEN);
    const stretch = Math.hypot(BOW_HALF_STRING_LEN, drawDist) / BOW_HALF_STRING_LEN;
    inst.bowStringTopPivot.rotation.set(angle, 0, 0);
    inst.bowStringTopPivot.scale.set(1, stretch, 1);
    inst.bowStringBotPivot.rotation.set(-angle, 0, 0);
    inst.bowStringBotPivot.scale.set(1, stretch, 1);
  }
  if (inst.bowArrowGroup) {
    inst.bowArrowGroup.visible = arrowVisible;
    inst.bowArrowGroup.position.set(0, 0.02, 0.25 - drawDist);
  }
}

/**
 * Grounds the humanoid pelvis cleanly so the lowest boot sole touches y = 0 without floating or clipping.
 */
function groundBodyToFootReach(inst: TroopUnit3DInstance, extraLift = 0): void {
  const hipL = inst.legLPivot.rotation.x;
  const kneeL = inst.kneeLPivot.rotation.x;
  const hipR = inst.legRPivot.rotation.x;
  const kneeR = inst.kneeRPivot.rotation.x;

  const reachL = THIGH_LEN * Math.cos(hipL) + SHIN_LEN * Math.cos(hipL + kneeL) + ANKLE_TO_SOLE;
  const reachR = THIGH_LEN * Math.cos(hipR) + SHIN_LEN * Math.cos(hipR + kneeR) + ANKLE_TO_SOLE;
  const maxReach = Math.max(reachL, reachR);
  inst.bodyGroup.position.y = maxReach - HIP_HEIGHT + extraLift;
}

export function updateTroopUnit3DRig(
  inst: TroopUnit3DInstance,
  elapsed: number,
  phase: number,
  delta = 0.016,
  animMode: TroopAnimMode = 'idle'
): void {
  if (inst.customModelSlot.visible) {
    if (inst.mixer) {
      if (inst.activeClipMode !== animMode) {
        const nextAct = inst.clipsByMode[animMode] ?? inst.clipsByMode.idle ?? null;
        if (nextAct && nextAct !== inst.activeAction) {
          inst.activeAction?.fadeOut(0.16);
          nextAct.reset().fadeIn(0.16).play();
          inst.activeAction = nextAct;
        }
        inst.activeClipMode = animMode;
      }
      inst.mixer.update(delta);
    } else {
      inst.customModelSlot.rotation.y = 0;
      if (animMode === 'walk') {
        const t = elapsed * 9.5 + phase;
        inst.customModelSlot.position.y = Math.abs(Math.sin(t)) * 0.14;
        inst.customModelSlot.rotation.x = 0.06;
        inst.customModelSlot.rotation.z = Math.sin(t) * 0.05;
        inst.customModelSlot.scale.set(1, 1, 1);
      } else if (animMode === 'attack' || animMode === 'mine') {
        const t = elapsed * 10.5 + phase;
        inst.customModelSlot.position.y = Math.max(0, Math.sin(t)) * 0.12;
        inst.customModelSlot.rotation.x = Math.sin(t) * 0.18;
        inst.customModelSlot.rotation.z = 0;
        inst.customModelSlot.scale.set(1, 1, 1);
      } else if (animMode === 'rally') {
        const hop = Math.max(0, Math.sin(elapsed * 5.5 + phase));
        inst.customModelSlot.position.y = hop * 0.24;
        inst.customModelSlot.rotation.x = -hop * 0.08;
        inst.customModelSlot.rotation.z = 0;
        inst.customModelSlot.scale.set(1, 1, 1);
      } else {
        const br = Math.sin(elapsed * 2.2 + phase);
        inst.customModelSlot.position.y = 0;
        inst.customModelSlot.rotation.x = 0;
        inst.customModelSlot.rotation.z = 0;
        inst.customModelSlot.scale.set(1 - br * 0.012, 1 + br * 0.018, 1 - br * 0.012);
      }
    }
    return;
  }

  const isInfantry = inst.unitClass === 'infantry';
  const dt = Math.min(0.05, Math.max(0.001, delta));
  const dampSpeed = 16;

  // Reset weapon holder transform unless archer mining stows bow onto off-shoulder
  if (isInfantry) {
    inst.weaponPivot.position.set(0, -0.27, 0.05);
    inst.weaponPivot.rotation.set(Math.PI * 0.44, 0, 0);
  } else if (animMode !== 'mine') {
    inst.weaponPivot.position.set(0, -0.26, 0.06);
    inst.weaponPivot.rotation.set(0, 0, 0);
  }

  if (animMode === 'walk') {
    const t = elapsed * 8.6 + phase;
    const strideSin = Math.sin(t);
    const hipL = -strideSin * 0.56;
    const hipR = strideSin * 0.56;
    // Knee bends positively (tucks heel backward) primarily during each leg's forward swing phase
    const kneeL = Math.max(0.05, Math.cos(t) * 0.62 + (strideSin > 0 ? strideSin * 0.25 : 0.05));
    const kneeR = Math.max(0.05, -Math.cos(t) * 0.62 + (strideSin < 0 ? -strideSin * 0.25 : 0.05));

    inst.legLPivot.rotation.x = dampAngle(inst.legLPivot.rotation.x, hipL, dampSpeed, dt);
    inst.kneeLPivot.rotation.x = dampAngle(inst.kneeLPivot.rotation.x, kneeL, dampSpeed, dt);
    inst.ankleLPivot.rotation.x = dampAngle(inst.ankleLPivot.rotation.x, -hipL * 0.35 - kneeL * 0.3, dampSpeed, dt);

    inst.legRPivot.rotation.x = dampAngle(inst.legRPivot.rotation.x, hipR, dampSpeed, dt);
    inst.kneeRPivot.rotation.x = dampAngle(inst.kneeRPivot.rotation.x, kneeR, dampSpeed, dt);
    inst.ankleRPivot.rotation.x = dampAngle(inst.ankleRPivot.rotation.x, -hipR * 0.35 - kneeR * 0.3, dampSpeed, dt);

    groundBodyToFootReach(inst);

    inst.torsoPivot.rotation.set(0.08, -strideSin * 0.1, 0);
    inst.headPivot.rotation.set(-0.04, strideSin * 0.06, 0);

    if (isInfantry) {
      inst.armLPivot.rotation.set(-0.36 + strideSin * 0.22, 0.28, 0.08);
      inst.forearmLPivot.rotation.set(-0.68, 0.18, 0);
      inst.armRPivot.rotation.set(-0.22 - strideSin * 0.34, 0, -0.1);
      inst.forearmRPivot.rotation.set(-0.62 + strideSin * 0.14, 0, 0);
    } else {
      inst.armLPivot.rotation.set(-0.48 + strideSin * 0.14, 0.22, 0.16);
      inst.forearmLPivot.rotation.set(-0.62, 0.14, 0);
      inst.armRPivot.rotation.set(-0.14 - strideSin * 0.34, 0, -0.06);
      inst.forearmRPivot.rotation.set(-0.42 + strideSin * 0.12, 0, 0);
      applyBowDraw(inst, 0, true);
    }
    return;
  }

  if (animMode === 'attack') {
    if (isInfantry) {
      // 4-phase asymmetric Khukuri cleave + shield guard with planted knees
      const cycleSec = 1.08;
      const raw = elapsed + phase * 0.19;
      const u = (((raw % cycleSec) + cycleSec) % cycleSec) / cycleSec;

      let torsoPitch = 0.08;
      let torsoYaw = -0.34;
      let rArmRx = -1.1;
      let rArmRy = -0.12;
      let rArmRz = -0.22;
      let rForeRx = -0.85;
      let lArmRx = -0.78;
      let lArmRy = 0.44;
      let lForeRx = -0.88;

      if (u < 0.28) {
        const p = smooth01(u / 0.28);
        torsoPitch = lerpNum(0.06, -0.06, p);
        torsoYaw = lerpNum(-0.22, -0.52, p);
        rArmRx = lerpNum(-0.65, -1.95, p);
        rArmRy = lerpNum(0, -0.25, p);
        rArmRz = lerpNum(-0.15, -0.34, p);
        rForeRx = lerpNum(-0.75, -1.05, p);
        lArmRx = lerpNum(-0.68, -0.92, p);
        lArmRy = lerpNum(0.32, 0.56, p);
        lForeRx = lerpNum(-0.82, -0.98, p);
      } else if (u < 0.46) {
        const p = Math.min(1, (u - 0.28) / 0.18);
        const snap = 1 - Math.pow(1 - p, 3);
        torsoPitch = lerpNum(-0.06, 0.32, snap);
        torsoYaw = lerpNum(-0.52, 0.42, snap);
        rArmRx = lerpNum(-1.95, -0.26, snap);
        rArmRy = lerpNum(-0.25, 0.45, snap);
        rArmRz = lerpNum(-0.34, -0.08, snap);
        rForeRx = lerpNum(-1.05, -0.22, snap);
        lArmRx = lerpNum(-0.92, -0.62, snap);
        lArmRy = lerpNum(0.56, 0.22, snap);
        lForeRx = lerpNum(-0.98, -0.75, snap);
      } else if (u < 0.68) {
        const p = smooth01((u - 0.46) / 0.22);
        torsoPitch = lerpNum(0.32, 0.24, p);
        torsoYaw = lerpNum(0.42, 0.32, p);
        rArmRx = lerpNum(-0.26, -0.34, p);
        rArmRy = lerpNum(0.45, 0.32, p);
        rArmRz = -0.08;
        rForeRx = lerpNum(-0.22, -0.32, p);
        lArmRx = lerpNum(-0.62, -0.7, p);
        lArmRy = lerpNum(0.22, 0.3, p);
        lForeRx = -0.78;
      } else {
        const p = smooth01((u - 0.68) / 0.32);
        torsoPitch = lerpNum(0.24, 0.06, p);
        torsoYaw = lerpNum(0.32, -0.22, p);
        rArmRx = lerpNum(-0.34, -0.65, p);
        rArmRy = lerpNum(0.32, 0, p);
        rArmRz = lerpNum(-0.08, -0.15, p);
        rForeRx = lerpNum(-0.32, -0.75, p);
        lArmRx = lerpNum(-0.7, -0.68, p);
        lArmRy = lerpNum(0.3, 0.32, p);
        lForeRx = lerpNum(-0.78, -0.82, p);
      }

      // Grounded wide warrior stance (front knee bent forward, rear leg braced)
      inst.legLPivot.rotation.x = dampAngle(inst.legLPivot.rotation.x, -0.38, dampSpeed, dt);
      inst.kneeLPivot.rotation.x = dampAngle(inst.kneeLPivot.rotation.x, 0.42, dampSpeed, dt);
      inst.ankleLPivot.rotation.x = dampAngle(inst.ankleLPivot.rotation.x, -0.04, dampSpeed, dt);

      inst.legRPivot.rotation.x = dampAngle(inst.legRPivot.rotation.x, 0.32, dampSpeed, dt);
      inst.kneeRPivot.rotation.x = dampAngle(inst.kneeRPivot.rotation.x, 0.14, dampSpeed, dt);
      inst.ankleRPivot.rotation.x = dampAngle(inst.ankleRPivot.rotation.x, -0.46, dampSpeed, dt);

      groundBodyToFootReach(inst);

      inst.torsoPivot.rotation.set(torsoPitch, torsoYaw, 0);
      inst.headPivot.rotation.set(-torsoPitch * 0.45, -torsoYaw * 0.65, 0);
      inst.armLPivot.rotation.set(lArmRx, lArmRy, 0.06);
      inst.forearmLPivot.rotation.set(lForeRx, 0.24, 0);
      inst.armRPivot.rotation.set(rArmRx, rArmRy, rArmRz);
      inst.forearmRPivot.rotation.set(rForeRx, 0, 0);
    } else {
      // Limbu archer continuous draw -> cheek anchor -> release -> quiver reload cycle
      const cycleSec = 1.45;
      const raw = elapsed + phase * 0.25;
      const c = (((raw % cycleSec) + cycleSec) % cycleSec) / cycleSec;

      let draw01 = 0;
      let arrowVisible = true;
      let rArmRx = -1.2;
      let rArmRy = -0.15;
      let rArmRz = -0.25;
      let rForeRx = -1.0;

      if (c < 0.56) {
        // Draw string smoothly back toward jaw/cheek
        const p = smooth01(c / 0.56);
        draw01 = p;
        rArmRx = lerpNum(-1.22, -1.38, p);
        rArmRy = lerpNum(-0.12, -0.52, p);
        rArmRz = lerpNum(-0.18, -0.42, p);
        rForeRx = lerpNum(-0.72, -1.62, p);
      } else if (c < 0.72) {
        // Aim & full draw hold
        draw01 = 1;
        rArmRx = -1.38;
        rArmRy = -0.52;
        rArmRz = -0.42;
        rForeRx = -1.62;
      } else if (c < 0.84) {
        // Snap release (string snaps straight, arrow loosed)
        const p = (c - 0.72) / 0.12;
        draw01 = Math.max(0, 1 - p * 4.5);
        arrowVisible = p < 0.18;
        rArmRx = lerpNum(-1.38, -1.25, p);
        rArmRy = lerpNum(-0.52, -0.68, p);
        rArmRz = lerpNum(-0.42, -0.52, p);
        rForeRx = lerpNum(-1.62, -1.28, p);
      } else {
        // Reach toward back quiver and nock fresh arrow
        const p = smooth01((c - 0.84) / 0.16);
        draw01 = 0;
        arrowVisible = p > 0.6;
        rArmRx = lerpNum(-1.25, -1.22, p);
        rArmRy = lerpNum(-0.68, -0.12, p);
        rArmRz = lerpNum(-0.52, -0.18, p);
        rForeRx = lerpNum(-1.28, -0.72, p);
      }

      inst.legLPivot.rotation.x = dampAngle(inst.legLPivot.rotation.x, -0.28, dampSpeed, dt);
      inst.kneeLPivot.rotation.x = dampAngle(inst.kneeLPivot.rotation.x, 0.32, dampSpeed, dt);
      inst.ankleLPivot.rotation.x = dampAngle(inst.ankleLPivot.rotation.x, -0.04, dampSpeed, dt);

      inst.legRPivot.rotation.x = dampAngle(inst.legRPivot.rotation.x, 0.24, dampSpeed, dt);
      inst.kneeRPivot.rotation.x = dampAngle(inst.kneeRPivot.rotation.x, 0.12, dampSpeed, dt);
      inst.ankleRPivot.rotation.x = dampAngle(inst.ankleRPivot.rotation.x, -0.36, dampSpeed, dt);

      groundBodyToFootReach(inst);

      inst.torsoPivot.rotation.set(0.05, -0.62, 0);
      inst.headPivot.rotation.set(-0.02, 0.62, 0);

      // Left bow arm aimed straight at target
      inst.armLPivot.rotation.set(-1.46, 0.56, 0.1);
      inst.forearmLPivot.rotation.set(-0.12, 0.08, 0);

      inst.armRPivot.rotation.set(rArmRx, rArmRy, rArmRz);
      inst.forearmRPivot.rotation.set(rForeRx, 0, 0);
      applyBowDraw(inst, draw01, arrowVisible);
    }
    return;
  }

  if (animMode === 'mine') {
    // Grounded braced resource-harvesting / mining posture for both Infantry and Archer
    const cycleSec = 1.05;
    const raw = elapsed + phase * 0.21;
    const u = (((raw % cycleSec) + cycleSec) % cycleSec) / cycleSec;

    let swing01 = 0;
    if (u < 0.38) {
      swing01 = -smooth01(u / 0.38); // Wind-up raise
    } else if (u < 0.58) {
      const p = (u - 0.38) / 0.2;
      swing01 = lerpNum(-1, 1, 1 - Math.pow(1 - p, 2.5)); // Crisp strike down
    } else {
      swing01 = lerpNum(1, 0, smooth01((u - 0.58) / 0.42)); // Recoil & reset
    }

    // Wide braced crouch with feet strictly anchored on y = 0 (zero sinking!)
    inst.legLPivot.rotation.x = dampAngle(inst.legLPivot.rotation.x, -0.44, dampSpeed, dt);
    inst.kneeLPivot.rotation.x = dampAngle(inst.kneeLPivot.rotation.x, 0.52, dampSpeed, dt);
    inst.ankleLPivot.rotation.x = dampAngle(inst.ankleLPivot.rotation.x, -0.08, dampSpeed, dt);

    inst.legRPivot.rotation.x = dampAngle(inst.legRPivot.rotation.x, 0.28, dampSpeed, dt);
    inst.kneeRPivot.rotation.x = dampAngle(inst.kneeRPivot.rotation.x, 0.26, dampSpeed, dt);
    inst.ankleRPivot.rotation.x = dampAngle(inst.ankleRPivot.rotation.x, -0.54, dampSpeed, dt);

    groundBodyToFootReach(inst);

    const torsoPitch = 0.24 + Math.max(0, swing01) * 0.24;
    inst.torsoPivot.rotation.set(torsoPitch, -0.14 + swing01 * 0.14, 0);
    inst.headPivot.rotation.set(-torsoPitch * 0.55, 0.08, 0);

    if (isInfantry) {
      // Left arm tucks Dhala shield safely onto left flank; right arm performs forceful mining chop
      inst.armLPivot.rotation.set(0.14, 0.16, 0.34);
      inst.forearmLPivot.rotation.set(-0.85, 0.24, 0);
      inst.armRPivot.rotation.set(-1.18 + swing01 * 0.88, -0.08, -0.14);
      inst.forearmRPivot.rotation.set(-0.68 + Math.max(0, swing01) * 0.42, 0, 0);
    } else {
      // Stow bow smoothly across off-shoulder so bow limbs never clip into ground or torso
      inst.weaponPivot.position.set(-0.06, 0.12, -0.18);
      inst.weaponPivot.rotation.set(0.32, 0.22, 0.62);
      applyBowDraw(inst, 0, false);

      // Two-handed rhythmic resource gather / chip motion at chest-to-node height
      inst.armLPivot.rotation.set(-0.78 + swing01 * 0.34, 0.24, 0.12);
      inst.forearmLPivot.rotation.set(-0.72 + Math.max(0, swing01) * 0.26, 0.16, 0);
      inst.armRPivot.rotation.set(-0.92 + swing01 * 0.56, -0.2, -0.1);
      inst.forearmRPivot.rotation.set(-0.65 + Math.max(0, swing01) * 0.32, -0.16, 0);
    }
    return;
  }

  if (animMode === 'rally') {
    const t = elapsed * 6.0 + phase;
    const hop = Math.max(0, Math.sin(t));
    inst.legLPivot.rotation.x = dampAngle(inst.legLPivot.rotation.x, -hop * 0.28, dampSpeed, dt);
    inst.kneeLPivot.rotation.x = dampAngle(inst.kneeLPivot.rotation.x, hop * 0.46, dampSpeed, dt);
    inst.ankleLPivot.rotation.x = dampAngle(inst.ankleLPivot.rotation.x, -hop * 0.18, dampSpeed, dt);

    inst.legRPivot.rotation.x = dampAngle(inst.legRPivot.rotation.x, -hop * 0.28, dampSpeed, dt);
    inst.kneeRPivot.rotation.x = dampAngle(inst.kneeRPivot.rotation.x, hop * 0.46, dampSpeed, dt);
    inst.ankleRPivot.rotation.x = dampAngle(inst.ankleRPivot.rotation.x, -hop * 0.18, dampSpeed, dt);

    groundBodyToFootReach(inst, hop * 0.22);

    inst.torsoPivot.rotation.set(-0.08, Math.sin(t * 0.5) * 0.12, 0);
    inst.headPivot.rotation.set(-0.12, 0, 0);
    inst.armLPivot.rotation.set(-1.1 - hop * 0.35, 0.2, 0.25);
    inst.forearmLPivot.rotation.set(-0.35, 0.1, 0);
    inst.armRPivot.rotation.set(-2.35 - hop * 0.35, 0, -0.2);
    inst.forearmRPivot.rotation.set(-0.22, 0, 0);
    if (!isInfantry) applyBowDraw(inst, 0, true);
    return;
  }

  // Idle stance: squarely grounded at y = 0 with subtle natural breathing
  const br = Math.sin(elapsed * 2.1 + phase);
  inst.legLPivot.rotation.x = dampAngle(inst.legLPivot.rotation.x, -0.06, dampSpeed, dt);
  inst.kneeLPivot.rotation.x = dampAngle(inst.kneeLPivot.rotation.x, 0.12, dampSpeed, dt);
  inst.ankleLPivot.rotation.x = dampAngle(inst.ankleLPivot.rotation.x, -0.06, dampSpeed, dt);

  inst.legRPivot.rotation.x = dampAngle(inst.legRPivot.rotation.x, 0.06, dampSpeed, dt);
  inst.kneeRPivot.rotation.x = dampAngle(inst.kneeRPivot.rotation.x, 0.08, dampSpeed, dt);
  inst.ankleRPivot.rotation.x = dampAngle(inst.ankleRPivot.rotation.x, -0.14, dampSpeed, dt);

  groundBodyToFootReach(inst);

  inst.torsoPivot.rotation.set(br * 0.025, 0, 0);
  inst.headPivot.rotation.set(Math.sin(elapsed * 1.4 + phase) * 0.04, 0, 0);
  if (isInfantry) {
    inst.armLPivot.rotation.set(-0.46 + br * 0.03, 0.28, 0.06);
    inst.forearmLPivot.rotation.set(-0.62, 0.16, 0);
    inst.armRPivot.rotation.set(-0.24 - br * 0.03, 0, -0.08);
    inst.forearmRPivot.rotation.set(-0.48, 0, 0);
  } else {
    inst.armLPivot.rotation.set(-0.38 + br * 0.03, 0.18, 0.14);
    inst.forearmLPivot.rotation.set(-0.56, 0.1, 0);
    inst.armRPivot.rotation.set(-0.16 - br * 0.03, 0, -0.05);
    inst.forearmRPivot.rotation.set(-0.34, 0, 0);
    applyBowDraw(inst, 0, true);
  }
}
