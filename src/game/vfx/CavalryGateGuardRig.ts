import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type GateGuardFaction = 'my' | 'alliance' | 'enemy';

export type CavalryAnimMode = 'idle' | 'walk' | 'attack' | 'mine' | 'rally';

export interface CavalryGateGuardInstance {
  group: THREE.Group;
  proceduralRoot: THREE.Group;
  bodyBobGroup: THREE.Group;
  customModelSlot: THREE.Group;
  legPivots: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  legRestTilts: [number, number, number, number];
  headNeckPivot: THREE.Group;
  tailPivot: THREE.Group;
  riderTorsoPivot: THREE.Group;
  lanceArmPivot: THREE.Group;
  lancePennant: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  clipsByMode: Partial<Record<CavalryAnimMode, THREE.AnimationAction>>;
  activeAction: THREE.AnimationAction | null;
  activeClipMode: CavalryAnimMode;
  phase: number;
}

export function normalizeCustomCavalryScene(modelRoot: THREE.Object3D, maxAniso = 1): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = 'CustomCavalryGlbNormalized';
  wrapper.add(modelRoot);

  wrapper.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(wrapper);
  if (box.isEmpty()) {
    throw new Error('The cavalry GLB contains no visible 3D mesh geometry.');
  }

  const size = new THREE.Vector3();
  box.getSize(size);
  // If an external horse/cavalry GLB was authored sideways (longer on X than Z), align its long axis along +Z
  if (size.x > size.z * 1.25) {
    modelRoot.rotation.y += Math.PI / 2;
    wrapper.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(wrapper);
    box.getSize(size);
  }

  const horiz = Math.max(size.x, size.z, 0.001);
  // Canonical mounted gate cavalry height ~2.85 local units (scaled by ~0.85..1.26 in scenes)
  const targetHeight = 2.85;
  let uniformScale = targetHeight / Math.max(size.y, horiz * 0.72, 0.001);
  if (horiz * uniformScale > 3.25) {
    uniformScale = 3.25 / horiz;
  }
  modelRoot.scale.multiplyScalar(uniformScale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(wrapper);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  modelRoot.position.x -= scaledCenter.x;
  modelRoot.position.z -= scaledCenter.z;
  modelRoot.position.y -= scaledBox.min.y;

  wrapper.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (!mesh.geometry.attributes.normal) {
        mesh.geometry.computeVertexNormals();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const nextMats: THREE.Material[] = [];
      let replaced = false;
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
          const bronzeArmorMat = new THREE.MeshStandardMaterial({
            color: 0xb08d57,
            roughness: 0.48,
            metalness: 0.45,
            envMapIntensity: 0.65,
          });
          if (m) m.dispose();
          nextMats.push(bronzeArmorMat);
          replaced = true;
        } else {
          if ('envMapIntensity' in m) {
            m.envMapIntensity = Math.max(0.6, m.envMapIntensity ?? 0.65);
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
      if (replaced) {
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      }
    }
  });

  return wrapper;
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !geos.has(mesh.geometry)) {
      geos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mArr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mArr.length; i++) {
        const mat = mArr[i];
        if (mats.has(mat)) continue;
        mats.add(mat);
        const rec = mat as unknown as Record<string, unknown>;
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap']) {
          const val = rec[key];
          if (val && typeof val === 'object' && 'isTexture' in val) {
            const tex = val as THREE.Texture;
            if (!texs.has(tex)) {
              texs.add(tex);
              tex.dispose();
            }
          }
        }
        mat.dispose();
      }
    }
  });
}

const FACTION_ACCENTS: Record<
  GateGuardFaction,
  {
    drapeHex: number;
    horseCoatHex: number;
    maneHex: number;
    crestHex: number;
    shieldTrimHex: number;
  }
> = {
  my: {
    drapeHex: 0x059669, // Royal Himalayan Emerald
    horseCoatHex: 0x6b3e26, // Rich Chestnut Bay Warhorse
    maneHex: 0x1c1410,
    crestHex: 0xdc2626, // Crimson War Plume
    shieldTrimHex: 0xeab308,
  },
  alliance: {
    drapeHex: 0x1d4ed8, // Allied Royal Blue
    horseCoatHex: 0x7c4a2d, // Warm Bay Charger
    maneHex: 0x261a14,
    crestHex: 0x38bdf8,
    shieldTrimHex: 0xcbd5e1,
  },
  enemy: {
    drapeHex: 0x991b1b, // Crimson Citadel Red
    horseCoatHex: 0x27201d, // Black Destrier
    maneHex: 0x110e0d,
    crestHex: 0xf97316,
    shieldTrimHex: 0xb91c1c,
  },
};

/**
 * Shared-geometry, shared-material 3D Mounted Thakuri Cavalry Gate Guard factory.
 * Safely scales to 34+ gate guards across all mainland castles + Inside Kingdom
 * without duplicating geometries, textures, or AnimationMixers.
 */
export class CavalryGateGuardFactory {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly instances: CavalryGateGuardInstance[] = [];
  private customTemplateRoot: THREE.Group | null = null;
  private customAnimations: THREE.AnimationClip[] = [];

  private readonly steelArmorMat: THREE.MeshStandardMaterial;
  private readonly darkIronMat: THREE.MeshStandardMaterial;
  private readonly goldTrimMat: THREE.MeshStandardMaterial;
  private readonly leatherMat: THREE.MeshStandardMaterial;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly woodShaftMat: THREE.MeshStandardMaterial;
  private readonly shieldFaceMat: THREE.MeshStandardMaterial;
  private readonly hoofMat: THREE.MeshStandardMaterial;

  private readonly factionMats: Record<
    GateGuardFaction,
    {
      drape: THREE.MeshStandardMaterial;
      horse: THREE.MeshStandardMaterial;
      mane: THREE.MeshStandardMaterial;
      crest: THREE.MeshStandardMaterial;
      shieldTrim: THREE.MeshStandardMaterial;
    }
  >;

  // Shared geometries (horse + armored rider + lance + shield + khukuri)
  private readonly horseBarrelGeo: THREE.BufferGeometry;
  private readonly horseChestGeo: THREE.BufferGeometry;
  private readonly horseRumpGeo: THREE.BufferGeometry;
  private readonly horseNeckGeo: THREE.BufferGeometry;
  private readonly horseHeadGeo: THREE.BufferGeometry;
  private readonly horseMuzzleGeo: THREE.BufferGeometry;
  private readonly horseEarGeo: THREE.BufferGeometry;
  private readonly horseManeGeo: THREE.BufferGeometry;
  private readonly horseTailGeo: THREE.BufferGeometry;
  private readonly horseUpperLegGeo: THREE.BufferGeometry;
  private readonly horseLowerLegGeo: THREE.BufferGeometry;
  private readonly horseHoofGeo: THREE.BufferGeometry;
  private readonly saddleClothGeo: THREE.BufferGeometry;
  private readonly saddleSeatGeo: THREE.BufferGeometry;
  private readonly chanfronGeo: THREE.BufferGeometry;

  private readonly riderLegGeo: THREE.BufferGeometry;
  private readonly riderTorsoGeo: THREE.BufferGeometry;
  private readonly riderCloakGeo: THREE.BufferGeometry;
  private readonly riderPauldronGeo: THREE.BufferGeometry;
  private readonly riderArmGeo: THREE.BufferGeometry;
  private readonly riderHeadGeo: THREE.BufferGeometry;
  private readonly riderHelmGeo: THREE.BufferGeometry;
  private readonly riderHelmRimGeo: THREE.BufferGeometry;
  private readonly riderPlumeGeo: THREE.BufferGeometry;
  private readonly lanceShaftGeo: THREE.BufferGeometry;
  private readonly lanceCollarGeo: THREE.BufferGeometry;
  private readonly lanceBladeGeo: THREE.BufferGeometry;
  private readonly lancePennantGeo: THREE.BufferGeometry;
  private readonly shieldBodyGeo: THREE.BufferGeometry;
  private readonly shieldRimGeo: THREE.BufferGeometry;
  private readonly shieldBossGeo: THREE.BufferGeometry;
  private readonly khukuriScabbardGeo: THREE.BufferGeometry;
  private readonly khukuriHiltGeo: THREE.BufferGeometry;
  private readonly lanceCrossGuardGeo: THREE.BufferGeometry;

  constructor() {
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    this.steelArmorMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.34,
        metalness: 0.78,
        envMapIntensity: 0.55,
      })
    );
    this.darkIronMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.45,
        metalness: 0.68,
        envMapIntensity: 0.4,
      })
    );
    this.goldTrimMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xeab308,
        roughness: 0.28,
        metalness: 0.85,
        envMapIntensity: 0.65,
      })
    );
    this.leatherMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x452719,
        roughness: 0.82,
        metalness: 0.08,
        envMapIntensity: 0.22,
      })
    );
    this.skinMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xd49a6a,
        roughness: 0.76,
        metalness: 0.04,
        envMapIntensity: 0.2,
      })
    );
    this.woodShaftMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c3a21,
        roughness: 0.84,
        metalness: 0.05,
        envMapIntensity: 0.22,
      })
    );
    this.shieldFaceMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x292524,
        roughness: 0.56,
        metalness: 0.42,
        envMapIntensity: 0.35,
      })
    );
    this.hoofMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x171717,
        roughness: 0.65,
        metalness: 0.2,
        envMapIntensity: 0.2,
      })
    );

    const makeFactionPack = (f: GateGuardFaction) => {
      const cfg = FACTION_ACCENTS[f];
      return {
        drape: regMat(
          new THREE.MeshStandardMaterial({
            color: cfg.drapeHex,
            roughness: 0.72,
            metalness: 0.12,
            side: THREE.DoubleSide,
            envMapIntensity: 0.25,
          })
        ),
        horse: regMat(
          new THREE.MeshStandardMaterial({
            color: cfg.horseCoatHex,
            roughness: 0.66,
            metalness: 0.06,
            envMapIntensity: 0.25,
          })
        ),
        mane: regMat(
          new THREE.MeshStandardMaterial({
            color: cfg.maneHex,
            roughness: 0.9,
            metalness: 0.02,
            envMapIntensity: 0.15,
          })
        ),
        crest: regMat(
          new THREE.MeshStandardMaterial({
            color: cfg.crestHex,
            roughness: 0.62,
            metalness: 0.14,
            side: THREE.DoubleSide,
            envMapIntensity: 0.28,
          })
        ),
        shieldTrim: regMat(
          new THREE.MeshStandardMaterial({
            color: cfg.shieldTrimHex,
            roughness: 0.32,
            metalness: 0.8,
            envMapIntensity: 0.55,
          })
        ),
      };
    };

    this.factionMats = {
      my: makeFactionPack('my'),
      alliance: makeFactionPack('alliance'),
      enemy: makeFactionPack('enemy'),
    };

    // Horse geometries (local scale: horse stands ~1.48 units at withers, ~2.35 units nose-to-tail)
    this.horseBarrelGeo = regGeo(new THREE.CapsuleGeometry(0.36, 0.92, 6, 10));
    this.horseBarrelGeo.rotateX(Math.PI / 2);

    this.horseChestGeo = regGeo(new THREE.SphereGeometry(0.38, 10, 8));
    this.horseChestGeo.scale(0.95, 1.05, 1.05);

    this.horseRumpGeo = regGeo(new THREE.SphereGeometry(0.37, 10, 8));
    this.horseRumpGeo.scale(0.95, 1.0, 1.08);

    this.horseNeckGeo = regGeo(new THREE.CylinderGeometry(0.17, 0.27, 0.78, 8));
    this.horseHeadGeo = regGeo(new THREE.BoxGeometry(0.24, 0.28, 0.48));
    this.horseMuzzleGeo = regGeo(new THREE.CylinderGeometry(0.09, 0.13, 0.28, 7));
    this.horseMuzzleGeo.rotateX(Math.PI / 2);
    this.horseEarGeo = regGeo(new THREE.ConeGeometry(0.045, 0.14, 5));
    this.horseManeGeo = regGeo(new THREE.BoxGeometry(0.09, 0.72, 0.16));

    this.horseTailGeo = regGeo(new THREE.ConeGeometry(0.11, 0.82, 7));
    this.horseTailGeo.translate(0, -0.38, 0);

    this.horseUpperLegGeo = regGeo(new THREE.CylinderGeometry(0.11, 0.08, 0.56, 7));
    this.horseLowerLegGeo = regGeo(new THREE.CylinderGeometry(0.075, 0.06, 0.52, 7));
    this.horseHoofGeo = regGeo(new THREE.CylinderGeometry(0.075, 0.09, 0.11, 7));

    this.saddleClothGeo = regGeo(new THREE.BoxGeometry(0.84, 0.52, 0.92));
    this.saddleSeatGeo = regGeo(new THREE.BoxGeometry(0.54, 0.16, 0.58));
    this.chanfronGeo = regGeo(new THREE.BoxGeometry(0.21, 0.1, 0.44));

    // Rider geometries
    this.riderLegGeo = regGeo(new THREE.CylinderGeometry(0.1, 0.08, 0.64, 7));
    this.riderTorsoGeo = regGeo(new THREE.CylinderGeometry(0.24, 0.2, 0.62, 8));
    this.riderCloakGeo = regGeo(new THREE.BoxGeometry(0.46, 0.74, 0.07));
    this.riderPauldronGeo = regGeo(new THREE.SphereGeometry(0.13, 8, 6));
    this.riderArmGeo = regGeo(new THREE.CylinderGeometry(0.075, 0.065, 0.46, 7));
    this.riderHeadGeo = regGeo(new THREE.SphereGeometry(0.16, 9, 8));
    this.riderHelmGeo = regGeo(new THREE.ConeGeometry(0.2, 0.34, 8));
    this.riderHelmRimGeo = regGeo(new THREE.CylinderGeometry(0.21, 0.22, 0.07, 10));
    this.riderPlumeGeo = regGeo(new THREE.ConeGeometry(0.075, 0.34, 6));

    // War Lance / Spear + Cross-Guard + Pennant + Round Shield + Waist Khukuri
    this.lanceShaftGeo = regGeo(new THREE.CylinderGeometry(0.042, 0.046, 3.45, 7));
    this.lanceCollarGeo = regGeo(new THREE.CylinderGeometry(0.068, 0.052, 0.14, 8));
    this.lanceCrossGuardGeo = regGeo(new THREE.BoxGeometry(0.24, 0.055, 0.07));
    this.lanceBladeGeo = regGeo(new THREE.ConeGeometry(0.105, 0.56, 4));
    this.lancePennantGeo = regGeo(new THREE.PlaneGeometry(0.74, 0.38));
    this.lancePennantGeo.translate(0.37, 0, 0);

    this.shieldBodyGeo = regGeo(new THREE.CylinderGeometry(0.41, 0.41, 0.065, 14));
    this.shieldBodyGeo.rotateX(Math.PI / 2);
    this.shieldRimGeo = regGeo(new THREE.TorusGeometry(0.41, 0.042, 6, 16));
    this.shieldBossGeo = regGeo(new THREE.SphereGeometry(0.115, 8, 6));
    this.khukuriScabbardGeo = regGeo(new THREE.BoxGeometry(0.085, 0.11, 0.52));
    this.khukuriHiltGeo = regGeo(new THREE.CylinderGeometry(0.045, 0.036, 0.22, 6));
    this.khukuriHiltGeo.rotateX(Math.PI / 2);
  }

  public createGuard(faction: GateGuardFaction, scale = 1.0): CavalryGateGuardInstance {
    const fMats = this.factionMats[faction];
    const root = new THREE.Group();
    root.scale.setScalar(scale);

    const proceduralRoot = new THREE.Group();
    root.add(proceduralRoot);

    const bodyBobGroup = new THREE.Group();
    proceduralRoot.add(bodyBobGroup);

    const customModelSlot = new THREE.Group();
    customModelSlot.visible = false;
    root.add(customModelSlot);

    // 1. Horse body centered so hooves rest cleanly at y = 0
    const barrel = new THREE.Mesh(this.horseBarrelGeo, fMats.horse);
    barrel.position.set(0, 1.24, 0);
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    bodyBobGroup.add(barrel);

    const chest = new THREE.Mesh(this.horseChestGeo, fMats.horse);
    chest.position.set(0, 1.26, 0.54);
    chest.castShadow = true;
    bodyBobGroup.add(chest);

    const rump = new THREE.Mesh(this.horseRumpGeo, fMats.horse);
    rump.position.set(0, 1.24, -0.52);
    rump.castShadow = true;
    bodyBobGroup.add(rump);

    // Decorative Royal Caparison / Saddlecloth + War Saddle
    const saddleCloth = new THREE.Mesh(this.saddleClothGeo, fMats.drape);
    saddleCloth.position.set(0, 1.33, -0.02);
    saddleCloth.castShadow = true;
    bodyBobGroup.add(saddleCloth);

    const saddleSeat = new THREE.Mesh(this.saddleSeatGeo, this.leatherMat);
    saddleSeat.position.set(0, 1.59, -0.02);
    saddleSeat.castShadow = true;
    bodyBobGroup.add(saddleSeat);

    // 4 Articulated Grounded Horse Legs (Front Left/Right, Rear Left/Right) pivoted at hip/shoulder (y = 1.08)
    const legSpecs: Array<[number, number, number]> = [
      [-0.22, 0.54, 0.04],
      [0.22, 0.54, -0.03],
      [-0.22, -0.52, -0.03],
      [0.22, -0.52, 0.03],
    ];
    const legPivotsList: THREE.Group[] = [];
    const legRestTiltsList: number[] = [];
    for (let i = 0; i < legSpecs.length; i++) {
      const [lx, lz, tilt] = legSpecs[i];
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, 1.08, lz);
      legPivot.rotation.x = tilt;
      bodyBobGroup.add(legPivot);
      legPivotsList.push(legPivot);
      legRestTiltsList.push(tilt);

      const upper = new THREE.Mesh(this.horseUpperLegGeo, fMats.horse);
      upper.position.set(0, -0.24, 0);
      upper.castShadow = true;
      legPivot.add(upper);

      const lower = new THREE.Mesh(this.horseLowerLegGeo, fMats.horse);
      lower.position.set(0, -0.74, 0);
      lower.castShadow = true;
      legPivot.add(lower);

      const hoof = new THREE.Mesh(this.horseHoofGeo, this.hoofMat);
      hoof.position.set(0, -1.025, 0);
      hoof.castShadow = true;
      legPivot.add(hoof);
    }

    // Horse Neck, Armored Chanfron, Head, Ears & Flowing Mane (articulated pivot for subtle head nod)
    const headNeckPivot = new THREE.Group();
    headNeckPivot.position.set(0, 1.38, 0.66);
    bodyBobGroup.add(headNeckPivot);

    const neck = new THREE.Mesh(this.horseNeckGeo, fMats.horse);
    neck.position.set(0, 0.32, 0.22);
    neck.rotation.x = 0.55;
    neck.castShadow = true;
    headNeckPivot.add(neck);

    const mane = new THREE.Mesh(this.horseManeGeo, fMats.mane);
    mane.position.set(0, 0.4, 0.1);
    mane.rotation.x = 0.55;
    headNeckPivot.add(mane);

    const head = new THREE.Mesh(this.horseHeadGeo, fMats.horse);
    head.position.set(0, 0.66, 0.46);
    head.rotation.x = 0.48;
    head.castShadow = true;
    headNeckPivot.add(head);

    const chanfron = new THREE.Mesh(this.chanfronGeo, this.steelArmorMat);
    chanfron.position.set(0, 0.77, 0.48);
    chanfron.rotation.x = 0.48;
    chanfron.castShadow = true;
    headNeckPivot.add(chanfron);

    const muzzle = new THREE.Mesh(this.horseMuzzleGeo, fMats.horse);
    muzzle.position.set(0, 0.52, 0.7);
    muzzle.rotation.x = 0.45;
    headNeckPivot.add(muzzle);

    for (const ex of [-0.085, 0.085]) {
      const ear = new THREE.Mesh(this.horseEarGeo, fMats.horse);
      ear.position.set(ex, 0.88, 0.36);
      ear.rotation.x = 0.25;
      headNeckPivot.add(ear);
    }

    // Articulated Horse Tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 1.34, -0.84);
    tailPivot.rotation.x = 0.28;
    bodyBobGroup.add(tailPivot);

    const tail = new THREE.Mesh(this.horseTailGeo, fMats.mane);
    tail.castShadow = true;
    tailPivot.add(tail);

    // 2. Armored Thakuri Warrior Rider Seated in Saddle
    const riderSeat = new THREE.Group();
    riderSeat.position.set(0, 1.66, -0.02);
    bodyBobGroup.add(riderSeat);

    // Rider Stirrup Legs
    for (const side of [-1, 1]) {
      const rLeg = new THREE.Mesh(this.riderLegGeo, this.darkIronMat);
      rLeg.position.set(side * 0.34, -0.22, 0.08);
      rLeg.rotation.z = side * 0.16;
      rLeg.rotation.x = -0.18;
      rLeg.castShadow = true;
      riderSeat.add(rLeg);
    }

    // Waist Khukuri Scabbard & Curved Hilt on Left Hip
    const khukuri = new THREE.Mesh(this.khukuriScabbardGeo, this.leatherMat);
    khukuri.position.set(-0.29, 0.05, 0.14);
    khukuri.rotation.x = 0.34;
    khukuri.rotation.y = 0.26;
    riderSeat.add(khukuri);

    const khukuriHilt = new THREE.Mesh(this.khukuriHiltGeo, this.goldTrimMat);
    khukuriHilt.position.set(-0.24, 0.14, 0.37);
    khukuriHilt.rotation.x = 0.34;
    khukuriHilt.rotation.y = 0.26;
    riderSeat.add(khukuriHilt);

    // Articulated Rider Upper Torso + Cloak + Helm + Weapons
    const riderTorsoPivot = new THREE.Group();
    riderTorsoPivot.position.set(0, 0.02, 0);
    riderSeat.add(riderTorsoPivot);

    const torso = new THREE.Mesh(this.riderTorsoGeo, this.steelArmorMat);
    torso.position.set(0, 0.32, 0);
    torso.castShadow = true;
    riderTorsoPivot.add(torso);

    const cloak = new THREE.Mesh(this.riderCloakGeo, fMats.drape);
    cloak.position.set(0, 0.26, -0.26);
    cloak.rotation.x = 0.22;
    cloak.castShadow = true;
    riderTorsoPivot.add(cloak);

    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(this.riderPauldronGeo, this.goldTrimMat);
      pauldron.position.set(side * 0.29, 0.56, 0);
      pauldron.castShadow = true;
      riderTorsoPivot.add(pauldron);
    }

    const rHead = new THREE.Mesh(this.riderHeadGeo, this.skinMat);
    rHead.position.set(0, 0.78, 0.02);
    rHead.castShadow = true;
    riderTorsoPivot.add(rHead);

    const helmRim = new THREE.Mesh(this.riderHelmRimGeo, this.goldTrimMat);
    helmRim.position.set(0, 0.86, 0.02);
    riderTorsoPivot.add(helmRim);

    const helm = new THREE.Mesh(this.riderHelmGeo, this.steelArmorMat);
    helm.position.set(0, 1.02, 0.02);
    helm.castShadow = true;
    riderTorsoPivot.add(helm);

    const plume = new THREE.Mesh(this.riderPlumeGeo, fMats.crest);
    plume.position.set(0, 1.18, -0.04);
    plume.rotation.x = -0.35;
    plume.castShadow = true;
    riderTorsoPivot.add(plume);

    // Left Arm + Embossed War Shield angled cleanly outward for isometric visibility
    const shieldArm = new THREE.Group();
    shieldArm.position.set(-0.33, 0.52, 0.05);
    shieldArm.rotation.x = -0.48;
    shieldArm.rotation.y = 0.28;
    riderTorsoPivot.add(shieldArm);

    const lArmMesh = new THREE.Mesh(this.riderArmGeo, this.steelArmorMat);
    lArmMesh.position.set(0, -0.18, 0.12);
    lArmMesh.rotation.x = 0.45;
    lArmMesh.castShadow = true;
    shieldArm.add(lArmMesh);

    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(-0.14, -0.2, 0.3);
    shieldGroup.rotation.y = -0.28;
    shieldArm.add(shieldGroup);

    const shieldBody = new THREE.Mesh(this.shieldBodyGeo, this.shieldFaceMat);
    shieldBody.castShadow = true;
    shieldGroup.add(shieldBody);

    const shieldRim = new THREE.Mesh(this.shieldRimGeo, fMats.shieldTrim);
    shieldGroup.add(shieldRim);

    const shieldBoss = new THREE.Mesh(this.shieldBossGeo, this.goldTrimMat);
    shieldBoss.position.z = 0.045;
    shieldGroup.add(shieldBoss);

    // Right Arm + Tall Steel-Tipped War Lance, Cross-Guard & Fluttering Pennant
    const lanceArmPivot = new THREE.Group();
    lanceArmPivot.position.set(0.35, 0.52, 0.05);
    lanceArmPivot.rotation.z = -0.12;
    riderTorsoPivot.add(lanceArmPivot);

    const rArmMesh = new THREE.Mesh(this.riderArmGeo, this.steelArmorMat);
    rArmMesh.position.set(0.05, -0.16, 0.14);
    rArmMesh.rotation.x = 0.65;
    rArmMesh.castShadow = true;
    lanceArmPivot.add(rArmMesh);

    const lanceGroup = new THREE.Group();
    lanceGroup.position.set(0.11, -0.24, 0.28);
    lanceGroup.rotation.x = 0.22; // Braced forward & outward so weapon silhouette reads clearly
    lanceGroup.rotation.z = -0.06;
    lanceArmPivot.add(lanceGroup);

    const shaft = new THREE.Mesh(this.lanceShaftGeo, this.woodShaftMat);
    shaft.position.y = 0.96;
    shaft.castShadow = true;
    lanceGroup.add(shaft);

    const collar = new THREE.Mesh(this.lanceCollarGeo, this.goldTrimMat);
    collar.position.y = 2.62;
    lanceGroup.add(collar);

    const crossGuard = new THREE.Mesh(this.lanceCrossGuardGeo, this.goldTrimMat);
    crossGuard.position.y = 2.68;
    lanceGroup.add(crossGuard);

    const blade = new THREE.Mesh(this.lanceBladeGeo, this.steelArmorMat);
    blade.position.y = 2.94;
    blade.castShadow = true;
    lanceGroup.add(blade);

    const lancePennant = new THREE.Mesh(this.lancePennantGeo, fMats.crest);
    lancePennant.position.set(0.04, 2.38, 0);
    lancePennant.rotation.y = Math.PI / 2;
    lancePennant.castShadow = true;
    lanceGroup.add(lancePennant);

    const instance: CavalryGateGuardInstance = {
      group: root,
      proceduralRoot,
      bodyBobGroup,
      customModelSlot,
      legPivots: legPivotsList as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
      legRestTilts: legRestTiltsList as [number, number, number, number],
      headNeckPivot,
      tailPivot,
      riderTorsoPivot,
      lanceArmPivot,
      lancePennant,
      mixer: null,
      clipsByMode: {},
      activeAction: null,
      activeClipMode: 'idle',
      phase: this.instances.length * 1.17,
    };
    this.instances.push(instance);
    if (this.customTemplateRoot) {
      this.attachCustomModelToInstance(instance, this.customTemplateRoot, this.customAnimations);
    }
    return instance;
  }

  private attachCustomModelToInstance(
    inst: CavalryGateGuardInstance,
    templateRoot: THREE.Group,
    animations: THREE.AnimationClip[]
  ): void {
    this.clearInstanceCustomModel(inst);
    const cloned = SkeletonUtils.clone(templateRoot) as THREE.Group;
    inst.customModelSlot.add(cloned);
    inst.customModelSlot.visible = true;
    inst.proceduralRoot.visible = false;

    if (animations.length > 0) {
      const mixer = new THREE.AnimationMixer(cloned);
      const idleClip =
        animations.find((c) => /idle|stand|guard|breath/i.test(c.name)) ?? animations[0];
      const walkClip =
        animations.find((c) => /walk|march|run|gallop|trot|ride|move/i.test(c.name)) ?? idleClip;
      const attackClip =
        animations.find((c) => /attack|charge|lance|spear|strike|hit/i.test(c.name)) ?? walkClip;
      const rallyClip =
        animations.find((c) => /rally|victory|cheer|rear/i.test(c.name)) ?? attackClip;

      const idleAct = mixer.clipAction(idleClip);
      const walkAct = walkClip === idleClip ? idleAct : mixer.clipAction(walkClip);
      const atkAct =
        attackClip === idleClip
          ? idleAct
          : attackClip === walkClip
            ? walkAct
            : mixer.clipAction(attackClip);
      const rallyAct =
        rallyClip === idleClip
          ? idleAct
          : rallyClip === walkClip
            ? walkAct
            : rallyClip === attackClip
              ? atkAct
              : mixer.clipAction(rallyClip);

      inst.clipsByMode = {
        idle: idleAct,
        walk: walkAct,
        attack: atkAct,
        mine: atkAct,
        rally: rallyAct,
      };
      idleAct.play();
      inst.activeAction = idleAct;
      inst.activeClipMode = 'idle';
      mixer.update(inst.phase * 0.35);
      inst.mixer = mixer;
    }
  }

  private clearInstanceCustomModel(inst: CavalryGateGuardInstance): void {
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
    templateRoot: THREE.Group | null,
    animations: THREE.AnimationClip[] = []
  ): void {
    for (let i = 0; i < this.instances.length; i++) {
      this.clearInstanceCustomModel(this.instances[i]);
    }
    if (this.customTemplateRoot && this.customTemplateRoot !== templateRoot) {
      disposeObjectSubtree(this.customTemplateRoot);
    }
    this.customTemplateRoot = templateRoot;
    this.customAnimations = templateRoot ? [...animations] : [];

    if (templateRoot) {
      for (let i = 0; i < this.instances.length; i++) {
        this.attachCustomModelToInstance(this.instances[i], templateRoot, this.customAnimations);
      }
    }
  }

  public removeInstance(inst: CavalryGateGuardInstance): void {
    this.clearInstanceCustomModel(inst);
    const idx = this.instances.indexOf(inst);
    if (idx !== -1) {
      this.instances.splice(idx, 1);
    }
  }

  public clearInstances(): void {
    for (let i = 0; i < this.instances.length; i++) {
      this.clearInstanceCustomModel(this.instances[i]);
    }
    this.instances.length = 0;
  }

  public dispose() {
    this.clearInstances();
    if (this.customTemplateRoot) {
      disposeObjectSubtree(this.customTemplateRoot);
      this.customTemplateRoot = null;
    }
    this.customAnimations = [];
    for (let i = 0; i < this.geometries.length; i++) {
      this.geometries[i].dispose();
    }
    for (let i = 0; i < this.materials.length; i++) {
      this.materials[i].dispose();
    }
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}

export function updateCavalryGateGuardRig(
  guard: CavalryGateGuardInstance,
  elapsed: number,
  phase: number,
  delta = 0.016,
  animMode: CavalryAnimMode = 'idle'
): void {
  if (guard.customModelSlot.visible) {
    if (guard.mixer) {
      if (guard.activeClipMode !== animMode) {
        const nextAct = guard.clipsByMode[animMode] ?? guard.clipsByMode.idle ?? null;
        if (nextAct && nextAct !== guard.activeAction) {
          guard.activeAction?.fadeOut(0.18);
          nextAct.reset().fadeIn(0.18).play();
          guard.activeAction = nextAct;
        }
        guard.activeClipMode = animMode;
      }
      guard.mixer.update(delta);
    } else {
      // Static GLB: straight steady breathing when guarding gate; energetic gallop heave when marching/attacking
      guard.customModelSlot.rotation.y = 0;
      if (animMode === 'walk' || animMode === 'attack' || animMode === 'mine') {
        const stride = elapsed * (animMode === 'attack' ? 14.0 : 11.2) + phase;
        const hop = Math.abs(Math.sin(stride));
        guard.customModelSlot.position.y = hop * (animMode === 'attack' ? 0.22 : 0.16);
        guard.customModelSlot.rotation.x =
          (animMode === 'attack' ? 0.09 : 0.05) + Math.cos(stride) * 0.06;
        guard.customModelSlot.scale.set(1, 1, 1);
      } else if (animMode === 'rally') {
        const rear = Math.max(0, Math.sin(elapsed * 4.5 + phase));
        guard.customModelSlot.position.y = rear * 0.18;
        guard.customModelSlot.rotation.x = -rear * 0.18;
        guard.customModelSlot.scale.set(1, 1, 1);
      } else {
        const breathe = Math.sin(elapsed * 2.0 + phase);
        guard.customModelSlot.position.y = 0;
        guard.customModelSlot.rotation.x = 0;
        guard.customModelSlot.scale.set(1 - breathe * 0.012, 1 + breathe * 0.018, 1 - breathe * 0.012);
      }
    }
    return;
  }

  const wind = Math.sin(elapsed * 5.8 + phase * 1.7);
  const tailSwish = Math.sin(elapsed * 2.7 + phase * 0.9);
  guard.lancePennant.rotation.z = wind * 0.16;

  if (animMode === 'walk' || animMode === 'attack' || animMode === 'mine') {
    const freq = animMode === 'attack' ? 13.6 : 10.8;
    const stride = elapsed * freq + phase;
    const gallopAmp = animMode === 'attack' ? 0.78 : 0.62;

    // Canter/gallop 4-leg stride phase offsets (front pair vs rear pair)
    guard.legPivots[0].rotation.x = guard.legRestTilts[0] + Math.sin(stride) * gallopAmp;
    guard.legPivots[1].rotation.x = guard.legRestTilts[1] + Math.sin(stride + 0.55) * gallopAmp;
    guard.legPivots[2].rotation.x = guard.legRestTilts[2] + Math.sin(stride + Math.PI) * gallopAmp;
    guard.legPivots[3].rotation.x = guard.legRestTilts[3] + Math.sin(stride + Math.PI + 0.55) * gallopAmp;

    guard.bodyBobGroup.position.y = Math.abs(Math.sin(stride)) * 0.15;
    guard.bodyBobGroup.rotation.x = Math.cos(stride) * 0.065;
    guard.headNeckPivot.rotation.x = Math.sin(stride) * 0.11;
    guard.headNeckPivot.rotation.y = 0;
    guard.tailPivot.rotation.z = tailSwish * 0.22;

    if (animMode === 'attack') {
      const thrust = Math.max(0, Math.sin(elapsed * 7.2 + phase));
      guard.riderTorsoPivot.rotation.x = 0.16 + thrust * 0.18;
      guard.lanceArmPivot.rotation.x = 0.45 + thrust * 0.58;
    } else {
      guard.riderTorsoPivot.rotation.x = 0.08 + Math.sin(stride) * 0.05;
      guard.lanceArmPivot.rotation.x = 0.08 + Math.sin(stride) * 0.07;
    }
    return;
  }

  if (animMode === 'rally') {
    const cheer = Math.sin(elapsed * 5.2 + phase);
    const rear = Math.max(0, Math.sin(elapsed * 3.1 + phase));
    guard.legPivots[0].rotation.x = guard.legRestTilts[0] - rear * 0.65;
    guard.legPivots[1].rotation.x = guard.legRestTilts[1] - rear * 0.58;
    guard.legPivots[2].rotation.x = guard.legRestTilts[2] + rear * 0.14;
    guard.legPivots[3].rotation.x = guard.legRestTilts[3] + rear * 0.14;
    guard.bodyBobGroup.position.y = rear * 0.18;
    guard.bodyBobGroup.rotation.x = -rear * 0.2;
    guard.headNeckPivot.rotation.x = -rear * 0.16 + cheer * 0.05;
    guard.headNeckPivot.rotation.y = 0;
    guard.tailPivot.rotation.z = tailSwish * 0.18;
    guard.riderTorsoPivot.rotation.x = -0.05;
    guard.lanceArmPivot.rotation.x = -0.45 + cheer * 0.18;
    return;
  }

  // Idle / Gate Guarding stance: squarely grounded, facing straight forward
  const breathe = Math.sin(elapsed * 2.1 + phase);
  const headNod = Math.sin(elapsed * 1.45 + phase * 1.3);

  for (let i = 0; i < 4; i++) {
    guard.legPivots[i].rotation.x = guard.legRestTilts[i];
  }
  guard.bodyBobGroup.position.y = 0;
  guard.bodyBobGroup.rotation.x = 0;
  guard.headNeckPivot.rotation.x = headNod * 0.04;
  guard.headNeckPivot.rotation.y = 0;
  guard.tailPivot.rotation.z = tailSwish * 0.1;
  guard.riderTorsoPivot.rotation.x = breathe * 0.022;
  guard.lanceArmPivot.rotation.x = breathe * 0.028;
}
