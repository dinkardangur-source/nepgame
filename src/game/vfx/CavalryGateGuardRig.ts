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
  lowerLegPivots: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  legRestTilts: [number, number, number, number];
  headNeckPivot: THREE.Group;
  tailPivot: THREE.Group;
  riderTorsoPivot: THREE.Group;
  leftShoulderPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightShoulderPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  handWristPivot: THREE.Group;
  spearGroup: THREE.Group;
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

function createDhakaTopiTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(0, 0, 128, 128);

  // Woven Nepalese Dhaka diamond & stepped geometric pattern
  const step = 32;
  for (let y = 0; y < 128; y += step) {
    for (let x = 0; x < 128; x += step) {
      const cx = x + step / 2;
      const cy = y + step / 2;

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(cx, y + 2);
      ctx.lineTo(x + step - 2, cy);
      ctx.lineTo(cx, y + step - 2);
      ctx.lineTo(x + 2, cy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(cx, y + 8);
      ctx.lineTo(x + step - 8, cy);
      ctx.lineTo(cx, y + step - 8);
      ctx.lineTo(x + 8, cy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f766e';
      ctx.fillRect(cx - 2, cy - 2, 4, 4);
    }
  }

  // Dark woven trim bands along cap edge
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(0, 114, 128, 14);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 112, 128, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.needsUpdate = true;
  return tex;
}

const FACTION_ACCENTS: Record<
  GateGuardFaction,
  {
    tunicHex: number;
    drapeHex: number;
    horseCoatHex: number;
    maneHex: number;
    crestHex: number;
    shieldTrimHex: number;
  }
> = {
  my: {
    tunicHex: 0x1e3a5f, // Royal Thakuri Indigo Daura
    drapeHex: 0x7c2d12, // Rich Terracotta-Bronze Caparison
    horseCoatHex: 0x6d3c22, // Warm Chestnut Bay Warhorse
    maneHex: 0x1c1410,
    crestHex: 0xb91c1c, // Gorkha Crimson Trim & Pennant
    shieldTrimHex: 0xd97706, // Ornate Hammered Bronze/Gold Rim
  },
  alliance: {
    tunicHex: 0x1e40af,
    drapeHex: 0x1d4ed8,
    horseCoatHex: 0x7c4a2d,
    maneHex: 0x261a14,
    crestHex: 0x38bdf8,
    shieldTrimHex: 0xcbd5e1,
  },
  enemy: {
    tunicHex: 0x4c1d95,
    drapeHex: 0x7f1d1d,
    horseCoatHex: 0x29201c,
    maneHex: 0x110e0d,
    crestHex: 0xf97316,
    shieldTrimHex: 0xb91c1c,
  },
};

/**
 * Shared-geometry, shared-material 3D Mounted Thakuri Cavalry Gate Guard factory.
 * Articulated two-segment horse legs + full shoulder/elbow/wrist spear grip chain
 * matching the measured walk gait and stationary-horse horizontal spear thrust clip.
 */
export class CavalryGateGuardFactory {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly instances: CavalryGateGuardInstance[] = [];
  private customTemplateRoot: THREE.Group | null = null;
  private customAnimations: THREE.AnimationClip[] = [];

  private readonly steelArmorMat: THREE.MeshStandardMaterial;
  private readonly darkIronMat: THREE.MeshStandardMaterial;
  private readonly goldBronzeMat: THREE.MeshStandardMaterial;
  private readonly turquoiseGemMat: THREE.MeshStandardMaterial;
  private readonly leatherMat: THREE.MeshStandardMaterial;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly whiteSashMat: THREE.MeshStandardMaterial;
  private readonly darkHairMat: THREE.MeshStandardMaterial;
  private readonly woodShaftMat: THREE.MeshStandardMaterial;
  private readonly shieldFaceMat: THREE.MeshStandardMaterial;
  private readonly hoofMat: THREE.MeshStandardMaterial;
  private readonly topiMat: THREE.MeshStandardMaterial;

  private readonly factionMats: Record<
    GateGuardFaction,
    {
      tunic: THREE.MeshStandardMaterial;
      drape: THREE.MeshStandardMaterial;
      horse: THREE.MeshStandardMaterial;
      mane: THREE.MeshStandardMaterial;
      crest: THREE.MeshStandardMaterial;
      shieldTrim: THREE.MeshStandardMaterial;
    }
  >;

  // Shared horse & barding geometries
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
  private readonly breastplateGeo: THREE.BufferGeometry;
  private readonly breastplateTrimGeo: THREE.BufferGeometry;
  private readonly breastStudGeo: THREE.BufferGeometry;
  private readonly saddleClothGeo: THREE.BufferGeometry;
  private readonly saddleSeatGeo: THREE.BufferGeometry;
  private readonly chanfronGeo: THREE.BufferGeometry;

  // Shared Thakuri rider, Dhaka Topi, Spear & Ornate Shield geometries
  private readonly riderLegGeo: THREE.BufferGeometry;
  private readonly riderBootGeo: THREE.BufferGeometry;
  private readonly riderTorsoGeo: THREE.BufferGeometry;
  private readonly riderPatukaGeo: THREE.BufferGeometry;
  private readonly riderLapelGeo: THREE.BufferGeometry;
  private readonly riderPauldronGeo: THREE.BufferGeometry;
  private readonly riderUpperArmGeo: THREE.BufferGeometry;
  private readonly riderForearmGeo: THREE.BufferGeometry;
  private readonly riderHandGeo: THREE.BufferGeometry;
  private readonly riderHeadGeo: THREE.BufferGeometry;
  private readonly riderBrowGeo: THREE.BufferGeometry;
  private readonly riderEyeGeo: THREE.BufferGeometry;
  private readonly topiBodyGeo: THREE.BufferGeometry;
  private readonly topiCrownGeo: THREE.BufferGeometry;
  private readonly spearShaftGeo: THREE.BufferGeometry;
  private readonly spearCollarGeo: THREE.BufferGeometry;
  private readonly spearLeafBladeGeo: THREE.BufferGeometry;
  private readonly spearPennantGeo: THREE.BufferGeometry;
  private readonly shieldBodyGeo: THREE.BufferGeometry;
  private readonly shieldRimGeo: THREE.BufferGeometry;
  private readonly shieldBossGeo: THREE.BufferGeometry;
  private readonly shieldGemGeo: THREE.BufferGeometry;
  private readonly khukuriScabbardGeo: THREE.BufferGeometry;
  private readonly khukuriHiltGeo: THREE.BufferGeometry;

  constructor() {
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    const topiTex = createDhakaTopiTexture();
    if (topiTex) this.textures.push(topiTex);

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
        color: 0x1e293b,
        roughness: 0.52,
        metalness: 0.52,
        envMapIntensity: 0.35,
      })
    );
    this.goldBronzeMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xd99b26,
        roughness: 0.28,
        metalness: 0.82,
        envMapIntensity: 0.65,
      })
    );
    this.turquoiseGemMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x14b8a6,
        emissive: 0x0f766e,
        emissiveIntensity: 0.2,
        roughness: 0.22,
        metalness: 0.3,
        envMapIntensity: 0.65,
      })
    );
    this.leatherMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x4b2817,
        roughness: 0.78,
        metalness: 0.08,
        envMapIntensity: 0.24,
      })
    );
    this.skinMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xd89d72,
        roughness: 0.74,
        metalness: 0.04,
        envMapIntensity: 0.22,
      })
    );
    this.whiteSashMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.82,
        metalness: 0.04,
        envMapIntensity: 0.2,
      })
    );
    this.darkHairMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x171412,
        roughness: 0.88,
        metalness: 0.04,
        envMapIntensity: 0.15,
      })
    );
    this.woodShaftMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c3a21,
        roughness: 0.82,
        metalness: 0.05,
        envMapIntensity: 0.22,
      })
    );
    this.shieldFaceMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x432a1d,
        roughness: 0.48,
        metalness: 0.52,
        envMapIntensity: 0.42,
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
    this.topiMat = regMat(
      new THREE.MeshStandardMaterial({
        color: topiTex ? 0xffffff : 0x991b1b,
        map: topiTex ?? null,
        roughness: 0.86,
        metalness: 0.04,
        envMapIntensity: 0.2,
      })
    );

    const makeFactionPack = (f: GateGuardFaction) => {
      const cfg = FACTION_ACCENTS[f];
      return {
        tunic: regMat(
          new THREE.MeshStandardMaterial({
            color: cfg.tunicHex,
            roughness: 0.72,
            metalness: 0.1,
            envMapIntensity: 0.24,
          })
        ),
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
            roughness: 0.3,
            metalness: 0.82,
            envMapIntensity: 0.58,
          })
        ),
      };
    };

    this.factionMats = {
      my: makeFactionPack('my'),
      alliance: makeFactionPack('alliance'),
      enemy: makeFactionPack('enemy'),
    };

    // Horse proportions: hooves sit cleanly at y = 0; body at y = 1.24; ~2.3 units nose-to-tail
    this.horseBarrelGeo = regGeo(new THREE.CapsuleGeometry(0.36, 0.9, 6, 10));
    this.horseBarrelGeo.rotateX(Math.PI / 2);

    this.horseChestGeo = regGeo(new THREE.SphereGeometry(0.38, 10, 8));
    this.horseChestGeo.scale(0.95, 1.05, 1.05);

    this.horseRumpGeo = regGeo(new THREE.SphereGeometry(0.37, 10, 8));
    this.horseRumpGeo.scale(0.95, 1.0, 1.08);

    this.horseNeckGeo = regGeo(new THREE.CylinderGeometry(0.17, 0.27, 0.76, 8));
    this.horseHeadGeo = regGeo(new THREE.BoxGeometry(0.24, 0.28, 0.46));
    this.horseMuzzleGeo = regGeo(new THREE.CylinderGeometry(0.09, 0.13, 0.28, 7));
    this.horseMuzzleGeo.rotateX(Math.PI / 2);
    this.horseEarGeo = regGeo(new THREE.ConeGeometry(0.045, 0.14, 5));
    this.horseManeGeo = regGeo(new THREE.BoxGeometry(0.09, 0.7, 0.16));

    this.horseTailGeo = regGeo(new THREE.ConeGeometry(0.11, 0.82, 7));
    this.horseTailGeo.translate(0, -0.38, 0);

    // Two-segment leg geometries centered below each joint pivot
    this.horseUpperLegGeo = regGeo(new THREE.CylinderGeometry(0.115, 0.082, 0.52, 7));
    this.horseUpperLegGeo.translate(0, -0.25, 0);
    this.horseLowerLegGeo = regGeo(new THREE.CylinderGeometry(0.075, 0.062, 0.48, 7));
    this.horseLowerLegGeo.translate(0, -0.24, 0);
    this.horseHoofGeo = regGeo(new THREE.CylinderGeometry(0.075, 0.092, 0.11, 7));
    this.horseHoofGeo.translate(0, -0.505, 0);

    // Leather & bronze horse breastplate barding
    this.breastplateGeo = regGeo(new THREE.CylinderGeometry(0.37, 0.41, 0.26, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.9));
    this.breastplateGeo.rotateX(Math.PI * 0.34);
    this.breastplateTrimGeo = regGeo(new THREE.TorusGeometry(0.38, 0.025, 6, 12, Math.PI * 0.92));
    this.breastStudGeo = regGeo(new THREE.SphereGeometry(0.032, 6, 5));

    this.saddleClothGeo = regGeo(new THREE.BoxGeometry(0.84, 0.5, 0.9));
    this.saddleSeatGeo = regGeo(new THREE.BoxGeometry(0.54, 0.16, 0.58));
    this.chanfronGeo = regGeo(new THREE.BoxGeometry(0.21, 0.09, 0.42));

    // Rider geometries
    this.riderLegGeo = regGeo(new THREE.CylinderGeometry(0.105, 0.082, 0.46, 7));
    this.riderBootGeo = regGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.24, 7));
    this.riderTorsoGeo = regGeo(new THREE.CylinderGeometry(0.24, 0.21, 0.62, 10));
    this.riderPatukaGeo = regGeo(new THREE.CylinderGeometry(0.235, 0.245, 0.16, 10));
    this.riderLapelGeo = regGeo(new THREE.BoxGeometry(0.12, 0.44, 0.06));
    this.riderPauldronGeo = regGeo(new THREE.SphereGeometry(0.115, 8, 6));
    this.riderUpperArmGeo = regGeo(new THREE.CylinderGeometry(0.078, 0.068, 0.29, 7));
    this.riderUpperArmGeo.translate(0, -0.145, 0);
    this.riderForearmGeo = regGeo(new THREE.CylinderGeometry(0.066, 0.056, 0.27, 7));
    this.riderForearmGeo.translate(0, -0.135, 0);
    this.riderHandGeo = regGeo(new THREE.SphereGeometry(0.068, 7, 6));

    this.riderHeadGeo = regGeo(new THREE.SphereGeometry(0.175, 10, 8));
    this.riderBrowGeo = regGeo(new THREE.BoxGeometry(0.19, 0.032, 0.05));
    this.riderEyeGeo = regGeo(new THREE.SphereGeometry(0.024, 6, 5));

    // Nepalese Dhaka Topi cap
    this.topiBodyGeo = regGeo(new THREE.CylinderGeometry(0.165, 0.185, 0.24, 12));
    this.topiCrownGeo = regGeo(new THREE.CylinderGeometry(0.155, 0.165, 0.05, 12));

    // Broad Leaf-Bladed Spear built along +Z inside handWristPivot so grip stays locked to hand
    this.spearShaftGeo = regGeo(new THREE.CylinderGeometry(0.036, 0.042, 3.05, 7));
    this.spearShaftGeo.rotateX(Math.PI / 2);
    this.spearShaftGeo.translate(0, 0, 0.52);

    this.spearCollarGeo = regGeo(new THREE.CylinderGeometry(0.064, 0.048, 0.14, 8));
    this.spearCollarGeo.rotateX(Math.PI / 2);
    this.spearCollarGeo.translate(0, 0, 2.04);

    this.spearLeafBladeGeo = regGeo(new THREE.ConeGeometry(0.14, 0.58, 4));
    this.spearLeafBladeGeo.rotateX(Math.PI / 2);
    this.spearLeafBladeGeo.scale(1.25, 0.38, 1.0);
    this.spearLeafBladeGeo.translate(0, 0, 2.34);

    this.spearPennantGeo = regGeo(new THREE.PlaneGeometry(0.56, 0.28));
    this.spearPennantGeo.translate(0.28, 0, 0);

    // Ornate Bronze & Turquoise Round Shield
    this.shieldBodyGeo = regGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.065, 16));
    this.shieldBodyGeo.rotateX(Math.PI / 2);
    this.shieldRimGeo = regGeo(new THREE.TorusGeometry(0.42, 0.042, 7, 18));
    this.shieldBossGeo = regGeo(new THREE.SphereGeometry(0.11, 8, 6));
    this.shieldGemGeo = regGeo(new THREE.SphereGeometry(0.038, 6, 5));

    // Waist Khukuri
    this.khukuriScabbardGeo = regGeo(new THREE.BoxGeometry(0.08, 0.1, 0.5));
    this.khukuriHiltGeo = regGeo(new THREE.CylinderGeometry(0.042, 0.034, 0.2, 6));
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

    // 1. Warhorse body & barding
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

    // Studded Bronze & Leather Breastplate
    const breastplate = new THREE.Mesh(this.breastplateGeo, this.leatherMat);
    breastplate.position.set(0, 1.22, 0.62);
    breastplate.castShadow = true;
    bodyBobGroup.add(breastplate);

    const breastTrim = new THREE.Mesh(this.breastplateTrimGeo, this.goldBronzeMat);
    breastTrim.position.set(0, 1.2, 0.56);
    breastTrim.rotation.x = Math.PI * 0.44;
    breastTrim.rotation.z = Math.PI * 0.04;
    bodyBobGroup.add(breastTrim);

    for (let si = -2; si <= 2; si++) {
      const ang = si * 0.34;
      const stud = new THREE.Mesh(this.breastStudGeo, this.goldBronzeMat);
      stud.position.set(Math.sin(ang) * 0.36, 1.23, 0.56 + Math.cos(ang) * 0.34);
      bodyBobGroup.add(stud);
    }

    // Royal Caparison Saddlecloth + Leather War Saddle
    const saddleCloth = new THREE.Mesh(this.saddleClothGeo, fMats.drape);
    saddleCloth.position.set(0, 1.33, -0.02);
    saddleCloth.castShadow = true;
    bodyBobGroup.add(saddleCloth);

    const saddleSeat = new THREE.Mesh(this.saddleSeatGeo, this.leatherMat);
    saddleSeat.position.set(0, 1.59, -0.02);
    saddleSeat.castShadow = true;
    bodyBobGroup.add(saddleSeat);

    // 4 Two-Segment Articulated Horse Legs (FL, FR, BL, BR)
    const legSpecs: Array<[number, number, number]> = [
      [-0.22, 0.54, 0.03],
      [0.22, 0.54, -0.03],
      [-0.22, -0.52, -0.03],
      [0.22, -0.52, 0.03],
    ];
    const legPivotsList: THREE.Group[] = [];
    const lowerLegPivotsList: THREE.Group[] = [];
    const legRestTiltsList: number[] = [];

    for (let i = 0; i < legSpecs.length; i++) {
      const [lx, lz, tilt] = legSpecs[i];
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, 1.05, lz);
      legPivot.rotation.x = tilt;
      bodyBobGroup.add(legPivot);
      legPivotsList.push(legPivot);
      legRestTiltsList.push(tilt);

      const upper = new THREE.Mesh(this.horseUpperLegGeo, fMats.horse);
      upper.castShadow = true;
      legPivot.add(upper);

      const lowerLegPivot = new THREE.Group();
      lowerLegPivot.position.set(0, -0.49, 0);
      legPivot.add(lowerLegPivot);
      lowerLegPivotsList.push(lowerLegPivot);

      const lower = new THREE.Mesh(this.horseLowerLegGeo, fMats.horse);
      lower.castShadow = true;
      lowerLegPivot.add(lower);

      const hoof = new THREE.Mesh(this.horseHoofGeo, this.hoofMat);
      hoof.castShadow = true;
      lowerLegPivot.add(hoof);
    }

    // Horse Neck, Armored Chanfron, Head, Ears & Mane
    const headNeckPivot = new THREE.Group();
    headNeckPivot.position.set(0, 1.38, 0.66);
    bodyBobGroup.add(headNeckPivot);

    const neck = new THREE.Mesh(this.horseNeckGeo, fMats.horse);
    neck.position.set(0, 0.31, 0.22);
    neck.rotation.x = 0.55;
    neck.castShadow = true;
    headNeckPivot.add(neck);

    const mane = new THREE.Mesh(this.horseManeGeo, fMats.mane);
    mane.position.set(0, 0.39, 0.1);
    mane.rotation.x = 0.55;
    headNeckPivot.add(mane);

    const head = new THREE.Mesh(this.horseHeadGeo, fMats.horse);
    head.position.set(0, 0.64, 0.45);
    head.rotation.x = 0.48;
    head.castShadow = true;
    headNeckPivot.add(head);

    const chanfron = new THREE.Mesh(this.chanfronGeo, this.goldBronzeMat);
    chanfron.position.set(0, 0.74, 0.47);
    chanfron.rotation.x = 0.48;
    chanfron.castShadow = true;
    headNeckPivot.add(chanfron);

    const muzzle = new THREE.Mesh(this.horseMuzzleGeo, fMats.horse);
    muzzle.position.set(0, 0.5, 0.68);
    muzzle.rotation.x = 0.45;
    headNeckPivot.add(muzzle);

    for (const ex of [-0.085, 0.085]) {
      const ear = new THREE.Mesh(this.horseEarGeo, fMats.horse);
      ear.position.set(ex, 0.85, 0.35);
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

    // 2. Thakuri Warrior Rider Seated in Saddle
    const riderSeat = new THREE.Group();
    riderSeat.position.set(0, 1.66, -0.02);
    bodyBobGroup.add(riderSeat);

    for (const side of [-1, 1]) {
      const rLeg = new THREE.Mesh(this.riderLegGeo, this.darkIronMat);
      rLeg.position.set(side * 0.34, -0.16, 0.06);
      rLeg.rotation.z = side * 0.16;
      rLeg.rotation.x = -0.22;
      rLeg.castShadow = true;
      riderSeat.add(rLeg);

      const rBoot = new THREE.Mesh(this.riderBootGeo, this.leatherMat);
      rBoot.position.set(side * 0.37, -0.42, 0.1);
      rBoot.rotation.z = side * 0.08;
      rBoot.castShadow = true;
      riderSeat.add(rBoot);
    }

    // Waist Khukuri Scabbard & Curved Hilt on Hip
    const khukuri = new THREE.Mesh(this.khukuriScabbardGeo, this.leatherMat);
    khukuri.position.set(-0.28, 0.05, 0.14);
    khukuri.rotation.x = 0.34;
    khukuri.rotation.y = 0.26;
    riderSeat.add(khukuri);

    const khukuriHilt = new THREE.Mesh(this.khukuriHiltGeo, this.goldBronzeMat);
    khukuriHilt.position.set(-0.23, 0.14, 0.36);
    khukuriHilt.rotation.x = 0.34;
    khukuriHilt.rotation.y = 0.26;
    riderSeat.add(khukuriHilt);

    // Articulated Rider Torso + Daura Tunic + White Patuka + Dhaka Topi
    const riderTorsoPivot = new THREE.Group();
    riderTorsoPivot.position.set(0, 0.02, 0);
    riderSeat.add(riderTorsoPivot);

    const torso = new THREE.Mesh(this.riderTorsoGeo, fMats.tunic);
    torso.position.set(0, 0.32, 0);
    torso.castShadow = true;
    riderTorsoPivot.add(torso);

    const patuka = new THREE.Mesh(this.riderPatukaGeo, this.whiteSashMat);
    patuka.position.set(0, 0.08, 0);
    patuka.castShadow = true;
    riderTorsoPivot.add(patuka);

    const lapel = new THREE.Mesh(this.riderLapelGeo, fMats.crest);
    lapel.position.set(0.05, 0.35, 0.2);
    lapel.rotation.z = -0.24;
    riderTorsoPivot.add(lapel);

    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(this.riderPauldronGeo, fMats.crest);
      pauldron.position.set(side * 0.27, 0.54, 0.02);
      pauldron.castShadow = true;
      riderTorsoPivot.add(pauldron);
    }

    const rHead = new THREE.Mesh(this.riderHeadGeo, this.skinMat);
    rHead.position.set(0, 0.78, 0.02);
    rHead.castShadow = true;
    riderTorsoPivot.add(rHead);

    const hairBack = new THREE.Mesh(this.riderHeadGeo, this.darkHairMat);
    hairBack.scale.set(1.03, 0.85, 0.92);
    hairBack.position.set(0, 0.79, -0.02);
    riderTorsoPivot.add(hairBack);

    const brow = new THREE.Mesh(this.riderBrowGeo, this.darkHairMat);
    brow.position.set(0, 0.82, 0.175);
    riderTorsoPivot.add(brow);

    for (const ex of [-0.055, 0.055]) {
      const eye = new THREE.Mesh(this.riderEyeGeo, this.darkHairMat);
      eye.position.set(ex, 0.78, 0.175);
      riderTorsoPivot.add(eye);
    }

    // Nepalese Dhaka Topi Cap tilted cleanly
    const topiGroup = new THREE.Group();
    topiGroup.position.set(0, 0.95, 0.01);
    topiGroup.rotation.set(-0.08, 0, -0.06);
    riderTorsoPivot.add(topiGroup);

    const topiBody = new THREE.Mesh(this.topiBodyGeo, this.topiMat);
    topiBody.castShadow = true;
    topiGroup.add(topiBody);

    const topiCrown = new THREE.Mesh(this.topiCrownGeo, fMats.crest);
    topiCrown.position.y = 0.135;
    topiGroup.add(topiCrown);

    // 3. Left Arm (Shoulder -> Elbow -> Ornate Bronze & Turquoise Round Shield)
    const leftShoulderPivot = new THREE.Group();
    leftShoulderPivot.position.set(-0.29, 0.51, 0.04);
    riderTorsoPivot.add(leftShoulderPivot);

    const lUpper = new THREE.Mesh(this.riderUpperArmGeo, fMats.tunic);
    lUpper.castShadow = true;
    leftShoulderPivot.add(lUpper);

    const leftElbowPivot = new THREE.Group();
    leftElbowPivot.position.set(0, -0.27, 0);
    leftShoulderPivot.add(leftElbowPivot);

    const lForearm = new THREE.Mesh(this.riderForearmGeo, fMats.tunic);
    lForearm.castShadow = true;
    leftElbowPivot.add(lForearm);

    const lHand = new THREE.Mesh(this.riderHandGeo, this.skinMat);
    lHand.position.set(0, -0.26, 0);
    leftElbowPivot.add(lHand);

    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(-0.1, -0.22, 0.08);
    shieldGroup.rotation.y = -Math.PI * 0.42;
    leftElbowPivot.add(shieldGroup);

    const shieldBody = new THREE.Mesh(this.shieldBodyGeo, this.shieldFaceMat);
    shieldBody.castShadow = true;
    shieldGroup.add(shieldBody);

    const shieldRim = new THREE.Mesh(this.shieldRimGeo, fMats.shieldTrim);
    shieldGroup.add(shieldRim);

    const shieldBoss = new THREE.Mesh(this.shieldBossGeo, this.goldBronzeMat);
    shieldBoss.position.z = 0.045;
    shieldGroup.add(shieldBoss);

    for (let gi = 0; gi < 8; gi++) {
      const ang = (gi / 8) * Math.PI * 2;
      const gem = new THREE.Mesh(this.shieldGemGeo, this.turquoiseGemMat);
      gem.position.set(Math.cos(ang) * 0.27, Math.sin(ang) * 0.27, 0.036);
      shieldGroup.add(gem);
    }

    // 4. Right Arm Kinematic Chain (Shoulder -> Elbow -> Hand Wrist -> Leaf-Bladed Spear)
    const rightShoulderPivot = new THREE.Group();
    rightShoulderPivot.position.set(0.29, 0.51, 0.04);
    riderTorsoPivot.add(rightShoulderPivot);

    const rUpper = new THREE.Mesh(this.riderUpperArmGeo, fMats.tunic);
    rUpper.castShadow = true;
    rightShoulderPivot.add(rUpper);

    const rightElbowPivot = new THREE.Group();
    rightElbowPivot.position.set(0, -0.27, 0);
    rightShoulderPivot.add(rightElbowPivot);

    const rForearm = new THREE.Mesh(this.riderForearmGeo, fMats.tunic);
    rForearm.castShadow = true;
    rightElbowPivot.add(rForearm);

    const handWristPivot = new THREE.Group();
    handWristPivot.position.set(0, -0.26, 0);
    rightElbowPivot.add(handWristPivot);

    const rHand = new THREE.Mesh(this.riderHandGeo, this.skinMat);
    handWristPivot.add(rHand);

    const spearGroup = new THREE.Group();
    spearGroup.position.set(0.03, 0, 0.02);
    handWristPivot.add(spearGroup);

    const shaft = new THREE.Mesh(this.spearShaftGeo, this.woodShaftMat);
    shaft.castShadow = true;
    spearGroup.add(shaft);

    const collar = new THREE.Mesh(this.spearCollarGeo, this.goldBronzeMat);
    spearGroup.add(collar);

    const blade = new THREE.Mesh(this.spearLeafBladeGeo, this.goldBronzeMat);
    blade.castShadow = true;
    spearGroup.add(blade);

    const lancePennant = new THREE.Mesh(this.spearPennantGeo, fMats.crest);
    lancePennant.position.set(0.02, -0.14, 1.88);
    lancePennant.rotation.y = Math.PI * 0.5;
    lancePennant.castShadow = true;
    spearGroup.add(lancePennant);

    const instance: CavalryGateGuardInstance = {
      group: root,
      proceduralRoot,
      bodyBobGroup,
      customModelSlot,
      legPivots: legPivotsList as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
      lowerLegPivots: lowerLegPivotsList as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
      legRestTilts: legRestTiltsList as [number, number, number, number],
      headNeckPivot,
      tailPivot,
      riderTorsoPivot,
      leftShoulderPivot,
      leftElbowPivot,
      rightShoulderPivot,
      rightElbowPivot,
      handWristPivot,
      spearGroup,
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
        animations.find((c) => /attack|thrust|spear|jab|lance|strike|hit/i.test(c.name)) ??
        idleClip;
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

      const mineClip =
        animations.find((c) => /mine|gather|harvest|work/i.test(c.name)) ?? idleClip;
      const mineAct =
        mineClip === idleClip
          ? idleAct
          : mineClip === walkClip
            ? walkAct
            : mineClip === attackClip
              ? atkAct
              : mixer.clipAction(mineClip);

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
    for (let i = 0; i < this.textures.length; i++) {
      this.textures[i].dispose();
    }
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
  }
}

function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerpNum(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/**
 * Video-matched continuous 1.32s spear-thrust strike cycle:
 * 1) [0.00..0.32] Coil/wind-up: torso twists back-right, right shoulder & elbow draw horizontal spear back,
 *    left arm sweeps ornate shield across front chest.
 * 2) [0.32..0.48] Explosive lunge: torso snaps forward-left, shoulder & elbow drive straight forward,
 *    shield swings outward-left for balance.
 * 3) [0.48..0.68] Impact extension hold & recoil.
 * 4) [0.68..1.00] Smooth horizontal draw-back into coiled stance.
 */
function sampleCavalryThrustCycle(elapsed: number, phase: number) {
  const cycleSec = 1.32;
  const raw = elapsed + phase * 0.21;
  const t = (((raw % cycleSec) + cycleSec) % cycleSec) / cycleSec;

  let torsoPitch = -0.04;
  let torsoYaw = -0.44;
  let rShoulderRx = 0.86;
  let rShoulderRz = 0.16;
  let rElbowRx = -1.32;
  let lShoulderRx = -0.56;
  let lShoulderRy = 0.78;
  let lShoulderRz = 0.12;
  let lElbowRx = -0.84;
  let lElbowRy = 0.44;
  let recoil = 0;
  let lunge01 = 0;

  if (t < 0.32) {
    const u = smooth01(t / 0.32);
    torsoPitch = lerpNum(-0.04, -0.08, u);
    torsoYaw = lerpNum(-0.44, -0.52, u);
    rShoulderRx = lerpNum(0.86, 0.98, u);
    rShoulderRz = lerpNum(0.16, 0.2, u);
    rElbowRx = lerpNum(-1.32, -1.42, u);
    lShoulderRx = lerpNum(-0.56, -0.62, u);
    lShoulderRy = lerpNum(0.78, 0.88, u);
    lShoulderRz = lerpNum(0.12, 0.16, u);
    lElbowRx = lerpNum(-0.84, -0.9, u);
    lElbowRy = lerpNum(0.44, 0.5, u);
  } else if (t < 0.48) {
    const p = Math.min(1, (t - 0.32) / 0.16);
    const u = 1 - Math.pow(1 - p, 3);
    torsoPitch = lerpNum(-0.08, 0.32, u);
    torsoYaw = lerpNum(-0.52, 0.34, u);
    rShoulderRx = lerpNum(0.98, -1.34, u);
    rShoulderRz = lerpNum(0.2, -0.06, u);
    rElbowRx = lerpNum(-1.42, -0.14, u);
    lShoulderRx = lerpNum(-0.62, -0.22, u);
    lShoulderRy = lerpNum(0.88, -0.34, u);
    lShoulderRz = lerpNum(0.16, -0.26, u);
    lElbowRx = lerpNum(-0.9, -0.52, u);
    lElbowRy = lerpNum(0.5, -0.1, u);
    recoil = Math.sin(p * Math.PI);
    lunge01 = u;
  } else if (t < 0.68) {
    const u = smooth01((t - 0.48) / 0.2);
    torsoPitch = lerpNum(0.32, 0.24, u);
    torsoYaw = lerpNum(0.34, 0.26, u);
    rShoulderRx = lerpNum(-1.34, -1.24, u);
    rShoulderRz = -0.06;
    rElbowRx = lerpNum(-0.14, -0.2, u);
    lShoulderRx = lerpNum(-0.22, -0.26, u);
    lShoulderRy = lerpNum(-0.34, -0.26, u);
    lShoulderRz = lerpNum(-0.26, -0.22, u);
    lElbowRx = lerpNum(-0.52, -0.56, u);
    lElbowRy = lerpNum(-0.1, -0.04, u);
    recoil = (1 - u) * 0.3;
    lunge01 = lerpNum(1, 0.84, u);
  } else {
    const u = smooth01((t - 0.68) / 0.32);
    torsoPitch = lerpNum(0.24, -0.04, u);
    torsoYaw = lerpNum(0.26, -0.44, u);
    rShoulderRx = lerpNum(-1.24, 0.86, u);
    rShoulderRz = lerpNum(-0.06, 0.16, u);
    rElbowRx = lerpNum(-0.2, -1.32, u);
    lShoulderRx = lerpNum(-0.26, -0.56, u);
    lShoulderRy = lerpNum(-0.26, 0.78, u);
    lShoulderRz = lerpNum(-0.22, 0.12, u);
    lElbowRx = lerpNum(-0.56, -0.84, u);
    lElbowRy = lerpNum(-0.04, 0.44, u);
    lunge01 = lerpNum(0.84, 0, u);
  }

  // Inverse-kinematic wrist pitch keeps the leaf-bladed spear level horizontal throughout the thrust
  const desiredSpearPitch = 0.02;
  const rWristRx = desiredSpearPitch - (torsoPitch + rShoulderRx + rElbowRx);

  return {
    torsoPitch,
    torsoYaw,
    rShoulderRx,
    rShoulderRz,
    rElbowRx,
    rWristRx,
    lShoulderRx,
    lShoulderRy,
    lShoulderRz,
    lElbowRx,
    lElbowRy,
    recoil,
    lunge01,
  };
}

const CAVALRY_HIP_Y = 1.05;
const CAVALRY_UPPER_LEG = 0.49;
const CAVALRY_LOWER_HOOF = 0.56; // 0.49 + 0.56 === 1.05 exact ground contact

function groundHorseToHoofReach(guard: CavalryGateGuardInstance, extraLift = 0): void {
  let maxDrop = 0;
  for (let i = 0; i < 4; i++) {
    const hip = guard.legPivots[i].rotation.x;
    const knee = guard.lowerLegPivots[i].rotation.x;
    const drop = CAVALRY_UPPER_LEG * Math.cos(hip) + CAVALRY_LOWER_HOOF * Math.cos(hip + knee);
    if (drop > maxDrop) maxDrop = drop;
  }
  guard.bodyBobGroup.position.y = maxDrop - CAVALRY_HIP_Y + extraLift;
}

function attachSpearForMode(guard: CavalryGateGuardInstance, isMineMode: boolean): void {
  if (isMineMode) {
    if (guard.spearGroup.parent !== guard.riderTorsoPivot) {
      guard.riderTorsoPivot.add(guard.spearGroup);
    }
    guard.spearGroup.position.set(0.24, 0.24, -0.2);
    guard.spearGroup.rotation.set(-1.18, 0.14, -0.22);
  } else {
    if (guard.spearGroup.parent !== guard.handWristPivot) {
      guard.handWristPivot.add(guard.spearGroup);
    }
    guard.spearGroup.position.set(0.03, 0, 0.02);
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
      guard.customModelSlot.rotation.y = 0;
      if (animMode === 'attack') {
        const atk = sampleCavalryThrustCycle(elapsed, phase);
        guard.customModelSlot.position.y = 0;
        guard.customModelSlot.position.z = atk.lunge01 * 0.22;
        guard.customModelSlot.rotation.x = atk.torsoPitch * 0.22;
        guard.customModelSlot.rotation.y = atk.torsoYaw * 0.42;
        guard.customModelSlot.scale.set(1, 1, 1);
      } else if (animMode === 'walk') {
        const stride = elapsed * 7.2 + phase;
        const hop = Math.abs(Math.sin(stride));
        guard.customModelSlot.position.y = hop * 0.065;
        guard.customModelSlot.position.z = 0;
        guard.customModelSlot.rotation.x = 0.02 + Math.cos(stride) * 0.022;
        guard.customModelSlot.scale.set(1, 1, 1);
      } else if (animMode === 'mine') {
        const gather = Math.sin(elapsed * 4.4 + phase);
        guard.customModelSlot.position.set(0, 0, 0);
        guard.customModelSlot.rotation.x = 0.04 + Math.max(0, gather) * 0.07;
        guard.customModelSlot.rotation.y = gather * 0.08;
        guard.customModelSlot.scale.set(1, 1, 1);
      } else if (animMode === 'rally') {
        const rear = Math.max(0, Math.sin(elapsed * 4.5 + phase));
        guard.customModelSlot.position.y = rear * 0.18;
        guard.customModelSlot.position.z = 0;
        guard.customModelSlot.rotation.x = -rear * 0.18;
        guard.customModelSlot.scale.set(1, 1, 1);
      } else {
        const breathe = Math.sin(elapsed * 2.0 + phase);
        guard.customModelSlot.position.set(0, 0, 0);
        guard.customModelSlot.rotation.x = 0;
        guard.customModelSlot.scale.set(1 - breathe * 0.012, 1 + breathe * 0.018, 1 - breathe * 0.012);
      }
    }
    return;
  }

  const dt = Math.min(0.05, Math.max(0.001, delta));
  const dampSpeed = 16;
  const wind = Math.sin(elapsed * 5.8 + phase * 1.7);
  const tailSwish = Math.sin(elapsed * 2.7 + phase * 0.9);
  guard.lancePennant.rotation.z = wind * 0.16;

  attachSpearForMode(guard, animMode === 'mine');

  if (animMode === 'attack') {
    const atk = sampleCavalryThrustCycle(elapsed, phase);

    // 1. Horse STOPS marching: all 4 hooves planted firmly with slight knee suspension on recoil
    const kneeFlex = atk.recoil * 0.16;
    guard.legPivots[0].rotation.x = THREE.MathUtils.damp(guard.legPivots[0].rotation.x, guard.legRestTilts[0] + 0.1 - kneeFlex * 0.3, dampSpeed, dt);
    guard.legPivots[1].rotation.x = THREE.MathUtils.damp(guard.legPivots[1].rotation.x, guard.legRestTilts[1] - 0.06 - kneeFlex * 0.3, dampSpeed, dt);
    guard.legPivots[2].rotation.x = THREE.MathUtils.damp(guard.legPivots[2].rotation.x, guard.legRestTilts[2] - 0.09 + kneeFlex * 0.25, dampSpeed, dt);
    guard.legPivots[3].rotation.x = THREE.MathUtils.damp(guard.legPivots[3].rotation.x, guard.legRestTilts[3] - 0.04 + kneeFlex * 0.25, dampSpeed, dt);
    guard.lowerLegPivots[0].rotation.x = THREE.MathUtils.damp(guard.lowerLegPivots[0].rotation.x, 0.04 + kneeFlex, dampSpeed, dt);
    guard.lowerLegPivots[1].rotation.x = THREE.MathUtils.damp(guard.lowerLegPivots[1].rotation.x, 0.04 + kneeFlex, dampSpeed, dt);
    guard.lowerLegPivots[2].rotation.x = THREE.MathUtils.damp(guard.lowerLegPivots[2].rotation.x, -0.02 - kneeFlex * 0.5, dampSpeed, dt);
    guard.lowerLegPivots[3].rotation.x = THREE.MathUtils.damp(guard.lowerLegPivots[3].rotation.x, -0.02 - kneeFlex * 0.5, dampSpeed, dt);

    groundHorseToHoofReach(guard);

    guard.bodyBobGroup.rotation.x = atk.recoil * 0.028;
    guard.headNeckPivot.rotation.x = -0.06 + atk.recoil * 0.1;
    guard.headNeckPivot.rotation.y = 0;
    guard.tailPivot.rotation.x = 0.34 + atk.recoil * 0.08;
    guard.tailPivot.rotation.z = tailSwish * 0.14;
    guard.lancePennant.rotation.z = wind * 0.22 + atk.recoil * 0.24;

    // 2. Rider shoulder + elbow + wrist + horizontal spear + chest-guarding shield
    guard.riderTorsoPivot.rotation.x = atk.torsoPitch;
    guard.riderTorsoPivot.rotation.y = atk.torsoYaw;
    guard.rightShoulderPivot.rotation.set(atk.rShoulderRx, 0, atk.rShoulderRz);
    guard.rightElbowPivot.rotation.set(atk.rElbowRx, 0, 0);
    guard.handWristPivot.rotation.set(atk.rWristRx, 0, 0);
    guard.spearGroup.rotation.set(0, 0, 0);
    guard.leftShoulderPivot.rotation.set(atk.lShoulderRx, atk.lShoulderRy, atk.lShoulderRz);
    guard.leftElbowPivot.rotation.set(atk.lElbowRx, atk.lElbowRy, 0);
    return;
  }

  if (animMode === 'walk') {
    // Measured 4-beat warhorse walk stride with anatomical knee & hock flexion and locked y=0 hoof stance
    const stride = elapsed * 7.2 + phase;
    const walkAmp = 0.38;
    const legPhases = [
      stride,                    // 0: Front Left
      stride + Math.PI,          // 1: Front Right
      stride + Math.PI * 1.55,   // 2: Hind Left
      stride + Math.PI * 0.55,   // 3: Hind Right
    ];

    for (let i = 0; i < 4; i++) {
      const lp = legPhases[i];
      const swingSin = Math.sin(lp);
      const targetHip = guard.legRestTilts[i] + swingSin * walkAmp;
      const lift = Math.max(0, -Math.sin(lp + 0.35));
      // Front knees flex backward (+rx), hind cannons flex slightly forward (-rx) on forward reach
      const targetLower = i < 2 ? lift * 0.62 : -lift * 0.28;
      guard.legPivots[i].rotation.x = THREE.MathUtils.damp(guard.legPivots[i].rotation.x, targetHip, dampSpeed, dt);
      guard.lowerLegPivots[i].rotation.x = THREE.MathUtils.damp(guard.lowerLegPivots[i].rotation.x, targetLower, dampSpeed, dt);
    }

    groundHorseToHoofReach(guard);

    guard.bodyBobGroup.rotation.x = Math.sin(stride * 2) * 0.022;
    guard.headNeckPivot.rotation.x = Math.sin(stride * 2) * 0.05;
    guard.headNeckPivot.rotation.y = 0;
    guard.tailPivot.rotation.x = 0.28 + Math.sin(stride * 2) * 0.04;
    guard.tailPivot.rotation.z = tailSwish * 0.16;

    // Rider sits upright holding leaf-bladed spear forward-upward
    guard.riderTorsoPivot.rotation.x = 0.04 + Math.sin(stride * 2) * 0.022;
    guard.riderTorsoPivot.rotation.y = Math.sin(stride) * 0.03;
    guard.rightShoulderPivot.rotation.set(-0.22 + Math.sin(stride) * 0.04, 0, -0.06);
    guard.rightElbowPivot.rotation.set(-0.54, 0, 0);
    guard.handWristPivot.rotation.set(0.06, 0, 0);
    guard.spearGroup.rotation.set(0, -0.08, 0);
    guard.leftShoulderPivot.rotation.set(-0.32, 0.22 + Math.sin(stride) * 0.03, -0.14);
    guard.leftElbowPivot.rotation.set(-0.62, 0.24, 0);
    return;
  }

  if (animMode === 'mine') {
    // Dedicated mounted harvesting / resource-hoisting pose (spear slung safely across back)
    const cycleSec = 1.25;
    const raw = elapsed + phase * 0.23;
    const u = (((raw % cycleSec) + cycleSec) % cycleSec) / cycleSec;

    let reach01 = 0;
    if (u < 0.42) {
      reach01 = smooth01(u / 0.42); // Lean forward-right toward resource node
    } else if (u < 0.62) {
      reach01 = 1; // Gather / pick contact beat
    } else {
      reach01 = 1 - smooth01((u - 0.62) / 0.38); // Hoist bundle back toward saddle
    }

    // Horse stands planted & braced, gently dipping head to graze/wait
    for (let i = 0; i < 4; i++) {
      const sway = reach01 * (i % 2 === 0 ? 0.04 : -0.04);
      guard.legPivots[i].rotation.x = THREE.MathUtils.damp(guard.legPivots[i].rotation.x, guard.legRestTilts[i] + sway, dampSpeed, dt);
      guard.lowerLegPivots[i].rotation.x = THREE.MathUtils.damp(guard.lowerLegPivots[i].rotation.x, 0.04, dampSpeed, dt);
    }
    groundHorseToHoofReach(guard);

    guard.bodyBobGroup.rotation.x = reach01 * 0.015;
    guard.headNeckPivot.rotation.x = 0.28 + Math.sin(elapsed * 2.2 + phase) * 0.12;
    guard.headNeckPivot.rotation.y = Math.sin(elapsed * 1.3 + phase) * 0.08;
    guard.tailPivot.rotation.x = 0.28;
    guard.tailPivot.rotation.z = tailSwish * 0.14;

    // Rider leans out right/forward and works rhythmically with free right hand while left holds reins/shield
    guard.riderTorsoPivot.rotation.x = lerpNum(0.08, 0.46, reach01);
    guard.riderTorsoPivot.rotation.y = lerpNum(-0.12, 0.36, reach01);
    guard.rightShoulderPivot.rotation.set(lerpNum(-0.55, -1.28, reach01), lerpNum(0.1, -0.25, reach01), lerpNum(-0.18, -0.34, reach01));
    guard.rightElbowPivot.rotation.set(lerpNum(-1.05, -0.26, reach01), 0, 0);
    guard.handWristPivot.rotation.set(lerpNum(-0.2, 0.28, reach01), 0, 0);
    guard.leftShoulderPivot.rotation.set(-0.38 + reach01 * 0.14, 0.28, -0.18);
    guard.leftElbowPivot.rotation.set(-0.74, 0.28, 0);
    return;
  }

  if (animMode === 'rally') {
    const cheer = Math.sin(elapsed * 5.2 + phase);
    const rear = Math.max(0, Math.sin(elapsed * 3.1 + phase));
    guard.legPivots[0].rotation.x = guard.legRestTilts[0] - rear * 0.65;
    guard.legPivots[1].rotation.x = guard.legRestTilts[1] - rear * 0.58;
    guard.legPivots[2].rotation.x = guard.legRestTilts[2] + rear * 0.14;
    guard.legPivots[3].rotation.x = guard.legRestTilts[3] + rear * 0.14;
    guard.lowerLegPivots[0].rotation.x = rear * 0.55;
    guard.lowerLegPivots[1].rotation.x = rear * 0.5;
    guard.lowerLegPivots[2].rotation.x = 0;
    guard.lowerLegPivots[3].rotation.x = 0;

    groundHorseToHoofReach(guard, rear * 0.16);

    guard.bodyBobGroup.rotation.x = -rear * 0.2;
    guard.headNeckPivot.rotation.x = -rear * 0.16 + cheer * 0.05;
    guard.headNeckPivot.rotation.y = 0;
    guard.tailPivot.rotation.x = 0.28;
    guard.tailPivot.rotation.z = tailSwish * 0.18;

    guard.riderTorsoPivot.rotation.x = -0.05;
    guard.riderTorsoPivot.rotation.y = 0;
    guard.rightShoulderPivot.rotation.set(-0.78 + cheer * 0.15, 0, -0.12);
    guard.rightElbowPivot.rotation.set(-0.55, 0, 0);
    guard.handWristPivot.rotation.set(0.18, 0, 0);
    guard.spearGroup.rotation.set(0, 0, 0);
    guard.leftShoulderPivot.rotation.set(-0.34, 0.2, -0.16);
    guard.leftElbowPivot.rotation.set(-0.62, 0.24, 0);
    return;
  }

  // Idle / Gate Guarding stance: squarely grounded, spear angled forward-upward ready
  const breathe = Math.sin(elapsed * 2.1 + phase);
  const headNod = Math.sin(elapsed * 1.45 + phase * 1.3);

  for (let i = 0; i < 4; i++) {
    guard.legPivots[i].rotation.x = THREE.MathUtils.damp(guard.legPivots[i].rotation.x, guard.legRestTilts[i], dampSpeed, dt);
    guard.lowerLegPivots[i].rotation.x = THREE.MathUtils.damp(guard.lowerLegPivots[i].rotation.x, 0, dampSpeed, dt);
  }
  groundHorseToHoofReach(guard);

  guard.bodyBobGroup.rotation.x = 0;
  guard.headNeckPivot.rotation.x = headNod * 0.04;
  guard.headNeckPivot.rotation.y = 0;
  guard.tailPivot.rotation.x = 0.28;
  guard.tailPivot.rotation.z = tailSwish * 0.1;

  guard.riderTorsoPivot.rotation.x = breathe * 0.022;
  guard.riderTorsoPivot.rotation.y = 0;
  guard.rightShoulderPivot.rotation.set(-0.24 + breathe * 0.022, 0, -0.06);
  guard.rightElbowPivot.rotation.set(-0.52, 0, 0);
  guard.handWristPivot.rotation.set(0.06, 0, 0);
  guard.spearGroup.rotation.set(0, -0.08, 0);
  guard.leftShoulderPivot.rotation.set(-0.32, 0.22, -0.14);
  guard.leftElbowPivot.rotation.set(-0.62, 0.24, 0);
}
