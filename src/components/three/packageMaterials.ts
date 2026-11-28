import * as THREE from 'three';
import type { MaterialCandidate, PackageConfiguration, ProtectionResult } from '../../shared/types';
import type { ProceduralTextureSet } from './proceduralTextures';

export type OverlayMode = 'material' | 'stress' | 'thermal' | 'moisture';

export interface PackageMaterialBundle {
  shell: THREE.MeshPhysicalMaterial;
  shellInnerAccent: THREE.MeshStandardMaterial;
  lid: THREE.MeshPhysicalMaterial;
  latch: THREE.MeshStandardMaterial;
  latticeCorner: THREE.MeshStandardMaterial;
  latticeRib: THREE.MeshStandardMaterial;
  barrierFilm: THREE.MeshPhysicalMaterial;
  barrierSeam: THREE.LineBasicMaterial;
  sensorCarrier: THREE.MeshStandardMaterial;
  sensorPad: THREE.MeshStandardMaterial;
  thermalPouch: THREE.MeshPhysicalMaterial;
}

export function resolveShellDisplayColor(
  matSpec: MaterialCandidate,
  cfg: PackageConfiguration,
  prot: ProtectionResult | null,
  mode: OverlayMode
): THREE.Color {
  let color = new THREE.Color(matSpec.colorHex || '#64748b');

  if (mode === 'stress' && prot) {
    if (!prot.impactPass || !prot.compressionPass) {
      color = new THREE.Color(0xc2413b);
    } else if (prot.overallStatus === 'MARGINAL_RISK') {
      color = new THREE.Color(0xc9822b);
    } else {
      color = new THREE.Color(0x2a8567);
    }
  } else if (mode === 'thermal' && prot) {
    const tempRatio = THREE.MathUtils.clamp((cfg.ambientTempC - 10) / 70, 0, 1);
    color = new THREE.Color().lerpColors(
      new THREE.Color(0x3a7ca5),
      new THREE.Color(0xc97b32),
      tempRatio
    );
  } else if (mode === 'moisture' && prot) {
    const rhRatio = THREE.MathUtils.clamp(cfg.relativeHumidityPct / 100, 0, 1);
    color = new THREE.Color().lerpColors(
      new THREE.Color(0x94a3b8),
      new THREE.Color(0x2d68c4),
      rhRatio
    );
  }

  return color;
}

export function createPackageMaterials(options: {
  config: PackageConfiguration;
  material: MaterialCandidate;
  protection: ProtectionResult | null;
  overlayMode: OverlayMode;
  selectedPart: string | null;
  textures: ProceduralTextureSet;
}): PackageMaterialBundle {
  const { config: cfg, material: matSpec, protection: prot, overlayMode, selectedPart, textures } =
    options;

  const isFibrous =
    matSpec.id.includes('pva') ||
    matSpec.id.includes('alginate') ||
    /cellulose|alginate|biocomposite|polysaccharide/i.test(matSpec.polymerClass);
  const isMetallicMat = matSpec.metalness > 0.5;

  const shellColor = resolveShellDisplayColor(matSpec, cfg, prot, overlayMode);

  // Calibrated surface properties: polymers & cellulose stay dielectric (metalness = 0)
  const baseRoughness = isFibrous
    ? THREE.MathUtils.clamp(Math.max(0.62, matSpec.roughness + 0.16), 0.55, 0.92)
    : THREE.MathUtils.clamp(Math.max(0.28, matSpec.roughness), 0.26, 0.72);
  const baseMetalness = isMetallicMat ? matSpec.metalness : 0.0;

  const shellSelected = selectedPart === 'shell';
  const lidSelected = selectedPart === 'lid';
  const latticeSelected = selectedPart === 'lattice';
  const barrierSelected = selectedPart === 'barrier';
  const sensorSelected = selectedPart === 'sensor';
  const thermalSelected = selectedPart === 'thermal';

  // Solid, opaque engineered prototype shell (never holographic/translucent in cutaway)
  const shell = new THREE.MeshPhysicalMaterial({
    color: shellColor,
    roughness: baseRoughness,
    metalness: baseMetalness,
    bumpMap: isFibrous ? textures.celluloseBump : textures.polymerGrainBump,
    bumpScale: isFibrous ? 0.0045 : 0.0018,
    roughnessMap: isFibrous ? textures.celluloseRoughness : null,
    clearcoat: isFibrous ? 0.04 : 0.24,
    clearcoatRoughness: isFibrous ? 0.65 : 0.32,
    envMapIntensity: isFibrous ? 0.65 : 0.95,
    emissive: shellSelected ? new THREE.Color(0x1d4ed8) : new THREE.Color(0x000000),
    emissiveIntensity: shellSelected ? 0.14 : 0,
  });

  // Subtle stepped rim / flange shading for dimensional depth at assembly seams
  const shellInnerAccent = new THREE.MeshStandardMaterial({
    color: shellColor.clone().multiplyScalar(0.84),
    roughness: Math.min(0.95, baseRoughness + 0.1),
    metalness: baseMetalness,
    bumpMap: isFibrous ? textures.celluloseBump : textures.polymerGrainBump,
    bumpScale: 0.002,
    emissive: shellSelected ? new THREE.Color(0x1d4ed8) : new THREE.Color(0x000000),
    emissiveIntensity: shellSelected ? 0.12 : 0,
  });

  const lidColor = shellColor.clone().lerp(new THREE.Color(0xffffff), 0.08);
  const lid = new THREE.MeshPhysicalMaterial({
    color: lidColor,
    roughness: Math.max(0.24, baseRoughness - 0.04),
    metalness: baseMetalness,
    bumpMap: isFibrous ? textures.celluloseBump : textures.polymerGrainBump,
    bumpScale: isFibrous ? 0.0038 : 0.0016,
    clearcoat: isFibrous ? 0.06 : 0.28,
    clearcoatRoughness: 0.3,
    envMapIntensity: isFibrous ? 0.7 : 0.95,
    emissive: lidSelected ? new THREE.Color(0x1d4ed8) : new THREE.Color(0x000000),
    emissiveIntensity: lidSelected ? 0.15 : 0,
  });

  const latch = new THREE.MeshStandardMaterial({
    color: shellColor.clone().multiplyScalar(0.68),
    roughness: 0.42,
    metalness: 0.0,
    emissive: lidSelected ? new THREE.Color(0x1d4ed8) : new THREE.Color(0x000000),
    emissiveIntensity: lidSelected ? 0.15 : 0,
  });

  // Natural warm-neutral molded pulp / cellular cushion contrast
  const cushionTone = shellColor
    .clone()
    .lerp(new THREE.Color(0xcabaa3), 0.72);
  const latticeCorner = new THREE.MeshStandardMaterial({
    color: cushionTone,
    roughness: 0.8,
    metalness: 0.0,
    bumpMap: textures.celluloseBump,
    bumpScale: 0.0055,
    envMapIntensity: 0.5,
    emissive: latticeSelected ? new THREE.Color(0x1d4ed8) : new THREE.Color(0x000000),
    emissiveIntensity: latticeSelected ? 0.16 : 0,
  });

  const latticeRib = new THREE.MeshStandardMaterial({
    color: cushionTone.clone().multiplyScalar(0.9),
    roughness: 0.84,
    metalness: 0.0,
    bumpMap: textures.corrugatedBump,
    bumpScale: 0.0045,
    envMapIntensity: 0.45,
    emissive: latticeSelected ? new THREE.Color(0x1d4ed8) : new THREE.Color(0x000000),
    emissiveIntensity: latticeSelected ? 0.16 : 0,
  });

  // Ultra-thin clear translucent hydrophobic wax/polymer overwrap sleeve
  const barrierFilm = new THREE.MeshPhysicalMaterial({
    color: barrierSelected ? 0xbae6fd : 0xf0f9ff,
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    ior: 1.46,
    specularIntensity: 0.75,
    transparent: true,
    opacity: barrierSelected ? 0.24 : 0.09,
    depthWrite: false,
    side: THREE.DoubleSide,
    emissive: barrierSelected ? new THREE.Color(0x0284c7) : new THREE.Color(0x000000),
    emissiveIntensity: barrierSelected ? 0.16 : 0,
  });

  const barrierSeam = new THREE.LineBasicMaterial({
    color: barrierSelected ? 0x2563eb : 0x64748b,
    transparent: true,
    opacity: barrierSelected ? 0.65 : 0.24,
  });

  // Flexible transient sensor carrier label with procedural serpentine trace
  const sensorCarrier = new THREE.MeshStandardMaterial({
    map: textures.sensorMap,
    bumpMap: textures.sensorBump,
    bumpScale: 0.003,
    roughness: 0.42,
    metalness: 0.08,
    emissive: sensorSelected ? new THREE.Color(0x0891b2) : new THREE.Color(0x000000),
    emissiveIntensity: sensorSelected ? 0.2 : 0,
  });

  const sensorPad = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.24,
    metalness: 0.86,
    emissive: sensorSelected ? new THREE.Color(0x0891b2) : new THREE.Color(0x000000),
    emissiveIntensity: sensorSelected ? 0.25 : 0,
  });

  // Microencapsulated n-eicosane PCM quilted thermal pouch
  const thermalPouch = new THREE.MeshPhysicalMaterial({
    map: textures.pcmQuiltMap,
    bumpMap: textures.pcmQuiltBump,
    bumpScale: 0.008,
    roughness: 0.46,
    metalness: 0.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.38,
    emissive: thermalSelected ? new THREE.Color(0xd97706) : new THREE.Color(0x000000),
    emissiveIntensity: thermalSelected ? 0.2 : 0,
  });

  return {
    shell,
    shellInnerAccent,
    lid,
    latch,
    latticeCorner,
    latticeRib,
    barrierFilm,
    barrierSeam,
    sensorCarrier,
    sensorPad,
    thermalPouch,
  };
}
