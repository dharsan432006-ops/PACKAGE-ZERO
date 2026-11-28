import * as THREE from 'three';
import type { CargoCategory } from '../../shared/types';

export function createRoundedPlateGeometry(
  width: number,
  depth: number,
  height: number,
  radius: number,
  bevel = 0.008
): THREE.ExtrudeGeometry {
  const hw = Math.max(0.02, width / 2 - bevel);
  const hd = Math.max(0.02, depth / 2 - bevel);
  const r = Math.min(radius, hw * 0.45, hd * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const extrudeDepth = Math.max(0.01, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: bevel > 0.001,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // Rotate so extrusion lies along +Y, centered at X=0, Z=0, bottom at Y=0
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

export function buildCargoAssembly(options: {
  targetGroup: THREE.Group;
  category: CargoCategory;
  cL: number;
  cW: number;
  cH: number;
  baseY: number;
  selected: boolean;
}): void {
  const { targetGroup, category, cL, cW, cH, baseY, selected } = options;
  const selectColor = new THREE.Color(0x1d4ed8);
  const selectIntensity = selected ? 0.16 : 0;

  const root = new THREE.Group();
  root.position.set(0, baseY, 0);
  targetGroup.add(root);

  const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  if (category === 'FRAGILE_ELECTRONICS') {
    // Precision anodized aluminum telemetry / instrument enclosure
    const bodyH = cH * 0.78;
    const bevel = Math.min(0.014, cH * 0.08, cL * 0.03);
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x2b3648,
      roughness: 0.36,
      metalness: 0.72,
      emissive: selectColor,
      emissiveIntensity: selectIntensity,
    });
    const chassisGeo = createRoundedPlateGeometry(
      cL * 0.96,
      cW * 0.96,
      bodyH,
      Math.min(cL, cW) * 0.09,
      bevel
    );
    addMesh(chassisGeo, chassisMat, 0, cH * 0.06, 0);

    // Subtle elastomer shock corner feet
    const footMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.88,
      metalness: 0.0,
    });
    const footGeo = new THREE.CylinderGeometry(
      Math.min(cL, cW) * 0.065,
      Math.min(cL, cW) * 0.07,
      cH * 0.07,
      14
    );
    const fx = cL * 0.38;
    const fz = cW * 0.36;
    [
      [-fx, -fz],
      [fx, -fz],
      [-fx, fz],
      [fx, fz],
    ].forEach(([x, z], i) => {
      addMesh(i === 0 ? footGeo : footGeo.clone(), footMat, x, cH * 0.035, z);
    });

    // Recessed PCB/instrument top plate
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x115e59,
      roughness: 0.48,
      metalness: 0.12,
      emissive: selectColor,
      emissiveIntensity: selectIntensity * 0.8,
    });
    const plateGeo = createRoundedPlateGeometry(
      cL * 0.76,
      cW * 0.72,
      Math.max(0.014, cH * 0.08),
      Math.min(cL, cW) * 0.04,
      0.004
    );
    addMesh(plateGeo, plateMat, 0, cH * 0.82, 0);

    // Precision machined aluminum heatsink fins (left side)
    const finMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.86,
    });
    const finCount = 5;
    const finSpan = cW * 0.54;
    const finThick = Math.max(0.012, (finSpan / finCount) * 0.42);
    const finGeo = new THREE.BoxGeometry(cL * 0.28, cH * 0.11, finThick);
    for (let i = 0; i < finCount; i++) {
      const z = -finSpan / 2 + (finSpan * (i + 0.5)) / finCount;
      addMesh(i === 0 ? finGeo : finGeo.clone(), finMat, -cL * 0.16, cH * 0.93, z);
    }

    // Matte sensor IC module & brushed steel bezel (right side)
    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.88,
    });
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.18,
      metalness: 0.15,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
    });
    const rMod = Math.min(cL, cW) * 0.14;
    addMesh(
      new THREE.CylinderGeometry(rMod, rMod, cH * 0.09, 24),
      bezelMat,
      cL * 0.18,
      cH * 0.91,
      0
    );
    addMesh(
      new THREE.CylinderGeometry(rMod * 0.72, rMod * 0.72, cH * 0.1, 24),
      coreMat,
      cL * 0.18,
      cH * 0.915,
      0
    );
    return;
  }

  if (category === 'GLASS_OPTICS') {
    // Velvet-lined precision instrument cradle + multi-element optical lens barrel
    const trayMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.92,
      metalness: 0.0,
      emissive: selectColor,
      emissiveIntensity: selectIntensity * 0.7,
    });
    const trayH = cH * 0.34;
    addMesh(
      createRoundedPlateGeometry(cL * 0.96, cW * 0.96, trayH, Math.min(cL, cW) * 0.08, 0.008),
      trayMat,
      0,
      0,
      0
    );

    const radius = Math.min(cL, cW) * 0.34;
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.34,
      metalness: 0.68,
      emissive: selectColor,
      emissiveIntensity: selectIntensity,
    });
    const brassRingMat = new THREE.MeshStandardMaterial({
      color: 0xb48a46,
      roughness: 0.28,
      metalness: 0.85,
    });
    const crownGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.06,
      metalness: 0.0,
      transmission: 0.72,
      thickness: radius * 0.6,
      ior: 1.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      attenuationColor: new THREE.Color(0x0ea5e9),
      attenuationDistance: 1.5,
    });

    // Main barrel oriented upright inside cradle
    addMesh(
      new THREE.CylinderGeometry(radius, radius * 1.04, cH * 0.56, 32),
      barrelMat,
      0,
      trayH + cH * 0.24,
      0
    );
    // Focus collar ring
    addMesh(
      new THREE.CylinderGeometry(radius * 1.06, radius * 1.06, cH * 0.14, 32),
      brassRingMat,
      0,
      trayH + cH * 0.36,
      0
    );
    // Coated convex optical glass element
    const glassGeo = new THREE.SphereGeometry(
      radius * 0.82,
      28,
      16,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.42
    );
    glassGeo.scale(1, 0.38, 1);
    addMesh(glassGeo, crownGlassMat, 0, trayH + cH * 0.46, 0);
    return;
  }

  if (category === 'MEDICAL_SUPPLIES') {
    // Molded sterile diagnostic tray + 3 borosilicate sealed vials
    const trayMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      roughness: 0.38,
      metalness: 0.0,
      clearcoat: 0.2,
      emissive: selectColor,
      emissiveIntensity: selectIntensity * 0.7,
    });
    const trayH = cH * 0.36;
    addMesh(
      createRoundedPlateGeometry(cL * 0.96, cW * 0.96, trayH, Math.min(cL, cW) * 0.1, 0.01),
      trayMat,
      0,
      0,
      0
    );

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xeff6ff,
      roughness: 0.08,
      metalness: 0.0,
      transmission: 0.65,
      thickness: 0.12,
      ior: 1.48,
      clearcoat: 0.9,
    });
    const fluidMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.22,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78,
    });
    const crimpMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.9,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.44,
      metalness: 0.02,
    });

    const vialCount = 3;
    const vialR = Math.min(cL / 9.2, cW * 0.22);
    const vialH = cH * 0.56;
    const spacing = cL * 0.26;
    for (let i = 0; i < vialCount; i++) {
      const vx = (i - 1) * spacing;
      addMesh(
        new THREE.CylinderGeometry(vialR, vialR, vialH, 20),
        glassMat,
        vx,
        trayH + vialH * 0.45,
        0
      );
      addMesh(
        new THREE.CylinderGeometry(vialR * 0.84, vialR * 0.84, vialH * 0.55, 18),
        fluidMat,
        vx,
        trayH + vialH * 0.3,
        0
      );
      addMesh(
        new THREE.CylinderGeometry(vialR * 0.76, vialR * 0.76, cH * 0.1, 18),
        crimpMat,
        vx,
        trayH + vialH * 0.95,
        0
      );
      addMesh(
        new THREE.CylinderGeometry(vialR * 0.8, vialR * 0.8, cH * 0.07, 18),
        capMat,
        vx,
        trayH + vialH * 1.05,
        0
      );
    }
    return;
  }

  if (category === 'TEMPERATURE_SENSITIVE') {
    // Insulated cold-chain biologics cradle + stainless vacuum canister
    const cradleMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.72,
      metalness: 0.0,
      emissive: selectColor,
      emissiveIntensity: selectIntensity * 0.6,
    });
    const cradleH = cH * 0.32;
    addMesh(
      createRoundedPlateGeometry(cL * 0.94, cW * 0.92, cradleH, Math.min(cL, cW) * 0.1, 0.008),
      cradleMat,
      0,
      0,
      0
    );

    // Cylindrical vacuum canister oriented along X axis
    const canR = Math.min(cH * 0.36, cW * 0.36);
    const canLen = cL * 0.82;
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.26,
      metalness: 0.84,
      emissive: selectColor,
      emissiveIntensity: selectIntensity,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x0369a1,
      roughness: 0.38,
      metalness: 0.15,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.48,
      metalness: 0.25,
    });

    const bodyGeo = new THREE.CylinderGeometry(canR, canR, canLen * 0.78, 28);
    bodyGeo.rotateZ(Math.PI / 2);
    addMesh(bodyGeo, steelMat, -canLen * 0.06, cradleH + canR * 0.88, 0);

    const bandGeo = new THREE.CylinderGeometry(canR * 1.03, canR * 1.03, canLen * 0.1, 28);
    bandGeo.rotateZ(Math.PI / 2);
    addMesh(bandGeo, collarMat, canLen * 0.18, cradleH + canR * 0.88, 0);

    const capGeo = new THREE.CylinderGeometry(canR * 0.88, canR * 0.96, canLen * 0.16, 28);
    capGeo.rotateZ(Math.PI / 2);
    addMesh(capGeo, capMat, canLen * 0.39, cradleH + canR * 0.88, 0);
    return;
  }

  // GENERAL_CONSUMER: Chamfered matte consumer hardware enclosure with machined dial + kraft sleeve
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x3f4756,
    roughness: 0.42,
    metalness: 0.08,
    clearcoat: 0.18,
    clearcoatRoughness: 0.35,
    emissive: selectColor,
    emissiveIntensity: selectIntensity,
  });
  const bevel = Math.min(0.016, cH * 0.1, cL * 0.04);
  addMesh(
    createRoundedPlateGeometry(cL * 0.96, cW * 0.96, cH * 0.86, Math.min(cL, cW) * 0.12, bevel),
    shellMat,
    0,
    0,
    0
  );

  // Subtle paperboard product belly-band
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xd6cfc2,
    roughness: 0.85,
    metalness: 0.0,
  });
  addMesh(
    createRoundedPlateGeometry(cL * 0.34, cW * 0.985, cH * 0.88, Math.min(cL, cW) * 0.04, 0.004),
    bandMat,
    0,
    0,
    0
  );

  // Machined anodized accent dial on top
  const dialMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.82,
  });
  const dialR = Math.min(cL, cW) * 0.13;
  addMesh(
    new THREE.CylinderGeometry(dialR, dialR * 1.04, cH * 0.11, 24),
    dialMat,
    cL * 0.28,
    cH * 0.91,
    0
  );
}
