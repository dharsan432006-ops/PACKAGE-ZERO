import { ChevronDown, ChevronUp, Layers, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { MaterialCandidate, PackageConfiguration, ProtectionResult } from '../shared/types';
import {
  buildPackageAssembly,
  computePackageDimensions,
  type PackageDimensions,
} from './three/packageGeometry';
import { createPackageMaterials, type OverlayMode } from './three/packageMaterials';
import { createProceduralTextures } from './three/proceduralTextures';

export type ViewportComponentKey =
  | 'shell'
  | 'lattice'
  | 'cargo'
  | 'barrier'
  | 'lid'
  | 'sensor'
  | 'thermal';

export const DEFAULT_VISIBLE_PARTS: Record<ViewportComponentKey, boolean> = {
  shell: true,
  lattice: true,
  cargo: true,
  barrier: true,
  lid: true,
  sensor: true,
  thermal: true,
};

interface PackageViewport3DProps {
  config: PackageConfiguration;
  material: MaterialCandidate;
  protection: ProtectionResult | null;
  visibleParts?: Record<ViewportComponentKey, boolean>;
  selectedPart?: ViewportComponentKey | null;
  onSelectPart?: (part: ViewportComponentKey | null) => void;
}

type ViewPreset = 'iso' | 'top' | 'side' | 'front';
type CameraMode = 'perspective' | 'orthographic';

const _camTargetPos = new THREE.Vector3();
const _orbitTargetGoal = new THREE.Vector3();
const _pointer = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeGroupChildren(grp: THREE.Group): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  grp.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.LineSegments;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    const mat = (obj as THREE.Mesh).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => materials.add(m));
    } else if (mat) {
      materials.add(mat);
    }
  });

  while (grp.children.length > 0) {
    grp.remove(grp.children[0]);
  }

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

function computePresetPosition(
  preset: ViewPreset,
  dim: PackageDimensions,
  aspect: number,
  out: THREE.Vector3,
  targetOut: THREE.Vector3
): number {
  const radius = Math.max(1.0, Math.hypot(dim.outerL, dim.outerH, dim.outerW) * 0.54);
  const centerY = dim.outerH * 0.48;
  const vFov = THREE.MathUtils.degToRad(35);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(0.5, aspect));
  const limitingHalfFov = Math.min(vFov, hFov) * 0.5;
  const dist = (radius / Math.sin(limitingHalfFov)) * 1.14;
  targetOut.set(0, centerY, 0);

  if (preset === 'iso') {
    out.set(dist * 0.58, centerY + dist * 0.43, dist * 0.68);
  } else if (preset === 'top') {
    out.set(0.01, centerY + dist * 0.96, 0.01);
  } else if (preset === 'side') {
    out.set(dist * 0.95, centerY + dist * 0.18, 0);
  } else {
    out.set(0, centerY + dist * 0.22, dist * 0.95);
  }

  return radius;
}

export function PackageViewport3D({
  config,
  material,
  protection,
  visibleParts = DEFAULT_VISIBLE_PARTS,
  selectedPart = null,
  onSelectPart,
}: PackageViewport3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [explode, setExplode] = useState(0);
  const [cutaway, setCutaway] = useState(true);
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('material');
  const [cameraMode, setCameraMode] = useState<CameraMode>('perspective');
  const [preset, setPreset] = useState<ViewPreset>('iso');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [webglFallback, setWebglFallback] = useState(false);

  const initialDim = computePackageDimensions(config);

  const stateRef = useRef({
    config,
    material,
    protection,
    visibleParts,
    selectedPart,
    explode,
    cutaway,
    overlayMode,
    cameraMode,
    preset,
    dimensions: initialDim,
    cameraTransitionActive: false,
  });

  stateRef.current = {
    ...stateRef.current,
    config,
    material,
    protection,
    visibleParts,
    selectedPart,
    explode,
    cutaway,
    overlayMode,
    cameraMode,
    preset,
  };

  const onSelectRef = useRef(onSelectPart);
  onSelectRef.current = onSelectPart;

  const rebuildRef = useRef<(() => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const syncCameraModeRef = useRef<((mode: CameraMode) => void) | null>(null);

  const handleSelectPreset = (next: ViewPreset) => {
    setPreset(next);
    stateRef.current.preset = next;
    stateRef.current.cameraTransitionActive = true;
    requestRenderRef.current?.();
  };

  const handleToggleCameraMode = (next: CameraMode) => {
    setCameraMode(next);
    stateRef.current.cameraMode = next;
    syncCameraModeRef.current?.(next);
    requestRenderRef.current?.();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    const canvas = renderer.domElement;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 520;
    const aspect = width / height;
    renderer.setSize(width, height);
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef2f7);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());

    const initPos = new THREE.Vector3();
    const initTarget = new THREE.Vector3();
    const initRadius = computePresetPosition(
      stateRef.current.preset,
      stateRef.current.dimensions,
      aspect,
      initPos,
      initTarget
    );

    const perspCam = new THREE.PerspectiveCamera(35, aspect, 0.05, 160);
    perspCam.position.copy(initPos);

    let orthoHalf = (initRadius * 1.28) / Math.min(1, aspect);
    const orthoCam = new THREE.OrthographicCamera(
      -orthoHalf * aspect,
      orthoHalf * aspect,
      orthoHalf,
      -orthoHalf,
      0.05,
      160
    );
    orthoCam.position.copy(initPos);

    let activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspCam;

    const controls = new OrbitControls(activeCamera as THREE.Camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.075;
    controls.minDistance = initRadius * 0.7;
    controls.maxDistance = initRadius * 5.2;
    controls.maxPolarAngle = Math.PI * 0.492;
    controls.target.copy(initTarget);
    controls.update();

    controls.addEventListener('start', () => {
      stateRef.current.cameraTransitionActive = false;
    });

    syncCameraModeRef.current = (mode: CameraMode) => {
      const targetPos = activeCamera.position.clone();
      const targetLook = controls.target.clone();
      activeCamera = mode === 'orthographic' ? orthoCam : perspCam;
      activeCamera.position.copy(targetPos);
      activeCamera.lookAt(targetLook);
      controls.object = activeCamera;
      controls.target.copy(targetLook);
      controls.update();
    };

    // Studio 3-Point Product Photography Lighting
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0xd8dee9, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffcf5, 1.85);
    keyLight.position.set(5.2, 7.6, 4.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.radius = 3;
    keyLight.shadow.bias = -0.0003;
    keyLight.shadow.normalBias = 0.015;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.68);
    fillLight.position.set(-5.0, 3.2, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.8);
    rimLight.position.set(-3.4, 4.4, -5.2);
    scene.add(rimLight);

    // Clean matte studio bench + soft radial contact shadow
    const benchGeo = new THREE.PlaneGeometry(48, 48);
    const benchMat = new THREE.MeshStandardMaterial({
      color: 0xf4f6f9,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.rotation.x = -Math.PI / 2;
    bench.position.y = -0.002;
    bench.receiveShadow = true;
    scene.add(bench);

    const contactShadowGeo = new THREE.PlaneGeometry(1, 1);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.001;
    scene.add(contactShadow);

    const assemblyGroup = new THREE.Group();
    scene.add(assemblyGroup);

    const baseShellGroup = new THREE.Group();
    const latticeGroup = new THREE.Group();
    const cargoGroup = new THREE.Group();
    const barrierGroup = new THREE.Group();
    const lidGroup = new THREE.Group();
    const sensorGroup = new THREE.Group();
    const thermalGroup = new THREE.Group();

    assemblyGroup.add(
      baseShellGroup,
      latticeGroup,
      cargoGroup,
      barrierGroup,
      lidGroup,
      sensorGroup,
      thermalGroup
    );

    const tagGroupPart = (grp: THREE.Group, key: ViewportComponentKey) => {
      grp.traverse((obj) => {
        obj.userData.partKey = key;
      });
    };

    const syncLightingAndFramingBounds = (dim: PackageDimensions) => {
      const span = Math.max(dim.outerL, dim.outerW, dim.outerH);
      const radius = Math.max(1.0, Math.hypot(dim.outerL, dim.outerH, dim.outerW) * 0.52);

      // Keep soft contact shadow proportional to package footprint
      contactShadow.scale.set(dim.outerL * 1.48, dim.outerW * 1.48, 1);

      // Fit directional key shadow frustum tightly around package
      const d = span * 1.35;
      keyLight.position.set(radius * 2.0, radius * 2.8, radius * 1.65);
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = radius * 8.0;
      keyLight.shadow.camera.updateProjectionMatrix();

      fillLight.position.set(-radius * 2.1, radius * 1.2, radius * 0.8);
      rimLight.position.set(-radius * 1.3, radius * 1.7, -radius * 2.1);

      controls.minDistance = radius * 0.7;
      controls.maxDistance = radius * 5.2;

      const curW = container.clientWidth || 720;
      const curH = container.clientHeight || 520;
      const curAspect = curW / curH;
      orthoHalf = (radius * 1.28) / Math.min(1, curAspect);
      orthoCam.left = -orthoHalf * curAspect;
      orthoCam.right = orthoHalf * curAspect;
      orthoCam.top = orthoHalf;
      orthoCam.bottom = -orthoHalf;
      orthoCam.updateProjectionMatrix();
    };

    let lastEnvelopeKey = '';

    const rebuildAssembly = () => {
      const {
        config: cfg,
        material: matSpec,
        protection: prot,
        visibleParts: vis,
        selectedPart: sel,
        cutaway: isCut,
        overlayMode: mode,
      } = stateRef.current;

      [
        baseShellGroup,
        latticeGroup,
        cargoGroup,
        barrierGroup,
        lidGroup,
        sensorGroup,
        thermalGroup,
      ].forEach(disposeGroupChildren);

      baseShellGroup.visible = vis.shell;
      latticeGroup.visible = vis.lattice;
      cargoGroup.visible = vis.cargo;
      barrierGroup.visible = vis.barrier;
      lidGroup.visible = vis.lid;
      sensorGroup.visible = vis.sensor;
      thermalGroup.visible = vis.thermal;

      const materials = createPackageMaterials({
        config: cfg,
        material: matSpec,
        protection: prot,
        overlayMode: mode,
        selectedPart: sel,
        textures,
      });

      const dim = buildPackageAssembly({
        groups: {
          baseShellGroup,
          latticeGroup,
          cargoGroup,
          barrierGroup,
          lidGroup,
          sensorGroup,
          thermalGroup,
        },
        config: cfg,
        materials,
        cutaway: isCut,
        selectedPart: sel,
      });

      stateRef.current.dimensions = dim;

      tagGroupPart(baseShellGroup, 'shell');
      tagGroupPart(latticeGroup, 'lattice');
      tagGroupPart(cargoGroup, 'cargo');
      tagGroupPart(barrierGroup, 'barrier');
      tagGroupPart(lidGroup, 'lid');
      tagGroupPart(sensorGroup, 'sensor');
      tagGroupPart(thermalGroup, 'thermal');

      syncLightingAndFramingBounds(dim);

      const envelopeKey = `${cfg.cargoLengthMm}-${cfg.cargoWidthMm}-${cfg.cargoHeightMm}-${cfg.wallThicknessMm}`;
      if (lastEnvelopeKey && lastEnvelopeKey !== envelopeKey) {
        stateRef.current.cameraTransitionActive = true;
      }
      lastEnvelopeKey = envelopeKey;
    };

    rebuildRef.current = rebuildAssembly;
    rebuildAssembly();

    // Raycaster for interactive part selection
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 5 || !onSelectRef.current) return;
      const rect = canvas.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, activeCamera);
      const hits = raycaster.intersectObjects(assemblyGroup.children, true);
      const visibleHit = hits.find((h) => h.object.visible);
      if (visibleHit && visibleHit.object.userData?.partKey) {
        onSelectRef.current(visibleHit.object.userData.partKey as ViewportComponentKey);
      } else {
        onSelectRef.current(null);
      }
    };
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);

    if (!isSoftwareGl) {
      renderer.compile(scene, activeCamera);
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let currentExplode = stateRef.current.explode;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const delta = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        const dim = stateRef.current.dimensions;
        const targetExplode = stateRef.current.explode;
        currentExplode = isSoftwareGl
          ? THREE.MathUtils.damp(currentExplode, targetExplode, 16, delta)
          : THREE.MathUtils.damp(currentExplode, targetExplode, 10, delta);
        const explodingSettled = Math.abs(currentExplode - targetExplode) < 0.002;
        if (explodingSettled) currentExplode = targetExplode;

        const baseH = Math.max(0.7, dim.outerH);
        lidGroup.position.y = currentExplode * baseH * 0.82;
        sensorGroup.position.y = currentExplode * baseH * 1.12;
        thermalGroup.position.y = currentExplode * baseH * 0.56;
        cargoGroup.position.y = currentExplode * baseH * 0.34;
        latticeGroup.position.y = currentExplode * baseH * 0.14;
        barrierGroup.position.y = currentExplode * baseH * 0.05;

        let camSettled = true;
        if (stateRef.current.cameraTransitionActive) {
          const curW = container.clientWidth || 720;
          const curH = container.clientHeight || 520;
          computePresetPosition(
            stateRef.current.preset,
            dim,
            curW / curH,
            _camTargetPos,
            _orbitTargetGoal
          );

          activeCamera.position.x = THREE.MathUtils.damp(
            activeCamera.position.x,
            _camTargetPos.x,
            7,
            delta
          );
          activeCamera.position.y = THREE.MathUtils.damp(
            activeCamera.position.y,
            _camTargetPos.y,
            7,
            delta
          );
          activeCamera.position.z = THREE.MathUtils.damp(
            activeCamera.position.z,
            _camTargetPos.z,
            7,
            delta
          );
          controls.target.lerp(_orbitTargetGoal, 0.25);

          if (activeCamera.position.distanceTo(_camTargetPos) < 0.02) {
            activeCamera.position.copy(_camTargetPos);
            controls.target.copy(_orbitTargetGoal);
            stateRef.current.cameraTransitionActive = false;
          } else {
            camSettled = false;
          }
        }

        const controlsMoving = controls.update();
        renderer.render(scene, activeCamera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || !explodingSettled || !camSettled || controlsMoving) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 520;
      const nextAspect = w / h;
      const dim = stateRef.current.dimensions;
      const radius = Math.max(1.0, Math.hypot(dim.outerL, dim.outerH, dim.outerW) * 0.54);
      orthoHalf = (radius * 1.28) / Math.min(1, nextAspect);
      perspCam.aspect = nextAspect;
      perspCam.updateProjectionMatrix();
      orthoCam.left = -orthoHalf * nextAspect;
      orthoCam.right = orthoHalf * nextAspect;
      orthoCam.top = orthoHalf;
      orthoCam.bottom = -orthoHalf;
      orthoCam.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (!stateRef.current.cameraTransitionActive) {
        computePresetPosition(
          stateRef.current.preset,
          dim,
          nextAspect,
          _camTargetPos,
          _orbitTargetGoal
        );
        activeCamera.position.copy(_camTargetPos);
        controls.target.copy(_orbitTargetGoal);
        controls.update();
      }
      requestRender();
    };

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
    requestRender();

    return () => {
      resizeObserver.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      [
        baseShellGroup,
        latticeGroup,
        cargoGroup,
        barrierGroup,
        lidGroup,
        sensorGroup,
        thermalGroup,
      ].forEach(disposeGroupChildren);
      benchGeo.dispose();
      benchMat.dispose();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  useEffect(() => {
    rebuildRef.current?.();
    requestRenderRef.current?.();
  }, [config, material, protection, cutaway, overlayMode, visibleParts, selectedPart]);

  useEffect(() => {
    requestRenderRef.current?.();
  }, [explode]);

  const outerLMm = (config.cargoLengthMm + 24 + config.wallThicknessMm * 2).toFixed(0);
  const outerWMm = (config.cargoWidthMm + 24 + config.wallThicknessMm * 2).toFixed(0);
  const outerHMm = (config.cargoHeightMm + 24 + config.wallThicknessMm * 2).toFixed(0);

  return (
    <div className="relative h-full min-h-[500px] w-full overflow-hidden rounded-2xl border border-[#D8E6FB] bg-[#EEF2F7] shadow-[0_12px_30px_-14px_rgba(30,58,154,0.14)]">
      {webglFallback ? (
        <div className="flex h-full min-h-[500px] flex-col items-center justify-center p-8 text-center">
          <Layers className="mb-3 h-10 w-10 text-[#1E3A9A]" />
          <p className="font-display text-base font-bold text-[#172033]">
            2D Parametric Cross-Section Fallback
          </p>
          <p className="mt-1 max-w-md text-sm text-[#5B6B86]">
            WebGL context unavailable in this browser frame. Outer enclosure envelope:{' '}
            <span className="font-mono font-semibold text-[#172033]">
              {outerLMm} × {outerWMm} × {outerHMm} mm
            </span>
          </p>
        </div>
      ) : (
        <div
          ref={mountRef}
          className="h-full min-h-[500px] w-full cursor-grab active:cursor-grabbing"
        />
      )}

      {/* Minimal non-occluding dimensional corner tag */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-1">
        <div className="rounded-lg border border-slate-200/90 bg-white/92 px-2.5 py-1 font-mono text-[11px] font-medium text-[#172033] shadow-xs tabular-nums">
          {outerLMm} × {outerWMm} × {outerHMm} mm
        </div>
        {overlayMode !== 'material' && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/95 px-2.5 py-1 font-mono text-[10px] font-medium text-amber-800 shadow-xs">
            Reduced-order {overlayMode} indicator (not 3D FEA)
          </div>
        )}
      </div>

      {/* Compact Collapsible Bottom Dock */}
      <div className="absolute bottom-3 left-1/2 z-20 flex w-[min(95%,640px)] -translate-x-1/2 flex-col items-center">
        {optionsOpen && !dockCollapsed && (
          <div className="mb-2 w-full max-w-[440px] rounded-xl border border-[#D8E6FB] bg-white p-3 shadow-[0_12px_24px_-10px_rgba(30,58,154,0.2)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-semibold tracking-wider text-[#5B6B86] uppercase">
                  Indicator Overlay
                </div>
                <div className="mt-1 flex items-center gap-0.5 rounded-lg border border-[#D8E6FB] bg-[#F2F7FF] p-0.5">
                  {(['material', 'stress', 'thermal', 'moisture'] as OverlayMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setOverlayMode(mode)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                        overlayMode === mode
                          ? 'bg-white font-semibold text-[#1E3A9A] shadow-xs'
                          : 'text-[#5B6B86] hover:text-[#172033]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-semibold tracking-wider text-[#5B6B86] uppercase">
                  Projection
                </div>
                <div className="mt-1 flex items-center gap-0.5 rounded-lg border border-[#D8E6FB] bg-[#F2F7FF] p-0.5">
                  {(['perspective', 'orthographic'] as CameraMode[]).map((cm) => (
                    <button
                      key={cm}
                      type="button"
                      onClick={() => handleToggleCameraMode(cm)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                        cameraMode === cm
                          ? 'bg-white font-semibold text-[#1E3A9A] shadow-xs'
                          : 'text-[#5B6B86] hover:text-[#172033]'
                      }`}
                    >
                      {cm === 'perspective' ? 'Persp' : 'Ortho'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full sm:hidden">
                <div className="text-[10px] font-semibold tracking-wider text-[#5B6B86] uppercase">
                  Camera Angle
                </div>
                <div className="mt-1 flex items-center gap-1">
                  {(['iso', 'top', 'side', 'front'] as ViewPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleSelectPreset(p)}
                      className={`flex-1 rounded-md border px-2 py-1 text-[11px] font-medium uppercase transition-colors ${
                        preset === p
                          ? 'border-[#1E3A9A] bg-[#1E3A9A] font-semibold text-white'
                          : 'border-[#D8E6FB] text-[#5B6B86] hover:text-[#172033]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1 flex items-center gap-1 rounded-t-lg border border-b-0 border-[#D8E6FB] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#5B6B86] shadow-xs transition-colors hover:text-[#1E3A9A] whitespace-nowrap shrink-0"
        >
          {dockCollapsed ? (
            <ChevronUp className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
          {dockCollapsed ? 'Controls' : 'Hide'}
        </button>

        {!dockCollapsed && (
          <div className="w-full rounded-2xl border border-[#D8E6FB] bg-white px-3.5 py-2 shadow-[0_12px_26px_-12px_rgba(30,58,154,0.18)]">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Exploded Slider */}
              <div className="flex min-w-[140px] flex-1 items-center gap-2">
                <label
                  htmlFor="explode-slider"
                  className="text-xs font-medium text-[#172033] whitespace-nowrap"
                >
                  Explode
                </label>
                <input
                  id="explode-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={explode}
                  onChange={(e) => setExplode(Number(e.target.value))}
                  className="lab-slider w-full"
                />
                <span className="w-8 text-right font-mono text-[11px] font-semibold text-[#1E3A9A] tabular-nums">
                  {Math.round(explode * 100)}%
                </span>
              </div>

              {/* Essential View Actions */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCutaway((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cutaway
                      ? 'border-[#1E3A9A] bg-[#EEF4FF] font-semibold text-[#1E3A9A]'
                      : 'border-[#D8E6FB] text-[#5B6B86] hover:text-[#172033]'
                  }`}
                >
                  Cutaway
                </button>

                <div className="hidden items-center gap-0.5 sm:flex">
                  {(['iso', 'top', 'side', 'front'] as ViewPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleSelectPreset(p)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium uppercase transition-colors whitespace-nowrap shrink-0 ${
                        preset === p
                          ? 'border-[#1E3A9A] bg-[#1E3A9A] font-semibold text-white'
                          : 'border-[#D8E6FB] text-[#5B6B86] hover:text-[#172033]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setOptionsOpen((v) => !v)}
                  title="Overlay & Projection Options"
                  aria-expanded={optionsOpen}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    optionsOpen || overlayMode !== 'material' || cameraMode !== 'perspective'
                      ? 'border-[#1E3A9A] bg-[#EEF4FF] font-semibold text-[#1E3A9A]'
                      : 'border-[#D8E6FB] text-[#5B6B86] hover:text-[#172033]'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">View</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setExplode(0);
                    handleSelectPreset('iso');
                  }}
                  title="Reset View"
                  aria-label="Reset 3D View"
                  className="rounded-lg border border-[#D8E6FB] p-1 text-[#5B6B86] transition-colors hover:text-[#172033]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
