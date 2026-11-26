import { ChevronDown, ChevronUp, Layers, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { MaterialCandidate, PackageConfiguration, ProtectionResult } from '../shared/types';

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
type OverlayMode = 'material' | 'stress' | 'thermal' | 'moisture';
type CameraMode = 'perspective' | 'orthographic';

const _camTargetPos = new THREE.Vector3();
const _dummy = new THREE.Object3D();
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

export function PackageViewport3D({
  config,
  material,
  protection,
  visibleParts = DEFAULT_VISIBLE_PARTS,
  selectedPart = null,
  onSelectPart,
}: PackageViewport3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [explode, setExplode] = useState(0.24);
  const [cutaway, setCutaway] = useState(true);
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('material');
  const [cameraMode, setCameraMode] = useState<CameraMode>('perspective');
  const [preset, setPreset] = useState<ViewPreset>('iso');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglFallback, setWebglFallback] = useState(false);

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
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 480;
    renderer.setSize(width, height);
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeff5ff);
    scene.fog = new THREE.Fog(0xeff5ff, 14, 34);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const perspCam = new THREE.PerspectiveCamera(38, width / height, 0.1, 120);
    perspCam.position.set(4.8, 3.6, 5.4);

    const aspect = width / height;
    const frustumHalf = 3.2;
    const orthoCam = new THREE.OrthographicCamera(
      -frustumHalf * aspect,
      frustumHalf * aspect,
      frustumHalf,
      -frustumHalf,
      0.1,
      120
    );
    orthoCam.position.copy(perspCam.position);

    let activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspCam;

    const controls = new OrbitControls(activeCamera as THREE.Camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.0;
    controls.maxDistance = 15;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0, 0.6, 0);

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

    // Clean Laboratory 3-Point Daylight Rig
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    keyLight.position.set(5.5, 8.0, 4.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.9);
    fillLight.position.set(-5.0, 3.5, -4.5);
    scene.add(fillLight);

    // Light laboratory bench surface + crisp metric grid
    const benchGeo = new THREE.PlaneGeometry(26, 26);
    const benchMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.9,
      metalness: 0.02,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.rotation.x = -Math.PI / 2;
    bench.position.y = -0.015;
    bench.receiveShadow = true;
    scene.add(bench);

    const grid = new THREE.GridHelper(12, 24, 0x94a3b8, 0xe2e8f0);
    grid.position.y = 0.002;
    if (!Array.isArray(grid.material)) {
      grid.material.polygonOffset = true;
      grid.material.polygonOffsetFactor = -1;
      grid.material.polygonOffsetUnits = -1;
    }
    scene.add(grid);

    const assemblyGroup = new THREE.Group();
    scene.add(assemblyGroup);

    const baseShellGroup = new THREE.Group();
    const latticeGroup = new THREE.Group();
    const cargoGroup = new THREE.Group();
    const barrierGroup = new THREE.Group();
    const lidGroup = new THREE.Group();
    const sensorGroup = new THREE.Group();
    const thermalGroup = new THREE.Group();

    baseShellGroup.userData.partKey = 'shell';
    latticeGroup.userData.partKey = 'lattice';
    cargoGroup.userData.partKey = 'cargo';
    barrierGroup.userData.partKey = 'barrier';
    lidGroup.userData.partKey = 'lid';
    sensorGroup.userData.partKey = 'sensor';
    thermalGroup.userData.partKey = 'thermal';

    assemblyGroup.add(
      baseShellGroup,
      latticeGroup,
      cargoGroup,
      barrierGroup,
      lidGroup,
      sensorGroup,
      thermalGroup
    );

    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const child = grp.children[0];
        grp.remove(child);
        if ((child as THREE.Mesh).geometry) {
          (child as THREE.Mesh).geometry.dispose();
        }
        const mat = (child as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      }
    };

    const tagGroupPart = (grp: THREE.Group, key: ViewportComponentKey) => {
      grp.traverse((obj) => {
        obj.userData.partKey = key;
      });
    };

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
      ].forEach(clearGroup);

      baseShellGroup.visible = vis.shell;
      latticeGroup.visible = vis.lattice;
      cargoGroup.visible = vis.cargo;
      barrierGroup.visible = vis.barrier;
      lidGroup.visible = vis.lid;
      sensorGroup.visible = vis.sensor;
      thermalGroup.visible = vis.thermal;

      const scale = 0.016;
      const cL = cfg.cargoLengthMm * scale;
      const cW = cfg.cargoWidthMm * scale;
      const cH = cfg.cargoHeightMm * scale;
      const clearance = 12 * scale;
      const wall = cfg.wallThicknessMm * scale;

      const innerL = cL + clearance * 2;
      const innerW = cW + clearance * 2;
      const innerH = cH + clearance * 2;
      const outerL = innerL + wall * 2;
      const outerW = innerW + wall * 2;
      const outerH = innerH + wall * 2;

      let shellColor = new THREE.Color(matSpec.colorHex || '#0891B2');
      if (mode === 'stress' && prot) {
        if (!prot.impactPass || !prot.compressionPass) {
          shellColor = new THREE.Color(0xdc2626);
        } else if (prot.overallStatus === 'MARGINAL_RISK') {
          shellColor = new THREE.Color(0xd97706);
        } else {
          shellColor = new THREE.Color(0x059669);
        }
      } else if (mode === 'thermal' && prot) {
        const tempRatio = THREE.MathUtils.clamp((cfg.ambientTempC - 10) / 70, 0, 1);
        shellColor = new THREE.Color().lerpColors(
          new THREE.Color(0x0891b2),
          new THREE.Color(0xd97706),
          tempRatio
        );
      } else if (mode === 'moisture' && prot) {
        const rhRatio = THREE.MathUtils.clamp(cfg.relativeHumidityPct / 100, 0, 1);
        shellColor = new THREE.Color().lerpColors(
          new THREE.Color(0x94a3b8),
          new THREE.Color(0x2563eb),
          rhRatio
        );
      }

      const shellSelected = sel === 'shell';
      const shellMat = new THREE.MeshPhysicalMaterial({
        color: shellColor,
        roughness: matSpec.roughness,
        metalness: matSpec.metalness,
        transparent: true,
        opacity: isCut ? 0.64 : matSpec.opacity,
        clearcoat: 0.35,
        clearcoatRoughness: 0.25,
        emissive: shellSelected ? new THREE.Color(0x0891b2) : new THREE.Color(0x000000),
        emissiveIntensity: shellSelected ? 0.22 : 0,
      });

      const baseFloorGeo = new THREE.BoxGeometry(outerL, wall, outerW);
      const baseFloor = new THREE.Mesh(baseFloorGeo, shellMat);
      baseFloor.position.set(0, wall / 2, 0);
      baseFloor.castShadow = true;
      baseFloor.receiveShadow = true;
      baseShellGroup.add(baseFloor);

      const wallH = outerH - wall * 2;
      const sideLongGeo = new THREE.BoxGeometry(outerL, wallH, wall);
      const backWall = new THREE.Mesh(sideLongGeo, shellMat);
      backWall.position.set(0, wall + wallH / 2, -outerW / 2 + wall / 2);
      backWall.castShadow = true;
      baseShellGroup.add(backWall);

      if (!isCut) {
        const frontWall = new THREE.Mesh(sideLongGeo.clone(), shellMat);
        frontWall.position.set(0, wall + wallH / 2, outerW / 2 - wall / 2);
        frontWall.castShadow = true;
        baseShellGroup.add(frontWall);
      }

      const sideShortGeo = new THREE.BoxGeometry(wall, wallH, innerW);
      const leftWall = new THREE.Mesh(sideShortGeo, shellMat);
      leftWall.position.set(-outerL / 2 + wall / 2, wall + wallH / 2, 0);
      leftWall.castShadow = true;
      baseShellGroup.add(leftWall);

      const rightWall = new THREE.Mesh(sideShortGeo.clone(), shellMat);
      rightWall.position.set(outerL / 2 - wall / 2, wall + wallH / 2, 0);
      rightWall.castShadow = true;
      baseShellGroup.add(rightWall);
      tagGroupPart(baseShellGroup, 'shell');

      // Cellular Cushion Lattice
      const cols = Math.max(3, Math.round(4 + cfg.infillFraction * 6));
      const rows = Math.max(3, Math.round(3 + cfg.infillFraction * 5));
      const strutCount = cols * rows * 2;
      const strutThickness = 0.022 + cfg.infillFraction * 0.025;
      const strutGeo = new THREE.BoxGeometry(strutThickness, innerH * 0.85, strutThickness);
      const latticeSelected = sel === 'lattice';
      const latticeMat = new THREE.MeshStandardMaterial({
        color: shellColor.clone().lerp(new THREE.Color(0x475569), 0.3),
        roughness: Math.min(1, matSpec.roughness + 0.25),
        metalness: 0.02,
        emissive: latticeSelected ? new THREE.Color(0x0891b2) : new THREE.Color(0x000000),
        emissiveIntensity: latticeSelected ? 0.28 : 0,
      });
      const latticeMesh = new THREE.InstancedMesh(strutGeo, latticeMat, strutCount);
      latticeMesh.castShadow = true;

      let idx = 0;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const x = -innerL / 2 + 0.08 + ((innerL - 0.16) * i) / Math.max(1, cols - 1);
          const z = -innerW / 2 + 0.08 + ((innerW - 0.16) * j) / Math.max(1, rows - 1);
          const insideCargo = Math.abs(x) < cL * 0.44 && Math.abs(z) < cW * 0.44;
          _dummy.position.set(x, wall + innerH * 0.45, z);
          _dummy.rotation.set(0, (i + j) * 0.2, 0);
          _dummy.scale.setScalar(insideCargo ? 0.001 : 1);
          _dummy.updateMatrix();
          latticeMesh.setMatrixAt(idx++, _dummy.matrix);

          _dummy.position.set(x, wall + clearance * 0.35, z);
          _dummy.rotation.set(Math.PI / 2, 0, (i * 0.3) % Math.PI);
          _dummy.scale.set(1, 0.35, 1);
          _dummy.updateMatrix();
          latticeMesh.setMatrixAt(idx++, _dummy.matrix);
        }
      }
      latticeMesh.instanceMatrix.needsUpdate = true;
      latticeMesh.computeBoundingSphere();
      latticeGroup.add(latticeMesh);
      tagGroupPart(latticeGroup, 'lattice');

      // Cargo Payload
      const cargoBaseColor =
        cfg.cargoCategory === 'FRAGILE_ELECTRONICS'
          ? 0x0f766e
          : cfg.cargoCategory === 'GLASS_OPTICS'
            ? 0x0284c7
            : cfg.cargoCategory === 'MEDICAL_SUPPLIES'
              ? 0x94a3b8
              : cfg.cargoCategory === 'TEMPERATURE_SENSITIVE'
                ? 0xd97706
                : 0x475569;

      const cargoCoreGeo = new THREE.BoxGeometry(cL, cH * 0.86, cW);
      const cargoSelected = sel === 'cargo';
      const cargoCoreMat = new THREE.MeshStandardMaterial({
        color: cargoBaseColor,
        roughness: 0.35,
        metalness: cfg.cargoCategory === 'FRAGILE_ELECTRONICS' ? 0.25 : 0.08,
        emissive: cargoSelected ? new THREE.Color(0x0891b2) : new THREE.Color(0x000000),
        emissiveIntensity: cargoSelected ? 0.25 : 0,
      });
      const cargoCore = new THREE.Mesh(cargoCoreGeo, cargoCoreMat);
      cargoCore.position.set(0, wall + clearance + cH / 2, 0);
      cargoCore.castShadow = true;
      cargoGroup.add(cargoCore);

      const dieGeo = new THREE.BoxGeometry(cL * 0.32, cH * 0.16, cW * 0.36);
      const dieMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.22,
        metalness: 0.88,
      });
      const dieMesh = new THREE.Mesh(dieGeo, dieMat);
      dieMesh.position.set(0, wall + clearance + cH * 0.94, 0);
      cargoGroup.add(dieMesh);
      tagGroupPart(cargoGroup, 'cargo');

      // Removable Lid
      const lidMat = shellMat.clone();
      if (sel === 'lid') {
        lidMat.emissive = new THREE.Color(0x0891b2);
        lidMat.emissiveIntensity = 0.28;
      }
      const lidGeo = new THREE.BoxGeometry(outerL, wall, isCut ? outerW * 0.52 : outerW);
      const lidMesh = new THREE.Mesh(lidGeo, lidMat);
      lidMesh.position.set(0, outerH - wall / 2, isCut ? -outerW * 0.24 : 0);
      lidMesh.castShadow = true;
      lidGroup.add(lidMesh);
      tagGroupPart(lidGroup, 'lid');

      // Hydrophobic Barrier Film Wireframe
      if (cfg.includeMoistureBarrier) {
        const barrierGeo = new THREE.BoxGeometry(outerL + 0.02, outerH + 0.016, outerW + 0.02);
        const barrierEdges = new THREE.EdgesGeometry(barrierGeo);
        const barrierMat = new THREE.LineBasicMaterial({
          color: sel === 'barrier' ? 0x2563eb : 0x0891b2,
          transparent: true,
          opacity: 0.72,
        });
        const barrierWire = new THREE.LineSegments(barrierEdges, barrierMat);
        barrierWire.position.set(0, outerH / 2, 0);
        barrierGroup.add(barrierWire);
        barrierGeo.dispose();
        tagGroupPart(barrierGroup, 'barrier');
      }

      // Transient Mg-SiO2 Sensor Trace
      if (cfg.includeTransientSensor) {
        const traceStripGeo = new THREE.BoxGeometry(outerL * 0.58, 0.014, 0.12);
        const traceMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          metalness: 0.85,
          roughness: 0.25,
          emissive: sel === 'sensor' ? new THREE.Color(0x0891b2) : new THREE.Color(0x000000),
          emissiveIntensity: sel === 'sensor' ? 0.35 : 0,
        });
        const traceStrip = new THREE.Mesh(traceStripGeo, traceMat);
        traceStrip.position.set(0, outerH + 0.01, isCut ? -outerW * 0.24 : 0);
        sensorGroup.add(traceStrip);

        const padGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.018, 16);
        const padMat = new THREE.MeshStandardMaterial({
          color: 0x0891b2,
          metalness: 0.65,
          roughness: 0.25,
        });
        const padL = new THREE.Mesh(padGeo, padMat);
        padL.position.set(-outerL * 0.24, outerH + 0.012, isCut ? -outerW * 0.24 : 0);
        const padR = new THREE.Mesh(padGeo.clone(), padMat);
        padR.position.set(outerL * 0.24, outerH + 0.012, isCut ? -outerW * 0.24 : 0);
        sensorGroup.add(padL, padR);
        tagGroupPart(sensorGroup, 'sensor');
      }

      // Phase-Change Thermal Buffer Pad
      if (cfg.includeThermalBuffer) {
        const pcmGeo = new THREE.BoxGeometry(innerL * 0.78, 0.055, innerW * 0.78);
        const pcmMat = new THREE.MeshStandardMaterial({
          color: 0xd97706,
          roughness: 0.42,
          metalness: 0.06,
          transparent: true,
          opacity: 0.88,
          emissive: sel === 'thermal' ? new THREE.Color(0x0891b2) : new THREE.Color(0x000000),
          emissiveIntensity: sel === 'thermal' ? 0.3 : 0,
        });
        const pcmMesh = new THREE.Mesh(pcmGeo, pcmMat);
        pcmMesh.position.set(0, outerH - wall - 0.045, 0);
        thermalGroup.add(pcmMesh);
        tagGroupPart(thermalGroup, 'thermal');
      }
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

        const targetExplode = stateRef.current.explode;
        currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 9, delta);
        const explodingSettled = Math.abs(currentExplode - targetExplode) < 0.002;
        if (explodingSettled) currentExplode = targetExplode;

        lidGroup.position.y = currentExplode * 1.15;
        sensorGroup.position.y = currentExplode * 1.48;
        thermalGroup.position.y = currentExplode * 0.72;
        cargoGroup.position.y = currentExplode * 0.36;
        latticeGroup.position.y = currentExplode * 0.14;
        barrierGroup.position.y = currentExplode * 0.06;

        let camSettled = true;
        if (stateRef.current.cameraTransitionActive) {
          const p = stateRef.current.preset;
          if (p === 'iso') _camTargetPos.set(4.8, 3.6, 5.4);
          else if (p === 'top') _camTargetPos.set(0.01, 6.8, 0.01);
          else if (p === 'side') _camTargetPos.set(6.4, 1.5, 0);
          else _camTargetPos.set(0, 1.8, 6.2);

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
          controls.target.set(0, 0.65, 0);

          if (activeCamera.position.distanceTo(_camTargetPos) < 0.02) {
            activeCamera.position.copy(_camTargetPos);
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
      const h = container.clientHeight || 480;
      const nextAspect = w / h;
      perspCam.aspect = nextAspect;
      perspCam.updateProjectionMatrix();
      orthoCam.left = -frustumHalf * nextAspect;
      orthoCam.right = frustumHalf * nextAspect;
      orthoCam.top = frustumHalf;
      orthoCam.bottom = -frustumHalf;
      orthoCam.updateProjectionMatrix();
      renderer.setSize(w, h);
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
      ].forEach(clearGroup);
      benchGeo.dispose();
      benchMat.dispose();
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

  return (
    <div className="relative h-full min-h-[460px] w-full overflow-hidden rounded-2xl border border-[#D8E6FB] bg-[#EFF5FF] shadow-[0_12px_30px_-14px_rgba(30,58,154,0.14)]">
      {webglFallback ? (
        <div className="flex h-full min-h-[460px] flex-col items-center justify-center p-8 text-center">
          <Layers className="mb-3 h-10 w-10 text-[#1E3A9A]" />
          <p className="font-display text-base font-bold text-[#172033]">
            2D Parametric Cross-Section Fallback
          </p>
          <p className="mt-1 max-w-md text-sm text-[#5B6B86]">
            WebGL context unavailable in this browser frame. Outer enclosure envelope:{' '}
            <span className="font-mono font-semibold text-[#172033]">
              {(config.cargoLengthMm + 24 + config.wallThicknessMm * 2).toFixed(1)} ×{' '}
              {(config.cargoWidthMm + 24 + config.wallThicknessMm * 2).toFixed(1)} ×{' '}
              {(config.cargoHeightMm + 24 + config.wallThicknessMm * 2).toFixed(1)} mm
            </span>
          </p>
        </div>
      ) : (
        <div
          ref={mountRef}
          className="h-full min-h-[460px] w-full cursor-grab active:cursor-grabbing"
        />
      )}

      {/* Non-occluding Top-Left Laboratory Readout */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-xl border border-[#D8E6FB] bg-white/95 px-3 py-2 shadow-xs">
        <div className="text-[10px] font-semibold tracking-wider text-[#5B6B86] uppercase">
          3D Parametric Package Assembly
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-xs text-[#172033] tabular-nums">
          <span>{material.polymerClass}</span>
          <span className="text-[#CBD8F5]">·</span>
          <span>Wall {config.wallThicknessMm.toFixed(1)} mm</span>
          <span className="text-[#CBD8F5]">·</span>
          <span>Infill {Math.round(config.infillFraction * 100)}%</span>
        </div>
        {overlayMode !== 'material' && (
          <div className="mt-1 font-mono text-[10px] text-[#D97706]">
            Illustrative reduced-order {overlayMode} indicator (not 3D FEA)
          </div>
        )}
      </div>

      {/* Top-Right Camera Projection Switch */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white p-0.5 shadow-xs">
        {(['perspective', 'orthographic'] as CameraMode[]).map((cm) => (
          <button
            key={cm}
            type="button"
            onClick={() => handleToggleCameraMode(cm)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
              cameraMode === cm
                ? 'bg-[#EEF4FF] font-semibold text-[#1E3A9A]'
                : 'text-[#5B6B86] hover:text-[#172033]'
            }`}
          >
            {cm === 'perspective' ? 'Persp' : 'Ortho'}
          </button>
        ))}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 z-20 flex w-[min(94%,800px)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1 flex items-center gap-1.5 rounded-t-xl border border-b-0 border-[#D8E6FB] bg-white px-3 py-1 text-xs font-medium text-[#5B6B86] shadow-xs transition-colors hover:text-[#1E3A9A] whitespace-nowrap shrink-0"
        >
          {dockCollapsed ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
          {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
        </button>

        {!dockCollapsed && (
          <div className="w-full rounded-2xl border border-[#D8E6FB] bg-white px-4 py-2.5 shadow-[0_14px_28px_-12px_rgba(30,58,154,0.18)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Exploded Slider */}
              <div className="flex min-w-[160px] flex-1 items-center gap-2.5">
                <label
                  htmlFor="explode-slider"
                  className="text-xs font-medium text-[#172033] whitespace-nowrap"
                >
                  Exploded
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
                <span className="w-9 text-right font-mono text-xs font-semibold text-[#1E3A9A] tabular-nums">
                  {Math.round(explode * 100)}%
                </span>
              </div>

              {/* Overlay Modes */}
              <div className="flex items-center gap-0.5 rounded-xl border border-[#D8E6FB] bg-[#F2F7FF] p-0.5">
                {(['material', 'stress', 'thermal', 'moisture'] as OverlayMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setOverlayMode(mode)}
                    className={`rounded-lg px-2 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                      overlayMode === mode
                        ? 'bg-white font-semibold text-[#1E3A9A] shadow-xs'
                        : 'text-[#5B6B86] hover:text-[#172033]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              {/* Cutaway & Camera Presets */}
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
                {(['iso', 'top', 'side', 'front'] as ViewPreset[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSelectPreset(p)}
                    className={`rounded-lg border px-2 py-1 text-xs font-medium uppercase transition-colors whitespace-nowrap shrink-0 ${
                      preset === p
                        ? 'border-[#1E3A9A] bg-[#1E3A9A] font-semibold text-white'
                        : 'border-[#D8E6FB] text-[#5B6B86] hover:text-[#172033]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setExplode(0.24);
                    handleSelectPreset('iso');
                  }}
                  title="Reset Camera"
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
