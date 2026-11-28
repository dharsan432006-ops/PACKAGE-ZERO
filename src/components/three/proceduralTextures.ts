import * as THREE from 'three';

export interface ProceduralTextureSet {
  celluloseBump: THREE.CanvasTexture;
  celluloseRoughness: THREE.CanvasTexture;
  polymerGrainBump: THREE.CanvasTexture;
  corrugatedBump: THREE.CanvasTexture;
  sensorMap: THREE.CanvasTexture;
  sensorBump: THREE.CanvasTexture;
  pcmQuiltMap: THREE.CanvasTexture;
  pcmQuiltBump: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic pseudo-random generator for reproducible procedural textures
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas context for procedural texture.');
  }
  return { canvas, ctx };
}

function configureTexture(
  tex: THREE.CanvasTexture,
  options: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    clamp?: boolean;
    anisotropy?: number;
  } = {}
): THREE.CanvasTexture {
  tex.colorSpace = options.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (options.repeatX !== undefined && options.repeatY !== undefined) {
    tex.repeat.set(options.repeatX, options.repeatY);
  }
  if (options.anisotropy) {
    tex.anisotropy = options.anisotropy;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy = 4): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Cellulose / biocomposite fibrous bump + roughness variation
  const { canvas: cellBumpCanvas, ctx: cellBumpCtx } = makeCanvas(256, 256);
  const { canvas: cellRoughCanvas, ctx: cellRoughCtx } = makeCanvas(256, 256);
  const randCell = mulberry32(104729);

  cellBumpCtx.fillStyle = '#808080';
  cellBumpCtx.fillRect(0, 0, 256, 256);
  cellRoughCtx.fillStyle = '#c8c8c8';
  cellRoughCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = randCell() * 256;
    const y = randCell() * 256;
    const len = 5 + randCell() * 14;
    const angle = randCell() * Math.PI * 2;
    const shade = Math.round(108 + randCell() * 44);
    cellBumpCtx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    cellBumpCtx.lineWidth = 0.6 + randCell() * 0.9;
    cellBumpCtx.beginPath();
    cellBumpCtx.moveTo(x, y);
    cellBumpCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    cellBumpCtx.stroke();

    const rShade = Math.round(175 + randCell() * 60);
    cellRoughCtx.strokeStyle = `rgb(${rShade},${rShade},${rShade})`;
    cellRoughCtx.lineWidth = 0.7;
    cellRoughCtx.beginPath();
    cellRoughCtx.moveTo(x, y);
    cellRoughCtx.lineTo(x + Math.cos(angle) * len * 0.7, y + Math.sin(angle) * len * 0.7);
    cellRoughCtx.stroke();
  }

  const celluloseBump = configureTexture(new THREE.CanvasTexture(cellBumpCanvas), {
    repeatX: 2.5,
    repeatY: 2.5,
    anisotropy: aniso,
  });
  const celluloseRoughness = configureTexture(new THREE.CanvasTexture(cellRoughCanvas), {
    repeatX: 2.5,
    repeatY: 2.5,
    anisotropy: aniso,
  });

  // 2. Molded satin polymer micro-grain bump (subtle EDM mold finish)
  const { canvas: polyCanvas, ctx: polyCtx } = makeCanvas(256, 256);
  const imgData = polyCtx.createImageData(256, 256);
  const randPoly = mulberry32(22991);
  for (let i = 0; i < imgData.data.length; i += 4) {
    const v = Math.round(122 + (randPoly() - 0.5) * 20);
    imgData.data[i] = v;
    imgData.data[i + 1] = v;
    imgData.data[i + 2] = v;
    imgData.data[i + 3] = 255;
  }
  polyCtx.putImageData(imgData, 0, 0);
  const polymerGrainBump = configureTexture(new THREE.CanvasTexture(polyCanvas), {
    repeatX: 3,
    repeatY: 3,
    anisotropy: aniso,
  });

  // 3. Corrugated / fluted cushion micro-rib bump
  const { canvas: corrCanvas, ctx: corrCtx } = makeCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 16) * 0.5 + 0.5;
    const v = Math.round(100 + wave * 64);
    corrCtx.fillStyle = `rgb(${v},${v},${v})`;
    corrCtx.fillRect(x, 0, 1, 256);
  }
  const corrugatedBump = configureTexture(new THREE.CanvasTexture(corrCanvas), {
    repeatX: 2,
    repeatY: 2,
    anisotropy: aniso,
  });

  // 4. Flexible Transient Sensor Serpentine Trace (Albedo + Relief)
  const { canvas: senCanvas, ctx: senCtx } = makeCanvas(512, 256);
  const { canvas: senBumpCanvas, ctx: senBumpCtx } = makeCanvas(512, 256);

  // Polyimide / silk carrier film background
  senCtx.fillStyle = '#e7ddc8';
  senCtx.fillRect(0, 0, 512, 256);
  senCtx.strokeStyle = '#c5b79c';
  senCtx.lineWidth = 4;
  senCtx.strokeRect(8, 8, 496, 240);

  senBumpCtx.fillStyle = '#787878';
  senBumpCtx.fillRect(0, 0, 512, 256);

  // Fiducial corner brackets
  senCtx.strokeStyle = '#64748b';
  senCtx.lineWidth = 3;
  const fSize = 20;
  [
    [22, 22, 1, 1],
    [490, 22, -1, 1],
    [22, 234, 1, -1],
    [490, 234, -1, -1],
  ].forEach(([cx, cy, dx, dy]) => {
    senCtx.beginPath();
    senCtx.moveTo(cx, cy + dy * fSize);
    senCtx.lineTo(cx, cy);
    senCtx.lineTo(cx + dx * fSize, cy);
    senCtx.stroke();
  });

  // Contact pads (left & right)
  senCtx.fillStyle = '#94a3b8';
  senCtx.fillRect(36, 86, 46, 84);
  senCtx.fillRect(430, 86, 46, 84);
  senCtx.strokeStyle = '#475569';
  senCtx.lineWidth = 2;
  senCtx.strokeRect(36, 86, 46, 84);
  senCtx.strokeRect(430, 86, 46, 84);

  senBumpCtx.fillStyle = '#d0d0d0';
  senBumpCtx.fillRect(36, 86, 46, 84);
  senBumpCtx.fillRect(430, 86, 46, 84);

  // Serpentine Mg/SiO2 trace path
  const drawSerpentine = (ctx: CanvasRenderingContext2D, stroke: string, width: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(82, 128);
    ctx.lineTo(116, 128);
    const loops = 9;
    const startX = 116;
    const stepX = 280 / loops;
    for (let i = 0; i < loops; i++) {
      const x0 = startX + i * stepX;
      const xMid = x0 + stepX * 0.5;
      const x1 = x0 + stepX;
      const yTop = 58;
      const yBot = 198;
      ctx.lineTo(x0, i % 2 === 0 ? yTop : yBot);
      ctx.lineTo(xMid, i % 2 === 0 ? yTop : yBot);
      ctx.lineTo(xMid, i % 2 === 0 ? yBot : yTop);
      ctx.lineTo(x1, i % 2 === 0 ? yBot : yTop);
    }
    ctx.lineTo(430, 128);
    ctx.stroke();
  };

  drawSerpentine(senCtx, '#475569', 7);
  drawSerpentine(senCtx, '#cbd5e1', 3);
  drawSerpentine(senBumpCtx, '#dcdcdc', 7);

  // Subtle dielectric encapsulation window over center
  senCtx.fillStyle = 'rgba(14, 116, 144, 0.14)';
  senCtx.fillRect(108, 42, 296, 172);
  senCtx.strokeStyle = 'rgba(14, 116, 144, 0.45)';
  senCtx.lineWidth = 2;
  senCtx.strokeRect(108, 42, 296, 172);

  const sensorMap = configureTexture(new THREE.CanvasTexture(senCanvas), {
    srgb: true,
    clamp: true,
    anisotropy: aniso,
  });
  const sensorBump = configureTexture(new THREE.CanvasTexture(senBumpCanvas), {
    clamp: true,
    anisotropy: aniso,
  });

  // 5. Quilted n-Eicosane PCM Pouch Texture (Albedo + Bump)
  const { canvas: pcmCanvas, ctx: pcmCtx } = makeCanvas(256, 256);
  const { canvas: pcmBumpCanvas, ctx: pcmBumpCtx } = makeCanvas(256, 256);

  pcmCtx.fillStyle = '#e5a95c';
  pcmCtx.fillRect(0, 0, 256, 256);
  pcmBumpCtx.fillStyle = '#909090';
  pcmBumpCtx.fillRect(0, 0, 256, 256);

  // Quilted rectangular pouch cells with heat-weld seams
  const cellCols = 4;
  const cellRows = 4;
  const cw = 256 / cellCols;
  const ch = 256 / cellRows;

  for (let r = 0; r < cellRows; r++) {
    for (let c = 0; c < cellCols; c++) {
      const x = c * cw;
      const y = r * ch;

      const grad = pcmCtx.createRadialGradient(
        x + cw * 0.5,
        y + ch * 0.5,
        4,
        x + cw * 0.5,
        y + ch * 0.5,
        cw * 0.65
      );
      grad.addColorStop(0, '#f3c37f');
      grad.addColorStop(0.75, '#df9c4c');
      grad.addColorStop(1, '#bd7b33');
      pcmCtx.fillStyle = grad;
      pcmCtx.fillRect(x + 3, y + 3, cw - 6, ch - 6);

      const bGrad = pcmBumpCtx.createRadialGradient(
        x + cw * 0.5,
        y + ch * 0.5,
        4,
        x + cw * 0.5,
        y + ch * 0.5,
        cw * 0.65
      );
      bGrad.addColorStop(0, '#ededed');
      bGrad.addColorStop(0.78, '#b8b8b8');
      bGrad.addColorStop(1, '#585858');
      pcmBumpCtx.fillStyle = bGrad;
      pcmBumpCtx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
    }
  }

  pcmCtx.strokeStyle = '#9f6527';
  pcmCtx.lineWidth = 3;
  pcmBumpCtx.strokeStyle = '#404040';
  pcmBumpCtx.lineWidth = 4;
  for (let i = 0; i <= cellCols; i++) {
    pcmCtx.beginPath();
    pcmCtx.moveTo(i * cw, 0);
    pcmCtx.lineTo(i * cw, 256);
    pcmCtx.stroke();
    pcmBumpCtx.beginPath();
    pcmBumpCtx.moveTo(i * cw, 0);
    pcmBumpCtx.lineTo(i * cw, 256);
    pcmBumpCtx.stroke();
  }
  for (let j = 0; j <= cellRows; j++) {
    pcmCtx.beginPath();
    pcmCtx.moveTo(0, j * ch);
    pcmCtx.lineTo(256, j * ch);
    pcmCtx.stroke();
    pcmBumpCtx.beginPath();
    pcmBumpCtx.moveTo(0, j * ch);
    pcmBumpCtx.lineTo(256, j * ch);
    pcmBumpCtx.stroke();
  }

  const pcmQuiltMap = configureTexture(new THREE.CanvasTexture(pcmCanvas), {
    srgb: true,
    clamp: true,
    anisotropy: aniso,
  });
  const pcmQuiltBump = configureTexture(new THREE.CanvasTexture(pcmBumpCanvas), {
    clamp: true,
    anisotropy: aniso,
  });

  // 6. Soft Studio Contact Shadow Map (grounded floor occlusion)
  const { canvas: shadowCanvas, ctx: shadowCtx } = makeCanvas(256, 256);
  shadowCtx.clearRect(0, 0, 256, 256);
  const sGrad = shadowCtx.createRadialGradient(128, 128, 22, 128, 128, 124);
  sGrad.addColorStop(0, 'rgba(15, 23, 42, 0.44)');
  sGrad.addColorStop(0.48, 'rgba(15, 23, 42, 0.22)');
  sGrad.addColorStop(0.8, 'rgba(15, 23, 42, 0.05)');
  sGrad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  shadowCtx.fillStyle = sGrad;
  shadowCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = configureTexture(new THREE.CanvasTexture(shadowCanvas), {
    clamp: true,
  });

  const allTextures = [
    celluloseBump,
    celluloseRoughness,
    polymerGrainBump,
    corrugatedBump,
    sensorMap,
    sensorBump,
    pcmQuiltMap,
    pcmQuiltBump,
    contactShadowMap,
  ];

  return {
    celluloseBump,
    celluloseRoughness,
    polymerGrainBump,
    corrugatedBump,
    sensorMap,
    sensorBump,
    pcmQuiltMap,
    pcmQuiltBump,
    contactShadowMap,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
