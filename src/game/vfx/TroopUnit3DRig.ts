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
  legRPivot: THREE.Group;
  armLPivot: THREE.Group;
  armRPivot: THREE.Group;
  weaponPivot: THREE.Group;
  bowArrowMesh: THREE.Mesh | null;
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

  // Shared geometries
  private readonly legGeo: THREE.BufferGeometry;
  private readonly bootGeo: THREE.BufferGeometry;
  private readonly torsoGeo: THREE.BufferGeometry;
  private readonly sashGeo: THREE.BufferGeometry;
  private readonly pauldronGeo: THREE.BufferGeometry;
  private readonly armGeo: THREE.BufferGeometry;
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

  // Recurve Bow + Quiver + Arrow (Limbu Archery)
  private readonly bowArcGeo: THREE.BufferGeometry;
  private readonly bowStringGeo: THREE.BufferGeometry;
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

    // Humanoid limbs & torso
    this.legGeo = regGeo(new THREE.CylinderGeometry(0.11, 0.095, 0.72, 8));
    this.bootGeo = regGeo(new THREE.BoxGeometry(0.18, 0.2, 0.28));
    this.torsoGeo = regGeo(new THREE.CylinderGeometry(0.28, 0.24, 0.76, 8));
    this.sashGeo = regGeo(new THREE.CylinderGeometry(0.26, 0.27, 0.18, 8));
    this.pauldronGeo = regGeo(new THREE.SphereGeometry(0.16, 8, 6));
    this.armGeo = regGeo(new THREE.CylinderGeometry(0.085, 0.072, 0.62, 7));
    this.headGeo = regGeo(new THREE.SphereGeometry(0.2, 10, 10));
    this.topiGeo = regGeo(new THREE.CylinderGeometry(0.19, 0.22, 0.2, 8));
    this.hoodGeo = regGeo(new THREE.ConeGeometry(0.24, 0.34, 8));
    this.featherGeo = regGeo(new THREE.ConeGeometry(0.045, 0.34, 5));

    // Curved Khukuri + Round Dhala Shield
    this.khukuriHiltGeo = regGeo(new THREE.CylinderGeometry(0.042, 0.046, 0.22, 6));
    this.khukuriBladeGeo = regGeo(new THREE.BoxGeometry(0.04, 0.42, 0.12));
    this.khukuriTipGeo = regGeo(new THREE.ConeGeometry(0.075, 0.28, 4));
    this.shieldBodyGeo = regGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 14));
    this.shieldRimGeo = regGeo(new THREE.TorusGeometry(0.42, 0.04, 6, 16));
    this.shieldBossGeo = regGeo(new THREE.SphereGeometry(0.12, 8, 6));

    // Recurve Bow + Quiver + Arrow
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.62, -0.14),
      new THREE.Vector3(0, -0.34, 0.06),
      new THREE.Vector3(0, 0, 0.14),
      new THREE.Vector3(0, 0.34, 0.06),
      new THREE.Vector3(0, 0.62, -0.14),
    ]);
    this.bowArcGeo = regGeo(new THREE.TubeGeometry(bowCurve, 16, 0.032, 6, false));
    this.bowStringGeo = regGeo(new THREE.CylinderGeometry(0.008, 0.008, 1.24, 4));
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

    // Legs (pivoted at hips y = 0.76)
    const makeLeg = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.15, 0.78, 0);
      const legMesh = new THREE.Mesh(this.legGeo, this.trouserMat);
      legMesh.position.set(0, -0.34, 0);
      legMesh.castShadow = true;
      pivot.add(legMesh);

      const bootMesh = new THREE.Mesh(this.bootGeo, this.darkBootMat);
      bootMesh.position.set(0, -0.68, 0.04);
      bootMesh.castShadow = true;
      pivot.add(bootMesh);
      bodyGroup.add(pivot);
      return pivot;
    };

    const legLPivot = makeLeg(-1);
    const legRPivot = makeLeg(1);

    // Torso
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.82, 0);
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

    // Arms & Weapons
    const armLPivot = new THREE.Group();
    armLPivot.position.set(-0.34, 0.62, 0);
    torsoPivot.add(armLPivot);
    const armLMesh = new THREE.Mesh(this.armGeo, tunicMat);
    armLMesh.position.set(0, -0.26, 0);
    armLMesh.castShadow = true;
    armLPivot.add(armLMesh);

    const armRPivot = new THREE.Group();
    armRPivot.position.set(0.34, 0.62, 0);
    torsoPivot.add(armRPivot);
    const armRMesh = new THREE.Mesh(this.armGeo, tunicMat);
    armRMesh.position.set(0, -0.26, 0);
    armRMesh.castShadow = true;
    armRPivot.add(armRMesh);

    const weaponPivot = new THREE.Group();
    let bowArrowMesh: THREE.Mesh | null = null;

    if (isInfantry) {
      // Left arm: Studded Round Dhala Shield
      const shieldGroup = new THREE.Group();
      shieldGroup.position.set(-0.08, -0.42, 0.22);
      shieldGroup.rotation.y = -0.35;
      shieldGroup.rotation.x = Math.PI / 2;

      const sBody = new THREE.Mesh(this.shieldBodyGeo, this.leatherShieldMat);
      sBody.castShadow = true;
      shieldGroup.add(sBody);
      const sRim = new THREE.Mesh(this.shieldRimGeo, this.brassMat);
      sRim.rotation.x = Math.PI / 2;
      shieldGroup.add(sRim);
      const sBoss = new THREE.Mesh(this.shieldBossGeo, this.brassMat);
      sBoss.position.set(0, 0.05, 0);
      shieldGroup.add(sBoss);
      armLPivot.add(shieldGroup);

      // Right arm: Iconic Curved Nepalese Khukuri
      weaponPivot.position.set(0, -0.5, 0.08);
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

      armRPivot.add(weaponPivot);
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

      // Left arm: Himalayan Recurve Bow + String + Knocked Arrow
      weaponPivot.position.set(0, -0.46, 0.14);
      const bowArc = new THREE.Mesh(this.bowArcGeo, this.woodMat);
      bowArc.castShadow = true;
      weaponPivot.add(bowArc);

      const bowStr = new THREE.Mesh(this.bowStringGeo, this.bowStringMat);
      bowStr.position.set(0, 0, -0.14);
      weaponPivot.add(bowStr);

      const arrow = new THREE.Mesh(this.arrowShaftGeo, this.woodMat);
      arrow.rotation.x = Math.PI / 2;
      arrow.position.set(0, 0.02, 0.22);
      const aHead = new THREE.Mesh(this.arrowHeadGeo, this.steelMat);
      aHead.position.set(0, 0.42, 0);
      arrow.add(aHead);
      weaponPivot.add(arrow);
      bowArrowMesh = arrow;

      armLPivot.add(weaponPivot);
    }

    const inst: TroopUnit3DInstance = {
      unitClass,
      group,
      proceduralRoot,
      customModelSlot,
      bodyGroup,
      torsoPivot,
      headPivot,
      legLPivot,
      legRPivot,
      armLPivot,
      armRPivot,
      weaponPivot,
      bowArrowMesh,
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

  if (animMode === 'walk') {
    const t = elapsed * 9.4 + phase;
    const sw = Math.sin(t) * 0.65;
    inst.legLPivot.rotation.x = sw;
    inst.legRPivot.rotation.x = -sw;
    inst.bodyGroup.position.y = Math.abs(Math.sin(t)) * 0.1;
    inst.torsoPivot.rotation.set(0.08, Math.sin(t) * 0.08, 0);
    inst.headPivot.rotation.set(-0.04, 0, 0);

    if (isInfantry) {
      inst.armLPivot.rotation.set(-0.35 - sw * 0.35, 0.25, 0);
      inst.armRPivot.rotation.set(-0.2 + sw * 0.45, 0, 0);
    } else {
      inst.armLPivot.rotation.set(-0.65, 0.22, 0.15);
      inst.armRPivot.rotation.set(-0.15 + sw * 0.35, 0, 0);
      if (inst.bowArrowMesh) inst.bowArrowMesh.visible = true;
    }
    return;
  }

  if (animMode === 'attack') {
    if (isInfantry) {
      const t = elapsed * 10.8 + phase;
      const slash = Math.sin(t);
      inst.legLPivot.rotation.x = -0.25;
      inst.legRPivot.rotation.x = 0.25;
      inst.bodyGroup.position.y = Math.max(0, slash) * 0.08;
      inst.torsoPivot.rotation.set(0.14 + Math.max(0, slash) * 0.16, -slash * 0.28, 0);
      inst.headPivot.rotation.set(-0.08, 0, 0);
      inst.armLPivot.rotation.set(-0.85, 0.42, 0);
      inst.armRPivot.rotation.set(-1.35 + slash * 1.15, 0, -0.22);
    } else {
      // Limbu archer draw & release cycle
      const cycle = (elapsed * 1.45 + phase * 0.25) % 1;
      const draw = cycle < 0.72 ? Math.sin((cycle / 0.72) * (Math.PI * 0.5)) : 0;
      inst.legLPivot.rotation.x = -0.22;
      inst.legRPivot.rotation.x = 0.22;
      inst.bodyGroup.position.y = 0;
      inst.torsoPivot.rotation.set(0.05, -0.45, 0);
      inst.headPivot.rotation.set(0, 0.45, 0);
      inst.armLPivot.rotation.set(-1.45, 0.42, 0);
      inst.armRPivot.rotation.set(-1.35 + draw * 0.35, -0.35 - draw * 0.45, -0.25);
      if (inst.bowArrowMesh) {
        inst.bowArrowMesh.visible = cycle < 0.85;
        inst.bowArrowMesh.position.z = 0.22 - draw * 0.22;
      }
    }
    return;
  }

  if (animMode === 'mine') {
    const t = elapsed * 8.2 + phase;
    const strike = Math.sin(t);
    inst.legLPivot.rotation.x = -0.28;
    inst.legRPivot.rotation.x = 0.28;
    inst.bodyGroup.position.y = -0.06;
    inst.torsoPivot.rotation.set(0.32 + Math.max(0, strike) * 0.28, 0, 0);
    inst.headPivot.rotation.set(-0.15, 0, 0);
    inst.armLPivot.rotation.set(-0.95 + strike * 0.5, 0.15, 0);
    inst.armRPivot.rotation.set(-1.25 + strike * 0.95, 0, 0);
    return;
  }

  if (animMode === 'rally') {
    const t = elapsed * 6.0 + phase;
    const hop = Math.max(0, Math.sin(t));
    inst.legLPivot.rotation.x = -hop * 0.25;
    inst.legRPivot.rotation.x = -hop * 0.25;
    inst.bodyGroup.position.y = hop * 0.26;
    inst.torsoPivot.rotation.set(-0.08, Math.sin(t * 0.5) * 0.12, 0);
    inst.headPivot.rotation.set(-0.12, 0, 0);
    inst.armLPivot.rotation.set(-1.1 - hop * 0.35, 0.2, 0.25);
    inst.armRPivot.rotation.set(-2.35 - hop * 0.35, 0, -0.2);
    if (inst.bowArrowMesh) inst.bowArrowMesh.visible = true;
    return;
  }

  // Idle stance
  const br = Math.sin(elapsed * 2.1 + phase);
  inst.legLPivot.rotation.x = 0;
  inst.legRPivot.rotation.x = 0;
  inst.bodyGroup.position.y = 0;
  inst.torsoPivot.rotation.set(br * 0.025, 0, 0);
  inst.headPivot.rotation.set(Math.sin(elapsed * 1.4 + phase) * 0.04, 0, 0);
  if (isInfantry) {
    inst.armLPivot.rotation.set(-0.52 + br * 0.03, 0.28, 0);
    inst.armRPivot.rotation.set(-0.28 - br * 0.03, 0, -0.08);
  } else {
    inst.armLPivot.rotation.set(-0.42 + br * 0.03, 0.18, 0.12);
    inst.armRPivot.rotation.set(-0.16 - br * 0.03, 0, 0);
    if (inst.bowArrowMesh) {
      inst.bowArrowMesh.visible = true;
      inst.bowArrowMesh.position.z = 0.22;
    }
  }
}
