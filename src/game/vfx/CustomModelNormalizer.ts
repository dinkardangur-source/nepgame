import * as THREE from 'three';

export interface Normalize3DOptions {
  targetHeight?: number;
  maxFootprint?: number;
  fallbackColorHex?: number;
  maxAniso?: number;
  alignLongAxisToZ?: boolean;
}

export function normalizeCustom3DScene(
  modelRoot: THREE.Object3D,
  options: Normalize3DOptions = {}
): THREE.Group {
  const {
    targetHeight = 2.5,
    maxFootprint = 3.5,
    fallbackColorHex = 0xb08d57,
    maxAniso = 1,
    alignLongAxisToZ = false,
  } = options;

  const wrapper = new THREE.Group();
  wrapper.name = 'Custom3DAssetNormalized';
  wrapper.add(modelRoot);

  wrapper.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(wrapper);
  if (box.isEmpty()) {
    throw new Error('The selected 3D GLB contains no visible mesh geometry.');
  }

  const size = new THREE.Vector3();
  box.getSize(size);
  if (alignLongAxisToZ && size.x > size.z * 1.25) {
    modelRoot.rotation.y += Math.PI / 2;
    wrapper.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(wrapper);
    box.getSize(size);
  }

  const horiz = Math.max(size.x, size.z, 0.001);
  let uniformScale = targetHeight / Math.max(size.y, 0.001);
  if (horiz * uniformScale > maxFootprint) {
    uniformScale = maxFootprint / horiz;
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
          const fallbackMat = new THREE.MeshStandardMaterial({
            color: fallbackColorHex,
            roughness: 0.56,
            metalness: 0.25,
            envMapIntensity: 0.58,
          });
          if (m) m.dispose();
          nextMats.push(fallbackMat);
          replaced = true;
        } else {
          if ('envMapIntensity' in m) {
            m.envMapIntensity = Math.max(0.55, Math.min(1.0, m.envMapIntensity ?? 0.65));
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

export function disposeNormalized3DSubtree(root: THREE.Object3D): void {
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
        for (const key of [
          'map',
          'normalMap',
          'roughnessMap',
          'metalnessMap',
          'emissiveMap',
          'alphaMap',
          'aoMap',
          'bumpMap',
        ]) {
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

export function isValidGlbOrGltfBuffer(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 12) return false;
  const view = new DataView(buf);
  if (view.getUint32(0, true) === 0x46546c67) return true;
  return new Uint8Array(buf)[0] === 0x7b;
}
