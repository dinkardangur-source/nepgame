import * as THREE from 'three';
import { WorldCoordinates } from './WorldCoordinates';
import { TerrainGenerator } from './TerrainGenerator';

/**
 * CameraController.ts
 * Screen-Focused Strategy Camera Controller for Three.js.
 * Features:
 * - Screen-centered forward strategy viewing angle (yaw = 0 facing the Citadel & Fortress squarely)
 * - Auto-focuses selected entities cleanly into the center of the screen
 * - Smooth exponential damping for panning, zooming, and optional orbit rotation (Right-drag or Q/E)
 * - Zero-GC pre-allocated math vectors and change-only UI notification (no 60Hz React re-render spam)
 */

export interface CameraControllerOptions {
  domElement: HTMLElement;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  terrainGenerator?: TerrainGenerator | null;
  initialTarget?: [number, number, number];
  minZoom?: number;
  maxZoom?: number;
  onUpdate?: (info: {
    x: number;
    y: number;
    z: number;
    zoom: number;
    yaw: number;
    minZoom?: number;
    maxZoom?: number;
  }) => void;
  onSelectObject?: (obj: THREE.Object3D | null, screenPos: { x: number; y: number } | null) => void;
  onRightClick?: (
    groundPoint: THREE.Vector3 | null,
    hitObject: THREE.Object3D | null,
    screenPos: { x: number; y: number }
  ) => void;
  pickableObjects?: THREE.Object3D[];
}

export class CameraController {
  public camera: THREE.OrthographicCamera;
  private domElement: HTMLElement;
  private terrainGenerator: TerrainGenerator | null;

  // Camera Target in World Coordinates (Focused on My Castle / Center of 3200x3200 Continent)
  public target = new THREE.Vector3(1600, 10, 1568);
  private desiredTarget = new THREE.Vector3(1600, 10, 1568);
  private homeCoords = { x: 1600, z: 1568 };

  // Zoom management:
  // - World Land ("main land") keeps minZoom at 25px reference asset view (Zoom Out 100) and allows up to 4.0x max close-up zoom.
  // - Inside Kingdom mode keeps 0.24x..3.2x zoom for detailed courtyard inspection.
  public static readonly WORLD_ASSET_MAX_PX = 50;
  public static readonly WORLD_ASSET_MIN_PX = 25;
  public static readonly WORLD_ASSET_REF_METERS = 14.0;
  public static readonly WORLD_MAINLAND_MAX_ZOOM = 4.0;
  public static readonly WORLD_DEFAULT_HOME_ZOOM = 0.5016;
  public zoom = 0.5016;
  private desiredZoom = 0.5016;
  public minZoom = 0.135;
  public maxZoom = 4.0;

  // True 2.5D Orthographic Isometric Viewing Angles:
  // Classic 45-deg southeast azimuth (yaw = PI/4) & atan(1/sqrt(2)) (~35.264 deg) isometric elevation
  public static readonly ISO_YAW = Math.PI / 4;
  public static readonly ISO_PITCH = Math.atan(Math.SQRT1_2); // ~0.61548 rad (35.264°)
  private readonly BASE_DISTANCE = 96;
  private readonly BASE_ORTHO_HALF_HEIGHT = 30.25;
  private readonly ORTHO_CAM_OFFSET = 1800;
  private pitch = CameraController.ISO_PITCH;
  private desiredPitch = CameraController.ISO_PITCH;
  private yaw = CameraController.ISO_YAW;
  private desiredYaw = CameraController.ISO_YAW;

  // Single-pointer & Multi-touch Input states (Full Mobile Touch Support)
  private isPointerDown = false;
  private isRightDrag = false;
  private isDragging = false;
  private primaryPointerId: number | null = null;
  private primaryPointerType = 'mouse';
  private pointerStart = { x: 0, y: 0 };
  private lastPointer = { x: 0, y: 0 };
  private activePointers = new Map<
    number,
    { clientX: number; clientY: number; pointerType: string; button: number }
  >();
  private hadMultiTouch = false;
  private lastPinchDistance = 0;
  private lastPinchMidpoint = { x: 0, y: 0 };
  private activeKeys = new Set<string>();
  private resizeObserver: ResizeObserver | null = null;

  // Callbacks
  private onUpdate?: (info: {
    x: number;
    y: number;
    z: number;
    zoom: number;
    yaw: number;
    minZoom?: number;
    maxZoom?: number;
  }) => void;
  private onSelectObject?: (obj: THREE.Object3D | null, screenPos: { x: number; y: number } | null) => void;
  private onRightClick?: (
    groundPoint: THREE.Vector3 | null,
    hitObject: THREE.Object3D | null,
    screenPos: { x: number; y: number }
  ) => void;
  private pickableObjects: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();

  // Pre-allocated math helpers (Zero GC in update/input loop)
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private lastWorldPoint: THREE.Vector3 | null = null;
  private readonly _ndc = new THREE.Vector2();
  private readonly _intersectPt = new THREE.Vector3();
  private readonly _deltaWorld = new THREE.Vector3();
  private readonly _lookAtTarget = new THREE.Vector3();

  // Cached UI notification state to prevent redundant 60fps React re-renders
  private lastReportedX = -9999;
  private lastReportedY = -9999;
  private lastReportedZ = -9999;
  private lastReportedZoom = -9999;
  private lastReportedYaw = -9999;
  private lastReportedMinZoom = -9999;
  private lastReportedMaxZoom = -9999;

  constructor(options: CameraControllerOptions) {
    this.domElement = options.domElement;
    this.terrainGenerator = options.terrainGenerator ?? null;
    this.minZoom = options.minZoom ?? 0.048;
    this.maxZoom = options.maxZoom ?? 3.2;
    this.onUpdate = options.onUpdate;
    this.onSelectObject = options.onSelectObject;
    this.onRightClick = options.onRightClick;
    this.pickableObjects = options.pickableObjects ?? [];

    if (options.initialTarget) {
      this.target.set(options.initialTarget[0], options.initialTarget[1], options.initialTarget[2]);
      this.desiredTarget.copy(this.target);
      this.homeCoords = { x: options.initialTarget[0], z: options.initialTarget[2] };
    }

    this.syncZoomBounds();
    const initialZoom = THREE.MathUtils.clamp(
      CameraController.WORLD_DEFAULT_HOME_ZOOM,
      this.minZoom,
      this.maxZoom
    );
    this.zoom = initialZoom;
    this.desiredZoom = initialZoom;

    const w = Math.max(1, this.domElement.clientWidth || 16);
    const h = Math.max(1, this.domElement.clientHeight || 9);
    const aspect = w / h;
    const halfH = this.BASE_ORTHO_HALF_HEIGHT / Math.max(0.01, this.zoom);
    const halfW = halfH * aspect;
    this.camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, -1600, 15200);
    this.domElement.style.touchAction = 'none';
    this.domElement.style.userSelect = 'none';
    (this.domElement.style as unknown as Record<string, string>).webkitUserSelect = 'none';

    this.bindEvents();
    this.updateCameraTransform();
  }

  /**
   * Synchronizes zoom limits for the active scene mode:
   * - World Land: allows zooming all the way in up to 4.0x while keeping Zoom Out 100 anchored at 25px reference asset height
   * - Inside Kingdom: keeps 0.24x..3.2x zoom range
   */
  public syncZoomBounds() {
    if (this.insideKingdomMode) {
      this.minZoom = 0.24;
      this.maxZoom = 3.2;
    } else {
      const viewH = Math.max(320, this.domElement?.clientHeight || 800);
      const worldSpan = this.BASE_ORTHO_HALF_HEIGHT * 2;
      this.maxZoom = CameraController.WORLD_MAINLAND_MAX_ZOOM;
      this.minZoom =
        (CameraController.WORLD_ASSET_MIN_PX * worldSpan) /
        (viewH * CameraController.WORLD_ASSET_REF_METERS);
    }
    this.zoom = THREE.MathUtils.clamp(this.zoom, this.minZoom, this.maxZoom);
    this.desiredZoom = THREE.MathUtils.clamp(this.desiredZoom, this.minZoom, this.maxZoom);
  }

  /**
   * Keeps the camera target framed inside the 3200x3200 green continent without exposing void edges.
   */
  private clampDesiredTargetToMap() {
    const w = Math.max(1, this.domElement?.clientWidth || 16);
    const h = Math.max(1, this.domElement?.clientHeight || 9);
    const aspect = Math.max(0.5, w / h);
    const halfH = this.BASE_ORTHO_HALF_HEIGHT / Math.max(0.01, this.desiredZoom);
    const halfW = halfH * aspect;
    const dynamicMargin = THREE.MathUtils.clamp(Math.round(Math.max(halfW, halfH) * 0.55), 20, 1380);
    const clamped = WorldCoordinates.clampToMap(this.desiredTarget.x, this.desiredTarget.z, dynamicMargin);
    this.desiredTarget.x = clamped.x;
    this.desiredTarget.z = clamped.z;
  }

  public setTerrainGenerator(terrainGenerator: TerrainGenerator | null) {
    this.terrainGenerator = terrainGenerator;
  }

  private getGroundHeight(x: number, z: number): number {
    return this.terrainGenerator ? this.terrainGenerator.getHeightAt(x, z) : 10.0;
  }

  public setPickables(pickables: THREE.Object3D[]) {
    this.pickableObjects = pickables;
  }

  public updateHomeCoordsOnly(x: number, z: number) {
    const clamped = WorldCoordinates.clampToMap(x, z);
    this.homeCoords = { x: clamped.x, z: clamped.z };
  }

  public setHomeCoordinates(x: number, z: number, snapImmediately = false) {
    const clamped = WorldCoordinates.clampToMap(x, z);
    this.homeCoords = { x: clamped.x, z: clamped.z };
    const y = this.getGroundHeight(clamped.x, clamped.z);
    if (snapImmediately) {
      this.target.set(clamped.x, y, clamped.z);
      this.desiredTarget.set(clamped.x, y, clamped.z);
      this.updateCameraTransform();
    } else {
      this.desiredTarget.set(clamped.x, y, clamped.z);
    }
  }

  private insideKingdomMode = false;

  /**
   * Reset view back to true 2.5D orthographic isometric My Castle (or reversed Inside Kingdom angle if active)
   */
  public resetToHome(snapImmediately = false) {
    if (this.insideKingdomMode) {
      this.focusInsideKingdom(snapImmediately);
      return;
    }
    this.syncZoomBounds();
    this.desiredTarget.set(
      this.homeCoords.x,
      this.getGroundHeight(this.homeCoords.x, this.homeCoords.z),
      this.homeCoords.z
    );
    this.desiredZoom = THREE.MathUtils.clamp(
      CameraController.WORLD_DEFAULT_HOME_ZOOM,
      this.minZoom,
      this.maxZoom
    );
    this.desiredYaw = CameraController.ISO_YAW;
    this.desiredPitch = CameraController.ISO_PITCH;
    if (snapImmediately) {
      this.target.copy(this.desiredTarget);
      this.zoom = this.desiredZoom;
      this.yaw = this.desiredYaw;
      this.pitch = this.desiredPitch;
      this.updateCameraTransform();
    }
  }

  /**
   * Focus inside the 3D Walled Imperial Citadel Kingdom + 20 Southern Outer-Gate Building Plots
   * Uses reversed 2.5D isometric direction (-ISO_YAW, looking from South-West toward North-East)
   */
  public focusInsideKingdom(snapImmediately = false) {
    this.insideKingdomMode = true;
    this.syncZoomBounds();
    this.desiredTarget.set(1600, 10.0, 1636);
    this.desiredZoom = 0.36;
    this.desiredYaw = -CameraController.ISO_YAW;
    this.desiredPitch = CameraController.ISO_PITCH;
    if (snapImmediately) {
      this.target.copy(this.desiredTarget);
      this.zoom = this.desiredZoom;
      this.yaw = this.desiredYaw;
      this.pitch = this.desiredPitch;
      this.updateCameraTransform();
    }
  }

  public resetOrientationToNorth() {
    this.desiredYaw = this.insideKingdomMode ? -CameraController.ISO_YAW : CameraController.ISO_YAW;
    this.desiredPitch = CameraController.ISO_PITCH;
  }

  public setInsideKingdomMode(active: boolean) {
    this.insideKingdomMode = active;
    this.syncZoomBounds();
  }

  /**
   * Zoom Out 100 (Full strategic zoom-out to 25px world asset view)
   */
  public zoomOutTo100() {
    this.insideKingdomMode = false;
    this.syncZoomBounds();
    this.desiredTarget.set(1600, this.getGroundHeight(1600, 1600), 1600);
    this.desiredZoom = this.minZoom;
    this.desiredYaw = CameraController.ISO_YAW;
    this.desiredPitch = CameraController.ISO_PITCH;
  }

  /**
   * Smoothly pan and focus camera onto any world coordinate
   */
  public panTo(x: number, z: number) {
    this.desiredTarget.x = x;
    this.desiredTarget.z = z;
    this.clampDesiredTargetToMap();
    const y = this.getGroundHeight(this.desiredTarget.x, this.desiredTarget.z);
    this.desiredTarget.y = y;
  }

  /**
   * Focus camera directly onto an entity in the center of the screen
   */
  public focusOn(x: number, z: number, targetZoom?: number) {
    if (targetZoom !== undefined) {
      this.desiredZoom = THREE.MathUtils.clamp(targetZoom, this.minZoom, this.maxZoom);
    } else {
      const preferredZoom = Math.min(1.25, this.maxZoom);
      if (this.desiredZoom < preferredZoom) {
        this.desiredZoom = preferredZoom;
      }
    }
    this.panTo(x, z);
  }

  /**
   * Adjust zoom step proportionally so zooming across active range is smooth
   */
  public adjustZoom(delta: number) {
    const scaledDelta = this.insideKingdomMode
      ? delta * Math.max(0.35, this.desiredZoom)
      : delta * Math.max(0.18, this.desiredZoom * 1.15);
    this.desiredZoom = THREE.MathUtils.clamp(this.desiredZoom + scaledDelta, this.minZoom, this.maxZoom);
    this.clampDesiredTargetToMap();
  }

  public setZoom(z: number) {
    this.desiredZoom = THREE.MathUtils.clamp(z, this.minZoom, this.maxZoom);
    this.clampDesiredTargetToMap();
  }

  private onTouchMovePrevent = (e: TouchEvent) => {
    if (e.cancelable) e.preventDefault();
  };

  private onOrientationChange = () => {
    setTimeout(this.onWindowResize, 60);
    setTimeout(this.onWindowResize, 220);
  };

  private clearAllPointers = () => {
    this.activePointers.clear();
    this.isPointerDown = false;
    this.isRightDrag = false;
    this.isDragging = false;
    this.lastWorldPoint = null;
    this.primaryPointerId = null;
    this.lastPinchDistance = 0;
    this.hadMultiTouch = false;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.clearAllPointers();
    }
  };

  private bindEvents() {
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.domElement.addEventListener('touchmove', this.onTouchMovePrevent, { passive: false });
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onWindowResize);
    window.addEventListener('orientationchange', this.onOrientationChange);
    window.addEventListener('blur', this.clearAllPointers);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.onWindowResize();
      });
      this.resizeObserver.observe(this.domElement);
    }
  }

  public dispose() {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.domElement.removeEventListener('touchmove', this.onTouchMovePrevent);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.domElement.removeEventListener('wheel', this.onWheel);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onWindowResize);
    window.removeEventListener('orientationchange', this.onOrientationChange);
    window.removeEventListener('blur', this.clearAllPointers);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private getPinchMetrics(): { distance: number; midX: number; midY: number } | null {
    if (this.activePointers.size < 2) return null;
    const pts = Array.from(this.activePointers.values());
    const p1 = pts[0];
    const p2 = pts[1];
    return {
      distance: Math.hypot(p2.clientX - p1.clientX, p2.clientY - p1.clientY),
      midX: (p1.clientX + p2.clientX) * 0.5,
      midY: (p1.clientY + p2.clientY) * 0.5,
    };
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;

    this.activePointers.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
      pointerType: e.pointerType || 'mouse',
      button: e.button,
    });

    try {
      this.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic pointers
    }

    if (this.activePointers.size >= 2) {
      // Transition cleanly into two-finger pinch-zoom + midpoint pan mode
      this.hadMultiTouch = true;
      this.isPointerDown = false;
      this.isDragging = true;
      this.lastWorldPoint = null;
      const metrics = this.getPinchMetrics();
      if (metrics) {
        this.lastPinchDistance = metrics.distance;
        this.lastPinchMidpoint = { x: metrics.midX, y: metrics.midY };
      }
      return;
    }

    // Single touch or mouse drag start
    this.hadMultiTouch = false;
    this.primaryPointerId = e.pointerId;
    this.primaryPointerType = e.pointerType || 'mouse';
    this.isPointerDown = true;
    this.isRightDrag = e.pointerType === 'mouse' && e.button === 2;
    this.isDragging = false;
    this.pointerStart.x = e.clientX;
    this.pointerStart.y = e.clientY;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;

    if (!this.isRightDrag) {
      const hit = this.getGroundIntersection(e.clientX, e.clientY);
      this.lastWorldPoint = hit ? hit.clone() : null;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.activePointers.has(e.pointerId)) {
      if (!this.isPointerDown) return;
    } else {
      const prev = this.activePointers.get(e.pointerId)!;
      prev.clientX = e.clientX;
      prev.clientY = e.clientY;
    }

    // Multi-touch: 2-finger pinch zoom & midpoint pan
    if (this.activePointers.size >= 2) {
      const metrics = this.getPinchMetrics();
      if (metrics && this.lastPinchDistance > 0) {
        const distDelta = metrics.distance - this.lastPinchDistance;
        const rect = this.domElement.getBoundingClientRect();
        const refSize = Math.max(120, Math.min(rect.width, rect.height));
        const zoomStep = (distDelta / refSize) * 2.4;
        if (Math.abs(zoomStep) > 0.001) {
          this.adjustZoom(zoomStep);
        }

        // Midpoint two-finger pan (1:1 screen-locked for orthographic projection)
        const mdx = metrics.midX - this.lastPinchMidpoint.x;
        const mdy = metrics.midY - this.lastPinchMidpoint.y;
        if (Math.abs(mdx) > 0.2 || Math.abs(mdy) > 0.2) {
          const viewH = Math.max(120, this.domElement.clientHeight);
          const worldPerPx = (this.BASE_ORTHO_HALF_HEIGHT * 2) / (this.zoom * viewH);
          const cosYaw = Math.cos(this.yaw);
          const sinYaw = Math.sin(this.yaw);
          const forwardFactor = worldPerPx / Math.max(0.35, Math.sin(this.pitch));
          this.desiredTarget.x -= mdx * worldPerPx * cosYaw + mdy * forwardFactor * sinYaw;
          this.desiredTarget.z -= -mdx * worldPerPx * sinYaw + mdy * forwardFactor * cosYaw;
          this.clampDesiredTargetToMap();
        }

        this.lastPinchDistance = metrics.distance;
        this.lastPinchMidpoint = { x: metrics.midX, y: metrics.midY };
      }
      return;
    }

    if (!this.isPointerDown || this.primaryPointerId !== e.pointerId || this.hadMultiTouch) return;

    const dx = e.clientX - this.pointerStart.x;
    const dy = e.clientY - this.pointerStart.y;
    // Touch screens get a forgiving 12px tap jitter threshold vs 5px for mouse
    const dragThreshold = this.primaryPointerType === 'touch' ? 12 : 5;

    if (!this.isDragging && Math.hypot(dx, dy) > dragThreshold) {
      this.isDragging = true;
    }

    if (this.isDragging) {
      if (this.isRightDrag) {
        const stepX = e.clientX - this.lastPointer.x;
        const stepY = e.clientY - this.lastPointer.y;
        this.desiredYaw -= stepX * 0.0055;
        this.desiredPitch = THREE.MathUtils.clamp(this.desiredPitch + stepY * 0.004, 0.45, 1.05);
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
      } else {
        const curWorldPoint = this.getGroundIntersection(e.clientX, e.clientY);
        if (this.lastWorldPoint && curWorldPoint) {
          this._deltaWorld.subVectors(this.lastWorldPoint, curWorldPoint);
          const maxPanStep = Math.max(40, (this.BASE_DISTANCE / this.zoom) * 0.45);
          if (this._deltaWorld.length() > maxPanStep) {
            this._deltaWorld.setLength(maxPanStep);
          }
          this.desiredTarget.add(this._deltaWorld);
          this.clampDesiredTargetToMap();

          const updatedHit = this.getGroundIntersection(e.clientX, e.clientY);
          if (updatedHit) {
            this.lastWorldPoint.copy(updatedHit);
          }
        } else {
          // Fallback pixel-to-world pan matched to orthographic frustum
          const stepX = e.clientX - this.lastPointer.x;
          const stepY = e.clientY - this.lastPointer.y;
          const viewH = Math.max(120, this.domElement.clientHeight);
          const worldPerPx = (this.BASE_ORTHO_HALF_HEIGHT * 2) / (this.zoom * viewH);
          const cosYaw = Math.cos(this.yaw);
          const sinYaw = Math.sin(this.yaw);
          const forwardFactor = worldPerPx / Math.max(0.35, Math.sin(this.pitch));
          this.desiredTarget.x -= stepX * worldPerPx * cosYaw + stepY * forwardFactor * sinYaw;
          this.desiredTarget.z -= -stepX * worldPerPx * sinYaw + stepY * forwardFactor * cosYaw;
          this.clampDesiredTargetToMap();
        }
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
      }
    }
  };

  private finishPointerTracking(e: PointerEvent, allowSelection: boolean) {
    this.activePointers.delete(e.pointerId);
    try {
      if (this.domElement.hasPointerCapture(e.pointerId)) {
        this.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (this.activePointers.size >= 2) {
      const metrics = this.getPinchMetrics();
      if (metrics) {
        this.lastPinchDistance = metrics.distance;
        this.lastPinchMidpoint = { x: metrics.midX, y: metrics.midY };
      }
      return;
    }

    if (this.activePointers.size === 1) {
      // Dropped from 2 fingers to 1 finger; smoothly resume single-finger panning without triggering tap selection
      const entry = this.activePointers.entries().next().value as
        | [number, { clientX: number; clientY: number; pointerType: string; button: number }]
        | undefined;
      if (entry) {
        const [remId, rem] = entry;
        this.primaryPointerId = remId;
        this.primaryPointerType = rem.pointerType || 'touch';
        this.isPointerDown = true;
        this.isDragging = true;
        this.hadMultiTouch = true;
        this.lastPointer.x = rem.clientX;
        this.lastPointer.y = rem.clientY;
        const hit = this.getGroundIntersection(rem.clientX, rem.clientY);
        this.lastWorldPoint = hit ? hit.clone() : null;
      } else {
        this.isPointerDown = false;
        this.lastWorldPoint = null;
      }
      return;
    }

    // All pointers lifted
    const wasRight = this.isRightDrag;
    const wasDragging = this.isDragging;
    const wasMultiTouch = this.hadMultiTouch;
    const wasPrimary = this.primaryPointerId === e.pointerId;
    const isTouchTap = (e.pointerType || this.primaryPointerType) === 'touch';

    this.isPointerDown = false;
    this.isRightDrag = false;
    this.isDragging = false;
    this.lastWorldPoint = null;
    this.primaryPointerId = null;
    this.lastPinchDistance = 0;
    this.hadMultiTouch = false;

    if (allowSelection && wasPrimary && !wasDragging && !wasMultiTouch) {
      if (wasRight) {
        this.handleRightClickDispatch(e.clientX, e.clientY);
      } else {
        this.handleObjectSelection(e.clientX, e.clientY, isTouchTap);
      }
    }
  }

  private onPointerUp = (e: PointerEvent) => {
    this.finishPointerTracking(e, true);
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.finishPointerTracking(e, false);
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const zoomDelta = e.deltaY < 0 ? 0.14 : -0.14;
    this.adjustZoom(zoomDelta);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

    this.activeKeys.add(e.code);

    if (e.code === 'Equal' || e.code === 'NumpadAdd') {
      this.adjustZoom(0.2);
    } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
      this.adjustZoom(-0.2);
    } else if (e.code === 'Home' || e.code === 'KeyH') {
      this.resetToHome();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.activeKeys.delete(e.code);
  };

  private lastResizeW = 0;
  private lastResizeH = 0;

  private onWindowResize = () => {
    if (!this.domElement) return;
    const w = this.domElement.clientWidth;
    const h = this.domElement.clientHeight;
    if (w <= 0 || h <= 0) return;
    if (w === this.lastResizeW && h === this.lastResizeH) return;
    this.syncAfterContainerResize(w, h);
  };

  public syncAfterContainerResize(w: number, h: number) {
    if (w <= 0 || h <= 0) return;
    this.lastResizeW = w;
    this.lastResizeH = h;
    this.syncZoomBounds();
    this.syncOrthographicFrustum(w, h);
  }

  private syncOrthographicFrustum(w: number, h: number) {
    const aspect = Math.max(0.25, w / Math.max(1, h));
    const halfH = this.BASE_ORTHO_HALF_HEIGHT / Math.max(0.01, this.zoom);
    const halfW = halfH * aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Raycast to ground plane for accurate screen-aligned drag panning
   */
  private getGroundIntersection(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this._ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    this.raycaster.setFromCamera(this._ndc, this.camera);
    this.groundPlane.constant = -this.target.y;
    return this.raycaster.ray.intersectPlane(this.groundPlane, this._intersectPt);
  }

  /**
   * Raycast against pickable objects upon clicking/tapping (with generous touch hit-radius fallback)
   */
  private handleObjectSelection(clientX: number, clientY: number, isTouch = false) {
    if (!this.onSelectObject) return;

    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const probeOffsets: Array<[number, number]> = isTouch
      ? [
          [0, 0],
          [0, -14],
          [14, 0],
          [0, 14],
          [-14, 0],
          [10, -10],
          [-10, -10],
          [10, 10],
          [-10, 10],
          [0, -26],
          [24, 0],
          [-24, 0],
        ]
      : [[0, 0]];

    let hitObj: THREE.Object3D | null = null;
    for (const [ox, oy] of probeOffsets) {
      this._ndc.set(
        (((clientX + ox) - rect.left) / rect.width) * 2 - 1,
        -(((clientY + oy) - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(this._ndc, this.camera);
      const intersects = this.raycaster.intersectObjects(this.pickableObjects, true);
      const isNodeVisible = (obj: THREE.Object3D): boolean => {
        let node: THREE.Object3D | null = obj;
        while (node) {
          if (!node.visible) return false;
          node = node.parent;
        }
        return true;
      };
      const visibleGuardHit = intersects.find(
        (hit) => hit.object.userData?.isGateGuardHit && isNodeVisible(hit.object)
      );
      const visibleHit = visibleGuardHit ?? intersects.find((hit) => isNodeVisible(hit.object));
      if (visibleHit) {
        hitObj = visibleHit.object;
        break;
      }
    }

    if (hitObj) {
      let hit = hitObj;
      while (
        hit.parent &&
        !hit.userData?.gameEntity &&
        !hit.userData?.insidePlotId &&
        !hit.userData?.insideUnitId &&
        !hit.userData?.isReservedPlot &&
        !hit.userData?.gameData
      ) {
        if (hit.parent.type === 'Scene') break;
        hit = hit.parent;
      }
      this.onSelectObject(hit, { x: clientX - rect.left, y: clientY - rect.top });
    } else {
      this.onSelectObject(null, null);
    }
  }

  private handleRightClickDispatch(clientX: number, clientY: number) {
    if (!this.onRightClick) return;
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this._ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const intersects = this.raycaster.intersectObjects(this.pickableObjects, true);
    const isNodeVisible = (obj: THREE.Object3D): boolean => {
      let node: THREE.Object3D | null = obj;
      while (node) {
        if (!node.visible) return false;
        node = node.parent;
      }
      return true;
    };
    const visibleGuardHit = intersects.find(
      (hit) => hit.object.userData?.isGateGuardHit && isNodeVisible(hit.object)
    );
    const visibleHit = visibleGuardHit ?? intersects.find((hit) => isNodeVisible(hit.object));

    let resolvedHit: THREE.Object3D | null = null;
    if (visibleHit) {
      let hit = visibleHit.object;
      while (
        hit.parent &&
        !hit.userData?.gameEntity &&
        !hit.userData?.insidePlotId &&
        !hit.userData?.insideUnitId &&
        !hit.userData?.isReservedPlot &&
        !hit.userData?.gameData
      ) {
        if (hit.parent.type === 'Scene') break;
        hit = hit.parent;
      }
      resolvedHit = hit;
    }

    const groundHit = this.getGroundIntersection(clientX, clientY);
    const groundPt = groundHit ? groundHit.clone() : null;
    this.onRightClick(groundPt, resolvedHit, {
      x: clientX - rect.left,
      y: clientY - rect.top,
    });
  }

  /**
   * Frame update loop: handles smooth keyboard pan, orbit rotation, and exponential damping
   */
  public update(delta: number) {
    if (this.activeKeys.size > 0) {
      const speed = (68 / this.zoom) * delta;
      const moveRight =
        (this.activeKeys.has('KeyD') || this.activeKeys.has('ArrowRight') ? 1 : 0) -
        (this.activeKeys.has('KeyA') || this.activeKeys.has('ArrowLeft') ? 1 : 0);
      const moveForward =
        (this.activeKeys.has('KeyS') || this.activeKeys.has('ArrowDown') ? 1 : 0) -
        (this.activeKeys.has('KeyW') || this.activeKeys.has('ArrowUp') ? 1 : 0);

      if (this.activeKeys.has('KeyQ')) {
        this.desiredYaw -= 1.4 * delta;
      }
      if (this.activeKeys.has('KeyE')) {
        this.desiredYaw += 1.4 * delta;
      }

      if (moveRight !== 0 || moveForward !== 0) {
        const cosYaw = Math.cos(this.yaw);
        const sinYaw = Math.sin(this.yaw);

        const deltaX = (moveRight * cosYaw + moveForward * sinYaw) * speed;
        const deltaZ = (-moveRight * sinYaw + moveForward * cosYaw) * speed;

        this.desiredTarget.x += deltaX;
        this.desiredTarget.z += deltaZ;
        this.clampDesiredTargetToMap();
      }
    }

    this.desiredTarget.y = this.getGroundHeight(this.desiredTarget.x, this.desiredTarget.z);

    // Smooth frame-rate independent exponential damping
    const dampSpeed = 10.0;
    this.target.x = THREE.MathUtils.damp(this.target.x, this.desiredTarget.x, dampSpeed, delta);
    this.target.z = THREE.MathUtils.damp(this.target.z, this.desiredTarget.z, dampSpeed, delta);
    this.target.y = THREE.MathUtils.damp(this.target.y, this.desiredTarget.y, dampSpeed, delta);
    this.zoom = THREE.MathUtils.damp(this.zoom, this.desiredZoom, dampSpeed, delta);
    this.yaw = THREE.MathUtils.damp(this.yaw, this.desiredYaw, dampSpeed, delta);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.desiredPitch, dampSpeed, delta);

    this.updateCameraTransform();

    // Only notify React HUD when rounded values actually change (prevents 60Hz React state thrashing)
    const rx = Math.round(this.target.x);
    const ry = Math.round(this.target.y * 10) / 10;
    const rz = Math.round(this.target.z);
    const rZoom = Math.round(this.zoom * 1000) / 1000;
    const rYaw = Math.round(this.yaw * 100) / 100;
    const rMinZoom = Math.round(this.minZoom * 10000) / 10000;
    const rMaxZoom = Math.round(this.maxZoom * 10000) / 10000;

    if (
      rx !== this.lastReportedX ||
      ry !== this.lastReportedY ||
      rz !== this.lastReportedZ ||
      rZoom !== this.lastReportedZoom ||
      rYaw !== this.lastReportedYaw ||
      rMinZoom !== this.lastReportedMinZoom ||
      rMaxZoom !== this.lastReportedMaxZoom
    ) {
      this.lastReportedX = rx;
      this.lastReportedY = ry;
      this.lastReportedZ = rz;
      this.lastReportedZoom = rZoom;
      this.lastReportedYaw = rYaw;
      this.lastReportedMinZoom = rMinZoom;
      this.lastReportedMaxZoom = rMaxZoom;
      this.onUpdate?.({
        x: rx,
        y: ry,
        z: rz,
        zoom: rZoom,
        yaw: rYaw,
        minZoom: rMinZoom,
        maxZoom: rMaxZoom,
      });
    }
  }

  /**
   * Places orthographic camera along true 2.5D isometric viewing vector relative to current target
   * and keeps frustum bounds scaled smoothly to active zoom & viewport aspect ratio.
   */
  private updateCameraTransform() {
    const dist = this.ORTHO_CAM_OFFSET;
    const horizDist = dist * Math.cos(this.pitch);
    const vertDist = dist * Math.sin(this.pitch);

    const camX = this.target.x + horizDist * Math.sin(this.yaw);
    const camZ = this.target.z + horizDist * Math.cos(this.yaw);
    const camY = this.target.y + vertDist;

    this.camera.position.set(camX, camY, camZ);
    // Elevate lookAt slightly (+2.6m) so tall isometric structures sit centered in screen focus
    this._lookAtTarget.set(this.target.x, this.target.y + 2.6, this.target.z);
    this.camera.lookAt(this._lookAtTarget);
    this.camera.updateMatrixWorld();

    if (this.domElement) {
      const w = this.domElement.clientWidth || 16;
      const h = this.domElement.clientHeight || 9;
      this.syncOrthographicFrustum(w, h);
    }
  }

  public getEffectiveViewDistance(): number {
    return this.BASE_DISTANCE / Math.max(0.01, this.zoom);
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getPitch(): number {
    return this.pitch;
  }
}
