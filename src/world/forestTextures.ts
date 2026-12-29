import * as THREE from 'three';

export type TextureQuality = 'lite' | 'standard' | 'high' | 'ultra64x';

function createSeededNoise(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash2(ix: number, iy: number, periodX: number, periodY: number): number {
  const x = ((ix % periodX) + periodX) % periodX;
  const y = ((iy % periodY) + periodY) % periodY;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(u: number, v: number, freqX: number, freqY: number): number {
  const fx = u * freqX;
  const fy = v * freqY;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);

  const n00 = hash2(x0, y0, freqX, freqY);
  const n10 = hash2(x0 + 1, y0, freqX, freqY);
  const n01 = hash2(x0, y0 + 1, freqX, freqY);
  const n11 = hash2(x0 + 1, y0 + 1, freqX, freqY);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u: number, v: number, baseX: number, baseY: number): number {
  let sum = 0;
  let amp = 0.52;
  let fx = baseX;
  let fy = baseY;
  for (let o = 0; o < 4; o++) {
    sum += tileNoise(u, v, fx, fy) * amp;
    fx *= 2;
    fy *= 2;
    amp *= 0.5;
  }
  return sum;
}

function heightToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  aniso: number,
  repX: number,
  repY: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextureSet {
  quality: TextureQuality;
  resolutionPx: number;
  groundMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  barkDarkMap: THREE.DataTexture;
  barkNormal: THREE.DataTexture;
  barkRoughness: THREE.DataTexture;
  barkBirchMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  woodMap: THREE.DataTexture;
  woodNormal: THREE.DataTexture;
  woodRoughness: THREE.DataTexture;
  crateMap: THREE.CanvasTexture;
  tentMap: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  waterMap: THREE.CanvasTexture;
  signMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  moteMap: THREE.CanvasTexture;
  heartMap: THREE.CanvasTexture;
  rippleRingMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createForestTextures(
  maxAnisotropy: number,
  quality: TextureQuality = 'standard',
): ProceduralTextureSet {
  const rng = createSeededNoise(90210);
  const isLite = quality === 'lite';
  const aniso = isLite
    ? 1
    : quality === 'ultra64x'
      ? Math.max(1, maxAnisotropy)
      : Math.min(8, Math.max(1, maxAnisotropy));

  const size = isLite ? 128 : quality === 'ultra64x' ? 2048 : quality === 'high' ? 1024 : 256;
  const s = size / 256;
  const detailMul = isLite ? 0.16 : quality === 'ultra64x' ? 4.5 : quality === 'high' ? 2.4 : 1.0;

  // 1. Ground micro-texture + bump
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = size;
  groundCanvas.height = size;
  const gCtx = groundCanvas.getContext('2d')!;
  gCtx.fillStyle = '#e5e5df';
  gCtx.fillRect(0, 0, size, size);

  const groundBumpCanvas = document.createElement('canvas');
  groundBumpCanvas.width = size;
  groundBumpCanvas.height = size;
  const gbCtx = groundBumpCanvas.getContext('2d')!;
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, size, size);

  const groundSpeckles = Math.floor(2200 * detailMul);
  for (let i = 0; i < groundSpeckles; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = (0.9 + rng() * 2.9) * s;
    const lum = 200 + Math.floor(rng() * 50);
    gCtx.fillStyle = `rgba(${lum}, ${lum - 2}, ${lum - 8}, 0.34)`;
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();

    const bumpVal = 85 + Math.floor(rng() * 120);
    gbCtx.fillStyle = `rgba(${bumpVal}, ${bumpVal}, ${bumpVal}, 0.45)`;
    gbCtx.beginPath();
    gbCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    gbCtx.fill();
  }

  for (let i = 0; i < Math.floor(620 * detailMul); i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = (2.8 + rng() * 5.2) * s;
    const angle = rng() * Math.PI;
    gCtx.strokeStyle = rng() > 0.5 ? 'rgba(255,255,250,0.22)' : 'rgba(165,160,150,0.24)';
    gCtx.lineWidth = Math.max(1, 1.1 * s);
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    gCtx.stroke();
  }

  const groundMap = new THREE.CanvasTexture(groundCanvas);
  groundMap.colorSpace = THREE.SRGBColorSpace;
  groundMap.wrapS = groundMap.wrapT = THREE.RepeatWrapping;
  groundMap.repeat.set(58, 58);
  groundMap.anisotropy = aniso;

  const groundBump = new THREE.CanvasTexture(groundBumpCanvas);
  groundBump.wrapS = groundBump.wrapT = THREE.RepeatWrapping;
  groundBump.repeat.set(58, 58);
  groundBump.anisotropy = aniso;

  // 2. Organic Tree Bark (fast striped 64px on 'lite', domain-warped fBm + Normal + Roughness otherwise)
  const pbrTexSize = isLite ? 64 : quality === 'ultra64x' ? 768 : quality === 'high' ? 512 : 256;
  const barkPixels = new Uint8Array(pbrTexSize * pbrTexSize * 4);
  const barkRoughPixels = new Uint8Array(isLite ? 4 : pbrTexSize * pbrTexSize * 4);
  const barkHeight = new Float32Array(isLite ? 1 : pbrTexSize * pbrTexSize);

  if (isLite) {
    for (let py = 0; py < pbrTexSize; py++) {
      for (let px = 0; px < pbrTexSize; px++) {
        const stripe = 0.5 + 0.5 * Math.sin((px / pbrTexSize) * Math.PI * 16 + py * 0.18);
        const grain = hash2(px, py, pbrTexSize, pbrTexSize) * 0.25;
        const h = stripe * 0.72 + grain;
        const pIdx = (py * pbrTexSize + px) * 4;
        barkPixels[pIdx] = Math.round(42 + h * 92);
        barkPixels[pIdx + 1] = Math.round(28 + h * 68);
        barkPixels[pIdx + 2] = Math.round(18 + h * 46);
        barkPixels[pIdx + 3] = 255;
      }
    }
    barkRoughPixels[0] = barkRoughPixels[1] = barkRoughPixels[2] = 225;
    barkRoughPixels[3] = 255;
  } else {
    for (let py = 0; py < pbrTexSize; py++) {
      const v = py / pbrTexSize;
      for (let px = 0; px < pbrTexSize; px++) {
        const u = px / pbrTexSize;
        const warp = tileFbm(u, v, 6, 3);
        const ridgeWave = Math.sin((u * 14 + warp * 2.9) * Math.PI * 2);
        const ridgeCrevice = Math.pow(0.5 + 0.5 * ridgeWave, 1.55);
        const microFiber = tileFbm(u, v, 24, 10);
        const lichen = tileFbm(u + 0.37, v + 0.19, 8, 8);
        const crack = tileNoise(u, v, 42, 16);

        // Combine deep fissures, gnarled plates, and fine bark grain
        const h = ridgeCrevice * 0.62 + microFiber * 0.28 + crack * 0.1;
        const idx = py * pbrTexSize + px;
        barkHeight[idx] = h;

        // Deep furrow (#251911) -> cedar brown (#674a34) -> weathered ridge (#8b6b4d)
        let r = 38 + h * 102 + (microFiber - 0.5) * 18;
        let g = 26 + h * 74 + (microFiber - 0.5) * 14;
        let b = 18 + h * 50 + (microFiber - 0.5) * 10;

        // Natural forest moss/lichen highlights in sheltered bark crevices
        if (lichen > 0.66 && ridgeCrevice > 0.35) {
          const mMix = Math.min(0.42, (lichen - 0.66) * 1.4);
          r = r * (1 - mMix) + 74 * mMix;
          g = g * (1 - mMix) + 96 * mMix;
          b = b * (1 - mMix) + 52 * mMix;
        }

        const pIdx = idx * 4;
        barkPixels[pIdx] = Math.max(0, Math.min(255, Math.round(r)));
        barkPixels[pIdx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        barkPixels[pIdx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        barkPixels[pIdx + 3] = 255;

        const rough = Math.round((0.95 - h * 0.22) * 255);
        barkRoughPixels[pIdx] = rough;
        barkRoughPixels[pIdx + 1] = rough;
        barkRoughPixels[pIdx + 2] = rough;
        barkRoughPixels[pIdx + 3] = 255;
      }
    }
  }

  const barkDarkMap = new THREE.DataTexture(barkPixels, pbrTexSize, pbrTexSize, THREE.RGBAFormat);
  barkDarkMap.colorSpace = THREE.SRGBColorSpace;
  barkDarkMap.wrapS = barkDarkMap.wrapT = THREE.RepeatWrapping;
  barkDarkMap.repeat.set(2, 3);
  barkDarkMap.anisotropy = aniso;
  barkDarkMap.needsUpdate = true;

  const barkNormal = isLite
    ? new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat)
    : heightToNormalTexture(barkHeight, pbrTexSize, 4.4, aniso, 2, 3);
  if (isLite) barkNormal.needsUpdate = true;
  const barkRoughness = new THREE.DataTexture(
    barkRoughPixels,
    isLite ? 1 : pbrTexSize,
    isLite ? 1 : pbrTexSize,
    THREE.RGBAFormat,
  );
  barkRoughness.wrapS = barkRoughness.wrapT = THREE.RepeatWrapping;
  barkRoughness.repeat.set(2, 3);
  barkRoughness.anisotropy = aniso;
  barkRoughness.needsUpdate = true;

  // Legacy barkBump canvas for birch bark
  const barkSize = isLite ? 128 : quality === 'ultra64x' ? 1024 : quality === 'high' ? 512 : 256;
  const bs = barkSize / 256;
  const barkBumpCanvas = document.createElement('canvas');
  barkBumpCanvas.width = barkSize;
  barkBumpCanvas.height = barkSize;
  const bbCtx = barkBumpCanvas.getContext('2d')!;
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, barkSize, barkSize);
  for (let i = 0; i < 160; i++) {
    const x = rng() * barkSize;
    const y = rng() * barkSize;
    bbCtx.fillStyle = rng() > 0.5 ? 'rgba(35,35,35,0.45)' : 'rgba(210,210,210,0.4)';
    bbCtx.fillRect(x, y, (8 + rng() * 24) * bs, (1.5 + rng() * 3) * bs);
  }
  const barkBump = new THREE.CanvasTexture(barkBumpCanvas);
  barkBump.wrapS = barkBump.wrapT = THREE.RepeatWrapping;
  barkBump.repeat.set(1, 3);
  barkBump.anisotropy = aniso;

  // 3. Birch Bark
  const birchCanvas = document.createElement('canvas');
  birchCanvas.width = barkSize;
  birchCanvas.height = barkSize;
  const biCtx = birchCanvas.getContext('2d')!;
  biCtx.fillStyle = '#dfd9ce';
  biCtx.fillRect(0, 0, barkSize, barkSize);
  for (let i = 0; i < Math.floor(150 * bs); i++) {
    const x = rng() * barkSize;
    const y = rng() * barkSize;
    const w = (10 + rng() * 36) * bs;
    const h = (1.5 + rng() * 3.8) * bs;
    biCtx.fillStyle = rng() > 0.25 ? 'rgba(50, 48, 42, 0.72)' : 'rgba(140, 134, 122, 0.45)';
    biCtx.fillRect(x, y, w, h);
  }
  const barkBirchMap = new THREE.CanvasTexture(birchCanvas);
  barkBirchMap.colorSpace = THREE.SRGBColorSpace;
  barkBirchMap.wrapS = barkBirchMap.wrapT = THREE.RepeatWrapping;
  barkBirchMap.repeat.set(1, 3);
  barkBirchMap.anisotropy = aniso;

  // 4. Timber Plank Woodgrain (fast 64px plank stripes on 'lite', full PBR otherwise)
  const woodPixels = new Uint8Array(pbrTexSize * pbrTexSize * 4);
  const woodRoughPixels = new Uint8Array(isLite ? 4 : pbrTexSize * pbrTexSize * 4);
  const woodHeight = new Float32Array(isLite ? 1 : pbrTexSize * pbrTexSize);

  const plankCount = 4;
  if (isLite) {
    for (let py = 0; py < pbrTexSize; py++) {
      const plankLocalV = ((py / pbrTexSize) * plankCount) % 1;
      const plankIdx = Math.floor((py / pbrTexSize) * plankCount);
      const isSeam = Math.min(plankLocalV, 1 - plankLocalV) < 0.04;
      const plankShade = 0.92 + ((plankIdx * 19) % 7) * 0.025;
      for (let px = 0; px < pbrTexSize; px++) {
        const ring = 0.5 + 0.5 * Math.sin((px / pbrTexSize) * Math.PI * 6 + plankIdx * 1.3);
        const seamFade = isSeam ? 0.5 : 1.0;
        const pIdx = (py * pbrTexSize + px) * 4;
        woodPixels[pIdx] = Math.round((122 + ring * 54) * plankShade * seamFade);
        woodPixels[pIdx + 1] = Math.round((86 + ring * 38) * plankShade * seamFade);
        woodPixels[pIdx + 2] = Math.round((56 + ring * 26) * plankShade * seamFade);
        woodPixels[pIdx + 3] = 255;
      }
    }
    woodRoughPixels[0] = woodRoughPixels[1] = woodRoughPixels[2] = 212;
    woodRoughPixels[3] = 255;
  } else {
    for (let py = 0; py < pbrTexSize; py++) {
      const v = py / pbrTexSize;
      const plankLocalV = (v * plankCount) % 1;
      const plankIdx = Math.floor(v * plankCount);
      const seamDist = Math.min(plankLocalV, 1 - plankLocalV);
      const isSeam = seamDist < 0.028;

      for (let px = 0; px < pbrTexSize; px++) {
        const u = px / pbrTexSize;
        const uOffset = (u + plankIdx * 0.37) % 1;
        const grainWarp = tileFbm(uOffset, v, 4, 12);
        // Cathedral ring pattern along plank length
        const ringCoord = Math.hypot((uOffset - 0.5) * 0.55, (plankLocalV - 0.5) * 2.2) * 14 + grainWarp * 5.2;
        const ring = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI);
        const fineFiber = tileNoise(uOffset, v, 36, 12);
        const plankShade = 0.92 + ((plankIdx * 19) % 7) * 0.025;

        let h = ring * 0.55 + fineFiber * 0.35 + grainWarp * 0.1;
        if (isSeam) h *= 0.18;

        const idx = py * pbrTexSize + px;
        woodHeight[idx] = h;

        const baseR = (118 + h * 76) * plankShade;
        const baseG = (82 + h * 54) * plankShade;
        const baseB = (52 + h * 36) * plankShade;
        const seamFade = isSeam ? 0.5 : 1.0;

        const pIdx = idx * 4;
        woodPixels[pIdx] = Math.max(0, Math.min(255, Math.round(baseR * seamFade)));
        woodPixels[pIdx + 1] = Math.max(0, Math.min(255, Math.round(baseG * seamFade)));
        woodPixels[pIdx + 2] = Math.max(0, Math.min(255, Math.round(baseB * seamFade)));
        woodPixels[pIdx + 3] = 255;

        const rough = Math.round((isSeam ? 0.96 : 0.84 - h * 0.28) * 255);
        woodRoughPixels[pIdx] = rough;
        woodRoughPixels[pIdx + 1] = rough;
        woodRoughPixels[pIdx + 2] = rough;
        woodRoughPixels[pIdx + 3] = 255;
      }
    }
  }

  const woodMap = new THREE.DataTexture(woodPixels, pbrTexSize, pbrTexSize, THREE.RGBAFormat);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.anisotropy = aniso;
  woodMap.needsUpdate = true;

  const woodNormal = isLite
    ? new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat)
    : heightToNormalTexture(woodHeight, pbrTexSize, 3.1, aniso, 1, 1);
  if (isLite) woodNormal.needsUpdate = true;
  const woodRoughness = new THREE.DataTexture(
    woodRoughPixels,
    isLite ? 1 : pbrTexSize,
    isLite ? 1 : pbrTexSize,
    THREE.RGBAFormat,
  );
  woodRoughness.wrapS = woodRoughness.wrapT = THREE.RepeatWrapping;
  woodRoughness.anisotropy = aniso;
  woodRoughness.needsUpdate = true;

  // 5. Wooden Crate Texture (layered oak grain + diagonal brace)
  const crateSize = isLite ? 128 : quality === 'ultra64x' ? 512 : 256;
  const cs = crateSize / 128;
  const crateCanvas = document.createElement('canvas');
  crateCanvas.width = crateSize;
  crateCanvas.height = crateSize;
  const cCtx = crateCanvas.getContext('2d')!;
  cCtx.fillStyle = '#a87c4f';
  cCtx.fillRect(0, 0, crateSize, crateSize);
  for (let y = 0; y < crateSize; y += 2 * cs) {
    cCtx.fillStyle = rng() > 0.5 ? 'rgba(62, 42, 22, 0.16)' : 'rgba(218, 178, 130, 0.14)';
    cCtx.fillRect(0, y, crateSize, 1.5 * cs);
  }
  cCtx.strokeStyle = '#624224';
  cCtx.lineWidth = 10 * cs;
  cCtx.strokeRect(5 * cs, 5 * cs, 118 * cs, 118 * cs);
  cCtx.beginPath();
  cCtx.moveTo(10 * cs, 10 * cs);
  cCtx.lineTo(118 * cs, 118 * cs);
  cCtx.stroke();
  for (let y = 28 * cs; y < 110 * cs; y += 24 * cs) {
    cCtx.fillStyle = 'rgba(65, 42, 22, 0.4)';
    cCtx.fillRect(10 * cs, y, 108 * cs, 2 * cs);
  }
  const crateMap = new THREE.CanvasTexture(crateCanvas);
  crateMap.colorSpace = THREE.SRGBColorSpace;
  crateMap.anisotropy = aniso;

  // 6. Canvas Tent Fabric Texture
  const tentCanvas = document.createElement('canvas');
  tentCanvas.width = 128;
  tentCanvas.height = 128;
  const tCtx = tentCanvas.getContext('2d')!;
  tCtx.fillStyle = '#ddd0b2';
  tCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 8) {
    tCtx.fillStyle = 'rgba(176, 158, 122, 0.18)';
    tCtx.fillRect(i, 0, 2, 128);
    tCtx.fillRect(0, i, 128, 2);
  }
  const tentMap = new THREE.CanvasTexture(tentCanvas);
  tentMap.colorSpace = THREE.SRGBColorSpace;
  tentMap.wrapS = tentMap.wrapT = THREE.RepeatWrapping;
  tentMap.repeat.set(2, 2);
  tentMap.anisotropy = aniso;

  // 7. Mossy Granite Stone Texture
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = barkSize;
  stoneCanvas.height = barkSize;
  const sCtx = stoneCanvas.getContext('2d')!;
  sCtx.fillStyle = '#8d9289';
  sCtx.fillRect(0, 0, barkSize, barkSize);
  for (let i = 0; i < Math.floor(900 * bs); i++) {
    const x = rng() * barkSize;
    const y = rng() * barkSize;
    const r = (1.5 + rng() * 5) * bs;
    const roll = rng();
    sCtx.fillStyle =
      roll < 0.25
        ? 'rgba(92, 122, 74, 0.36)'
        : roll < 0.65
          ? 'rgba(112, 116, 110, 0.35)'
          : 'rgba(176, 180, 172, 0.3)';
    sCtx.beginPath();
    sCtx.arc(x, y, r, 0, Math.PI * 2);
    sCtx.fill();
  }
  const stoneMap = new THREE.CanvasTexture(stoneCanvas);
  stoneMap.colorSpace = THREE.SRGBColorSpace;
  stoneMap.wrapS = stoneMap.wrapT = THREE.RepeatWrapping;
  stoneMap.anisotropy = aniso;

  // 8. Shimmering Water Ripple & Caustics Texture
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = barkSize;
  waterCanvas.height = barkSize;
  const waCtx = waterCanvas.getContext('2d')!;
  waCtx.fillStyle = '#6daec0';
  waCtx.fillRect(0, 0, barkSize, barkSize);
  for (let i = 0; i < Math.floor(210 * bs); i++) {
    const x = rng() * barkSize;
    const y = rng() * barkSize;
    const w = (14 + rng() * 34) * bs;
    waCtx.fillStyle = rng() > 0.42 ? 'rgba(225, 248, 255, 0.26)' : 'rgba(58, 120, 140, 0.24)';
    waCtx.beginPath();
    waCtx.ellipse(x, y, w, (1.8 + rng() * 2.2) * bs, 0, 0, Math.PI * 2);
    waCtx.fill();
  }
  const waterMap = new THREE.CanvasTexture(waterCanvas);
  waterMap.colorSpace = THREE.SRGBColorSpace;
  waterMap.wrapS = waterMap.wrapT = THREE.RepeatWrapping;
  waterMap.repeat.set(18, 18);
  waterMap.anisotropy = aniso;

  // 9. Trailhead Sign Texture
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 200;
  const sgCtx = signCanvas.getContext('2d')!;
  sgCtx.fillStyle = '#825a38';
  sgCtx.fillRect(0, 0, 512, 200);
  for (let y = 0; y < 200; y += 4) {
    sgCtx.fillStyle = y % 8 === 0 ? 'rgba(58,36,18,0.16)' : 'rgba(182,138,94,0.1)';
    sgCtx.fillRect(0, y, 512, 2);
  }
  sgCtx.strokeStyle = '#50341c';
  sgCtx.lineWidth = 10;
  sgCtx.strokeRect(8, 8, 496, 184);
  sgCtx.fillStyle = '#f8f0dc';
  sgCtx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  sgCtx.textAlign = 'center';
  sgCtx.textBaseline = 'middle';
  sgCtx.fillText('Khu Du Lịch Núi Bà Đen', 256, 72);
  sgCtx.fillStyle = '#e7d5b0';
  sgCtx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  sgCtx.fillText('← Di Tích Lịch Sử · Chùa Bà · Đỉnh 986m →', 256, 130);

  const signMap = new THREE.CanvasTexture(signCanvas);
  signMap.colorSpace = THREE.SRGBColorSpace;
  signMap.anisotropy = aniso;

  // 10. Radial Contact Shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(18, 28, 18, 0.52)');
  grad.addColorStop(0.55, 'rgba(18, 28, 18, 0.2)');
  grad.addColorStop(1, 'rgba(18, 28, 18, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);

  // 11. Soft Radial Pollen/Splash Sprite
  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 32;
  moteCanvas.height = 32;
  const mCtx = moteCanvas.getContext('2d')!;
  const mGrad = mCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
  mGrad.addColorStop(0, 'rgba(255, 250, 224, 1)');
  mGrad.addColorStop(0.45, 'rgba(255, 244, 196, 0.7)');
  mGrad.addColorStop(1, 'rgba(255, 244, 196, 0)');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 32, 32);
  const moteMap = new THREE.CanvasTexture(moteCanvas);
  moteMap.colorSpace = THREE.SRGBColorSpace;

  // 12. Heart Particle Texture
  const heartCanvas = document.createElement('canvas');
  heartCanvas.width = 64;
  heartCanvas.height = 64;
  const hCtx = heartCanvas.getContext('2d')!;
  hCtx.clearRect(0, 0, 64, 64);
  hCtx.fillStyle = '#ff6f8c';
  hCtx.beginPath();
  hCtx.moveTo(32, 54);
  hCtx.bezierCurveTo(10, 40, 8, 20, 20, 14);
  hCtx.bezierCurveTo(28, 10, 32, 18, 32, 22);
  hCtx.bezierCurveTo(32, 18, 36, 10, 44, 14);
  hCtx.bezierCurveTo(56, 20, 54, 40, 32, 54);
  hCtx.fill();
  hCtx.fillStyle = 'rgba(255, 230, 238, 0.55)';
  hCtx.beginPath();
  hCtx.ellipse(22, 21, 5, 3, -0.5, 0, Math.PI * 2);
  hCtx.fill();
  const heartMap = new THREE.CanvasTexture(heartCanvas);
  heartMap.colorSpace = THREE.SRGBColorSpace;

  // 13. Concentric Ripple Ring Texture
  const ringCanvas = document.createElement('canvas');
  ringCanvas.width = 128;
  ringCanvas.height = 128;
  const rCtx = ringCanvas.getContext('2d')!;
  rCtx.clearRect(0, 0, 128, 128);
  rCtx.strokeStyle = 'rgba(242, 252, 255, 0.9)';
  rCtx.lineWidth = 6;
  rCtx.beginPath();
  rCtx.arc(64, 64, 52, 0, Math.PI * 2);
  rCtx.stroke();
  rCtx.strokeStyle = 'rgba(220, 245, 255, 0.45)';
  rCtx.lineWidth = 3;
  rCtx.beginPath();
  rCtx.arc(64, 64, 36, 0, Math.PI * 2);
  rCtx.stroke();
  const rippleRingMap = new THREE.CanvasTexture(ringCanvas);
  rippleRingMap.colorSpace = THREE.SRGBColorSpace;

  return {
    quality,
    resolutionPx: size,
    groundMap,
    groundBump,
    barkDarkMap,
    barkNormal,
    barkRoughness,
    barkBirchMap,
    barkBump,
    woodMap,
    woodNormal,
    woodRoughness,
    crateMap,
    tentMap,
    stoneMap,
    waterMap,
    signMap,
    contactShadowMap,
    moteMap,
    heartMap,
    rippleRingMap,
    dispose: () => {
      groundMap.dispose();
      groundBump.dispose();
      barkDarkMap.dispose();
      barkNormal.dispose();
      barkRoughness.dispose();
      barkBirchMap.dispose();
      barkBump.dispose();
      woodMap.dispose();
      woodNormal.dispose();
      woodRoughness.dispose();
      crateMap.dispose();
      tentMap.dispose();
      stoneMap.dispose();
      waterMap.dispose();
      signMap.dispose();
      contactShadowMap.dispose();
      moteMap.dispose();
      heartMap.dispose();
      rippleRingMap.dispose();
    },
  };
}
