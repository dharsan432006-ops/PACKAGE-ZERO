import * as THREE from 'three';
import type { PackageConfiguration } from '../../shared/types';
import { buildCargoAssembly, createRoundedPlateGeometry } from './cargoGeometry';
import type { PackageMaterialBundle } from './packageMaterials';

export interface PackageDimensions {
  scale: number;
  cL: number;
  cW: number;
  cH: number;
  clearance: number;
  wall: number;
  innerL: number;
  innerW: number;
  innerH: number;
  outerL: number;
  outerW: number;
  outerH: number;
  outerR: number;
  innerR: number;
  lidCapH: number;
  lidFlangeH: number;
  cutZ: number;
}

export function computePackageDimensions(cfg: PackageConfiguration): PackageDimensions {
  const scale = 0.016;
  const cL = Math.max(30, cfg.cargoLengthMm) * scale;
  const cW = Math.max(30, cfg.cargoWidthMm) * scale;
  const cH = Math.max(15, cfg.cargoHeightMm) * scale;
  const clearance = 12 * scale;
  const wall = THREE.MathUtils.clamp(cfg.wallThicknessMm, 1.5, 20) * scale;

  const innerL = cL + clearance * 2;
  const innerW = cW + clearance * 2;
  const innerH = cH + clearance * 2;

  const outerL = innerL + wall * 2;
  const outerW = innerW + wall * 2;
  const outerH = innerH + wall * 2;

  const outerR = THREE.MathUtils.clamp(Math.min(outerL, outerW) * 0.085, 0.055, 0.22);
  const innerR = Math.max(0.018, outerR - wall * 0.82);

  const lidCapH = THREE.MathUtils.clamp(wall * 0.9, 0.036, 0.14);
  const lidFlangeH = THREE.MathUtils.clamp(wall * 0.68, 0.024, 0.09);

  return {
    scale,
    cL,
    cW,
    cH,
    clearance,
    wall,
    innerL,
    innerW,
    innerH,
    outerL,
    outerW,
    outerH,
    outerR,
    innerR,
    lidCapH,
    lidFlangeH,
    cutZ: 0,
  };
}

function addRoundedRectPath(
  target: THREE.Path | THREE.Shape,
  hw: number,
  hd: number,
  r: number,
  clockwise = false
): void {
  const rad = Math.min(r, hw * 0.46, hd * 0.46);
  if (!clockwise) {
    target.moveTo(-hw + rad, -hd);
    target.lineTo(hw - rad, -hd);
    target.quadraticCurveTo(hw, -hd, hw, -hd + rad);
    target.lineTo(hw, hd - rad);
    target.quadraticCurveTo(hw, hd, hw - rad, hd);
    target.lineTo(-hw + rad, hd);
    target.quadraticCurveTo(-hw, hd, -hw, hd - rad);
    target.lineTo(-hw, -hd + rad);
    target.quadraticCurveTo(-hw, -hd, -hw + rad, -hd);
  } else {
    target.moveTo(-hw + rad, -hd);
    target.quadraticCurveTo(-hw, -hd, -hw, -hd + rad);
    target.lineTo(-hw, hd - rad);
    target.quadraticCurveTo(-hw, hd, -hw + rad, hd);
    target.lineTo(hw - rad, hd);
    target.quadraticCurveTo(hw, hd, hw, hd - rad);
    target.lineTo(hw, -hd + rad);
    target.quadraticCurveTo(hw, -hd, hw - rad, -hd);
    target.lineTo(-hw + rad, -hd);
  }
}

function createHollowCollarGeometry(options: {
  outerL: number;
  outerW: number;
  outerR: number;
  wallThick: number;
  height: number;
  bevel?: number;
}): THREE.ExtrudeGeometry {
  const { outerL, outerW, outerR, wallThick, height, bevel = 0.005 } = options;
  const hw = outerL / 2 - bevel;
  const hd = outerW / 2 - bevel;
  const ihw = Math.max(0.03, hw - wallThick + bevel * 1.4);
  const ihd = Math.max(0.03, hd - wallThick + bevel * 1.4);
  const ir = Math.max(0.015, outerR - wallThick * 0.82);

  const shape = new THREE.Shape();
  addRoundedRectPath(shape, hw, hd, outerR, false);

  const hole = new THREE.Path();
  addRoundedRectPath(hole, ihw, ihd, ir, true);
  shape.holes.push(hole);

  const extrudeDepth = Math.max(0.01, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: bevel > 0.001,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

// U-channel cutaway geometry: solid back + rear side walls cut cleanly at world Z = cutZ
// Remember rotateX(-PI/2) maps Shape (u, v) -> World (u, depth, -v), so world Z <= cutZ maps to v >= -cutZ.
function createCutawayUChannelGeometry(options: {
  outerL: number;
  outerW: number;
  outerR: number;
  wallThick: number;
  height: number;
  cutZ: number;
  bevel?: number;
}): THREE.ExtrudeGeometry {
  const { outerL, outerW, outerR, wallThick, height, cutZ, bevel = 0.004 } = options;
  const hw = outerL / 2 - bevel;
  const hd = outerW / 2 - bevel;
  const r = Math.min(outerR, hw * 0.45, hd * 0.45);
  const ihw = Math.max(0.03, hw - wallThick + bevel * 1.3);
  const ihd = Math.max(0.03, hd - wallThick + bevel * 1.3);
  const ir = Math.max(0.012, r - wallThick * 0.82);
  const vFront = Math.max(-hd + r + 0.02, -cutZ);

  const shape = new THREE.Shape();
  // CCW outer loop around back wall (+hd in shape space = -outerW/2 in world Z)
  shape.moveTo(hw, vFront);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, vFront);
  // Step inward along cut plane
  shape.lineTo(-ihw, vFront);
  // Inner U back to front-right inner
  shape.lineTo(-ihw, ihd - ir);
  shape.quadraticCurveTo(-ihw, ihd, -ihw + ir, ihd);
  shape.lineTo(ihw - ir, ihd);
  shape.quadraticCurveTo(ihw, ihd, ihw, ihd - ir);
  shape.lineTo(ihw, vFront);
  shape.lineTo(hw, vFront);

  const extrudeDepth = Math.max(0.01, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: bevel > 0.001,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

// Half-sectioned rounded-back plate for cutaway lid & thermal pouch
function createCutawayHalfPlateGeometry(options: {
  width: number;
  fullDepth: number;
  radius: number;
  height: number;
  cutZ: number;
  bevel?: number;
}): THREE.ExtrudeGeometry {
  const { width, fullDepth, radius, height, cutZ, bevel = 0.005 } = options;
  const hw = width / 2 - bevel;
  const hd = fullDepth / 2 - bevel;
  const r = Math.min(radius, hw * 0.45, hd * 0.45);
  const vFront = Math.max(-hd + r + 0.02, -cutZ);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, vFront);
  shape.lineTo(hw, vFront);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, vFront);

  const extrudeDepth = Math.max(0.008, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: bevel > 0.001,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

function createLCornerCradleGeometry(
  legLen: number,
  armThick: number,
  height: number,
  outerCornerR: number
): THREE.ExtrudeGeometry {
  // Corner L-bracket in (-X, -Z) quadrant after rotateX(-PI/2), outer corner anchored at (0, 0)
  const r = Math.min(outerCornerR, armThick * 0.9, legLen * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(0, r);
  shape.lineTo(0, legLen);
  shape.lineTo(-armThick, legLen);
  shape.lineTo(-armThick, armThick);
  shape.lineTo(-legLen, armThick);
  shape.lineTo(-legLen, 0);
  shape.lineTo(-r, 0);
  shape.quadraticCurveTo(0, 0, 0, r);

  const bevel = 0.003;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, height - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

export function buildPackageAssembly(options: {
  groups: {
    baseShellGroup: THREE.Group;
    latticeGroup: THREE.Group;
    cargoGroup: THREE.Group;
    barrierGroup: THREE.Group;
    lidGroup: THREE.Group;
    sensorGroup: THREE.Group;
    thermalGroup: THREE.Group;
  };
  config: PackageConfiguration;
  materials: PackageMaterialBundle;
  cutaway: boolean;
  selectedPart: string | null;
}): PackageDimensions {
  const { groups, config: cfg, materials: mats, cutaway: isCut, selectedPart } = options;
  const dim = computePackageDimensions(cfg);
  const {
    cL,
    cW,
    cH,
    clearance,
    wall,
    innerL,
    innerW,
    innerH,
    outerL,
    outerW,
    outerH,
    outerR,
    innerR,
    lidCapH,
    lidFlangeH,
    cutZ,
  } = dim;

  const bevelShell = Math.min(0.012, wall * 0.14);

  // -------------------------------------------------------------------------
  // 1. OUTER STRUCTURAL SHELL (Stepped base foot + base floor + bevelled wall)
  // -------------------------------------------------------------------------
  const footH = wall * 0.28;
  const footMesh = new THREE.Mesh(
    createRoundedPlateGeometry(outerL - 0.05, outerW - 0.05, footH, Math.max(0.03, outerR - 0.02), bevelShell * 0.6),
    mats.shellInnerAccent
  );
  footMesh.position.y = 0;
  footMesh.castShadow = true;
  footMesh.receiveShadow = true;
  groups.baseShellGroup.add(footMesh);

  const floorH = wall * 0.72;
  const baseFloor = new THREE.Mesh(
    createRoundedPlateGeometry(outerL, outerW, floorH, outerR, bevelShell),
    mats.shell
  );
  baseFloor.position.y = footH;
  baseFloor.castShadow = true;
  baseFloor.receiveShadow = true;
  groups.baseShellGroup.add(baseFloor);

  const wallBodyH = Math.max(0.08, outerH - wall - lidCapH);
  const wallGeo = isCut
    ? createCutawayUChannelGeometry({
        outerL,
        outerW,
        outerR,
        wallThick: wall,
        height: wallBodyH,
        cutZ,
        bevel: bevelShell * 0.65,
      })
    : createHollowCollarGeometry({
        outerL,
        outerW,
        outerR,
        wallThick: wall,
        height: wallBodyH,
        bevel: bevelShell * 0.65,
      });

  const sideWallMesh = new THREE.Mesh(wallGeo, mats.shell);
  sideWallMesh.position.y = wall;
  sideWallMesh.castShadow = true;
  sideWallMesh.receiveShadow = true;
  groups.baseShellGroup.add(sideWallMesh);

  // Stepped rim tongue-and-groove lip at top of enclosure
  const rimLipThick = wall * 0.46;
  const rimLipH = lidFlangeH * 0.78;
  const rimOuterL = outerL - wall * 0.56;
  const rimOuterW = outerW - wall * 0.56;
  const rimGeo = isCut
    ? createCutawayUChannelGeometry({
        outerL: rimOuterL,
        outerW: rimOuterW,
        outerR: Math.max(0.02, outerR - wall * 0.28),
        wallThick: rimLipThick,
        height: rimLipH,
        cutZ,
        bevel: 0.002,
      })
    : createHollowCollarGeometry({
        outerL: rimOuterL,
        outerW: rimOuterW,
        outerR: Math.max(0.02, outerR - wall * 0.28),
        wallThick: rimLipThick,
        height: rimLipH,
        bevel: 0.002,
      });
  const rimLipMesh = new THREE.Mesh(rimGeo, mats.shellInnerAccent);
  rimLipMesh.position.y = wall + wallBodyH - 0.003;
  rimLipMesh.castShadow = true;
  rimLipMesh.receiveShadow = true;
  groups.baseShellGroup.add(rimLipMesh);

  // Molded structural ribs / latch detents on -X and +X side walls
  const ribZPos = isCut ? -outerW * 0.2 : 0;
  const detentGeo = new THREE.BoxGeometry(0.016, wallBodyH * 0.22, Math.min(0.28, outerW * 0.18));
  [-1, 1].forEach((side, idx) => {
    const detent = new THREE.Mesh(idx === 0 ? detentGeo : detentGeo.clone(), mats.shellInnerAccent);
    detent.position.set(side * (outerL / 2 + 0.005), outerH - lidCapH - wallBodyH * 0.18, ribZPos);
    detent.castShadow = true;
    groups.baseShellGroup.add(detent);
  });

  // -------------------------------------------------------------------------
  // 2. INTERNAL PROTECTIVE CUSHIONING (Corner Cradles + Corrugated Floor + Honeycomb Perimeter)
  // -------------------------------------------------------------------------
  // Bottom corrugated cushion pad (supports cargo cleanly from y = wall to y = wall + clearance)
  const padBaseMatH = Math.min(0.018, clearance * 0.24);
  const cushionBasePlate = new THREE.Mesh(
    createRoundedPlateGeometry(innerL - 0.02, innerW - 0.02, padBaseMatH, innerR, 0.003),
    mats.latticeCorner
  );
  cushionBasePlate.position.y = wall;
  cushionBasePlate.receiveShadow = true;
  groups.latticeGroup.add(cushionBasePlate);

  const ribCount = Math.max(3, Math.round(3 + cfg.infillFraction * 8));
  const ribSpanW = innerW - 0.08;
  const ribHeight = Math.max(0.02, clearance - padBaseMatH);
  const ribThickZ = Math.min(ribSpanW / (ribCount * 1.9), 0.024 + cfg.infillFraction * 0.045);
  const floorRibGeo = new THREE.BoxGeometry(innerL - 0.06, ribHeight, ribThickZ);
  const floorRibInst = new THREE.InstancedMesh(floorRibGeo, mats.latticeRib, ribCount);
  floorRibInst.castShadow = true;
  floorRibInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < ribCount; i++) {
    const t = ribCount === 1 ? 0.5 : i / (ribCount - 1);
    const zPos = -ribSpanW / 2 + ribThickZ / 2 + t * (ribSpanW - ribThickZ);
    dummy.position.set(0, wall + padBaseMatH + ribHeight / 2, zPos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    floorRibInst.setMatrixAt(i, dummy.matrix);
  }
  floorRibInst.instanceMatrix.needsUpdate = true;
  groups.latticeGroup.add(floorRibInst);

  // 4 Sculpted Corner Cradles framing the cargo corners with zero overlap
  const legLen = Math.min(clearance * 1.85, innerL * 0.24, innerW * 0.24);
  const legLenX = legLen;
  const legLenZ = legLen;
  const cradleArm = Math.max(0.03, clearance - 0.008);
  const tallCradleH = innerH * 0.88;
  const frontLowCradleH = clearance * 1.15;

  const tallCornerGeo = createLCornerCradleGeometry(legLen, cradleArm, tallCradleH, innerR);
  const lowCornerGeo = isCut
    ? createLCornerCradleGeometry(legLen, cradleArm, frontLowCradleH, innerR)
    : null;

  const cornerConfigs: Array<{ sx: number; sz: number; isFront: boolean; angle: number }> = [
    { sx: 1, sz: 1, isFront: true, angle: 0 },
    { sx: 1, sz: -1, isFront: false, angle: Math.PI / 2 },
    { sx: -1, sz: -1, isFront: false, angle: Math.PI },
    { sx: -1, sz: 1, isFront: true, angle: -Math.PI / 2 },
  ];

  cornerConfigs.forEach(({ sx, sz, isFront, angle }) => {
    const geo = isCut && isFront && lowCornerGeo ? lowCornerGeo.clone() : tallCornerGeo.clone();
    const mesh = new THREE.Mesh(geo, mats.latticeCorner);
    mesh.rotation.y = angle;
    mesh.position.set(
      sx * (innerL / 2 - 0.004),
      wall + padBaseMatH,
      sz * (innerW / 2 - 0.004)
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    groups.latticeGroup.add(mesh);
  });
  tallCornerGeo.dispose();
  if (lowCornerGeo) lowCornerGeo.dispose();

  // Perimeter Hexagonal Cellular Cushion Inserts strictly inside clearance zone
  const cellR = THREE.MathUtils.clamp(
    clearance * (0.28 + cfg.infillFraction * 0.16),
    0.028,
    clearance * 0.44
  );
  const colH = Math.max(0.06, innerH * 0.84 - padBaseMatH);
  const hexGeo = new THREE.CylinderGeometry(cellR, cellR, colH, 6);

  const cellPositions: Array<{ x: number; z: number }> = [];
  const stepDist = THREE.MathUtils.clamp(
    cellR * (3.6 - cfg.infillFraction * 2.2),
    cellR * 2.05,
    cellR * 3.8
  );

  // Back perimeter strip (always present)
  const backZ = -(cW / 2 + clearance * 0.5);
  const xSpanBack = Math.max(0.05, cL - legLenX * 0.9);
  const countBack = Math.max(2, Math.floor(xSpanBack / stepDist) + 1);
  for (let i = 0; i < countBack; i++) {
    const t = countBack === 1 ? 0.5 : i / (countBack - 1);
    const x = -xSpanBack / 2 + t * xSpanBack;
    cellPositions.push({ x, z: backZ });
  }

  // Front perimeter strip (only when not cutaway)
  if (!isCut) {
    const frontZ = cW / 2 + clearance * 0.5;
    for (let i = 0; i < countBack; i++) {
      const t = countBack === 1 ? 0.5 : i / (countBack - 1);
      const x = -xSpanBack / 2 + t * xSpanBack;
      cellPositions.push({ x, z: frontZ });
    }
  }

  // Left & Right side perimeter strips
  const sideZMin = -(cW / 2 - legLenZ * 0.35);
  const sideZMax = isCut ? -cellR * 1.1 : cW / 2 - legLenZ * 0.35;
  if (sideZMax > sideZMin + 0.02) {
    const countSide = Math.max(1, Math.floor((sideZMax - sideZMin) / stepDist) + 1);
    [-1, 1].forEach((sx) => {
      const xPos = sx * (cL / 2 + clearance * 0.5);
      for (let i = 0; i < countSide; i++) {
        const t = countSide === 1 ? 0.5 : i / (countSide - 1);
        const z = sideZMin + t * (sideZMax - sideZMin);
        cellPositions.push({ x: xPos, z });
      }
    });
  }

  if (cellPositions.length > 0) {
    const hexInst = new THREE.InstancedMesh(hexGeo, mats.latticeRib, cellPositions.length);
    hexInst.castShadow = true;
    hexInst.receiveShadow = true;
    cellPositions.forEach((p, idx) => {
      dummy.position.set(p.x, wall + padBaseMatH + colH / 2, p.z);
      dummy.rotation.set(0, Math.PI / 6, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hexInst.setMatrixAt(idx, dummy.matrix);
    });
    hexInst.instanceMatrix.needsUpdate = true;
    groups.latticeGroup.add(hexInst);
  } else {
    hexGeo.dispose();
  }

  // -------------------------------------------------------------------------
  // 3. CONFIGURABLE CARGO PAYLOAD (Centered, resting cleanly on floor ribs)
  // -------------------------------------------------------------------------
  buildCargoAssembly({
    targetGroup: groups.cargoGroup,
    category: cfg.cargoCategory,
    cL,
    cW,
    cH,
    baseY: wall + clearance,
    selected: selectedPart === 'cargo',
  });

  // -------------------------------------------------------------------------
  // 4. REMOVABLE FITTED LID + STEPPED INNER FLANGE + SIDE SNAP LATCHES
  // -------------------------------------------------------------------------
  const lidY = outerH - lidCapH;
  const lidCapGeo = isCut
    ? createCutawayHalfPlateGeometry({
        width: outerL,
        fullDepth: outerW,
        radius: outerR,
        height: lidCapH,
        cutZ,
        bevel: bevelShell * 0.85,
      })
    : createRoundedPlateGeometry(outerL, outerW, lidCapH, outerR, bevelShell * 0.85);
  const lidCapMesh = new THREE.Mesh(lidCapGeo, mats.lid);
  lidCapMesh.position.y = lidY;
  lidCapMesh.castShadow = true;
  lidCapMesh.receiveShadow = true;
  groups.lidGroup.add(lidCapMesh);

  // Inner stepped alignment skirt dropping beneath the lid into the shell rim
  const flangeOuterL = outerL - wall * 1.1;
  const flangeOuterW = outerW - wall * 1.1;
  const flangeThick = Math.max(0.018, wall * 0.44);
  const flangeGeo = isCut
    ? createCutawayUChannelGeometry({
        outerL: flangeOuterL,
        outerW: flangeOuterW,
        outerR: Math.max(0.016, outerR - wall * 0.55),
        wallThick: flangeThick,
        height: lidFlangeH,
        cutZ,
        bevel: 0.002,
      })
    : createHollowCollarGeometry({
        outerL: flangeOuterL,
        outerW: flangeOuterW,
        outerR: Math.max(0.016, outerR - wall * 0.55),
        wallThick: flangeThick,
        height: lidFlangeH,
        bevel: 0.002,
      });
  const flangeMesh = new THREE.Mesh(flangeGeo, mats.shellInnerAccent);
  flangeMesh.position.y = lidY - lidFlangeH + 0.003;
  flangeMesh.castShadow = true;
  groups.lidGroup.add(flangeMesh);

  // Recessed top label seat frame
  const seatL = Math.min(outerL * 0.54, 1.48);
  const seatW = Math.min(outerW * 0.28, 0.52);
  const seatZ = isCut ? -outerW * 0.25 : 0;
  const seatRim = new THREE.Mesh(
    createHollowCollarGeometry({
      outerL: seatL,
      outerW: seatW,
      outerR: 0.025,
      wallThick: 0.018,
      height: 0.008,
      bevel: 0.0015,
    }),
    mats.shellInnerAccent
  );
  seatRim.position.set(0, outerH - 0.002, seatZ);
  groups.lidGroup.add(seatRim);

  // Side snap latch clips
  const latchGeo = new THREE.BoxGeometry(0.02, lidCapH + wall * 0.85, Math.min(0.24, outerW * 0.16));
  [-1, 1].forEach((side, idx) => {
    const latchMesh = new THREE.Mesh(idx === 0 ? latchGeo : latchGeo.clone(), mats.latch);
    latchMesh.position.set(
      side * (outerL / 2 + 0.007),
      lidY + lidCapH * 0.35 - wall * 0.3,
      ribZPos
    );
    latchMesh.castShadow = true;
    groups.lidGroup.add(latchMesh);
  });

  // -------------------------------------------------------------------------
  // 5. HYDROPHOBIC MOISTURE BARRIER SLEEVE (Ultra-thin translucent wrap)
  // -------------------------------------------------------------------------
  if (cfg.includeMoistureBarrier) {
    const gap = 0.014;
    const filmThick = 0.006;
    const filmOuterL = outerL + gap * 2;
    const filmOuterW = outerW + gap * 2;
    const filmH = outerH + gap;

    const sleeveGeo = isCut
      ? createCutawayUChannelGeometry({
          outerL: filmOuterL,
          outerW: filmOuterW,
          outerR: outerR + gap,
          wallThick: filmThick,
          height: filmH,
          cutZ,
          bevel: 0.001,
        })
      : createHollowCollarGeometry({
          outerL: filmOuterL,
          outerW: filmOuterW,
          outerR: outerR + gap,
          wallThick: filmThick,
          height: filmH,
          bevel: 0.001,
        });

    const sleeveMesh = new THREE.Mesh(sleeveGeo, mats.barrierFilm);
    sleeveMesh.position.y = 0.002;
    sleeveMesh.renderOrder = 4;
    groups.barrierGroup.add(sleeveMesh);

    // Thin top film cap so the wrap reads as a continuous heat-sealed sleeve
    const topFilmGeo = isCut
      ? createCutawayHalfPlateGeometry({
          width: filmOuterL,
          fullDepth: filmOuterW,
          radius: outerR + gap,
          height: filmThick,
          cutZ,
          bevel: 0.001,
        })
      : createRoundedPlateGeometry(filmOuterL, filmOuterW, filmThick, outerR + gap, 0.001);
    const topFilmMesh = new THREE.Mesh(topFilmGeo, mats.barrierFilm);
    topFilmMesh.position.y = filmH;
    topFilmMesh.renderOrder = 4;
    groups.barrierGroup.add(topFilmMesh);

    // Subtle specular film fold edge highlight
    const seamEdges = new THREE.EdgesGeometry(topFilmGeo, 28);
    const seamLine = new THREE.LineSegments(seamEdges, mats.barrierSeam);
    seamLine.position.y = filmH;
    seamLine.renderOrder = 5;
    groups.barrierGroup.add(seamLine);
  }

  // -------------------------------------------------------------------------
  // 6. TRANSIENT Mg/SiO2 SENSOR TRACE (Flexible substrate + serpentine map)
  // -------------------------------------------------------------------------
  if (cfg.includeTransientSensor) {
    const stripL = seatL * 0.9;
    const stripW = seatW * 0.84;
    const stripGeo = new THREE.BoxGeometry(stripL, 0.008, stripW);
    const stripMesh = new THREE.Mesh(stripGeo, mats.sensorCarrier);
    stripMesh.position.set(0, outerH + 0.004, seatZ);
    stripMesh.castShadow = true;
    groups.sensorGroup.add(stripMesh);

    // Micro contact pads & low-profile SMD IC
    const padW = Math.min(0.055, stripL * 0.07);
    const padD = stripW * 0.34;
    const padGeo = new THREE.BoxGeometry(padW, 0.007, padD);
    const padL = new THREE.Mesh(padGeo, mats.sensorPad);
    padL.position.set(-stripL * 0.38, outerH + 0.009, seatZ);
    const padR = new THREE.Mesh(padGeo.clone(), mats.sensorPad);
    padR.position.set(stripL * 0.38, outerH + 0.009, seatZ);

    const icGeo = new THREE.BoxGeometry(stripL * 0.09, 0.01, stripW * 0.38);
    const icMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.15,
    });
    const icMesh = new THREE.Mesh(icGeo, icMat);
    icMesh.position.set(0, outerH + 0.01, seatZ);
    groups.sensorGroup.add(padL, padR, icMesh);
  }

  // -------------------------------------------------------------------------
  // 7. n-EICOSANE PCM THERMAL BUFFER (Quilted pouch seated inside upper pocket)
  // -------------------------------------------------------------------------
  if (cfg.includeThermalBuffer) {
    const pcmL = innerL * 0.84;
    const pcmFullW = innerW * 0.84;
    const pcmH = Math.min(0.048, clearance * 0.56);
    const pcmY = Math.min(
      lidY - lidFlangeH - pcmH - 0.008,
      wall + clearance + cH + clearance * 0.32
    );

    const pcmGeo = isCut
      ? createCutawayHalfPlateGeometry({
          width: pcmL,
          fullDepth: pcmFullW,
          radius: Math.max(0.02, innerR * 0.85),
          height: pcmH,
          cutZ: Math.min(cutZ, 0),
          bevel: 0.007,
        })
      : createRoundedPlateGeometry(
          pcmL,
          pcmFullW,
          pcmH,
          Math.max(0.02, innerR * 0.85),
          0.007
        );

    // Normalize top-down XZ UVs to [0, 1] so quilted cells align cleanly with pouch edges
    pcmGeo.computeBoundingBox();
    if (pcmGeo.boundingBox && pcmGeo.attributes.position && pcmGeo.attributes.uv) {
      const min = pcmGeo.boundingBox.min;
      const max = pcmGeo.boundingBox.max;
      const spanX = Math.max(0.001, max.x - min.x);
      const spanZ = Math.max(0.001, max.z - min.z);
      const pos = pcmGeo.attributes.position;
      const uv = pcmGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) - min.x) / spanX, (pos.getZ(i) - min.z) / spanZ);
      }
      uv.needsUpdate = true;
    }

    const pcmMesh = new THREE.Mesh(pcmGeo, mats.thermalPouch);
    pcmMesh.position.set(0, Math.max(wall + clearance + cH + 0.006, pcmY), 0);
    pcmMesh.castShadow = true;
    pcmMesh.receiveShadow = true;
    groups.thermalGroup.add(pcmMesh);
  }

  return dim;
}
