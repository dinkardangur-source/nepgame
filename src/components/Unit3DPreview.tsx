import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  CavalryAnimMode,
  CavalryGateGuardFactory,
  CavalryGateGuardInstance,
  normalizeCustomCavalryScene,
  updateCavalryGateGuardRig,
} from '../game/vfx/CavalryGateGuardRig';
import {
  FootUnitClass,
  TroopAnimMode,
  TroopUnit3DFactory,
  TroopUnit3DInstance,
  updateTroopUnit3DRig,
} from '../game/vfx/TroopUnit3DRig';
import {
  isValidGlbOrGltfBuffer,
  normalizeCustom3DScene,
} from '../game/vfx/CustomModelNormalizer';
import {
  ASSET_3D_SLOT_MAP,
  Asset3DSlotStatus,
  LOCAL_CAVALRY_GLB_URL,
  loadCustomAssetGlb,
  loadCustomCavalryGlb,
} from '../services/customCastleModelStore';
import { Direction8 } from '../game/UnitSpriteAtlases';

export type PreviewUnitClass = 'infantry' | 'archer' | 'cavalry';

export interface Unit3DPreviewProps {
  unitClass?: PreviewUnitClass;
  accentColor?: string;
  tierLabel?: string;
  compact?: boolean;
  assetStatus?: Asset3DSlotStatus;
}

const INFANTRY_MODES: Array<{ id: TroopAnimMode; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'March' },
  { id: 'attack', label: 'Attack' },
  { id: 'mine', label: 'Mine' },
  { id: 'rally', label: 'Rally' },
];

const STANDARD_MODES: Array<{ id: TroopAnimMode; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'March' },
  { id: 'attack', label: 'Attack' },
  { id: 'rally', label: 'Rally' },
];

const DIRECTIONS_8: Array<{ id: Direction8; label: string; yaw: number }> = [
  { id: 'front', label: 'Front', yaw: 0 },
  { id: 'frontRight', label: 'F-Right', yaw: Math.PI * 0.25 },
  { id: 'right', label: 'Right', yaw: Math.PI * 0.5 },
  { id: 'backRight', label: 'B-Right', yaw: Math.PI * 0.75 },
  { id: 'back', label: 'Back', yaw: Math.PI },
  { id: 'backLeft', label: 'B-Left', yaw: -Math.PI * 0.75 },
  { id: 'left', label: 'Left', yaw: -Math.PI * 0.5 },
  { id: 'frontLeft', label: 'F-Left', yaw: -Math.PI * 0.25 },
];

export const Unit3DPreview: React.FC<Unit3DPreviewProps> = ({
  unitClass = 'infantry',
  accentColor = '#facc15',
  tierLabel,
  compact = false,
  assetStatus,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [animMode, setAnimMode] = useState<TroopAnimMode>('idle');
  const [animDir, setAnimDir] = useState<Direction8>('front');

  const animModeRef = useRef<TroopAnimMode>('idle');
  const targetYawRef = useRef<number>(0);
  const dragActiveRef = useRef<boolean>(false);
  const lastDragXRef = useRef<number>(0);

  const cavFactoryRef = useRef<CavalryGateGuardFactory | null>(null);
  const cavGuardRef = useRef<CavalryGateGuardInstance | null>(null);
  const footFactoryRef = useRef<TroopUnit3DFactory | null>(null);
  const footUnitRef = useRef<TroopUnit3DInstance | null>(null);
  const maxAnisoRef = useRef<number>(1);
  const loadSeqRef = useRef<number>(0);

  const resolvedLabel =
    tierLabel ||
    (unitClass === 'cavalry'
      ? 'THAKURI CAVALRY'
      : unitClass === 'archer'
        ? 'LIMBU ARCHERY'
        : 'MAGAR INFANTRY');

  const activeModes = unitClass === 'infantry' ? INFANTRY_MODES : STANDARD_MODES;

  useEffect(() => {
    if (unitClass !== 'infantry' && animMode === 'mine') {
      setAnimMode('walk');
    }
  }, [unitClass, animMode]);

  useEffect(() => {
    animModeRef.current = animMode;
  }, [animMode]);

  useEffect(() => {
    const dirDef = DIRECTIONS_8.find((d) => d.id === animDir);
    if (dirDef) {
      targetYawRef.current = dirDef.yaw;
    }
  }, [animDir]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const stageW = compact ? 168 : 208;
    const stageH = compact ? 132 : 164;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(stageW, stageH, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    maxAnisoRef.current = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const isCavalry = unitClass === 'cavalry';
    const camera = new THREE.PerspectiveCamera(34, stageW / stageH, 0.1, 40);
    camera.position.set(0, isCavalry ? 2.15 : 1.85, isCavalry ? 5.25 : 4.25);
    camera.lookAt(0, isCavalry ? 1.25 : 1.05, 0);

    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.9);
    keyLight.position.set(3.2, 5.5, 4.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -2.6;
    keyLight.shadow.camera.right = 2.6;
    keyLight.shadow.camera.top = 3.2;
    keyLight.shadow.camera.bottom = -1.6;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLight.position.set(-3.5, 3.0, -3.5);
    scene.add(rimLight);

    const groundGeo = new THREE.CircleGeometry(isCavalry ? 1.75 : 1.35, 32);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.ShadowMaterial({ opacity: 0.48 });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    let cavFactory: CavalryGateGuardFactory | null = null;
    let cavGuard: CavalryGateGuardInstance | null = null;
    let footFactory: TroopUnit3DFactory | null = null;
    let footUnit: TroopUnit3DInstance | null = null;

    if (isCavalry) {
      cavFactory = new CavalryGateGuardFactory();
      cavGuard = cavFactory.createGuard('my', 1.0);
      cavGuard.group.position.set(0, 0, 0);
      cavGuard.group.rotation.y = targetYawRef.current;
      scene.add(cavGuard.group);
      cavFactoryRef.current = cavFactory;
      cavGuardRef.current = cavGuard;
      footFactoryRef.current = null;
      footUnitRef.current = null;
    } else {
      footFactory = new TroopUnit3DFactory();
      footUnit = footFactory.createUnit(unitClass as FootUnitClass, 'my', 1.0);
      footUnit.group.position.set(0, 0, 0);
      footUnit.group.rotation.y = targetYawRef.current;
      scene.add(footUnit.group);
      footFactoryRef.current = footFactory;
      footUnitRef.current = footUnit;
      cavFactoryRef.current = null;
      cavGuardRef.current = null;
    }

    let rafId = 0;
    let disposed = false;
    let lastMs = performance.now();
    const startMs = lastMs;

    const animate = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) * 0.001));
      lastMs = now;
      const elapsed = (now - startMs) * 0.001;

      if (cavGuard) {
        cavGuard.group.rotation.y = THREE.MathUtils.damp(
          cavGuard.group.rotation.y,
          targetYawRef.current,
          10,
          dt
        );
        const cavMode: CavalryAnimMode =
          animModeRef.current === 'mine' ? 'walk' : (animModeRef.current as CavalryAnimMode);
        updateCavalryGateGuardRig(cavGuard, elapsed, cavGuard.phase, dt, cavMode);
      } else if (footUnit) {
        footUnit.group.rotation.y = THREE.MathUtils.damp(
          footUnit.group.rotation.y,
          targetYawRef.current,
          10,
          dt
        );
        updateTroopUnit3DRig(footUnit, elapsed, footUnit.phase, dt, animModeRef.current);
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (cavGuard && cavFactory) {
        scene.remove(cavGuard.group);
        cavFactory.dispose();
      }
      if (footUnit && footFactory) {
        scene.remove(footUnit.group);
        footFactory.dispose();
      }
      cavFactoryRef.current = null;
      cavGuardRef.current = null;
      footFactoryRef.current = null;
      footUnitRef.current = null;
      groundGeo.dispose();
      groundMat.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [compact, unitClass]);

  useEffect(() => {
    const isCavalry = unitClass === 'cavalry';
    const cavFactory = cavFactoryRef.current;
    const footFactory = footFactoryRef.current;
    if (isCavalry && !cavFactory) return;
    if (!isCavalry && !footFactory) return;

    const seq = ++loadSeqRef.current;
    let cancelled = false;

    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('/draco/gltf/');
    loader.setDRACOLoader(draco);
    loader.setMeshoptDecoder(MeshoptDecoder);

    const spec = ASSET_3D_SLOT_MAP[unitClass];

    const applyScene = (sceneRoot: THREE.Group, animations: THREE.AnimationClip[]) => {
      if (isCavalry && cavFactory) {
        const normalized = normalizeCustomCavalryScene(sceneRoot, maxAnisoRef.current);
        cavFactory.applyCustomTemplate(normalized, animations);
      } else if (!isCavalry && footFactory) {
        const normalized = normalizeCustom3DScene(sceneRoot, {
          targetHeight: spec.targetHeight,
          maxFootprint: spec.maxFootprint,
          fallbackColorHex: spec.fallbackColorHex,
          maxAniso: maxAnisoRef.current,
        });
        footFactory.applyCustomTemplate(unitClass as FootUnitClass, normalized, animations);
      }
    };

    const syncModel = async () => {
      try {
        const customRec = isCavalry
          ? await loadCustomCavalryGlb()
          : await loadCustomAssetGlb(unitClass);
        if (cancelled || seq !== loadSeqRef.current) return;
        if (customRec?.buffer) {
          const gltf = await loader.parseAsync(customRec.buffer.slice(0), '');
          if (cancelled || seq !== loadSeqRef.current) return;
          applyScene(gltf.scene, gltf.animations);
          return;
        }
      } catch {
        // Fallback to local or procedural
      }

      const dropInUrl = isCavalry ? LOCAL_CAVALRY_GLB_URL : spec.localDropInUrl;
      if (dropInUrl) {
        try {
          const resp = await fetch(dropInUrl, { cache: 'no-store' });
          if (cancelled || seq !== loadSeqRef.current) return;
          if (resp.ok) {
            const ct = (resp.headers.get('content-type') || '').toLowerCase();
            if (!ct.includes('text/html')) {
              const buf = await resp.arrayBuffer();
              if (cancelled || seq !== loadSeqRef.current) return;
              if (isValidGlbOrGltfBuffer(buf)) {
                const gltf = await loader.parseAsync(buf.slice(0), '/assets/models/');
                if (cancelled || seq !== loadSeqRef.current) return;
                applyScene(gltf.scene, gltf.animations);
                return;
              }
            }
          }
        } catch {
          // Use procedural 3D rig
        }
      }

      if (!cancelled && seq === loadSeqRef.current) {
        if (isCavalry && cavFactory) {
          cavFactory.applyCustomTemplate(null, []);
        } else if (!isCavalry && footFactory) {
          footFactory.applyCustomTemplate(unitClass as FootUnitClass, null, []);
        }
      }
    };

    syncModel().finally(() => {
      draco.dispose();
    });

    return () => {
      cancelled = true;
    };
  }, [unitClass, assetStatus?.source, assetStatus?.fileName, compact]);

  const stageW = compact ? 168 : 208;
  const stageH = compact ? 132 : 164;

  const modelSourceTag =
    assetStatus?.source === 'custom'
      ? 'CUSTOM 3D GLB'
      : assetStatus?.source === 'local'
        ? 'LOCAL 3D GLB'
        : '3D PROCEDURAL RIG';

  const radialGlow =
    unitClass === 'cavalry'
      ? 'radial-gradient(circle at 50% 62%, rgba(234, 88, 12, 0.24), rgba(15, 23, 42, 0.94) 74%)'
      : unitClass === 'archer'
        ? 'radial-gradient(circle at 50% 62%, rgba(14, 116, 144, 0.28), rgba(15, 23, 42, 0.94) 74%)'
        : 'radial-gradient(circle at 50% 62%, rgba(185, 28, 28, 0.28), rgba(15, 23, 42, 0.94) 74%)';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: compact ? 'column' : 'row',
        gap: '10px',
        padding: compact ? '8px' : '10px 12px',
        borderRadius: '8px',
        background: 'rgba(2, 6, 23, 0.68)',
        border: `1px solid ${accentColor}44`,
        alignItems: compact ? 'stretch' : 'center',
      }}
    >
      {/* Interactive 3D Stage (Zero 2D Sprite / Image) */}
      <div
        style={{
          width: `${stageW}px`,
          height: `${stageH}px`,
          borderRadius: '7px',
          background: radialGlow,
          border: `1px solid ${accentColor}55`,
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
          position: 'relative',
          alignSelf: compact ? 'center' : undefined,
          cursor: 'grab',
          touchAction: 'none',
        }}
        title={`Drag horizontally to rotate 3D ${resolvedLabel}`}
        onPointerDown={(e) => {
          dragActiveRef.current = true;
          lastDragXRef.current = e.clientX;
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragActiveRef.current) return;
          const dx = e.clientX - lastDragXRef.current;
          lastDragXRef.current = e.clientX;
          targetYawRef.current += dx * 0.015;
        }}
        onPointerUp={(e) => {
          dragActiveRef.current = false;
          (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
        }}
        onPointerCancel={() => {
          dragActiveRef.current = false;
        }}
      >
        <canvas
          ref={canvasRef}
          width={stageW}
          height={stageH}
          style={{
            width: `${stageW}px`,
            height: `${stageH}px`,
            display: 'block',
          }}
        />
        <span
          style={{
            position: 'absolute',
            bottom: '4px',
            right: '6px',
            font: "700 9.5px 'Barlow Condensed', sans-serif",
            color: '#e2e8f0',
            opacity: 0.85,
            letterSpacing: '0.04em',
            pointerEvents: 'none',
          }}
        >
          {modelSourceTag}
        </span>
      </div>

      {/* Right: Interactive State & Facing Controls */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div
          style={{
            font: "800 13px 'Barlow Condensed', sans-serif",
            color: accentColor,
            letterSpacing: '0.03em',
          }}
        >
          {resolvedLabel} · 3D MODEL PREVIEW
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${activeModes.length}, minmax(0, 1fr))`,
            gap: '4px',
          }}
        >
          {activeModes.map((m) => {
            const active = animMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setAnimMode(m.id)}
                style={{
                  minHeight: '34px',
                  padding: '4px 6px',
                  borderRadius: '6px',
                  background: active
                    ? 'linear-gradient(180deg, #b45309, #78350f)'
                    : 'rgba(30, 41, 59, 0.85)',
                  border: active ? `1px solid ${accentColor}` : '1px solid rgba(148, 163, 184, 0.25)',
                  color: active ? '#fef08a' : '#cbd5e1',
                  font: "700 11.5px 'Barlow Condensed', sans-serif",
                  cursor: 'pointer',
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '5px' }}>
          {DIRECTIONS_8.map((d) => {
            const active = animDir === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setAnimDir(d.id);
                  targetYawRef.current = d.yaw;
                }}
                style={{
                  minHeight: '30px',
                  padding: '3px 6px',
                  borderRadius: '5px',
                  background: active ? 'rgba(14, 116, 144, 0.72)' : 'rgba(15, 23, 42, 0.8)',
                  border: active
                    ? '1px solid #38bdf8'
                    : '1px solid rgba(148, 163, 184, 0.2)',
                  color: active ? '#e0f2fe' : '#94a3b8',
                  font: "700 10.5px 'Barlow Condensed', sans-serif",
                  cursor: 'pointer',
                }}
              >
                {d.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
