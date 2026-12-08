import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MonsterArchetypeKey } from '../MonsterArtwork';
import { disposeNormalized3DSubtree } from './CustomModelNormalizer';

export type MonsterAnimMode = 'idle' | 'patrol' | 'chase' | 'attack' | 'return';

export interface Monster3DInstance {
  archetype: MonsterArchetypeKey;
  group: THREE.Group;
  proceduralRoot: THREE.Group;
  customModelSlot: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group | null;
  wingLPivot: THREE.Group | null;
  wingRPivot: THREE.Group | null;
  limbPivots: THREE.Group[]; // [L/FL, R/FR, BL, BR] or [LegL, LegR, ArmL, ArmR]
  isQuadruped: boolean;
  mixer: THREE.AnimationMixer | null;
  clipsByMode: Partial<Record<MonsterAnimMode, THREE.AnimationAction>>;
  activeAction: THREE.AnimationAction | null;
  activeClipMode: MonsterAnimMode;
  phase: number;
}

export class Monster3DFactory {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly instances: Monster3DInstance[] = [];
  private readonly customTemplates: Partial<
    Record<MonsterArchetypeKey, { root: THREE.Group | null; animations: THREE.AnimationClip[] }>
  > = {};

  // Shared materials by tone
  private readonly rabbitFurMat: THREE.MeshStandardMaterial;
  private readonly rabbitEarInnerMat: THREE.MeshStandardMaterial;
  private readonly wolfFurMat: THREE.MeshStandardMaterial;
  private readonly wolfBellyMat: THREE.MeshStandardMaterial;
  private readonly bearFurMat: THREE.MeshStandardMaterial;
  private readonly bearSnoutMat: THREE.MeshStandardMaterial;
  private readonly goblinSkinMat: THREE.MeshStandardMaterial;
  private readonly orcSkinMat: THREE.MeshStandardMaterial;
  private readonly boneMat: THREE.MeshStandardMaterial;
  private readonly ironPlateMat: THREE.MeshStandardMaterial;
  private readonly frostArmorMat: THREE.MeshStandardMaterial;
  private readonly frostGlowMat: THREE.MeshStandardMaterial;
  private readonly bossScaleMat: THREE.MeshStandardMaterial;
  private readonly bossWingMat: THREE.MeshStandardMaterial;
  private readonly bossCoreMat: THREE.MeshStandardMaterial;
  private readonly goldSackMat: THREE.MeshStandardMaterial;
  private readonly eyeAmberMat: THREE.MeshBasicMaterial;
  private readonly eyeRedMat: THREE.MeshBasicMaterial;
  private readonly hornMat: THREE.MeshStandardMaterial;

  constructor() {
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    this.rabbitFurMat = regMat(new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.85 }));
    this.rabbitEarInnerMat = regMat(new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.78 }));
    this.wolfFurMat = regMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82 }));
    this.wolfBellyMat = regMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 }));
    this.bearFurMat = regMat(new THREE.MeshStandardMaterial({ color: 0x3f2314, roughness: 0.86 }));
    this.bearSnoutMat = regMat(new THREE.MeshStandardMaterial({ color: 0x9a6b49, roughness: 0.8 }));
    this.goblinSkinMat = regMat(new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.68 }));
    this.orcSkinMat = regMat(new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.72 }));
    this.boneMat = regMat(new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.58 }));
    this.ironPlateMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.78 })
    );
    this.frostArmorMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.84 })
    );
    this.frostGlowMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    this.bossScaleMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.42, metalness: 0.35 })
    );
    this.bossWingMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        roughness: 0.65,
        side: THREE.DoubleSide,
      })
    );
    this.bossCoreMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xdc2626,
        emissiveIntensity: 0.95,
        roughness: 0.25,
      })
    );
    this.goldSackMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.65 })
    );
    this.eyeAmberMat = regMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    this.eyeRedMat = regMat(new THREE.MeshBasicMaterial({ color: 0xf87171 }));
    this.hornMat = regMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45 }));
  }

  private regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  public createMonster(archetype: MonsterArchetypeKey, scale = 1.0): Monster3DInstance {
    const group = new THREE.Group();
    group.scale.setScalar(scale);

    const customModelSlot = new THREE.Group();
    customModelSlot.visible = false;
    group.add(customModelSlot);

    const proceduralRoot = new THREE.Group();
    group.add(proceduralRoot);

    const bodyPivot = new THREE.Group();
    proceduralRoot.add(bodyPivot);

    let headPivot = new THREE.Group();
    let tailPivot: THREE.Group | null = null;
    let wingLPivot: THREE.Group | null = null;
    let wingRPivot: THREE.Group | null = null;
    const limbPivots: THREE.Group[] = [];
    let isQuadruped = false;

    const addPart = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x = 0,
      y = 0,
      z = 0
    ) => {
      const m = new THREE.Mesh(this.regGeo(geo), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    if (archetype === 'rabbit') {
      isQuadruped = true;
      const body = addPart(bodyPivot, new THREE.SphereGeometry(0.68, 12, 10), this.rabbitFurMat, 0, 0.65, -0.05);
      body.scale.set(0.85, 0.85, 1.25);

      headPivot.position.set(0, 1.02, 0.56);
      bodyPivot.add(headPivot);
      addPart(headPivot, new THREE.SphereGeometry(0.42, 10, 10), this.rabbitFurMat, 0, 0.15, 0.14);
      addPart(headPivot, new THREE.SphereGeometry(0.08, 6, 6), this.rabbitEarInnerMat, 0, 0.12, 0.54);
      for (const s of [-1, 1]) {
        const ear = addPart(headPivot, new THREE.CapsuleGeometry(0.11, 0.56, 4, 8), this.rabbitFurMat, s * 0.18, 0.65, 0.05);
        ear.rotation.z = s * -0.18;
        ear.rotation.x = -0.12;
        addPart(headPivot, new THREE.SphereGeometry(0.06, 6, 6), this.eyeRedMat, s * 0.18, 0.24, 0.44);
      }

      tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.65, -0.82);
      addPart(tailPivot, new THREE.SphereGeometry(0.24, 8, 8), this.rabbitFurMat, 0, 0, -0.1);
      bodyPivot.add(tailPivot);

      for (const [lx, lz, big] of [
        [-0.36, 0.42, false],
        [0.36, 0.42, false],
        [-0.42, -0.45, true],
        [0.42, -0.45, true],
      ] as Array<[number, number, boolean]>) {
        const p = new THREE.Group();
        p.position.set(lx, 0.46, lz);
        addPart(p, new THREE.CapsuleGeometry(big ? 0.16 : 0.11, 0.28, 4, 6), this.rabbitFurMat, 0, -0.22, 0);
        bodyPivot.add(p);
        limbPivots.push(p);
      }
    } else if (archetype === 'wolf') {
      isQuadruped = true;
      const chest = addPart(bodyPivot, new THREE.CylinderGeometry(0.55, 0.46, 1.55, 10), this.wolfFurMat, 0, 1.12, 0);
      chest.rotation.x = Math.PI / 2;
      addPart(bodyPivot, new THREE.SphereGeometry(0.58, 10, 8), this.wolfFurMat, 0, 1.18, 0.48);

      headPivot.position.set(0, 1.38, 0.88);
      bodyPivot.add(headPivot);
      addPart(headPivot, new THREE.SphereGeometry(0.42, 10, 10), this.wolfFurMat, 0, 0.12, 0.16);
      const snout = addPart(headPivot, new THREE.ConeGeometry(0.24, 0.56, 8), this.wolfBellyMat, 0, 0.04, 0.56);
      snout.rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) {
        const ear = addPart(headPivot, new THREE.ConeGeometry(0.14, 0.36, 5), this.wolfFurMat, s * 0.24, 0.48, 0.08);
        ear.rotation.z = s * -0.16;
        addPart(headPivot, new THREE.SphereGeometry(0.06, 6, 6), this.eyeAmberMat, s * 0.18, 0.2, 0.44);
      }

      tailPivot = new THREE.Group();
      tailPivot.position.set(0, 1.15, -0.82);
      const tail = addPart(tailPivot, new THREE.ConeGeometry(0.18, 0.95, 7), this.wolfFurMat, 0, -0.18, -0.4);
      tail.rotation.x = -Math.PI * 0.65;
      bodyPivot.add(tailPivot);

      for (const [lx, lz] of [
        [-0.34, 0.58],
        [0.34, 0.58],
        [-0.32, -0.58],
        [0.32, -0.58],
      ]) {
        const p = new THREE.Group();
        p.position.set(lx, 0.92, lz);
        addPart(p, new THREE.CylinderGeometry(0.13, 0.09, 0.88, 7), this.wolfFurMat, 0, -0.44, 0);
        bodyPivot.add(p);
        limbPivots.push(p);
      }
    } else if (archetype === 'bear') {
      isQuadruped = true;
      const body = addPart(bodyPivot, new THREE.SphereGeometry(0.95, 12, 10), this.bearFurMat, 0, 1.48, -0.05);
      body.scale.set(0.96, 0.92, 1.32);
      // Iconic Himalayan moon bear chest crescent
      const crescent = addPart(bodyPivot, new THREE.TorusGeometry(0.36, 0.08, 6, 12, Math.PI), this.hornMat, 0, 1.45, 0.96);
      crescent.rotation.z = Math.PI;

      headPivot.position.set(0, 1.72, 1.05);
      bodyPivot.add(headPivot);
      addPart(headPivot, new THREE.SphereGeometry(0.56, 10, 10), this.bearFurMat, 0, 0.1, 0.14);
      addPart(headPivot, new THREE.SphereGeometry(0.28, 8, 8), this.bearSnoutMat, 0, -0.02, 0.58);
      for (const s of [-1, 1]) {
        addPart(headPivot, new THREE.SphereGeometry(0.16, 8, 6), this.bearFurMat, s * 0.36, 0.52, 0.06);
        addPart(headPivot, new THREE.SphereGeometry(0.07, 6, 6), this.eyeAmberMat, s * 0.22, 0.2, 0.56);
      }

      for (const [lx, lz] of [
        [-0.56, 0.68],
        [0.56, 0.68],
        [-0.54, -0.68],
        [0.54, -0.68],
      ]) {
        const p = new THREE.Group();
        p.position.set(lx, 1.15, lz);
        addPart(p, new THREE.CylinderGeometry(0.24, 0.2, 1.12, 8), this.bearFurMat, 0, -0.56, 0);
        bodyPivot.add(p);
        limbPivots.push(p);
      }
    } else if (archetype === 'goblin' || archetype === 'orc' || archetype === 'skeleton' || archetype === 'death_knight') {
      // Bipedal monster warriors scaled & styled per archetype
      const isGoblin = archetype === 'goblin';
      const isSkeleton = archetype === 'skeleton';
      const isOrc = archetype === 'orc';
      const isDK = archetype === 'death_knight';

      const heightScale = isGoblin ? 0.84 : isSkeleton ? 1.0 : isOrc ? 1.24 : 1.42;
      bodyPivot.scale.setScalar(heightScale);

      const skinMat = isGoblin
        ? this.goblinSkinMat
        : isSkeleton
          ? this.boneMat
          : isOrc
            ? this.orcSkinMat
            : this.frostArmorMat;
      const armorMat = isDK ? this.frostArmorMat : this.ironPlateMat;

      // Legs [0]=L, [1]=R
      for (const s of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(s * 0.26, 1.08, 0);
        addPart(leg, new THREE.CylinderGeometry(0.16, 0.13, 1.02, 7), isSkeleton ? this.boneMat : armorMat, 0, -0.51, 0);
        addPart(leg, new THREE.BoxGeometry(0.26, 0.22, 0.36), armorMat, 0, -0.96, 0.05);
        bodyPivot.add(leg);
        limbPivots.push(leg);
      }

      // Torso
      const torsoW = isOrc || isDK ? 0.54 : 0.4;
      addPart(bodyPivot, new THREE.CylinderGeometry(torsoW, torsoW * 0.82, 1.08, 8), isOrc || isGoblin ? skinMat : armorMat, 0, 1.64, 0);
      if (isGoblin) {
        // Golden treasure sack strapped to back
        addPart(bodyPivot, new THREE.SphereGeometry(0.45, 9, 8), this.goldSackMat, 0, 1.65, -0.45);
      }
      if (isDK) {
        addPart(bodyPivot, new THREE.OctahedronGeometry(0.26, 0), this.frostGlowMat, 0, 1.72, 0.42);
      }
      if (isOrc || isDK) {
        for (const s of [-1, 1]) {
          addPart(bodyPivot, new THREE.SphereGeometry(0.28, 8, 6), armorMat, s * 0.62, 2.08, 0);
          addPart(bodyPivot, new THREE.ConeGeometry(0.1, 0.36, 5), isDK ? this.frostGlowMat : this.hornMat, s * 0.66, 2.34, 0);
        }
      }

      // Head
      headPivot.position.set(0, 2.24, 0);
      bodyPivot.add(headPivot);
      addPart(headPivot, new THREE.SphereGeometry(0.34, 10, 10), skinMat, 0, 0.24, 0);
      for (const s of [-1, 1]) {
        addPart(headPivot, new THREE.SphereGeometry(0.07, 6, 6), isDK ? this.frostGlowMat : this.eyeRedMat, s * 0.13, 0.26, 0.3);
        if (isGoblin) {
          const ear = addPart(headPivot, new THREE.ConeGeometry(0.1, 0.42, 5), skinMat, s * 0.38, 0.28, 0);
          ear.rotation.z = s * -1.1;
        }
        if (isOrc || isDK) {
          const horn = addPart(headPivot, new THREE.ConeGeometry(0.08, 0.42, 5), isDK ? this.frostGlowMat : this.hornMat, s * 0.24, 0.56, 0.05);
          horn.rotation.z = s * -0.42;
        }
      }

      // Arms [2]=L, [3]=R + weapon
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(s * (torsoW + 0.14), 2.02, 0);
        addPart(arm, new THREE.CylinderGeometry(0.13, 0.11, 0.88, 7), skinMat, 0, -0.4, 0);
        if (s === 1) {
          // Right hand weapon (Dagger / Scimitar / Cleaver / Frost Runeblade)
          const bladeMat = isDK ? this.frostGlowMat : this.ironPlateMat;
          const bLen = isDK ? 1.45 : isOrc ? 1.15 : 0.92;
          const bWid = isOrc ? 0.26 : 0.12;
          const blade = addPart(arm, new THREE.BoxGeometry(0.06, bLen, bWid), bladeMat, 0, -0.78, 0.48);
          blade.rotation.x = Math.PI * 0.42;
        } else if (isSkeleton || isDK) {
          const buckler = addPart(arm, new THREE.CylinderGeometry(0.42, 0.42, 0.08, 10), armorMat, -0.1, -0.52, 0.22);
          buckler.rotation.z = Math.PI / 2;
        }
        bodyPivot.add(arm);
        limbPivots.push(arm);
      }
    } else {
      // WORLD BOSS: Drago Winged Crystal-Drake Colossus (standing towering beast)
      bodyPivot.scale.setScalar(1.38);

      // Massive clawed hind legs [0]=L, [1]=R
      for (const s of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(s * 0.68, 1.65, -0.15);
        addPart(leg, new THREE.CylinderGeometry(0.36, 0.28, 1.55, 8), this.bossScaleMat, 0, -0.75, 0);
        addPart(leg, new THREE.BoxGeometry(0.55, 0.35, 0.72), this.ironPlateMat, 0, -1.48, 0.18);
        bodyPivot.add(leg);
        limbPivots.push(leg);
      }

      // Armored draconic torso & glowing magma crystal core
      addPart(bodyPivot, new THREE.CylinderGeometry(0.95, 0.82, 2.2, 10), this.bossScaleMat, 0, 2.55, 0);
      addPart(bodyPivot, new THREE.OctahedronGeometry(0.52, 0), this.bossCoreMat, 0, 2.6, 0.86);

      // Spiked tail
      tailPivot = new THREE.Group();
      tailPivot.position.set(0, 1.75, -0.95);
      const tSeg = addPart(tailPivot, new THREE.ConeGeometry(0.38, 2.6, 7), this.bossScaleMat, 0, -0.45, -1.15);
      tSeg.rotation.x = -Math.PI * 0.62;
      bodyPivot.add(tailPivot);

      // Horned drake head
      headPivot.position.set(0, 3.85, 0.35);
      bodyPivot.add(headPivot);
      addPart(headPivot, new THREE.BoxGeometry(0.86, 0.78, 1.15), this.bossScaleMat, 0, 0.28, 0.36);
      for (const s of [-1, 1]) {
        const horn = addPart(headPivot, new THREE.ConeGeometry(0.18, 1.25, 6), this.hornMat, s * 0.42, 0.88, -0.1);
        horn.rotation.z = s * -0.45;
        horn.rotation.x = -0.35;
        addPart(headPivot, new THREE.SphereGeometry(0.11, 6, 6), this.bossCoreMat, s * 0.26, 0.36, 0.94);
      }

      // Clawed fore-arms [2]=L, [3]=R
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(s * 1.12, 3.25, 0.15);
        addPart(arm, new THREE.CylinderGeometry(0.24, 0.18, 1.35, 7), this.bossScaleMat, 0, -0.62, 0);
        addPart(arm, new THREE.ConeGeometry(0.18, 0.55, 5), this.hornMat, 0, -1.35, 0.22);
        bodyPivot.add(arm);
        limbPivots.push(arm);
      }

      // Articulated Dragon Wings
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.lineTo(2.4, 1.5);
      wingShape.lineTo(2.8, -0.2);
      wingShape.lineTo(1.3, -0.8);
      wingShape.closePath();
      const wingGeo = new THREE.ShapeGeometry(wingShape);

      wingLPivot = new THREE.Group();
      wingLPivot.position.set(-0.75, 3.15, -0.6);
      const wL = addPart(wingLPivot, wingGeo, this.bossWingMat, 0, 0, 0);
      wL.rotation.y = Math.PI;
      bodyPivot.add(wingLPivot);

      wingRPivot = new THREE.Group();
      wingRPivot.position.set(0.75, 3.15, -0.6);
      addPart(wingRPivot, wingGeo.clone(), this.bossWingMat, 0, 0, 0);
      bodyPivot.add(wingRPivot);
    }

    const inst: Monster3DInstance = {
      archetype,
      group,
      proceduralRoot,
      customModelSlot,
      bodyPivot,
      headPivot,
      tailPivot,
      wingLPivot,
      wingRPivot,
      limbPivots,
      isQuadruped,
      mixer: null,
      clipsByMode: {},
      activeAction: null,
      activeClipMode: 'idle',
      phase: this.instances.length * 0.87,
    };
    this.instances.push(inst);

    const custom = this.customTemplates[archetype];
    if (custom?.root) {
      this.attachCustomToInstance(inst, custom.root, custom.animations);
    }
    return inst;
  }

  private attachCustomToInstance(
    inst: Monster3DInstance,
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
      const idleClip = animations.find((c) => /idle|stand|breath/i.test(c.name)) ?? animations[0];
      const moveClip =
        animations.find((c) => /walk|run|patrol|chase|move/i.test(c.name)) ?? idleClip;
      const atkClip =
        animations.find((c) => /attack|bite|claw|strike|roar/i.test(c.name)) ?? moveClip;

      const idleAct = mixer.clipAction(idleClip);
      const moveAct = moveClip === idleClip ? idleAct : mixer.clipAction(moveClip);
      const atkAct =
        atkClip === idleClip ? idleAct : atkClip === moveClip ? moveAct : mixer.clipAction(atkClip);

      inst.clipsByMode = {
        idle: idleAct,
        patrol: moveAct,
        chase: moveAct,
        return: moveAct,
        attack: atkAct,
      };
      idleAct.play();
      inst.activeAction = idleAct;
      inst.activeClipMode = 'idle';
      mixer.update(inst.phase * 0.3);
      inst.mixer = mixer;
    }
  }

  private clearCustomOnInstance(inst: Monster3DInstance): void {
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
    archetype: MonsterArchetypeKey,
    templateRoot: THREE.Group | null,
    animations: THREE.AnimationClip[] = []
  ): void {
    for (let i = 0; i < this.instances.length; i++) {
      if (this.instances[i].archetype === archetype) {
        this.clearCustomOnInstance(this.instances[i]);
      }
    }
    const prev = this.customTemplates[archetype]?.root;
    if (prev && prev !== templateRoot) {
      disposeNormalized3DSubtree(prev);
    }
    this.customTemplates[archetype] = {
      root: templateRoot,
      animations: templateRoot ? [...animations] : [],
    };
    if (templateRoot) {
      for (let i = 0; i < this.instances.length; i++) {
        if (this.instances[i].archetype === archetype) {
          this.attachCustomToInstance(this.instances[i], templateRoot, animations);
        }
      }
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.instances.length; i++) {
      this.clearCustomOnInstance(this.instances[i]);
    }
    this.instances.length = 0;
    (Object.keys(this.customTemplates) as MonsterArchetypeKey[]).forEach((k) => {
      const r = this.customTemplates[k]?.root;
      if (r) disposeNormalized3DSubtree(r);
      delete this.customTemplates[k];
    });
    for (let i = 0; i < this.geometries.length; i++) this.geometries[i].dispose();
    for (let i = 0; i < this.materials.length; i++) this.materials[i].dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}

export function updateMonster3DRig(
  inst: Monster3DInstance,
  elapsed: number,
  delta: number,
  mode: MonsterAnimMode
): void {
  if (inst.customModelSlot.visible) {
    if (inst.mixer) {
      if (inst.activeClipMode !== mode) {
        const nextAct = inst.clipsByMode[mode] ?? inst.clipsByMode.idle ?? null;
        if (nextAct && nextAct !== inst.activeAction) {
          inst.activeAction?.fadeOut(0.18);
          nextAct.reset().fadeIn(0.18).play();
          inst.activeAction = nextAct;
        }
        inst.activeClipMode = mode;
      }
      inst.mixer.update(delta);
    } else {
      const freq = mode === 'chase' ? 11.0 : mode === 'attack' ? 9.0 : mode === 'patrol' ? 5.5 : 2.0;
      const t = elapsed * freq + inst.phase;
      inst.customModelSlot.position.y =
        mode === 'chase' || mode === 'patrol' ? Math.abs(Math.sin(t)) * 0.2 : 0;
      inst.customModelSlot.rotation.x = mode === 'attack' ? Math.sin(t) * 0.16 : 0;
    }
    return;
  }

  const speed = mode === 'chase' ? 11.5 : mode === 'attack' ? 9.5 : mode === 'patrol' || mode === 'return' ? 6.2 : 2.2;
  const t = elapsed * speed + inst.phase;

  if (inst.wingLPivot && inst.wingRPivot) {
    const flap = Math.sin(elapsed * (mode === 'attack' ? 7.5 : 3.8) + inst.phase) * 0.42;
    inst.wingLPivot.rotation.y = 0.25 + flap;
    inst.wingRPivot.rotation.y = -0.25 - flap;
  }

  if (inst.tailPivot) {
    inst.tailPivot.rotation.y = Math.sin(elapsed * 3.4 + inst.phase) * 0.22;
  }

  if (inst.isQuadruped) {
    const moving = mode === 'patrol' || mode === 'chase' || mode === 'return';
    const amp = moving ? (mode === 'chase' ? 0.68 : 0.46) : 0;
    if (inst.limbPivots.length >= 4) {
      inst.limbPivots[0].rotation.x = Math.sin(t) * amp;
      inst.limbPivots[1].rotation.x = Math.sin(t + 0.5) * amp;
      inst.limbPivots[2].rotation.x = Math.sin(t + Math.PI) * amp;
      inst.limbPivots[3].rotation.x = Math.sin(t + Math.PI + 0.5) * amp;
    }
    inst.bodyPivot.position.y = moving ? Math.abs(Math.sin(t)) * 0.18 : 0;
    inst.bodyPivot.rotation.x = mode === 'attack' ? Math.sin(t) * 0.22 : 0;
    inst.headPivot.rotation.x = Math.sin(elapsed * 2.3 + inst.phase) * 0.08;
    return;
  }

  // Bipeds (Goblin, Skeleton, Orc, Death Knight, Drago Boss)
  const moving = mode === 'patrol' || mode === 'chase' || mode === 'return';
  const legAmp = moving ? 0.55 : 0;
  if (inst.limbPivots.length >= 4) {
    inst.limbPivots[0].rotation.x = Math.sin(t) * legAmp;
    inst.limbPivots[1].rotation.x = -Math.sin(t) * legAmp;
    if (mode === 'attack') {
      inst.limbPivots[2].rotation.x = -0.75;
      inst.limbPivots[3].rotation.x = -1.25 + Math.sin(t) * 0.95;
    } else if (moving) {
      inst.limbPivots[2].rotation.x = -Math.sin(t) * 0.45;
      inst.limbPivots[3].rotation.x = Math.sin(t) * 0.45;
    } else {
      const br = Math.sin(elapsed * 2.1 + inst.phase);
      inst.limbPivots[2].rotation.x = -0.15 + br * 0.04;
      inst.limbPivots[3].rotation.x = -0.25 - br * 0.04;
    }
  }
  inst.bodyPivot.position.y = moving ? Math.abs(Math.sin(t)) * 0.14 : 0;
  inst.headPivot.rotation.y = mode === 'idle' || mode === 'patrol' ? Math.sin(elapsed * 1.4 + inst.phase) * 0.16 : 0;
}
