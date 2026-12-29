import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AdminComputerInfo, AdminSnapshotPayload } from '../multiplayer/protocol';
import {
  ADMIN_MASTER_DESK_POS,
  ADMIN_PORTAL_POS,
  ADMIN_ROOM_HALF_D,
  ADMIN_ROOM_HALF_W,
  ADMIN_ROOM_HEIGHT,
  ADMIN_SERVER_RACK_POSITIONS,
  ADMIN_WORKSTATIONS,
} from './adminRoomMath';
import { elevationToAltitudeMeters, groundHeightAt } from './forestMath';

export interface AdminRoomSceneHandle {
  scene: THREE.Scene;
  interactables: THREE.Object3D[];
  updateVisuals: (
    elapsedSec: number,
    snapshot: AdminSnapshotPayload | null,
    highlightedPcIndex: number | null,
  ) => void;
  dispose: () => void;
}

function createTileFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#131d19';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle metallic tile grain
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 3, 3);
  }

  // Tile seams (4x4 grid per tile)
  ctx.strokeStyle = 'rgba(92, 168, 128, 0.22)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Fine sub-grid lines
  ctx.strokeStyle = 'rgba(130, 210, 170, 0.08)';
  ctx.lineWidth = 1;
  for (let p = 64; p < 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Corner tech crosshairs
  ctx.fillStyle = 'rgba(238, 215, 150, 0.3)';
  for (let x = 128; x < 512; x += 128) {
    for (let y = 128; y < 512; y += 128) {
      ctx.fillRect(x - 4, y - 1, 8, 2);
      ctx.fillRect(x - 1, y - 4, 2, 8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 6);
  tex.anisotropy = maxAniso;
  return tex;
}

function createWallPanelTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#17231d';
  ctx.fillRect(0, 0, 256, 256);

  // Vertical acoustic ribs
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = 'rgba(8, 14, 11, 0.45)';
    ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = 'rgba(165, 215, 185, 0.08)';
    ctx.fillRect(x + 5, 0, 2, 256);
  }

  // Horizontal structural seam
  ctx.fillStyle = 'rgba(238, 215, 150, 0.16)';
  ctx.fillRect(0, 126, 256, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

function createSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 128);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 52);

  ctx.fillStyle = '#eef4ea';
  ctx.font = '600 20px sans-serif';
  ctx.fillText(subtitle, 256, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function drawPcScreenCanvas(
  ctx: CanvasRenderingContext2D,
  code: string,
  pc: AdminComputerInfo | null,
  highlighted: boolean,
  sweepPhase: number,
) {
  const w = 256;
  const h = 160;

  ctx.fillStyle = pc ? '#071710' : '#081216';
  ctx.fillRect(0, 0, w, h);

  // Header bar
  ctx.fillStyle = pc ? '#163d28' : '#10242c';
  ctx.fillRect(0, 0, w, 30);

  ctx.fillStyle = pc ? '#6de38e' : '#6cc3d9';
  ctx.beginPath();
  ctx.arc(14, 15, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbf7ec';
  ctx.fillText(pc ? `${code} · ${pc.name.slice(0, 14)}` : `${code} · STANDBY`, 25, 15);

  // Mini Núi Bà Đen radar box on left half
  const rx = 10;
  const ry = 38;
  const rw = 114;
  const rh = 94;
  ctx.fillStyle = '#040c08';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = pc ? 'rgba(109, 227, 142, 0.45)' : 'rgba(108, 195, 217, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(rx, ry, rw, rh);

  // Radar grid + landmarks
  ctx.strokeStyle = 'rgba(120, 200, 150, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rx + rw * 0.5, ry);
  ctx.lineTo(rx + rw * 0.5, ry + rh);
  ctx.moveTo(rx, ry + rh * 0.5);
  ctx.lineTo(rx + rw, ry + rh * 0.5);
  ctx.stroke();

  // Summit & Lake silhouettes
  ctx.strokeStyle = 'rgba(238, 215, 150, 0.45)';
  ctx.beginPath();
  ctx.arc(rx + ((-6 + 90) / 180) * rw, ry + ((-58 + 90) / 180) * rh, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(79, 179, 217, 0.35)';
  ctx.beginPath();
  ctx.ellipse(rx + ((36 + 90) / 180) * rw, ry + ((24 + 90) / 180) * rh, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (pc) {
    const px = rx + Math.max(4, Math.min(rw - 4, ((pc.pose.x + 90) / 180) * rw));
    const py = ry + Math.max(4, Math.min(rh - 4, ((pc.pose.z + 90) / 180) * rh));
    ctx.fillStyle = pc.color || '#6de38e';
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#eed796';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - Math.sin(pc.pose.yaw) * 10, py - Math.cos(pc.pose.yaw) * 10);
    ctx.stroke();

    // Right column telemetry
    const tx = 132;
    const alt = elevationToAltitudeMeters(Math.max(pc.pose.y, groundHeightAt(pc.pose.x, pc.pose.z)));
    ctx.fillStyle = '#eed796';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(pc.roomId, tx, 48);

    ctx.fillStyle = '#d5e4d8';
    ctx.font = '11px monospace';
    ctx.fillText(`X:${pc.pose.x.toFixed(0)} Z:${pc.pose.z.toFixed(0)}`, tx, 68);
    ctx.fillText(`CAO: ${alt}m`, tx, 86);

    const status = pc.pose.ridingVehicle
      ? 'XE DIEN'
      : pc.pose.inWater
        ? 'DANG BOI'
        : Math.hypot(pc.pose.vx, pc.pose.vz) > 0.6
          ? 'DI CHUYEN'
          : 'DUNG YEN';
    ctx.fillStyle = '#86efac';
    ctx.fillText(status, tx, 104);

    ctx.fillStyle = '#f5d08a';
    ctx.fillText(`DA:${pc.rockHitsLanded} / ${pc.rockHitsTaken}`, tx, 122);

    ctx.fillStyle = '#a8cf8c';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('[E] QUAN SAT / KICK', 10, 148);
  } else {
    // Standby radar sweep line
    const cx = rx + rw * 0.5;
    const cy = ry + rh * 0.5;
    ctx.strokeStyle = 'rgba(108, 195, 217, 0.55)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweepPhase) * 34, cy + Math.sin(sweepPhase) * 34);
    ctx.stroke();

    ctx.fillStyle = '#7ea3ad';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('MAY TRONG', 136, 68);
    ctx.font = '11px sans-serif';
    ctx.fillText('San sang ket noi', 136, 90);
    ctx.fillStyle = '#5a7e87';
    ctx.fillText('Phong 1 -> PC nay', 136, 110);
  }

  if (highlighted) {
    ctx.strokeStyle = '#eed796';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  }
}

function drawWallPanoramaCanvas(
  ctx: CanvasRenderingContext2D,
  snapshot: AdminSnapshotPayload | null,
) {
  const w = 640;
  const h = 280;

  ctx.fillStyle = '#07130d';
  ctx.fillRect(0, 0, w, h);

  // Header
  ctx.fillStyle = '#12281c';
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = '#eed796';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('PHONG MAY TINH ADMIN · GIAM SAT NUI BA DEN 3D', 18, 23);

  const computers = snapshot?.computers ?? [];
  const mountainCount = computers.filter((c) => c.roomId === 'NUI-BA-DEN').length;
  const adminCount = computers.filter((c) => c.roomId === 'PHONG-MAY-ADMIN').length;

  // Radar panel left
  const mx = 20;
  const my = 60;
  const mw = 350;
  const mh = 200;
  ctx.fillStyle = '#040b07';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(mx, my, mw, mh);

  // Subtle radar grid
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.1)';
  ctx.lineWidth = 1;
  for (let x = mx + 35; x < mx + mw; x += 35) {
    ctx.beginPath();
    ctx.moveTo(x, my);
    ctx.lineTo(x, my + mh);
    ctx.stroke();
  }
  for (let y = my + 35; y < my + mh; y += 35) {
    ctx.beginPath();
    ctx.moveTo(mx, y);
    ctx.lineTo(mx + mw, y);
    ctx.stroke();
  }

  const toMap = (wx: number, wz: number): [number, number] => [
    mx + Math.max(10, Math.min(mw - 10, ((wx + 90) / 180) * mw)),
    my + Math.max(10, Math.min(mh - 10, ((wz + 90) / 180) * mh)),
  ];

  // Landmarks
  const [sx, sy] = toMap(-6, -58);
  ctx.strokeStyle = 'rgba(238, 215, 150, 0.6)';
  ctx.beginPath();
  ctx.arc(sx, sy, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#eed796';
  ctx.font = '11px sans-serif';
  ctx.fillText('DINH 986M', sx + 25, sy);

  const [lx, ly] = toMap(36, 24);
  ctx.fillStyle = 'rgba(79, 179, 217, 0.35)';
  ctx.beginPath();
  ctx.ellipse(lx, ly, 26, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  const [hx, hy] = toMap(-34, 38);
  ctx.strokeStyle = 'rgba(168, 207, 140, 0.45)';
  ctx.strokeRect(hx - 24, hy - 16, 48, 32);

  // Plot all online players in Núi Bà Đen
  for (const c of computers) {
    if (c.roomId !== 'NUI-BA-DEN') continue;
    const [px, py] = toMap(c.pose.x, c.pose.z);
    ctx.fillStyle = c.color || '#6de38e';
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbf7ec';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(c.name.slice(0, 12), px + 8, py + 1);
  }

  // Right stats summary panel
  const sxBox = 390;
  ctx.fillStyle = '#0d1d14';
  ctx.fillRect(sxBox, my, 230, mh);
  ctx.strokeStyle = 'rgba(238, 215, 150, 0.3)';
  ctx.strokeRect(sxBox, my, 230, mh);

  ctx.fillStyle = '#86efac';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`PHONG 1 (NUI BA DEN): ${mountainCount}`, sxBox + 14, my + 28);
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(`PHONG 2 (ADMIN PC): ${adminCount}`, sxBox + 14, my + 56);
  ctx.fillStyle = '#fda4af';
  ctx.fillText(`DANG BAN: ${snapshot?.bans.length ?? 0}`, sxBox + 14, my + 84);
  ctx.fillStyle = '#eed796';
  ctx.fillText(`TAI KHOAN DK: ${snapshot?.registeredUsers ?? 0}`, sxBox + 14, my + 112);

  ctx.fillStyle = '#c4d2c0';
  ctx.font = '13px sans-serif';
  ctx.fillText('TONG SO PHONG GAME: 2', sxBox + 14, my + 148);
  ctx.fillText('LAI GAN PC -> NHAN [E]', sxBox + 14, my + 174);
}

export function buildAdminRoomScene(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): AdminRoomSceneHandle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1510);
  scene.fog = new THREE.Fog(0x0b1510, 16, 42);

  // Mandatory Studio Environment Map for metallic & glass reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRt = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRt.texture;
  pmrem.dispose();

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const disposables: Array<{ dispose: () => void }> = [envRt];
  const interactables: THREE.Object3D[] = [];

  // Lighting rig (warm key + cool Hemisphere fill + up to 4 accent lights)
  const hemi = new THREE.HemisphereLight(0xaad6ff, 0x16241d, 1.05);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.45);
  keyLight.position.set(4, 5.8, 3);
  keyLight.castShadow = !isSoftwareGl;
  if (keyLight.castShadow) {
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const wallLight = new THREE.PointLight(0x5de6b8, 6.5, 18, 1.6);
  wallLight.position.set(0, 4.3, -8.8);
  scene.add(wallLight);

  const portalLight = new THREE.PointLight(0xffcf70, 5.5, 11, 1.6);
  portalLight.position.set(ADMIN_PORTAL_POS.x, 2.3, ADMIN_PORTAL_POS.z + 1.2);
  scene.add(portalLight);

  const hallLight = new THREE.PointLight(0x7ec8ff, 4.5, 20, 1.5);
  hallLight.position.set(0, 5.0, 2.5);
  scene.add(hallLight);

  const serverLight = new THREE.PointLight(0x4fc3f7, 4.2, 13, 1.6);
  serverLight.position.set(0, 3.0, 9.6);
  scene.add(serverLight);

  // Textures & Shared Materials
  const floorTex = createTileFloorTexture(maxAniso);
  const wallTex = createWallPanelTexture(maxAniso);
  disposables.push(floorTex, wallTex);

  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorTex,
    roughness: 0.42,
    metalness: 0.18,
  });
  const aisleMat = new THREE.MeshStandardMaterial({
    color: 0x1e3528,
    roughness: 0.55,
    metalness: 0.12,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: wallTex,
    roughness: 0.72,
    metalness: 0.15,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x101914,
    roughness: 0.85,
    metalness: 0.1,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x7e8e88,
    roughness: 0.28,
    metalness: 0.78,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x202825,
    roughness: 0.42,
    metalness: 0.58,
  });
  const deskTopMat = new THREE.MeshStandardMaterial({
    color: 0x27342e,
    roughness: 0.52,
    metalness: 0.14,
  });
  const deskPadMat = new THREE.MeshStandardMaterial({
    color: 0x13221a,
    roughness: 0.85,
    metalness: 0.05,
  });
  const chairFabricMat = new THREE.MeshStandardMaterial({
    color: 0x1f2d25,
    roughness: 0.78,
    metalness: 0.05,
  });
  const neonTrimMat = new THREE.MeshStandardMaterial({
    color: 0x6de38e,
    emissive: 0x3ec96b,
    emissiveIntensity: 1.15,
    roughness: 0.3,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xeed796,
    emissive: 0x7d6528,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.65,
  });
  const ceilingStripMat = new THREE.MeshStandardMaterial({
    color: 0xeffaf4,
    emissive: 0xc5f2dc,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  disposables.push(
    floorMat,
    aisleMat,
    wallMat,
    ceilingMat,
    steelMat,
    darkMetalMat,
    deskTopMat,
    deskPadMat,
    chairFabricMat,
    neonTrimMat,
    goldTrimMat,
    ceilingStripMat,
  );

  // Room Shell (Floor, Ceiling, 4 Walls, Raised Dais, Central Walkway Runner)
  const roomW = ADMIN_ROOM_HALF_W * 2;
  const roomD = ADMIN_ROOM_HALF_D * 2;

  const floorGeo = new THREE.PlaneGeometry(roomW, roomD);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  disposables.push(floorGeo);

  // Central runner strip offset +0.02m above floor to prevent Z-fighting
  const runnerGeo = new THREE.BoxGeometry(3.2, 0.02, 16.5);
  const runner = new THREE.Mesh(runnerGeo, aisleMat);
  runner.position.set(0, 0.02, 1.5);
  runner.receiveShadow = true;
  scene.add(runner);
  disposables.push(runnerGeo);

  // Raised Command Dais
  const daisGeo = new THREE.BoxGeometry(6.6, 0.16, 4.7);
  const dais = new THREE.Mesh(daisGeo, aisleMat);
  dais.position.set(0, 0.08, -9.25);
  dais.receiveShadow = true;
  scene.add(dais);
  const daisEdgeGeo = new THREE.BoxGeometry(6.66, 0.04, 0.06);
  const daisEdge = new THREE.Mesh(daisEdgeGeo, neonTrimMat);
  daisEdge.position.set(0, 0.16, -6.92);
  scene.add(daisEdge);
  disposables.push(daisGeo, daisEdgeGeo);

  // Ceiling + Lighting Diffuser Strips
  const ceilGeo = new THREE.PlaneGeometry(roomW, roomD);
  const ceil = new THREE.Mesh(ceilGeo, ceilingMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = ADMIN_ROOM_HEIGHT;
  scene.add(ceil);
  disposables.push(ceilGeo);

  const stripGeo = new THREE.BoxGeometry(0.32, 0.08, 19.0);
  disposables.push(stripGeo);
  for (const lx of [-8.0, 0, 8.0]) {
    const strip = new THREE.Mesh(stripGeo, ceilingStripMat);
    strip.position.set(lx, ADMIN_ROOM_HEIGHT - 0.06, 0);
    scene.add(strip);
  }

  // 4 Architectural Walls
  const frontWallGeo = new THREE.BoxGeometry(roomW, ADMIN_ROOM_HEIGHT, 0.4);
  const sideWallGeo = new THREE.BoxGeometry(0.4, ADMIN_ROOM_HEIGHT, roomD);
  disposables.push(frontWallGeo, sideWallGeo);

  const northWall = new THREE.Mesh(frontWallGeo, wallMat);
  northWall.position.set(0, ADMIN_ROOM_HEIGHT * 0.5, -ADMIN_ROOM_HALF_D - 0.2);
  const southWall = new THREE.Mesh(frontWallGeo, wallMat);
  southWall.position.set(0, ADMIN_ROOM_HEIGHT * 0.5, ADMIN_ROOM_HALF_D + 0.2);
  const westWall = new THREE.Mesh(sideWallGeo, wallMat);
  westWall.position.set(-ADMIN_ROOM_HALF_W - 0.2, ADMIN_ROOM_HEIGHT * 0.5, 0);
  const eastWall = new THREE.Mesh(sideWallGeo, wallMat);
  eastWall.position.set(ADMIN_ROOM_HALF_W + 0.2, ADMIN_ROOM_HEIGHT * 0.5, 0);
  scene.add(northWall, southWall, westWall, eastWall);

  // Corner structural columns for architectural depth
  const colGeo = new THREE.BoxGeometry(0.55, ADMIN_ROOM_HEIGHT, 0.55);
  disposables.push(colGeo);
  for (const cx of [-ADMIN_ROOM_HALF_W + 0.28, ADMIN_ROOM_HALF_W - 0.28]) {
    for (const cz of [-ADMIN_ROOM_HALF_D + 0.28, -2, 6, ADMIN_ROOM_HALF_D - 0.28]) {
      const col = new THREE.Mesh(colGeo, darkMetalMat);
      col.position.set(cx, ADMIN_ROOM_HEIGHT * 0.5, cz);
      scene.add(col);
    }
  }

  // Giant Main Radar Display Wall at front
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 640;
  wallCanvas.height = 280;
  const wallCtx = wallCanvas.getContext('2d')!;
  drawWallPanoramaCanvas(wallCtx, null);
  const wallScreenTex = new THREE.CanvasTexture(wallCanvas);
  wallScreenTex.colorSpace = THREE.SRGBColorSpace;
  wallScreenTex.anisotropy = maxAniso;
  const wallScreenMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: wallScreenTex,
    emissive: 0xffffff,
    emissiveMap: wallScreenTex,
    emissiveIntensity: 0.72,
    roughness: 0.22,
  });
  const wallFrameGeo = new THREE.BoxGeometry(10.8, 4.5, 0.18);
  const wallScreenGeo = new THREE.PlaneGeometry(10.4, 4.15);
  disposables.push(wallScreenTex, wallScreenMat, wallFrameGeo, wallScreenGeo);

  const wallScreenGroup = new THREE.Group();
  wallScreenGroup.position.set(0, 3.2, -ADMIN_ROOM_HALF_D + 0.15);
  const wallFrame = new THREE.Mesh(wallFrameGeo, darkMetalMat);
  const wallScreen = new THREE.Mesh(wallScreenGeo, wallScreenMat);
  wallScreen.position.z = 0.11;
  wallScreenGroup.add(wallFrame, wallScreen);
  scene.add(wallScreenGroup);

  // Master Command Desk (multi-part composite)
  const masterDeskGroup = new THREE.Group();
  masterDeskGroup.position.set(ADMIN_MASTER_DESK_POS.x, 0.16, ADMIN_MASTER_DESK_POS.z);
  const mdTopGeo = new THREE.BoxGeometry(3.6, 0.08, 1.05);
  const mdBodyGeo = new THREE.BoxGeometry(3.3, 0.74, 0.85);
  const mdSignTex = createSignTexture(
    'BAN CHI HUY ADMIN',
    '[E] Bang Dieu Khien · Phat Loa · Ban',
    '#102418',
    '#eed796',
    maxAniso,
  );
  const mdSignMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: mdSignTex,
    emissive: 0xffffff,
    emissiveMap: mdSignTex,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  const mdSignGeo = new THREE.PlaneGeometry(2.2, 0.58);
  const mdMonGeo = new THREE.BoxGeometry(1.1, 0.54, 0.05);
  disposables.push(mdTopGeo, mdBodyGeo, mdSignTex, mdSignMat, mdSignGeo, mdMonGeo);

  const mdBody = new THREE.Mesh(mdBodyGeo, darkMetalMat);
  mdBody.position.y = 0.37;
  mdBody.castShadow = true;
  const mdTop = new THREE.Mesh(mdTopGeo, deskTopMat);
  mdTop.position.y = 0.78;
  mdTop.castShadow = true;
  const mdFrontTrim = new THREE.Mesh(mdSignGeo, mdSignMat);
  mdFrontTrim.position.set(0, 0.4, 0.44);
  const mdCenterMon = new THREE.Mesh(mdMonGeo, steelMat);
  mdCenterMon.position.set(0, 1.12, -0.2);
  mdCenterMon.userData = { interactKind: 'master-desk' };
  interactables.push(mdCenterMon);
  masterDeskGroup.add(mdBody, mdTop, mdFrontTrim, mdCenterMon);
  scene.add(masterDeskGroup);

  // Portal to Map 1 (Núi Bà Đen)
  const portalGroup = new THREE.Group();
  portalGroup.position.set(ADMIN_PORTAL_POS.x, 0, ADMIN_PORTAL_POS.z);
  const pPillarGeo = new THREE.BoxGeometry(0.45, 3.2, 0.55);
  const pLintelGeo = new THREE.BoxGeometry(3.5, 0.55, 0.65);
  const pGateGeo = new THREE.PlaneGeometry(2.3, 2.75);
  const pSignTex = createSignTexture(
    'SANG MAP NUI BA DEN',
    '[E] Dich Chuyen Ra Nui 986m',
    '#2b2210',
    '#ffd875',
    maxAniso,
  );
  const pSignMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pSignTex,
    emissive: 0xffffff,
    emissiveMap: pSignTex,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const pSignGeo = new THREE.PlaneGeometry(2.6, 0.68);
  const pGateMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xf4aa42,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    roughness: 0.15,
  });
  disposables.push(pPillarGeo, pLintelGeo, pGateGeo, pSignTex, pSignMat, pSignGeo, pGateMat);

  const pLeft = new THREE.Mesh(pPillarGeo, goldTrimMat);
  pLeft.position.set(-1.38, 1.6, 0);
  const pRight = new THREE.Mesh(pPillarGeo, goldTrimMat);
  pRight.position.set(1.38, 1.6, 0);
  const pTop = new THREE.Mesh(pLintelGeo, darkMetalMat);
  pTop.position.set(0, 3.35, 0);
  const pSign = new THREE.Mesh(pSignGeo, pSignMat);
  pSign.position.set(0, 3.35, 0.35);
  const pGate = new THREE.Mesh(pGateGeo, pGateMat);
  pGate.position.set(0, 1.45, 0);
  pGate.userData = { interactKind: 'portal-mountain' };
  interactables.push(pGate);
  portalGroup.add(pLeft, pRight, pTop, pSign, pGate);
  scene.add(portalGroup);

  // Front-Right Security & Ban Kiosk
  const kioskGroup = new THREE.Group();
  kioskGroup.position.set(10.7, 0, -10.5);
  const kioskBaseGeo = new THREE.BoxGeometry(2.1, 1.25, 0.9);
  const kioskSignTex = createSignTexture(
    'KY LUAT & BAN',
    'Danh Sach Ban · Go Ban Nhanh',
    '#2a1116',
    '#fda4af',
    maxAniso,
  );
  const kioskSignMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: kioskSignTex,
    emissive: 0xffffff,
    emissiveMap: kioskSignTex,
    emissiveIntensity: 0.62,
    roughness: 0.25,
  });
  const kioskScreenGeo = new THREE.PlaneGeometry(1.9, 0.85);
  disposables.push(kioskBaseGeo, kioskSignTex, kioskSignMat, kioskScreenGeo);
  const kioskBase = new THREE.Mesh(kioskBaseGeo, darkMetalMat);
  kioskBase.position.y = 0.625;
  const kioskScreen = new THREE.Mesh(kioskScreenGeo, kioskSignMat);
  kioskScreen.position.set(0, 1.65, 0.12);
  kioskScreen.userData = { interactKind: 'master-desk' };
  interactables.push(kioskScreen);
  kioskGroup.add(kioskBase, kioskScreen);
  scene.add(kioskGroup);

  // Back Wall Server Rack Cabinets (multi-part composite)
  const rackCabinetGeo = new THREE.BoxGeometry(1.05, 2.55, 0.96);
  const rackDoorGeo = new THREE.BoxGeometry(0.92, 2.32, 0.04);
  const rackLedGeo = new THREE.BoxGeometry(0.06, 2.0, 0.03);
  const rackLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });
  disposables.push(rackCabinetGeo, rackDoorGeo, rackLedGeo, rackLedMat);

  for (const r of ADMIN_SERVER_RACK_POSITIONS) {
    const rackGroup = new THREE.Group();
    rackGroup.position.set(r.x, 0, r.z);
    const body = new THREE.Mesh(rackCabinetGeo, darkMetalMat);
    body.position.y = 1.275;
    body.castShadow = true;
    const door = new THREE.Mesh(rackDoorGeo, steelMat);
    door.position.set(0, 1.28, -0.49);
    const ledLeft = new THREE.Mesh(rackLedGeo, rackLedMat);
    ledLeft.position.set(-0.36, 1.28, -0.52);
    const ledRight = new THREE.Mesh(rackLedGeo, neonTrimMat);
    ledRight.position.set(0.36, 1.28, -0.52);
    rackGroup.add(body, door, ledLeft, ledRight);
    scene.add(rackGroup);
  }

  // Shared Geometries for 16 Workstations (low draw-call / memory footprint)
  const wsMatGeo = new THREE.BoxGeometry(1.68, 0.015, 0.88);
  const wsTopGeo = new THREE.BoxGeometry(1.72, 0.07, 0.9);
  const wsLegGeo = new THREE.BoxGeometry(0.07, 0.72, 0.76);
  const wsStandGeo = new THREE.BoxGeometry(0.14, 0.34, 0.1);
  const wsBezelGeo = new THREE.BoxGeometry(1.02, 0.62, 0.06);
  const wsScreenGeo = new THREE.PlaneGeometry(0.95, 0.56);
  const wsTowerGeo = new THREE.BoxGeometry(0.24, 0.48, 0.44);
  const wsTowerLedGeo = new THREE.BoxGeometry(0.03, 0.4, 0.03);
  const wsKbGeo = new THREE.BoxGeometry(0.46, 0.025, 0.16);
  const wsSeatGeo = new THREE.BoxGeometry(0.48, 0.08, 0.46);
  const wsBackGeo = new THREE.BoxGeometry(0.46, 0.52, 0.08);
  const wsPostGeo = new THREE.CylinderGeometry(0.04, 0.18, 0.42, 8);
  disposables.push(
    wsMatGeo,
    wsTopGeo,
    wsLegGeo,
    wsStandGeo,
    wsBezelGeo,
    wsScreenGeo,
    wsTowerGeo,
    wsTowerLedGeo,
    wsKbGeo,
    wsSeatGeo,
    wsBackGeo,
    wsPostGeo,
  );

  interface PcRuntimeDisplay {
    index: number;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    tex: THREE.CanvasTexture;
    towerLed: THREE.Mesh;
    lastSignature: string;
  }

  const pcDisplays: PcRuntimeDisplay[] = [];

  for (const slot of ADMIN_WORKSTATIONS) {
    const group = new THREE.Group();
    group.position.set(slot.x, 0, slot.z);
    group.rotation.y = slot.rotationY;

    // Anti-static mat (y=0.01 above floor)
    const deskMat = new THREE.Mesh(wsMatGeo, deskPadMat);
    deskMat.position.set(0, 0.015, 0);

    // Desk top + steel legs
    const top = new THREE.Mesh(wsTopGeo, deskTopMat);
    top.position.set(0, 0.74, 0);
    top.castShadow = true;
    top.receiveShadow = true;

    const legL = new THREE.Mesh(wsLegGeo, steelMat);
    legL.position.set(-0.76, 0.36, 0);
    const legR = new THREE.Mesh(wsLegGeo, steelMat);
    legR.position.set(0.76, 0.36, 0);

    // Monitor stand, chassis, and dynamic LCD screen facing local -Z
    const stand = new THREE.Mesh(wsStandGeo, steelMat);
    stand.position.set(0, 0.92, 0.28);
    const bezel = new THREE.Mesh(wsBezelGeo, darkMetalMat);
    bezel.position.set(0, 1.18, 0.22);

    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 256;
    screenCanvas.height = 160;
    const screenCtx = screenCanvas.getContext('2d')!;
    drawPcScreenCanvas(screenCtx, slot.code, null, false, 0);
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = maxAniso;

    const screenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: screenTex,
      emissive: 0xffffff,
      emissiveMap: screenTex,
      emissiveIntensity: 0.78,
      roughness: 0.18,
    });
    disposables.push(screenTex, screenMat);

    const screenMesh = new THREE.Mesh(wsScreenGeo, screenMat);
    screenMesh.position.set(0, 1.18, 0.185);
    screenMesh.rotation.y = Math.PI;
    screenMesh.userData = { interactKind: 'pc', stationIndex: slot.index };
    interactables.push(screenMesh);

    // RGB PC Tower on desk right
    const tower = new THREE.Mesh(wsTowerGeo, darkMetalMat);
    tower.position.set(0.64, 1.01, 0.1);
    const towerLedMat = new THREE.MeshStandardMaterial({
      color: 0x54b4d3,
      emissive: 0x3a92b5,
      emissiveIntensity: 1.0,
      roughness: 0.25,
    });
    disposables.push(towerLedMat);
    const towerLed = new THREE.Mesh(wsTowerLedGeo, towerLedMat);
    towerLed.position.set(0.64, 1.01, -0.125);

    // Keyboard
    const kb = new THREE.Mesh(wsKbGeo, darkMetalMat);
    kb.position.set(-0.08, 0.785, -0.08);

    // Ergonomic chair tucked cleanly inside collider
    const chairSeat = new THREE.Mesh(wsSeatGeo, chairFabricMat);
    chairSeat.position.set(-0.08, 0.44, -0.48);
    const chairBack = new THREE.Mesh(wsBackGeo, chairFabricMat);
    chairBack.position.set(-0.08, 0.72, -0.68);
    const chairPost = new THREE.Mesh(wsPostGeo, steelMat);
    chairPost.position.set(-0.08, 0.21, -0.48);

    group.add(
      deskMat,
      top,
      legL,
      legR,
      stand,
      bezel,
      screenMesh,
      tower,
      towerLed,
      kb,
      chairSeat,
      chairBack,
      chairPost,
    );
    scene.add(group);

    pcDisplays.push({
      index: slot.index,
      canvas: screenCanvas,
      ctx: screenCtx,
      tex: screenTex,
      towerLed,
      lastSignature: '',
    });
  }

  let lastDisplayRefreshAt = -10;
  let lastWallSignature = '';

  const updateVisuals = (
    elapsedSec: number,
    snapshot: AdminSnapshotPayload | null,
    highlightedPcIndex: number | null,
  ) => {
    // Animate portal pulse smoothly
    pGateMat.emissiveIntensity = 0.78 + Math.sin(elapsedSec * 2.5) * 0.16;

    // Throttle CanvasTexture repaints to ~2.5Hz for high Win 7 & SwiftShader FPS
    if (elapsedSec - lastDisplayRefreshAt < 0.38) return;
    lastDisplayRefreshAt = elapsedSec;

    const computers = snapshot?.computers ?? [];
    const wallSig = `${snapshot?.generatedAt ?? 0}:${computers.length}:${snapshot?.bans.length ?? 0}`;
    if (wallSig !== lastWallSignature) {
      lastWallSignature = wallSig;
      drawWallPanoramaCanvas(wallCtx, snapshot);
      wallScreenTex.needsUpdate = true;
    }

    const sweepTick = Math.floor(elapsedSec * 2.5);
    for (let i = 0; i < pcDisplays.length; i++) {
      const disp = pcDisplays[i];
      const pc = computers[i] ?? null;
      const isHighlighted = highlightedPcIndex === i;
      const sig = pc
        ? `${pc.peerId}:${pc.updatedAt}:${pc.rockHitsLanded}:${pc.rockHitsTaken}:${isHighlighted ? 1 : 0}`
        : `empty:${sweepTick % 8}:${isHighlighted ? 1 : 0}`;

      if (sig !== disp.lastSignature) {
        disp.lastSignature = sig;
        drawPcScreenCanvas(
          disp.ctx,
          ADMIN_WORKSTATIONS[i].code,
          pc,
          isHighlighted,
          (elapsedSec * 1.8 + i * 0.4) % (Math.PI * 2),
        );
        disp.tex.needsUpdate = true;
        const ledMat = disp.towerLed.material as THREE.MeshStandardMaterial;
        if (pc) {
          ledMat.color.setHex(0x6de38e);
          ledMat.emissive.setHex(0x3ec96b);
        } else {
          ledMat.color.setHex(0x54b4d3);
          ledMat.emissive.setHex(0x286f8c);
        }
      }
    }
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    scene,
    interactables,
    updateVisuals,
    dispose,
  };
}
