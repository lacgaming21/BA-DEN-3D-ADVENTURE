import * as THREE from 'three';
import {
  BASE_STATION_X,
  BASE_STATION_Z,
  BUDDHA_X,
  BUDDHA_Z,
  CHOP_986_X,
  CHOP_986_Z,
  CHUA_BA_X,
  CHUA_BA_Z,
  GATE_X,
  GATE_Z,
  HERITAGE_GATE_X,
  HERITAGE_GATE_Z,
  KHUE_VAN_CAC_X,
  KHUE_VAN_CAC_Z,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  MAITREYA_X,
  MAITREYA_Z,
  ONE_PILLAR_X,
  ONE_PILLAR_Z,
  THIEN_QUANG_X,
  THIEN_QUANG_Z,
  TRONG_DONG_X,
  TRONG_DONG_Z,
  WATER_SURFACE_Y,
  Y_PAGODA,
  Y_SUMMIT,
  groundHeightAt,
  streamCenterZ,
} from './forestMath';

export interface MountainLandmarksHandle {
  update: (elapsedSec: number) => void;
  dispose: () => void;
}

function makePlaqueTexture(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 128);
  ctx.fillStyle = borderHex;
  ctx.font = '700 34px "Lora", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 56);
  ctx.fillStyle = '#fff5d8';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 102);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDongSonDrumTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6f5c39';
  ctx.fillRect(0, 0, 512, 512);

  const grad = ctx.createRadialGradient(256, 256, 18, 256, 256, 256);
  grad.addColorStop(0, '#c89e4b');
  grad.addColorStop(0.55, '#8c6e37');
  grad.addColorStop(1, '#4f4428');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(256, 256, 252, 0, Math.PI * 2);
  ctx.fill();

  // Concentric Đông Sơn rings
  ctx.strokeStyle = '#dfbe6f';
  for (const r of [64, 92, 128, 168, 206, 236]) {
    ctx.lineWidth = r === 128 || r === 236 ? 4 : 2;
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Central 14-ray Đông Sơn Sun Star
  ctx.fillStyle = '#f2d382';
  ctx.beginPath();
  const rays = 14;
  for (let i = 0; i < rays * 2; i++) {
    const a = (i / (rays * 2)) * Math.PI * 2;
    const rad = i % 2 === 0 ? 58 : 22;
    const px = 256 + Math.cos(a) * rad;
    const py = 256 + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Stylised Lạc birds orbiting band
  ctx.fillStyle = '#e6c572';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.translate(256 + Math.cos(a) * 148, 256 + Math.sin(a) * 148);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(14, -4);
    ctx.lineTo(4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 170;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d12026';
  ctx.fillRect(0, 0, 256, 170);

  ctx.fillStyle = '#ffdf2b';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 44 : 17.5;
    const px = 128 + Math.cos(a) * r;
    const py = 85 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMountainAndHeritageLandmarks(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  shared: {
    woodMat: THREE.MeshStandardMaterial;
    darkWoodMat: THREE.MeshStandardMaterial;
    stoneMat: THREE.MeshStandardMaterial;
    brassMat: THREE.MeshStandardMaterial;
    lanternGlowMat: THREE.MeshStandardMaterial;
    emberMat: THREE.MeshStandardMaterial;
    waterMat: THREE.MeshStandardMaterial;
    contactShadowMat: THREE.MeshBasicMaterial;
  },
): MountainLandmarksHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const cast = !isSoftwareGl;

  // Calibrated PBR Architectural Materials (keeping >= 0.25 roughness contrast & reusing shared wood/stone)
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0xb8472e,
    roughness: 0.72,
    metalness: 0.04,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0x8f221d,
    roughness: 0.38,
    metalness: 0.06,
  });
  const creamPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xeadfc6,
    roughness: 0.84,
    metalness: 0.02,
  });
  const pagodaGoldMat = new THREE.MeshStandardMaterial({
    color: 0xe3b84c,
    roughness: 0.24,
    metalness: 0.24,
  });
  const bronzePatinaMat = new THREE.MeshStandardMaterial({
    color: 0x455852,
    roughness: 0.34,
    metalness: 0.24,
  });
  const ivoryStoneMat = new THREE.MeshStandardMaterial({
    color: 0xe9e2d2,
    roughness: 0.68,
    metalness: 0.03,
  });
  const blackGraniteMat = new THREE.MeshStandardMaterial({
    color: 0x20252b,
    roughness: 0.26,
    metalness: 0.16,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xbec7ce,
    roughness: 0.22,
    metalness: 0.25,
  });
  const glassTintMat = new THREE.MeshStandardMaterial({
    color: 0x4f7d8b,
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.72,
  });
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf7fbff,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const drumTex = makeDongSonDrumTexture();
  const drumTopMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: drumTex,
    roughness: 0.38,
    metalness: 0.22,
  });
  const flagTex = makeFlagTexture();
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: flagTex,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });

  const monumentalBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x2e231f,
    roughness: 0.38,
    metalness: 0.65,
  });
  const ornateGoldBronzeMat = new THREE.MeshStandardMaterial({
    color: 0xdca846,
    roughness: 0.28,
    metalness: 0.55,
  });
  const exhibitionWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee5,
    roughness: 0.75,
    metalness: 0.04,
  });
  const darkGlassRibbonMat = new THREE.MeshStandardMaterial({
    color: 0x1d282e,
    roughness: 0.14,
    metalness: 0.4,
    transparent: true,
    opacity: 0.88,
  });

  disposables.push(
    terracottaMat,
    crimsonMat,
    creamPlasterMat,
    pagodaGoldMat,
    bronzePatinaMat,
    monumentalBronzeMat,
    ornateGoldBronzeMat,
    exhibitionWhiteMat,
    darkGlassRibbonMat,
    ivoryStoneMat,
    blackGraniteMat,
    steelMat,
    glassTintMat,
    cloudMat,
    drumTex,
    drumTopMat,
    flagTex,
    flagMat,
  );

  // Reusable small geometries
  const lanternBulbGeo = new THREE.SphereGeometry(0.18, 8, 8);
  const lanternCapGeo = new THREE.ConeGeometry(0.24, 0.15, 6);
  disposables.push(lanternBulbGeo, lanternCapGeo);

  const addRoofTier = (
    parent: THREE.Group,
    width: number,
    depth: number,
    y: number,
    height: number,
    mat: THREE.Material,
  ) => {
    const roofGeo = new THREE.ConeGeometry(Math.hypot(width, depth) * 0.56, height, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(width / Math.max(width, depth), 1, depth / Math.max(width, depth));
    disposables.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, mat);
    roof.position.y = y + height * 0.5;
    roof.castShadow = cast;
    roof.receiveShadow = true;
    parent.add(roof);

    // Golden ridge beam & upturned corner finials
    const ridgeGeo = new THREE.BoxGeometry(width * 0.42, 0.12, 0.14);
    disposables.push(ridgeGeo);
    const ridge = new THREE.Mesh(ridgeGeo, pagodaGoldMat);
    ridge.position.y = y + height + 0.04;
    parent.add(ridge);
  };

  // =====================================================================
  // 1. CỔNG KHU DU LỊCH NÚI BÀ ĐEN (Gate at GATE_X=0, GATE_Z=66)
  // =====================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(GATE_X, groundHeightAt(GATE_X, GATE_Z), GATE_Z);

  const gatePlinthGeo = new THREE.BoxGeometry(1.75, 0.75, 1.55);
  const gateColGeo = new THREE.CylinderGeometry(0.28, 0.34, 4.3, 12);
  const gateWallGeo = new THREE.BoxGeometry(1.45, 4.1, 1.25);
  const gateArchBeamGeo = new THREE.BoxGeometry(11.2, 0.52, 1.45);
  const gateSignGeo = new THREE.BoxGeometry(6.6, 1.15, 0.16);
  const gateSignTex = makePlaqueTexture('KHU DU LỊCH NÚI BÀ ĐEN', 'TÂY NINH · NÓC NHÀ NAM BỘ 986M', '#7b1d1a', '#f0ca63');
  const gateSignMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: gateSignTex, roughness: 0.42 });
  disposables.push(gatePlinthGeo, gateColGeo, gateWallGeo, gateArchBeamGeo, gateSignGeo, gateSignTex, gateSignMat);

  for (const sx of [-4.4, 4.4]) {
    const plinth = new THREE.Mesh(gatePlinthGeo, shared.stoneMat);
    plinth.position.set(sx, 0.37, 0);
    const wall = new THREE.Mesh(gateWallGeo, creamPlasterMat);
    wall.position.set(sx, 2.55, 0);
    const colF = new THREE.Mesh(gateColGeo, crimsonMat);
    colF.position.set(sx, 2.55, 0.56);
    const colB = new THREE.Mesh(gateColGeo, crimsonMat);
    colB.position.set(sx, 2.55, -0.56);
    for (const m of [plinth, wall, colF, colB]) {
      m.castShadow = cast;
      m.receiveShadow = true;
      gateGroup.add(m);
    }
    // Gate lantern on inner face
    const bulb = new THREE.Mesh(lanternBulbGeo, shared.lanternGlowMat);
    bulb.position.set(sx * 0.78, 3.6, 0.65);
    const cap = new THREE.Mesh(lanternCapGeo, terracottaMat);
    cap.position.set(sx * 0.78, 3.82, 0.65);
    gateGroup.add(bulb, cap);
  }
  const archBeam = new THREE.Mesh(gateArchBeamGeo, crimsonMat);
  archBeam.position.set(0, 4.65, 0);
  archBeam.castShadow = cast;
  const gSign = new THREE.Mesh(gateSignGeo, [crimsonMat, crimsonMat, crimsonMat, crimsonMat, gateSignMat, gateSignMat]);
  gSign.position.set(0, 4.68, 0.76);
  gateGroup.add(archBeam, gSign);
  addRoofTier(gateGroup, 11.8, 3.2, 4.92, 1.55, terracottaMat);
  addRoofTier(gateGroup, 7.2, 2.2, 5.95, 1.15, terracottaMat);
  scene.add(gateGroup);

  // =====================================================================
  // 2. NHÀ GA BÀ ĐEN (Base Cable Station at 0, 44) & TỊNH XÁ NGỌC TUYỀN
  // =====================================================================
  const baseStation = new THREE.Group();
  baseStation.position.set(BASE_STATION_X, groundHeightAt(BASE_STATION_X, BASE_STATION_Z), BASE_STATION_Z);
  const stStepsGeo = new THREE.BoxGeometry(15.2, 0.42, 9.6);
  const stHallGeo = new THREE.BoxGeometry(13.2, 4.4, 7.6);
  const stGlassGeo = new THREE.BoxGeometry(9.6, 2.8, 7.72);
  const stColGeo = new THREE.CylinderGeometry(0.24, 0.28, 4.5, 10);
  const stPlaqueGeo = new THREE.BoxGeometry(5.8, 0.95, 0.14);
  const stSignTex = makePlaqueTexture('NHÀ GA BÀ ĐEN', 'TUYẾN CÁP TREO CHÙA HANG · VÂN SƠN', '#1f3629', '#efd174');
  const stSignMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: stSignTex, roughness: 0.4 });
  disposables.push(stStepsGeo, stHallGeo, stGlassGeo, stColGeo, stPlaqueGeo, stSignTex, stSignMat);

  const stSteps = new THREE.Mesh(stStepsGeo, shared.stoneMat);
  stSteps.position.y = 0.21;
  const stHall = new THREE.Mesh(stHallGeo, creamPlasterMat);
  stHall.position.y = 2.6;
  const stGlass = new THREE.Mesh(stGlassGeo, glassTintMat);
  stGlass.position.y = 2.4;
  for (const m of [stSteps, stHall, stGlass]) {
    m.castShadow = cast;
    m.receiveShadow = true;
    baseStation.add(m);
  }
  for (const cx of [-5.8, -2.9, 2.9, 5.8]) {
    const col = new THREE.Mesh(stColGeo, crimsonMat);
    col.position.set(cx, 2.65, 3.92);
    col.castShadow = cast;
    baseStation.add(col);
  }
  const stPlaque = new THREE.Mesh(stPlaqueGeo, [crimsonMat, crimsonMat, crimsonMat, crimsonMat, stSignMat, stSignMat]);
  stPlaque.position.set(0, 4.4, 3.98);
  baseStation.add(stPlaque);
  addRoofTier(baseStation, 15.0, 9.8, 4.82, 2.1, terracottaMat);
  scene.add(baseStation);

  // Tịnh Xá Ngọc Tuyền (-12, 56)
  const tinhXa = new THREE.Group();
  tinhXa.position.set(-12, groundHeightAt(-12, 56), 56);
  const txBaseGeo = new THREE.CylinderGeometry(1.9, 2.1, 0.35, 8);
  const txBodyGeo = new THREE.CylinderGeometry(1.35, 1.4, 2.2, 8);
  const txRoofGeo = new THREE.ConeGeometry(2.35, 1.35, 8);
  const txSpireGeo = new THREE.CylinderGeometry(0.05, 0.14, 0.75, 8);
  disposables.push(txBaseGeo, txBodyGeo, txRoofGeo, txSpireGeo);
  const txBase = new THREE.Mesh(txBaseGeo, shared.stoneMat);
  txBase.position.y = 0.18;
  const txBody = new THREE.Mesh(txBodyGeo, ivoryStoneMat);
  txBody.position.y = 1.4;
  const txRoof = new THREE.Mesh(txRoofGeo, terracottaMat);
  txRoof.position.y = 3.1;
  const txSpire = new THREE.Mesh(txSpireGeo, pagodaGoldMat);
  txSpire.position.y = 4.05;
  for (const m of [txBase, txBody, txRoof, txSpire]) {
    m.castShadow = cast;
    m.receiveShadow = true;
    tinhXa.add(m);
  }
  scene.add(tinhXa);

  // Động Kim Quang Rocky Grotto (10.5, 12.2)
  const kimQuang = new THREE.Group();
  kimQuang.position.set(10.5, groundHeightAt(10.5, 12.2), 12.2);
  const kqRockGeo = new THREE.DodecahedronGeometry(1.65, 1);
  const kqSteleGeo = new THREE.BoxGeometry(0.85, 1.45, 0.24);
  disposables.push(kqRockGeo, kqSteleGeo);
  for (let i = 0; i < 4; i++) {
    const rk = new THREE.Mesh(kqRockGeo, shared.stoneMat);
    rk.position.set((i - 1.5) * 0.75, 0.9 + (i % 2) * 0.85, (i % 2) * -0.45);
    rk.scale.set(1.1, 1.25 - (i % 2) * 0.25, 0.95);
    rk.castShadow = cast;
    rk.receiveShadow = true;
    kimQuang.add(rk);
  }
  const kqStele = new THREE.Mesh(kqSteleGeo, blackGraniteMat);
  kqStele.position.set(-0.3, 0.75, 1.25);
  const kqLamp = new THREE.Mesh(lanternBulbGeo, shared.lanternGlowMat);
  kqLamp.position.set(0.85, 1.45, 1.2);
  kimQuang.add(kqStele, kqLamp);
  scene.add(kimQuang);

  // =====================================================================
  // 3. KHU VỰC CHÙA BÀ (Y_PAGODA = 6.8m)
  // =====================================================================
  // A) Chùa Bà — Linh Sơn Tiên Thạch Tự (30, -14.5)
  const chuaBa = new THREE.Group();
  chuaBa.position.set(CHUA_BA_X, Y_PAGODA, CHUA_BA_Z - 4.5);
  const cbPlinthGeo = new THREE.BoxGeometry(10.6, 0.55, 7.6);
  const cbHallGeo = new THREE.BoxGeometry(8.8, 3.6, 5.4);
  const cbColGeo = new THREE.CylinderGeometry(0.18, 0.21, 3.6, 10);
  const cbCauldronGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.42, 0.08),
      new THREE.Vector2(0.28, 0.35),
      new THREE.Vector2(0.56, 0.72),
      new THREE.Vector2(0.6, 0.95),
      new THREE.Vector2(0.48, 0.98),
    ],
    14,
  );
  disposables.push(cbPlinthGeo, cbHallGeo, cbColGeo, cbCauldronGeo);

  const cbPlinth = new THREE.Mesh(cbPlinthGeo, shared.stoneMat);
  cbPlinth.position.y = 0.27;
  const cbHall = new THREE.Mesh(cbHallGeo, creamPlasterMat);
  cbHall.position.y = 2.3;
  cbPlinth.receiveShadow = true;
  cbHall.castShadow = cast;
  cbHall.receiveShadow = true;
  chuaBa.add(cbPlinth, cbHall);

  for (const cx of [-3.8, -1.6, 1.6, 3.8]) {
    const c = new THREE.Mesh(cbColGeo, crimsonMat);
    c.position.set(cx, 2.3, 2.95);
    c.castShadow = cast;
    chuaBa.add(c);
  }
  addRoofTier(chuaBa, 11.2, 8.0, 4.05, 1.85, terracottaMat);
  addRoofTier(chuaBa, 7.4, 5.2, 5.3, 1.35, terracottaMat);

  // Bronze Incense Cauldron on courtyard
  const cauldron = new THREE.Mesh(cbCauldronGeo, bronzePatinaMat);
  cauldron.position.set(0, 0.05, 5.6);
  cauldron.castShadow = cast;
  const ember = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), shared.emberMat);
  ember.position.set(0, 0.95, 5.6);
  disposables.push(ember.geometry);
  chuaBa.add(cauldron, ember);
  scene.add(chuaBa);

  // B) Đại Hồng Chung Pavilion (20, -6)
  const bellPavilion = new THREE.Group();
  bellPavilion.position.set(20, Y_PAGODA, -6);
  const bpBaseGeo = new THREE.CylinderGeometry(2.2, 2.45, 0.42, 8);
  const bpPostGeo = new THREE.CylinderGeometry(0.13, 0.15, 3.1, 8);
  const bellGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.52, 0),
      new THREE.Vector2(0.46, 0.16),
      new THREE.Vector2(0.38, 0.72),
      new THREE.Vector2(0.32, 1.08),
      new THREE.Vector2(0.12, 1.24),
      new THREE.Vector2(0, 1.28),
    ],
    14,
  );
  const bpRoofGeo = new THREE.ConeGeometry(2.85, 1.65, 8);
  disposables.push(bpBaseGeo, bpPostGeo, bellGeo, bpRoofGeo);

  const bpBase = new THREE.Mesh(bpBaseGeo, shared.stoneMat);
  bpBase.position.y = 0.21;
  bpBase.receiveShadow = true;
  bellPavilion.add(bpBase);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(bpPostGeo, crimsonMat);
    p.position.set(Math.cos(a) * 1.75, 1.85, Math.sin(a) * 1.75);
    p.castShadow = cast;
    bellPavilion.add(p);
  }
  const greatBell = new THREE.Mesh(bellGeo, bronzePatinaMat);
  greatBell.position.y = 1.45;
  greatBell.castShadow = cast;
  const bpRoof = new THREE.Mesh(bpRoofGeo, terracottaMat);
  bpRoof.position.y = 4.05;
  bpRoof.castShadow = cast;
  bellPavilion.add(greatBell, bpRoof);
  scene.add(bellPavilion);

  // C) Tháp Tổ Stupa (40, -6)
  const stupa = new THREE.Group();
  stupa.position.set(40, Y_PAGODA, -6);
  for (let tier = 0; tier < 5; tier++) {
    const w = 2.6 - tier * 0.38;
    const h = 1.05 - tier * 0.1;
    const ty = tier * 1.08;
    const bodyGeo = new THREE.CylinderGeometry(w * 0.45, w * 0.5, h, 8);
    const eaveGeo = new THREE.ConeGeometry(w * 0.78, 0.42, 8);
    disposables.push(bodyGeo, eaveGeo);
    const tb = new THREE.Mesh(bodyGeo, ivoryStoneMat);
    tb.position.y = ty + h * 0.5;
    tb.castShadow = cast;
    const te = new THREE.Mesh(eaveGeo, terracottaMat);
    te.position.y = ty + h + 0.12;
    te.castShadow = cast;
    stupa.add(tb, te);
  }
  const stupaFinial = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.95, 8), pagodaGoldMat);
  stupaFinial.position.y = 5.95;
  disposables.push(stupaFinial.geometry);
  stupa.add(stupaFinial);
  scene.add(stupa);

  // D) Phật Thích Ca Niết Bàn (38, -15.5)
  const nirvana = new THREE.Group();
  nirvana.position.set(38, Y_PAGODA, -15.5);
  const nvDaisGeo = new THREE.BoxGeometry(4.2, 0.75, 1.8);
  const nvBodyGeo = new THREE.CapsuleGeometry(0.42, 2.1, 6, 12);
  nvBodyGeo.rotateZ(Math.PI / 2);
  const nvHeadGeo = new THREE.SphereGeometry(0.36, 12, 12);
  disposables.push(nvDaisGeo, nvBodyGeo, nvHeadGeo);
  const nvDais = new THREE.Mesh(nvDaisGeo, ivoryStoneMat);
  nvDais.position.y = 0.37;
  const nvBody = new THREE.Mesh(nvBodyGeo, pagodaGoldMat);
  nvBody.position.set(0.1, 1.15, 0);
  const nvHead = new THREE.Mesh(nvHeadGeo, pagodaGoldMat);
  nvHead.position.set(-1.35, 1.32, 0);
  for (const m of [nvDais, nvBody, nvHead]) {
    m.castShadow = cast;
    m.receiveShadow = true;
    nirvana.add(m);
  }
  scene.add(nirvana);

  // E) Ga Chùa Hang (20, -18.5)
  const midStation = new THREE.Group();
  midStation.position.set(20, Y_PAGODA, -19.2);
  const msBodyGeo = new THREE.BoxGeometry(6.8, 3.8, 4.2);
  disposables.push(msBodyGeo);
  const msBody = new THREE.Mesh(msBodyGeo, creamPlasterMat);
  msBody.position.y = 1.9;
  msBody.castShadow = cast;
  msBody.receiveShadow = true;
  midStation.add(msBody);
  addRoofTier(midStation, 8.2, 5.6, 3.8, 1.65, terracottaMat);
  scene.add(midStation);

  // =====================================================================
  // 4. ĐỈNH NÚI BÀ ĐEN 986m (Y_SUMMIT = 15.2m)
  // =====================================================================
  // A) TƯỢNG PHẬT BÀ TÂY BỔ ĐÀ SƠN (-4, -67) & TRUNG TÂM TRIỂN LÃM PHẬT GIÁO
  // Reconstructed faithfully from uploaded real photo image_d1281dd0.png!
  const ladyBuddha = new THREE.Group();
  ladyBuddha.position.set(BUDDHA_X, Y_SUMMIT, BUDDHA_Z);

  // 1. Lower stepped exhibition plaza terrace & balustrade
  const hallPlazaGeo = new THREE.CylinderGeometry(8.8, 9.4, 0.45, 32);
  const hallBalustradeGeo = new THREE.TorusGeometry(8.9, 0.08, 8, 36);
  hallBalustradeGeo.rotateX(Math.PI / 2);
  const hallStepGeo = new THREE.BoxGeometry(4.2, 0.16, 0.6);
  disposables.push(hallPlazaGeo, hallBalustradeGeo, hallStepGeo);

  const htPlaza = new THREE.Mesh(hallPlazaGeo, shared.stoneMat);
  htPlaza.position.y = 0.225;
  const htBalustrade = new THREE.Mesh(hallBalustradeGeo, ivoryStoneMat);
  htBalustrade.position.y = 0.72;
  ladyBuddha.add(htPlaza, htBalustrade);

  // Front entrance stair steps descending to plaza
  for (let s = 0; s < 4; s++) {
    const stMesh = new THREE.Mesh(hallStepGeo, shared.stoneMat);
    stMesh.position.set(0, 0.08 + (3 - s) * 0.1, 8.8 + s * 0.55);
    stMesh.receiveShadow = true;
    stMesh.castShadow = cast;
    ladyBuddha.add(stMesh);
  }

  // 2. Circular Exhibition Pavilion Drum (Trung tâm triển lãm)
  const drumGeo = new THREE.CylinderGeometry(6.6, 7.0, 2.2, 28);
  const glassRibbonGeo = new THREE.CylinderGeometry(6.65, 6.65, 0.85, 28, 1, true);
  disposables.push(drumGeo, glassRibbonGeo);
  const drumMesh = new THREE.Mesh(drumGeo, exhibitionWhiteMat);
  drumMesh.position.y = 1.55;
  const glassRibbonMesh = new THREE.Mesh(glassRibbonGeo, darkGlassRibbonMat);
  glassRibbonMesh.position.y = 2.05;
  ladyBuddha.add(drumMesh, glassRibbonMesh);

  // 3. The 24 Radial Cantilevered White Beam Struts under overhanging roof deck (Distinctive in real photo!)
  const strutBeamGeo = new THREE.BoxGeometry(0.24, 0.44, 2.15);
  disposables.push(strutBeamGeo);
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const strut = new THREE.Mesh(strutBeamGeo, exhibitionWhiteMat);
    strut.position.set(Math.sin(ang) * 6.55, 2.5, Math.cos(ang) * 6.55);
    strut.rotation.y = ang;
    strut.castShadow = cast;
    strut.receiveShadow = true;
    ladyBuddha.add(strut);
  }

  // Overhanging Cantilevered Circular Roof Disc
  const roofDiscGeo = new THREE.CylinderGeometry(7.7, 7.7, 0.36, 32);
  const roofFasciaGeo = new THREE.CylinderGeometry(7.76, 7.76, 0.12, 32);
  disposables.push(roofDiscGeo, roofFasciaGeo);
  const roofDisc = new THREE.Mesh(roofDiscGeo, exhibitionWhiteMat);
  roofDisc.position.y = 2.85;
  const roofFascia = new THREE.Mesh(roofFasciaGeo, monumentalBronzeMat);
  roofFascia.position.y = 2.85;
  ladyBuddha.add(roofDisc, roofFascia);

  // 4. Upper Circular Observation Gallery Terrace
  const galleryDaisGeo = new THREE.CylinderGeometry(5.4, 5.7, 0.55, 24);
  const galleryRailingGeo = new THREE.TorusGeometry(5.42, 0.08, 8, 32);
  galleryRailingGeo.rotateX(Math.PI / 2);
  disposables.push(galleryDaisGeo, galleryRailingGeo);
  const galleryDais = new THREE.Mesh(galleryDaisGeo, ivoryStoneMat);
  galleryDais.position.y = 3.3;
  const galleryRailing = new THREE.Mesh(galleryRailingGeo, ornateGoldBronzeMat);
  galleryRailing.position.y = 3.82;
  ladyBuddha.add(galleryDais, galleryRailing);

  // 5. Multi-tier Bronze Lotus Pedestal (Đài Sen Đồng) with Inscribed Banner
  const lotusBaseRingGeo = new THREE.CylinderGeometry(3.6, 4.1, 0.55, 24);
  const lotusSeedCoreGeo = new THREE.CylinderGeometry(2.5, 2.5, 0.24, 24);
  disposables.push(lotusBaseRingGeo, lotusSeedCoreGeo);
  const lotusBaseRing = new THREE.Mesh(lotusBaseRingGeo, monumentalBronzeMat);
  lotusBaseRing.position.y = 3.85;
  const lotusSeedCore = new THREE.Mesh(lotusSeedCoreGeo, ornateGoldBronzeMat);
  lotusSeedCore.position.y = 5.0;
  ladyBuddha.add(lotusBaseRing, lotusSeedCore);

  // Inscribed Bronze Plaque Banner [TÂY BỔ ĐÀ SƠN]
  const plaqueBannerTex = makePlaqueTexture('TÂY BỔ ĐÀ SƠN', 'ĐỆ NHẤT THIÊN SƠN', '#251b14', '#e2b34a');
  const plaqueBannerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plaqueBannerTex,
    roughness: 0.35,
    metalness: 0.35,
  });
  const plaqueBannerGeo = new THREE.BoxGeometry(2.5, 0.52, 0.08);
  disposables.push(plaqueBannerTex, plaqueBannerMat, plaqueBannerGeo);
  const plaqueBanner = new THREE.Mesh(plaqueBannerGeo, plaqueBannerMat);
  plaqueBanner.position.set(0, 3.88, 3.9);
  plaqueBanner.castShadow = cast;
  ladyBuddha.add(plaqueBanner);

  // Sculpted Bronze Lotus Petals (2 Cascading Tiers)
  const petalGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.36, 0.35),
      new THREE.Vector2(0.48, 0.85),
      new THREE.Vector2(0.22, 1.35),
      new THREE.Vector2(0, 1.55),
    ],
    8,
  );
  disposables.push(petalGeo);
  // Lower tier: 16 petals
  for (let p = 0; p < 16; p++) {
    const ang = (p / 16) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, monumentalBronzeMat);
    petal.position.set(Math.sin(ang) * 3.45, 4.15, Math.cos(ang) * 3.45);
    petal.rotation.y = ang + Math.PI;
    petal.rotation.x = 0.38;
    petal.scale.set(1.15, 0.95, 0.9);
    petal.castShadow = cast;
    ladyBuddha.add(petal);
  }
  // Upper tier: 16 petals offset
  for (let p = 0; p < 16; p++) {
    const ang = (p / 16) * Math.PI * 2 + Math.PI / 16;
    const petal = new THREE.Mesh(petalGeo, ornateGoldBronzeMat);
    petal.position.set(Math.sin(ang) * 3.05, 4.68, Math.cos(ang) * 3.05);
    petal.rotation.y = ang + Math.PI;
    petal.rotation.x = 0.24;
    petal.scale.set(0.95, 0.85, 0.85);
    petal.castShadow = cast;
    ladyBuddha.add(petal);
  }

  // 6. Two Front Guardian Kings (Tứ Đại Thiên Vương) flanking the steps
  // Left: Trì Quốc Thiên Vương with Pipa Lute (Đàn Tỳ Bà)
  const guardianLeft = new THREE.Group();
  guardianLeft.position.set(-3.15, 3.3, 4.1);
  guardianLeft.rotation.y = 0.28;

  const gPlinthGeo = new THREE.CylinderGeometry(0.72, 0.82, 0.45, 12);
  const gCloudGeo = new THREE.DodecahedronGeometry(0.68);
  gCloudGeo.scale(1.2, 0.6, 1.1);
  const gBodyGeo = new THREE.CapsuleGeometry(0.35, 1.25, 6, 10);
  const gCrownGeo = new THREE.ConeGeometry(0.28, 0.55, 6);
  const pipaSoundboxGeo = new THREE.SphereGeometry(0.24, 10, 8);
  pipaSoundboxGeo.scale(0.85, 1.55, 0.32);
  const pipaNeckGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.75, 8);
  disposables.push(gPlinthGeo, gCloudGeo, gBodyGeo, gCrownGeo, pipaSoundboxGeo, pipaNeckGeo);

  const glPlinth = new THREE.Mesh(gPlinthGeo, ivoryStoneMat);
  glPlinth.position.y = 0.225;
  const glCloud = new THREE.Mesh(gCloudGeo, cloudMat);
  glCloud.position.y = 0.58;
  const glBody = new THREE.Mesh(gBodyGeo, monumentalBronzeMat);
  glBody.position.y = 1.35;
  const glCrown = new THREE.Mesh(gCrownGeo, ornateGoldBronzeMat);
  glCrown.position.y = 2.25;
  // Pipa lute held across chest
  const pipaBox = new THREE.Mesh(pipaSoundboxGeo, shared.darkWoodMat);
  pipaBox.position.set(0.08, 1.35, 0.36);
  pipaBox.rotation.set(-0.35, 0.22, -0.65);
  const pipaNeck = new THREE.Mesh(pipaNeckGeo, ornateGoldBronzeMat);
  pipaNeck.position.set(-0.16, 1.62, 0.36);
  pipaNeck.rotation.set(-0.35, 0.22, -0.65);

  guardianLeft.add(glPlinth, glCloud, glBody, glCrown, pipaBox, pipaNeck);
  ladyBuddha.add(guardianLeft);

  // Right: Đa Văn Thiên Vương with Bảo Tháp (Miniature Stupa)
  const guardianRight = new THREE.Group();
  guardianRight.position.set(3.15, 3.3, 4.1);
  guardianRight.rotation.y = -0.28;

  const grPlinth = new THREE.Mesh(gPlinthGeo, ivoryStoneMat);
  grPlinth.position.y = 0.225;
  const grCloud = new THREE.Mesh(gCloudGeo, cloudMat);
  grCloud.position.y = 0.58;
  const grBody = new THREE.Mesh(gBodyGeo, monumentalBronzeMat);
  grBody.position.y = 1.35;
  const grCrown = new THREE.Mesh(gCrownGeo, ornateGoldBronzeMat);
  grCrown.position.y = 2.25;

  // Stupa Pagoda held in uplifted hand
  const stupaGroup = new THREE.Group();
  stupaGroup.position.set(-0.25, 1.65, 0.32);
  const stupaTierGeo = new THREE.CylinderGeometry(0.12, 0.16, 0.12, 8);
  const stupaSpireGeo = new THREE.ConeGeometry(0.08, 0.32, 8);
  disposables.push(stupaTierGeo, stupaSpireGeo);
  for (let t = 0; t < 3; t++) {
    const sTier = new THREE.Mesh(stupaTierGeo, ornateGoldBronzeMat);
    sTier.position.y = t * 0.11;
    sTier.scale.setScalar(1 - t * 0.22);
    stupaGroup.add(sTier);
  }
  const stupaSpire = new THREE.Mesh(stupaSpireGeo, ornateGoldBronzeMat);
  stupaSpire.position.y = 0.44;
  stupaGroup.add(stupaSpire);

  guardianRight.add(grPlinth, grCloud, grBody, grCrown, stupaGroup);
  ladyBuddha.add(guardianRight);

  // 7. Colossal Lady Buddha Statue (Monumental Dark Bronze, Weathered with Warm Copper undertone)
  // Cascading flowing Kasaya robes
  const robeBodyGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(2.25, 0),
      new THREE.Vector2(2.1, 1.2),
      new THREE.Vector2(1.82, 3.2),
      new THREE.Vector2(1.56, 5.2),
      new THREE.Vector2(1.42, 7.2),
      new THREE.Vector2(1.52, 9.2),
      new THREE.Vector2(1.35, 10.6),
      new THREE.Vector2(1.1, 11.8),
      new THREE.Vector2(0.78, 12.8),
      new THREE.Vector2(0.42, 13.4),
    ],
    22,
  );
  // Flowing monastic kasaya sleeve wings
  const sleeveLGeo = new THREE.CapsuleGeometry(0.38, 4.2, 6, 12);
  sleeveLGeo.scale(0.82, 1.0, 1.35);
  const sleeveRGeo = new THREE.CapsuleGeometry(0.38, 4.2, 6, 12);
  sleeveRGeo.scale(0.82, 1.0, 1.35);

  const headGeo = new THREE.SphereGeometry(0.78, 18, 18);
  const ushnishaGeo = new THREE.SphereGeometry(0.42, 12, 12);
  const earGeo = new THREE.CylinderGeometry(0.06, 0.04, 0.45, 6);

  // Five-Buddha Crown (Mão Miện Ngũ Phật) without cartoonish halo ring
  const crownBaseGeo = new THREE.CylinderGeometry(0.52, 0.62, 0.45, 14);
  const crownLeafGeo = new THREE.BoxGeometry(0.22, 0.65, 0.08);
  const crownFinialGeo = new THREE.ConeGeometry(0.16, 0.92, 8);

  // Chest jeweled necklace (Chuỗi Ngọc Anh Lạc) & Medallion
  const necklaceArcGeo = new THREE.TorusGeometry(0.78, 0.065, 8, 20, Math.PI * 0.9);
  necklaceArcGeo.rotateX(Math.PI / 2);
  const chestMedallionGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12);
  chestMedallionGeo.rotateX(Math.PI / 2);

  // Arms: Right hand raised in Karana / Shuni Mudra blessing, Left hand holding Cam Lộ (Nectar) Vase
  const armGeo = new THREE.CapsuleGeometry(0.24, 1.6, 6, 10);
  const forearmGeo = new THREE.CapsuleGeometry(0.2, 1.2, 6, 10);
  const handMudraGeo = new THREE.CapsuleGeometry(0.14, 0.45, 6, 8);
  const nectarVaseGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.04, 0),
      new THREE.Vector2(0.3, 0.25),
      new THREE.Vector2(0.16, 0.65),
      new THREE.Vector2(0.14, 0.95),
      new THREE.Vector2(0.24, 1.15),
    ],
    12,
  );

  disposables.push(
    robeBodyGeo,
    sleeveLGeo,
    sleeveRGeo,
    headGeo,
    ushnishaGeo,
    earGeo,
    crownBaseGeo,
    crownLeafGeo,
    crownFinialGeo,
    necklaceArcGeo,
    chestMedallionGeo,
    armGeo,
    forearmGeo,
    handMudraGeo,
    nectarVaseGeo,
  );

  const robe = new THREE.Mesh(robeBodyGeo, monumentalBronzeMat);
  robe.position.y = 5.06;

  const sleeveLeft = new THREE.Mesh(sleeveLGeo, monumentalBronzeMat);
  sleeveLeft.position.set(-1.42, 11.2, 0.12);
  sleeveLeft.rotation.set(0.15, 0, 0.2);

  const sleeveRight = new THREE.Mesh(sleeveRGeo, monumentalBronzeMat);
  sleeveRight.position.set(1.42, 11.2, 0.12);
  sleeveRight.rotation.set(0.15, 0, -0.2);

  // Chest jewel ornament
  const necklace = new THREE.Mesh(necklaceArcGeo, ornateGoldBronzeMat);
  necklace.position.set(0, 15.3, 0.92);
  const medallion = new THREE.Mesh(chestMedallionGeo, ornateGoldBronzeMat);
  medallion.position.set(0, 14.8, 1.02);

  // Serene Head & Crown
  const head = new THREE.Mesh(headGeo, monumentalBronzeMat);
  head.position.set(0, 16.3, 0.08);
  const ushnisha = new THREE.Mesh(ushnishaGeo, monumentalBronzeMat);
  ushnisha.position.set(0, 17.05, 0.08);

  const earLeft = new THREE.Mesh(earGeo, monumentalBronzeMat);
  earLeft.position.set(-0.82, 16.25, 0.05);
  const earRight = new THREE.Mesh(earGeo, monumentalBronzeMat);
  earRight.position.set(0.82, 16.25, 0.05);

  const crownBase = new THREE.Mesh(crownBaseGeo, ornateGoldBronzeMat);
  crownBase.position.set(0, 17.2, 0.08);
  const crownFinial = new THREE.Mesh(crownFinialGeo, ornateGoldBronzeMat);
  crownFinial.position.set(0, 18.05, 0.08);

  // Five crown petals arrayed in semi-circle
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 17.2, 0.08);
  for (let c = 0; c < 5; c++) {
    const cAng = ((c - 2) * Math.PI) / 6;
    const cLeaf = new THREE.Mesh(crownLeafGeo, ornateGoldBronzeMat);
    cLeaf.position.set(Math.sin(cAng) * 0.58, 0.35, Math.cos(cAng) * 0.58);
    cLeaf.rotation.y = cAng;
    cLeaf.rotation.x = -0.15;
    crownGroup.add(cLeaf);
  }

  // Right Arm: Blessing gesture (Karana / Shuni Mudra)
  const armRight = new THREE.Mesh(armGeo, monumentalBronzeMat);
  armRight.position.set(1.25, 13.8, 0.35);
  armRight.rotation.set(-0.62, 0, -0.35);

  const forearmRight = new THREE.Mesh(forearmGeo, monumentalBronzeMat);
  forearmRight.position.set(1.12, 14.65, 0.85);
  forearmRight.rotation.set(-1.15, 0.22, -0.18);

  const handRight = new THREE.Mesh(handMudraGeo, ornateGoldBronzeMat);
  handRight.position.set(1.05, 15.05, 1.15);
  handRight.rotation.set(-0.35, 0.18, 0);

  // Left Arm: Holding Cam Lộ (Nectar) Vase tilted forward-down
  const armLeft = new THREE.Mesh(armGeo, monumentalBronzeMat);
  armLeft.position.set(-1.22, 13.6, 0.32);
  armLeft.rotation.set(-0.55, 0, 0.35);

  const forearmLeft = new THREE.Mesh(forearmGeo, monumentalBronzeMat);
  forearmLeft.position.set(-1.18, 12.95, 0.85);
  forearmLeft.rotation.set(-0.75, -0.25, 0.22);

  const vase = new THREE.Mesh(nectarVaseGeo, ornateGoldBronzeMat);
  vase.position.set(-1.25, 12.45, 1.25);
  vase.rotation.set(0.38, 0, 0);

  const buddhaElements = [
    robe,
    sleeveLeft,
    sleeveRight,
    necklace,
    medallion,
    head,
    ushnisha,
    earLeft,
    earRight,
    crownBase,
    crownFinial,
    crownGroup,
    armRight,
    forearmRight,
    handRight,
    armLeft,
    forearmLeft,
    vase,
  ];

  for (const el of buddhaElements) {
    el.castShadow = cast;
    el.receiveShadow = true;
    ladyBuddha.add(el);
  }
  scene.add(ladyBuddha);

  // B) TRỤ KINH BÁT NHÃ (Heart Sutra Pillar at 0, -52)
  const sutraPillar = new THREE.Group();
  sutraPillar.position.set(0, Y_SUMMIT, -52);
  const spBaseGeo = new THREE.CylinderGeometry(1.5, 1.85, 0.65, 6);
  const spShaftGeo = new THREE.CylinderGeometry(0.62, 0.78, 6.2, 6);
  const spBandGeo = new THREE.CylinderGeometry(0.82, 0.82, 0.22, 6);
  const spCrownGeo = new THREE.ConeGeometry(0.95, 0.85, 6);
  disposables.push(spBaseGeo, spShaftGeo, spBandGeo, spCrownGeo);
  const spBase = new THREE.Mesh(spBaseGeo, shared.stoneMat);
  spBase.position.y = 0.32;
  const spShaft = new THREE.Mesh(spShaftGeo, blackGraniteMat);
  spShaft.position.y = 3.7;
  const spBand1 = new THREE.Mesh(spBandGeo, pagodaGoldMat);
  spBand1.position.y = 2.1;
  const spBand2 = new THREE.Mesh(spBandGeo, pagodaGoldMat);
  spBand2.position.y = 4.6;
  const spCrown = new THREE.Mesh(spCrownGeo, pagodaGoldMat);
  spCrown.position.y = 7.22;
  for (const m of [spBase, spShaft, spBand1, spBand2, spCrown]) {
    m.castShadow = cast;
    m.receiveShadow = true;
    sutraPillar.add(m);
  }
  scene.add(sutraPillar);

  // C) TƯỢNG PHẬT DI LẶC & HỒ PHẢN CHIẾU ĐỈNH (15, -56)
  const maitreya = new THREE.Group();
  maitreya.position.set(MAITREYA_X, Y_SUMMIT, MAITREYA_Z);
  const mtPoolRimGeo = new THREE.CylinderGeometry(4.4, 4.7, 0.32, 24);
  const mtPoolWaterGeo = new THREE.CircleGeometry(4.0, 24);
  mtPoolWaterGeo.rotateX(-Math.PI / 2);
  const mtDaisGeo = new THREE.CylinderGeometry(2.1, 2.55, 1.4, 16);
  const mtTorsoGeo = new THREE.SphereGeometry(1.55, 16, 14);
  mtTorsoGeo.scale(1.12, 0.96, 1.0);
  const mtHeadGeo = new THREE.SphereGeometry(0.75, 14, 14);
  disposables.push(mtPoolRimGeo, mtPoolWaterGeo, mtDaisGeo, mtTorsoGeo, mtHeadGeo);
  const mtRim = new THREE.Mesh(mtPoolRimGeo, shared.stoneMat);
  mtRim.position.y = 0.16;
  const mtWater = new THREE.Mesh(mtPoolWaterGeo, shared.waterMat);
  mtWater.position.y = 0.34;
  const mtDais = new THREE.Mesh(mtDaisGeo, ivoryStoneMat);
  mtDais.position.y = 0.85;
  const mtTorso = new THREE.Mesh(mtTorsoGeo, ivoryStoneMat);
  mtTorso.position.y = 2.65;
  const mtHead = new THREE.Mesh(mtHeadGeo, ivoryStoneMat);
  mtHead.position.set(0, 4.35, 0.15);
  for (const m of [mtRim, mtDais, mtTorso, mtHead]) {
    m.castShadow = cast;
    m.receiveShadow = true;
    maitreya.add(m);
  }
  maitreya.add(mtWater);
  scene.add(maitreya);

  // D) CHÓP ĐỈNH NÚI BÀ ĐEN 986M (-22, -48) & CỔNG TRỜI (-27, -60)
  const chop986 = new THREE.Group();
  chop986.position.set(CHOP_986_X, Y_SUMMIT, CHOP_986_Z);
  const chPlinthGeo = new THREE.CylinderGeometry(1.45, 1.65, 0.52, 12);
  const chPyramidGeo = new THREE.ConeGeometry(1.05, 3.6, 3);
  const chPlaqueGeo = new THREE.BoxGeometry(1.2, 0.48, 0.08);
  const chTex = makePlaqueTexture('ĐỈNH NÚI BÀ ĐEN', 'ĐỘ CAO 986M', '#18242c', '#e6edf2');
  const chMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: chTex, roughness: 0.35 });
  disposables.push(chPlinthGeo, chPyramidGeo, chPlaqueGeo, chTex, chMat);
  const chPlinth = new THREE.Mesh(chPlinthGeo, blackGraniteMat);
  chPlinth.position.y = 0.26;
  const chPyr = new THREE.Mesh(chPyramidGeo, steelMat);
  chPyr.position.y = 2.3;
  const chPlaque = new THREE.Mesh(chPlaqueGeo, chMat);
  chPlaque.position.set(0, 0.72, 1.15);
  for (const m of [chPlinth, chPyr, chPlaque]) {
    m.castShadow = cast;
    chop986.add(m);
  }
  scene.add(chop986);

  // Cổng Trời (-27, -60)
  const skyGate = new THREE.Group();
  skyGate.position.set(-27, Y_SUMMIT, -60);
  const sgColGeo = new THREE.BoxGeometry(0.95, 5.2, 0.95);
  const sgLintGeo = new THREE.BoxGeometry(1.1, 0.75, 6.6);
  disposables.push(sgColGeo, sgLintGeo);
  for (const sz of [-2.4, 2.4]) {
    const sc = new THREE.Mesh(sgColGeo, shared.stoneMat);
    sc.position.set(0, 2.6, sz);
    sc.castShadow = cast;
    skyGate.add(sc);
  }
  const sgLintel = new THREE.Mesh(sgLintGeo, shared.stoneMat);
  sgLintel.position.set(0, 5.3, 0);
  sgLintel.castShadow = cast;
  skyGate.add(sgLintel);
  scene.add(skyGate);

  // Nhà Ga Vân Sơn (-14, -38.5)
  const summitStation = new THREE.Group();
  summitStation.position.set(-14, Y_SUMMIT, -39);
  const ssBodyGeo = new THREE.BoxGeometry(7.8, 4.0, 4.6);
  const ssGlassGeo = new THREE.BoxGeometry(5.8, 2.6, 4.72);
  disposables.push(ssBodyGeo, ssGlassGeo);
  const ssBody = new THREE.Mesh(ssBodyGeo, creamPlasterMat);
  ssBody.position.y = 2.0;
  ssBody.castShadow = cast;
  ssBody.receiveShadow = true;
  const ssGlass = new THREE.Mesh(ssGlassGeo, glassTintMat);
  ssGlass.position.y = 2.0;
  summitStation.add(ssBody, ssGlass);
  addRoofTier(summitStation, 9.2, 6.2, 4.02, 1.85, terracottaMat);
  scene.add(summitStation);

  // =====================================================================
  // 5. KHU DI TÍCH LỊCH SỬ VIỆT NAM (West Plaza & Ponds)
  // =====================================================================
  // A) Cổng Tam Quan Di Tích (-18, 44) facing East-West
  const tamQuan = new THREE.Group();
  tamQuan.position.set(HERITAGE_GATE_X, groundHeightAt(HERITAGE_GATE_X, HERITAGE_GATE_Z), HERITAGE_GATE_Z);
  tamQuan.rotation.y = Math.PI / 2;
  const tqPillarGeo = new THREE.BoxGeometry(0.9, 4.4, 0.9);
  const tqSidePillarGeo = new THREE.BoxGeometry(0.75, 3.4, 0.75);
  const tqTopBeamGeo = new THREE.BoxGeometry(10.8, 0.45, 1.0);
  const tqPlaqueGeo = new THREE.BoxGeometry(4.2, 0.85, 0.14);
  const tqTex = makePlaqueTexture('DI TÍCH LỊCH SỬ VIỆT NAM', 'KHUÊ VĂN CÁC · CHÙA MỘT CỘT · TRỐNG ĐỒNG', '#7a1c1a', '#f2cf68');
  const tqMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tqTex, roughness: 0.42 });
  disposables.push(tqPillarGeo, tqSidePillarGeo, tqTopBeamGeo, tqPlaqueGeo, tqTex, tqMat);

  for (const px of [-2.2, 2.2]) {
    const p = new THREE.Mesh(tqPillarGeo, crimsonMat);
    p.position.set(px, 2.2, 0);
    p.castShadow = cast;
    tamQuan.add(p);
  }
  for (const px of [-5.0, 5.0]) {
    const p = new THREE.Mesh(tqSidePillarGeo, crimsonMat);
    p.position.set(px, 1.7, 0);
    p.castShadow = cast;
    tamQuan.add(p);
  }
  const tqBeam = new THREE.Mesh(tqTopBeamGeo, crimsonMat);
  tqBeam.position.set(0, 3.6, 0);
  const tqPlaque = new THREE.Mesh(tqPlaqueGeo, [crimsonMat, crimsonMat, crimsonMat, crimsonMat, tqMat, tqMat]);
  tqPlaque.position.set(0, 4.2, 0);
  tamQuan.add(tqBeam, tqPlaque);
  addRoofTier(tamQuan, 5.4, 2.4, 4.55, 1.25, terracottaMat);
  addRoofTier(tamQuan, 3.4, 1.9, 3.45, 0.95, terracottaMat);
  tamQuan.children[tamQuan.children.length - 2].position.x = -3.6;
  tamQuan.children[tamQuan.children.length - 1].position.x = -3.6;
  addRoofTier(tamQuan, 3.4, 1.9, 3.45, 0.95, terracottaMat);
  tamQuan.children[tamQuan.children.length - 2].position.x = 3.6;
  tamQuan.children[tamQuan.children.length - 1].position.x = 3.6;
  scene.add(tamQuan);

  // B) Quảng Trường Trống Đồng Đông Sơn (-31, 44) & Cột Cờ Tổ Quốc (-31, 34.5)
  const trongDong = new THREE.Group();
  trongDong.position.set(TRONG_DONG_X, groundHeightAt(TRONG_DONG_X, TRONG_DONG_Z), TRONG_DONG_Z);
  const tdStep1Geo = new THREE.CylinderGeometry(4.2, 4.4, 0.22, 24);
  const tdStep2Geo = new THREE.CylinderGeometry(2.6, 2.8, 0.24, 24);
  const tdDrumGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(1.45, 0),
      new THREE.Vector2(1.18, 0.65),
      new THREE.Vector2(1.52, 1.25),
      new THREE.Vector2(1.68, 1.65),
      new THREE.Vector2(0, 1.65),
    ],
    24,
  );
  const tdTopCapGeo = new THREE.CylinderGeometry(1.66, 1.66, 0.06, 24);
  disposables.push(tdStep1Geo, tdStep2Geo, tdDrumGeo, tdTopCapGeo);
  const tdS1 = new THREE.Mesh(tdStep1Geo, shared.stoneMat);
  tdS1.position.y = 0.11;
  const tdS2 = new THREE.Mesh(tdStep2Geo, shared.stoneMat);
  tdS2.position.y = 0.34;
  const tdDrum = new THREE.Mesh(tdDrumGeo, bronzePatinaMat);
  tdDrum.position.y = 0.45;
  const tdCap = new THREE.Mesh(tdTopCapGeo, drumTopMat);
  tdCap.position.y = 2.11;
  for (const m of [tdS1, tdS2, tdDrum, tdCap]) {
    m.castShadow = cast;
    m.receiveShadow = true;
    trongDong.add(m);
  }
  scene.add(trongDong);

  // Cột Cờ Di Sản (-31, 34.5)
  const flagpole = new THREE.Group();
  flagpole.position.set(-31, groundHeightAt(-31, 34.5), 34.5);
  const fpPedGeo = new THREE.CylinderGeometry(0.95, 1.15, 0.75, 8);
  const fpPoleGeo = new THREE.CylinderGeometry(0.08, 0.13, 8.8, 10);
  const flagGeo = new THREE.PlaneGeometry(2.6, 1.7, 10, 4);
  disposables.push(fpPedGeo, fpPoleGeo, flagGeo);
  const fpPed = new THREE.Mesh(fpPedGeo, ivoryStoneMat);
  fpPed.position.y = 0.38;
  const fpPole = new THREE.Mesh(fpPoleGeo, steelMat);
  fpPole.position.y = 4.75;
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(1.34, 8.15, 0);
  const flagPosAttr = flagGeo.attributes.position as THREE.BufferAttribute;
  const flagBaseZ = new Float32Array(flagPosAttr.count);
  for (let i = 0; i < flagPosAttr.count; i++) flagBaseZ[i] = flagPosAttr.getZ(i);
  fpPed.castShadow = cast;
  fpPole.castShadow = cast;
  flagpole.add(fpPed, fpPole, flagMesh);
  scene.add(flagpole);

  // C) Tượng Đài Dũng Sĩ Núi Bà Đen (-21, 24)
  const heroesMonument = new THREE.Group();
  heroesMonument.position.set(-21, groundHeightAt(-21, 24), 24);
  const hmBaseGeo = new THREE.BoxGeometry(2.6, 0.65, 2.6);
  const hmObeliskGeo = new THREE.CylinderGeometry(0.28, 0.78, 5.2, 4);
  hmObeliskGeo.rotateY(Math.PI / 4);
  const hmStarGeo = new THREE.OctahedronGeometry(0.36, 0);
  disposables.push(hmBaseGeo, hmObeliskGeo, hmStarGeo);
  const hmBase = new THREE.Mesh(hmBaseGeo, shared.stoneMat);
  hmBase.position.y = 0.32;
  const hmObelisk = new THREE.Mesh(hmObeliskGeo, ivoryStoneMat);
  hmObelisk.position.y = 3.2;
  const hmStar = new THREE.Mesh(hmStarGeo, pagodaGoldMat);
  hmStar.position.y = 6.0;
  for (const m of [hmBase, hmObelisk, hmStar]) {
    m.castShadow = cast;
    m.receiveShadow = true;
    heroesMonument.add(m);
  }
  scene.add(heroesMonument);

  // D) HỒ THIÊN QUANG COPING & KHUÊ VĂN CÁC (-47, 35.8)
  const kvcGroup = new THREE.Group();
  kvcGroup.position.set(KHUE_VAN_CAC_X, groundHeightAt(KHUE_VAN_CAC_X, KHUE_VAN_CAC_Z), KHUE_VAN_CAC_Z);

  const kvcBaseGeo = new THREE.BoxGeometry(6.4, 0.45, 5.4);
  const kvcWallGeo = new THREE.BoxGeometry(5.6, 2.45, 4.4);
  const kvcUpperGeo = new THREE.BoxGeometry(4.4, 2.15, 3.8);
  const kvcBalcGeo = new THREE.BoxGeometry(5.4, 0.32, 4.6);
  const kvcSunGeo = new THREE.TorusGeometry(0.55, 0.08, 8, 20);
  disposables.push(kvcBaseGeo, kvcWallGeo, kvcUpperGeo, kvcBalcGeo, kvcSunGeo);

  const kvcBase = new THREE.Mesh(kvcBaseGeo, shared.stoneMat);
  kvcBase.position.y = 0.22;
  const kvcWall = new THREE.Mesh(kvcWallGeo, creamPlasterMat);
  kvcWall.position.y = 1.65;
  const kvcBalc = new THREE.Mesh(kvcBalcGeo, crimsonMat);
  kvcBalc.position.y = 3.0;
  const kvcUpper = new THREE.Mesh(kvcUpperGeo, crimsonMat);
  kvcUpper.position.y = 4.2;
  const kvcSunF = new THREE.Mesh(kvcSunGeo, pagodaGoldMat);
  kvcSunF.position.set(0, 4.25, 1.94);
  const kvcSunB = new THREE.Mesh(kvcSunGeo, pagodaGoldMat);
  kvcSunB.position.set(0, 4.25, -1.94);
  for (const m of [kvcBase, kvcWall, kvcBalc, kvcUpper, kvcSunF, kvcSunB]) {
    m.castShadow = cast;
    m.receiveShadow = true;
    kvcGroup.add(m);
  }
  addRoofTier(kvcGroup, 6.2, 5.2, 2.95, 0.95, terracottaMat);
  addRoofTier(kvcGroup, 5.2, 4.4, 5.25, 1.65, terracottaMat);
  scene.add(kvcGroup);

  // Hồ Thiên Quang Stone Coping Frame around (-47, 44)
  const copingGeoH = new THREE.BoxGeometry(11.4, 0.42, 0.45);
  const copingGeoV = new THREE.BoxGeometry(0.45, 0.42, 11.4);
  disposables.push(copingGeoH, copingGeoV);
  for (const cz of [38.6, 49.4]) {
    const c = new THREE.Mesh(copingGeoH, shared.stoneMat);
    c.position.set(THIEN_QUANG_X, 0.16, cz);
    c.receiveShadow = true;
    scene.add(c);
  }
  for (const cx of [-52.4, -41.6]) {
    const c = new THREE.Mesh(copingGeoV, shared.stoneMat);
    c.position.set(cx, 0.16, THIEN_QUANG_Z);
    c.receiveShadow = true;
    scene.add(c);
  }

  // E) Nhà Bia Tiến Sĩ (Stone Turtles + Steles at (-55.5, 44) & (-47, 52.8))
  const buildBiaPavilion = (bx: number, bz: number) => {
    const g = new THREE.Group();
    g.position.set(bx, groundHeightAt(bx, bz), bz);
    const pGeo = new THREE.BoxGeometry(3.2, 0.28, 3.2);
    const colGeo = new THREE.CylinderGeometry(0.12, 0.14, 2.5, 8);
    const turtleGeo = new THREE.SphereGeometry(0.55, 10, 8);
    turtleGeo.scale(1.15, 0.55, 1.35);
    const steleGeo = new THREE.BoxGeometry(0.85, 1.35, 0.18);
    disposables.push(pGeo, colGeo, turtleGeo, steleGeo);
    const base = new THREE.Mesh(pGeo, shared.stoneMat);
    base.position.y = 0.14;
    g.add(base);
    for (const cx of [-1.2, 1.2]) {
      for (const cz of [-1.2, 1.2]) {
        const c = new THREE.Mesh(colGeo, crimsonMat);
        c.position.set(cx, 1.45, cz);
        c.castShadow = cast;
        g.add(c);
      }
    }
    const turtle = new THREE.Mesh(turtleGeo, shared.stoneMat);
    turtle.position.y = 0.45;
    const stele = new THREE.Mesh(steleGeo, blackGraniteMat);
    stele.position.y = 1.25;
    g.add(turtle, stele);
    addRoofTier(g, 3.6, 3.6, 2.7, 1.1, terracottaMat);
    scene.add(g);
  };
  buildBiaPavilion(-55.5, 44);
  buildBiaPavilion(-47, 52.8);

  // F) CHÙA MỘT CỘT — DIÊN HỰU (ONE_PILLAR_X = -43, ONE_PILLAR_Z = 21)
  const onePillar = new THREE.Group();
  onePillar.position.set(ONE_PILLAR_X, WATER_SURFACE_Y, ONE_PILLAR_Z);

  const opPillarGeo = new THREE.CylinderGeometry(0.54, 0.62, 2.3, 14);
  const opStrutGeo = new THREE.BoxGeometry(0.18, 1.35, 0.18);
  const opDeckGeo = new THREE.BoxGeometry(3.4, 0.24, 3.4);
  const opShrineGeo = new THREE.BoxGeometry(2.6, 1.95, 2.6);
  disposables.push(opPillarGeo, opStrutGeo, opDeckGeo, opShrineGeo);

  const opPillar = new THREE.Mesh(opPillarGeo, shared.stoneMat);
  opPillar.position.y = 0.9;
  const opDeck = new THREE.Mesh(opDeckGeo, crimsonMat);
  opDeck.position.y = 2.15;
  const opShrine = new THREE.Mesh(opShrineGeo, crimsonMat);
  opShrine.position.y = 3.22;
  for (const m of [opPillar, opDeck, opShrine]) {
    m.castShadow = cast;
    m.receiveShadow = true;
    onePillar.add(m);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const strut = new THREE.Mesh(opStrutGeo, shared.darkWoodMat);
    strut.position.set(Math.cos(a) * 0.72, 1.55, Math.sin(a) * 0.72);
    strut.rotation.z = Math.cos(a) * 0.55;
    strut.rotation.x = -Math.sin(a) * 0.55;
    onePillar.add(strut);
  }
  addRoofTier(onePillar, 3.85, 3.85, 4.2, 1.45, terracottaMat);
  // Ao Sen coping + stone bridge leading to Chùa Một Cột
  const opRimHGeo = new THREE.BoxGeometry(12.2, 0.42, 0.44);
  const opRimVGeo = new THREE.BoxGeometry(0.44, 0.42, 12.2);
  const opBridgeGeo = new THREE.BoxGeometry(2.35, 0.24, 5.2);
  disposables.push(opRimHGeo, opRimVGeo, opBridgeGeo);
  for (const cz of [15.3, 26.7]) {
    const r = new THREE.Mesh(opRimHGeo, shared.stoneMat);
    r.position.set(ONE_PILLAR_X, 0.16, cz);
    scene.add(r);
  }
  for (const cx of [-48.7, -37.3]) {
    const r = new THREE.Mesh(opRimVGeo, shared.stoneMat);
    r.position.set(cx, 0.16, ONE_PILLAR_Z);
    scene.add(r);
  }
  const opBridge = new THREE.Mesh(opBridgeGeo, shared.stoneMat);
  opBridge.position.set(ONE_PILLAR_X, 0.32, 25.0);
  opBridge.receiveShadow = true;
  opBridge.castShadow = cast;
  scene.add(opBridge);
  scene.add(onePillar);

  // =====================================================================
  // 6. STONE PILGRIM STAIR TREADS & ANIMATED CABLE CARS (CÁP TREO)
  // =====================================================================
  // Visible stone stair slabs along the mountain climb corridors
  const stepSlabGeo = new THREE.BoxGeometry(3.2, 0.14, 0.68);
  disposables.push(stepSlabGeo);
  const stairNodes: Array<[number, number]> = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const x = 6 + t * 18;
    const z = 34 - t * 40;
    stairNodes.push([x, z]);
  }
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = 22 - t * 27;
    const z = -15 - t * 30;
    stairNodes.push([x, z]);
  }
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = -16 + t * 2;
    const z = 14 - t * 56;
    stairNodes.push([x, z]);
  }
  const stairIM = new THREE.InstancedMesh(stepSlabGeo, shared.stoneMat, stairNodes.length);
  const dummy = new THREE.Object3D();
  stairNodes.forEach(([sx, sz], i) => {
    const sy = groundHeightAt(sx, sz);
    dummy.position.set(sx, sy + 0.03, sz);
    dummy.rotation.set(-0.14, 0.25, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stairIM.setMatrixAt(i, dummy.matrix);
  });
  stairIM.receiveShadow = true;
  stairIM.instanceMatrix.needsUpdate = true;
  stairIM.computeBoundingSphere();
  scene.add(stairIM);

  // Animated Cableway System: Ga Bà Đen -> Ga Chùa Hang -> Nhà Ga Vân Sơn
  const cableAnchors = [
    new THREE.Vector3(BASE_STATION_X, groundHeightAt(BASE_STATION_X, BASE_STATION_Z) + 5.8, BASE_STATION_Z - 2.0),
    new THREE.Vector3(20, Y_PAGODA + 5.0, -18.5),
    new THREE.Vector3(-14, Y_SUMMIT + 4.8, -39.0),
  ];

  const makeSpanCurve = (a: THREE.Vector3, b: THREE.Vector3) => {
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 1.65;
    return new THREE.CatmullRomCurve3([a, mid, b]);
  };
  const span1 = makeSpanCurve(cableAnchors[0], cableAnchors[1]);
  const span2 = makeSpanCurve(cableAnchors[1], cableAnchors[2]);

  for (const offset of [-0.85, 0.85]) {
    for (const sp of [span1, span2]) {
      const pts = sp.getPoints(24).map((p) => new THREE.Vector3(p.x + offset, p.y, p.z));
      const cGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.055, 6, false);
      disposables.push(cGeo);
      scene.add(new THREE.Mesh(cGeo, blackGraniteMat));
    }
  }

  // Cable Car Gondolas (6 composite cabins gliding smoothly)
  const cabinRoofGeo = new THREE.BoxGeometry(1.55, 0.22, 1.3);
  const cabinGlassGeo = new THREE.BoxGeometry(1.42, 1.15, 1.16);
  const cabinBaseGeo = new THREE.BoxGeometry(1.55, 0.34, 1.3);
  const cabinHangerGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6);
  disposables.push(cabinRoofGeo, cabinGlassGeo, cabinBaseGeo, cabinHangerGeo);

  const cabins: Array<{ group: THREE.Group; span: THREE.CatmullRomCurve3; offsetSide: number; phase: number; speed: number }> = [];
  const cabinSpecs = [
    { span: span1, offsetSide: -0.85, phase: 0.12, speed: 0.042 },
    { span: span1, offsetSide: 0.85, phase: 0.62, speed: -0.042 },
    { span: span1, offsetSide: -0.85, phase: 0.54, speed: 0.042 },
    { span: span2, offsetSide: -0.85, phase: 0.2, speed: 0.045 },
    { span: span2, offsetSide: 0.85, phase: 0.72, speed: -0.045 },
    { span: span2, offsetSide: 0.85, phase: 0.34, speed: -0.045 },
  ];
  for (const spec of cabinSpecs) {
    const cg = new THREE.Group();
    const hanger = new THREE.Mesh(cabinHangerGeo, steelMat);
    hanger.position.y = -0.7;
    const roof = new THREE.Mesh(cabinRoofGeo, pagodaGoldMat);
    roof.position.y = -1.42;
    const glass = new THREE.Mesh(cabinGlassGeo, glassTintMat);
    glass.position.y = -2.06;
    const base = new THREE.Mesh(cabinBaseGeo, crimsonMat);
    base.position.y = -2.76;
    cg.add(hanger, roof, glass, base);
    scene.add(cg);
    cabins.push({ group: cg, ...spec });
  }

  // Soft Summit Cloud Wisps circling Núi Bà Đen Peak
  const cloudPuffGeo = new THREE.DodecahedronGeometry(2.6, 1);
  cloudPuffGeo.scale(1.85, 0.48, 1.25);
  disposables.push(cloudPuffGeo);
  const cloudClusters: Array<{ group: THREE.Group; angle: number; radius: number; y: number; speed: number }> = [];
  for (let i = 0; i < 8; i++) {
    const cg = new THREE.Group();
    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set((j - 1) * 2.2, (j % 2) * 0.4, (j % 2) * 0.7);
      puff.scale.setScalar(0.8 + j * 0.22);
      cg.add(puff);
    }
    scene.add(cg);
    cloudClusters.push({
      group: cg,
      angle: (i / 8) * Math.PI * 2,
      radius: 28 + (i % 3) * 8,
      y: 12.2 + (i % 4) * 2.2,
      speed: 0.025 + (i % 3) * 0.008,
    });
  }

  // Update Hook for Cable Cars, Flag Wave & Summit Clouds
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const update = (elapsedSec: number) => {
    // 1. Flag ripple
    for (let i = 0; i < flagPosAttr.count; i++) {
      const x = flagPosAttr.getX(i);
      const waveFactor = Math.max(0, (x + 1.3) / 2.6);
      flagPosAttr.setZ(
        i,
        flagBaseZ[i] + Math.sin(elapsedSec * 4.2 - x * 2.6) * 0.14 * waveFactor,
      );
    }
    flagPosAttr.needsUpdate = true;

    // 2. Cable Cars gliding between Base -> Chùa Hang -> Vân Sơn
    for (const c of cabins) {
      const rawT = (((c.phase + elapsedSec * c.speed) % 1) + 1) % 1;
      c.span.getPointAt(rawT, tmpPt);
      c.span.getTangentAt(rawT, tmpTan);
      c.group.position.set(tmpPt.x + c.offsetSide, tmpPt.y, tmpPt.z);
      c.group.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
      c.group.rotation.z = Math.sin(elapsedSec * 1.4 + c.phase * 6) * 0.025;
    }

    // 3. Summit Cloud Wisps drifting gently around Núi Bà Đen Peak
    for (const cl of cloudClusters) {
      const a = cl.angle + elapsedSec * cl.speed;
      cl.group.position.set(
        -4 + Math.cos(a) * cl.radius,
        cl.y + Math.sin(elapsedSec * 0.4 + cl.angle) * 0.35,
        -52 + Math.sin(a) * cl.radius * 0.75,
      );
      cl.group.rotation.y = -a;
    }
  };

  return {
    update,
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
