import * as THREE from 'three';
import {
  interpolatePlayerPose,
  type PlayerPoseSnapshot,
  type RemotePlayerInfo,
} from '../multiplayer/protocol';
import type { PlayerState, TourVehicleState } from './forestMath';

export interface PlayerAvatarHandle {
  root: THREE.Group;
  setColor: (colorHex: string) => void;
  triggerThrow: () => void;
  update: (player: PlayerState, visible: boolean, seatedInVehicle: boolean, elapsedSec: number, dt?: number) => void;
  dispose: () => void;
}

export interface RemotePlayerAvatarHandle {
  id: string;
  root: THREE.Group;
  setAppearance: (name: string, colorHex: string) => void;
  triggerThrow: () => void;
  triggerHitReaction: () => void;
  updateRemote: (targetPose: PlayerPoseSnapshot, dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

export interface TourVehicleMeshHandle {
  root: THREE.Group;
  update: (state: TourVehicleState, isNight: boolean) => void;
  dispose: () => void;
}

function drawNametagCanvas(
  canvas: HTMLCanvasElement,
  name: string,
  colorHex: string,
  badgeText?: string | null,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const label = badgeText ? `${badgeText} · ${name}` : name;
  ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
  const measured = Math.min(w - 64, Math.ceil(ctx.measureText(label).width));
  const pillW = Math.max(140, measured + 62);
  const pillH = 50;
  const x0 = (w - pillW) / 2;
  const y0 = (h - pillH) / 2;
  const r = 16;

  ctx.fillStyle = badgeText ? 'rgba(48, 28, 16, 0.92)' : 'rgba(18, 29, 20, 0.86)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x0, y0, pillW, pillH, r);
  } else {
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x0 + pillW - r, y0);
    ctx.quadraticCurveTo(x0 + pillW, y0, x0 + pillW, y0 + r);
    ctx.lineTo(x0 + pillW, y0 + pillH - r);
    ctx.quadraticCurveTo(x0 + pillW, y0 + pillH, x0 + pillW - r, y0 + pillH);
    ctx.lineTo(x0 + r, y0 + pillH);
    ctx.quadraticCurveTo(x0, y0 + pillH, x0, y0 + pillH - r);
    ctx.lineTo(x0, y0 + r);
    ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  }
  ctx.fill();

  ctx.strokeStyle = badgeText ? '#ffd27a' : colorHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Player color indicator dot
  ctx.fillStyle = badgeText ? '#ffd27a' : colorHex;
  ctx.beginPath();
  ctx.arc(x0 + 24, y0 + pillH / 2, 8, 0, Math.PI * 2);
  ctx.fill();

  // Nickname text
  ctx.fillStyle = badgeText ? '#fff3d2' : '#fbf7ec';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x0 + 42, y0 + pillH / 2 + 1, pillW - 56);
}

function createNametagSprite(name: string, colorHex: string): {
  sprite: THREE.Sprite;
  updateTag: (nextName: string, nextColor: string, badgeText?: string | null) => void;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 460;
  canvas.height = 84;
  drawNametagCanvas(canvas, name, colorHex, null);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.position.set(0, 2.22, 0);
  sprite.scale.set(2.05, 0.38, 1);
  sprite.renderOrder = 6;

  return {
    sprite,
    updateTag: (nextName: string, nextColor: string, badgeText?: string | null) => {
      drawNametagCanvas(canvas, nextName, nextColor, badgeText);
      texture.needsUpdate = true;
    },
    dispose: () => {
      texture.dispose();
      material.dispose();
    },
  };
}

function createExplorerRig(
  isSoftwareGl: boolean,
  contactShadowMat: THREE.MeshBasicMaterial,
  jacketColorHex: string,
) {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const shadowGeo = new THREE.PlaneGeometry(1.1, 1.1);
  shadowGeo.rotateX(-Math.PI / 2);
  disposables.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, contactShadowMat);
  shadow.position.y = 0.025;
  root.add(shadow);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6be9e, roughness: 0.72 });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jacketColorHex),
    roughness: 0.76,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x4b4238, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x2b221b, roughness: 0.7 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x9c6e44, roughness: 0.8 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xc29e67, roughness: 0.76 });
  const hatBandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jacketColorHex),
    roughness: 0.65,
  });
  disposables.push(skinMat, jacketMat, pantsMat, bootMat, packMat, hatMat, hatBandMat);

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  const legGeo = new THREE.CapsuleGeometry(0.085, 0.56, 5, 8);
  legGeo.translate(0, -0.34, 0);
  const bootGeo = new THREE.BoxGeometry(0.16, 0.14, 0.24);
  disposables.push(legGeo, bootGeo);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.13, 0.78, 0);
  const lLegM = new THREE.Mesh(legGeo, pantsMat);
  const lBootM = new THREE.Mesh(bootGeo, bootMat);
  lBootM.position.set(0, -0.71, -0.03);
  leftLeg.add(lLegM, lBootM);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.13, 0.78, 0);
  const rLegM = new THREE.Mesh(legGeo, pantsMat);
  const rBootM = new THREE.Mesh(bootGeo, bootMat);
  rBootM.position.set(0, -0.71, -0.03);
  rightLeg.add(rLegM, rBootM);
  bodyRig.add(leftLeg, rightLeg);

  const torsoGeo = new THREE.CapsuleGeometry(0.19, 0.38, 6, 10);
  const packGeo = new THREE.BoxGeometry(0.28, 0.36, 0.16);
  disposables.push(torsoGeo, packGeo);
  const torso = new THREE.Mesh(torsoGeo, jacketMat);
  torso.position.y = 1.08;
  torso.scale.set(1.05, 1.0, 0.78);
  torso.castShadow = !isSoftwareGl;

  const backpack = new THREE.Mesh(packGeo, packMat);
  backpack.position.set(0, 1.1, 0.21);
  backpack.castShadow = !isSoftwareGl;
  bodyRig.add(torso, backpack);

  const armGeo = new THREE.CapsuleGeometry(0.068, 0.44, 5, 8);
  armGeo.translate(0, -0.24, 0);
  const heldRockGeo = new THREE.DodecahedronGeometry(0.11, 0);
  const heldRockMat = new THREE.MeshStandardMaterial({ color: 0x7e7d78, roughness: 0.92, metalness: 0.04 });
  disposables.push(armGeo, heldRockGeo, heldRockMat);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.26, 1.28, 0);
  leftArm.add(new THREE.Mesh(armGeo, jacketMat));

  const rightArm = new THREE.Group();
  rightArm.position.set(0.26, 1.28, 0);
  rightArm.add(new THREE.Mesh(armGeo, jacketMat));

  const heldRock = new THREE.Mesh(heldRockGeo, heldRockMat);
  heldRock.position.set(0, -0.49, -0.05);
  heldRock.visible = false;
  rightArm.add(heldRock);
  bodyRig.add(leftArm, rightArm);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  const headGeo = new THREE.SphereGeometry(0.155, 10, 8);
  const hatBrimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.03, 12);
  const hatCrownGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.12, 10);
  const hatBandGeo = new THREE.CylinderGeometry(0.173, 0.173, 0.032, 10);
  disposables.push(headGeo, hatBrimGeo, hatCrownGeo, hatBandGeo);

  const headM = new THREE.Mesh(headGeo, skinMat);
  const hatBrim = new THREE.Mesh(hatBrimGeo, hatMat);
  hatBrim.position.y = 0.08;
  const hatCrown = new THREE.Mesh(hatCrownGeo, hatMat);
  hatCrown.position.y = 0.15;
  const hatBand = new THREE.Mesh(hatBandGeo, hatBandMat);
  hatBand.position.y = 0.108;
  headGroup.add(headM, hatBrim, hatCrown, hatBand);
  bodyRig.add(headGroup);

  for (const child of [lLegM, rLegM, lBootM, rBootM, headM, hatBrim]) {
    child.castShadow = !isSoftwareGl;
  }

  return {
    root,
    shadow,
    bodyRig,
    torso,
    backpack,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    heldRock,
    headGroup,
    jacketMat,
    hatBandMat,
    disposables,
  };
}

function computeThrowArmAngle(throwTimer: number, baseAngle: number): { angle: number; showRock: boolean } {
  if (throwTimer <= 0) return { angle: baseAngle, showRock: false };
  const progress = 1 - Math.max(0, Math.min(1, throwTimer / 0.44));
  if (progress < 0.35) {
    // Windup overhead
    const t = progress / 0.35;
    return { angle: baseAngle + t * 2.25, showRock: true };
  }
  // Whip forward & release
  const t = (progress - 0.35) / 0.65;
  const swing = 2.25 - Math.sin(t * Math.PI * 0.65) * 3.1;
  return { angle: baseAngle + swing * (1 - t * 0.35), showRock: progress < 0.48 };
}

export function buildPlayerAvatar(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  contactShadowMat: THREE.MeshBasicMaterial,
): PlayerAvatarHandle {
  const rig = createExplorerRig(isSoftwareGl, contactShadowMat, '#3b6043');
  scene.add(rig.root);
  let throwAnimTimer = 0;

  const setColor = (colorHex: string) => {
    rig.jacketMat.color.set(colorHex);
    rig.hatBandMat.color.set(colorHex);
  };

  const triggerThrow = () => {
    throwAnimTimer = 0.44;
  };

  const update = (
    player: PlayerState,
    visible: boolean,
    seatedInVehicle: boolean,
    elapsedSec: number,
    dt = 0.016,
  ) => {
    if (throwAnimTimer > 0) {
      throwAnimTimer = Math.max(0, throwAnimTimer - Math.min(0.05, Math.max(0, dt)));
    }
    rig.root.visible = visible;
    if (!visible) return;

    rig.root.position.set(player.x, player.y, player.z);
    rig.root.rotation.y = player.yaw;

    if (seatedInVehicle) {
      rig.shadow.visible = false;
      rig.bodyRig.position.y = -0.28;
      rig.bodyRig.scale.set(1, 1, 1);
      rig.torso.rotation.x = 0;
      rig.backpack.rotation.x = 0;
      rig.leftLeg.rotation.x = 1.38;
      rig.rightLeg.rotation.x = 1.38;
      rig.leftArm.rotation.x = 0.55;
      const armThrow = computeThrowArmAngle(throwAnimTimer, 0.55);
      rig.rightArm.rotation.x = armThrow.angle;
      rig.heldRock.visible = armThrow.showRock;
      rig.headGroup.rotation.x = player.pitch * 0.4;
      return;
    }

    rig.shadow.visible = !player.inWater;
    rig.bodyRig.scale.set(1, 1, 1);
    rig.bodyRig.position.y = player.crouching ? -0.34 : 0;
    rig.torso.rotation.x = player.crouching ? -0.22 : 0;
    rig.backpack.rotation.x = player.crouching ? -0.22 : 0;

    const speed = Math.hypot(player.vx, player.vz);
    const swing = player.grounded || player.inWater ? Math.min(0.85, speed * 0.12) : 0.35;
    const phase = player.inWater ? elapsedSec * 5.2 : player.stepDistance * 2.8;
    const crouchBend = player.crouching ? -0.45 : 0;

    rig.leftLeg.rotation.x = crouchBend + Math.sin(phase) * swing;
    rig.rightLeg.rotation.x = crouchBend - Math.sin(phase) * swing;
    rig.leftArm.rotation.x = (player.crouching ? -0.18 : 0) - Math.sin(phase) * swing * 0.85;
    const baseRightArm = (player.crouching ? -0.18 : 0) + Math.sin(phase) * swing * 0.85;
    const armThrow = computeThrowArmAngle(throwAnimTimer, baseRightArm);
    rig.rightArm.rotation.x = armThrow.angle;
    rig.heldRock.visible = armThrow.showRock;
    rig.headGroup.rotation.x = player.pitch * 0.35;
  };

  return {
    root: rig.root,
    setColor,
    triggerThrow,
    update,
    dispose: () => {
      scene.remove(rig.root);
      for (const item of rig.disposables) item.dispose();
    },
  };
}

export function buildRemotePlayerAvatar(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  contactShadowMat: THREE.MeshBasicMaterial,
  playerInfo: RemotePlayerInfo,
): RemotePlayerAvatarHandle {
  const rig = createExplorerRig(isSoftwareGl, contactShadowMat, playerInfo.color);
  const nametag = createNametagSprite(playerInfo.name, playerInfo.color);
  rig.root.add(nametag.sprite);
  scene.add(rig.root);

  let currentName = playerInfo.name;
  let currentColor = playerInfo.color;
  let smoothedPose: PlayerPoseSnapshot = { ...playerInfo.pose };
  let walkPhase = 0;
  let throwAnimTimer = 0;
  let hitWobbleTimer = 0;
  let badgeTimer = 0;
  let activeBadge: string | null = null;
  let lastRenderedBadge: string | null = null;

  rig.root.position.set(smoothedPose.x, smoothedPose.y, smoothedPose.z);
  rig.root.rotation.y = smoothedPose.yaw;

  const refreshNametag = () => {
    nametag.updateTag(currentName, currentColor, activeBadge);
    lastRenderedBadge = activeBadge;
  };

  const setAppearance = (name: string, colorHex: string) => {
    if (name === currentName && colorHex === currentColor) return;
    currentName = name;
    currentColor = colorHex;
    rig.jacketMat.color.set(colorHex);
    rig.hatBandMat.color.set(colorHex);
    refreshNametag();
  };

  const triggerThrow = () => {
    throwAnimTimer = 0.44;
    activeBadge = '🪨 Ném đá';
    badgeTimer = 1.65;
    refreshNametag();
  };

  const triggerHitReaction = () => {
    hitWobbleTimer = 0.55;
    activeBadge = '💥 Trúng đá!';
    badgeTimer = 1.45;
    refreshNametag();
  };

  const updateRemote = (targetPose: PlayerPoseSnapshot, dt: number, elapsedSec: number) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    if (throwAnimTimer > 0) {
      throwAnimTimer = Math.max(0, throwAnimTimer - safeDt);
    }
    if (hitWobbleTimer > 0) {
      hitWobbleTimer = Math.max(0, hitWobbleTimer - safeDt);
    }
    if (badgeTimer > 0) {
      badgeTimer = Math.max(0, badgeTimer - safeDt);
      if (badgeTimer === 0) {
        activeBadge = null;
      }
    }
    if (activeBadge !== lastRenderedBadge) {
      refreshNametag();
    }

    const prevX = smoothedPose.x;
    const prevZ = smoothedPose.z;
    smoothedPose = interpolatePlayerPose(smoothedPose, targetPose, dt);

    const hitHop = hitWobbleTimer > 0 ? Math.sin((hitWobbleTimer / 0.55) * Math.PI) * 0.28 : 0;
    const hitTilt = hitWobbleTimer > 0 ? Math.sin(hitWobbleTimer * 28) * 0.22 * (hitWobbleTimer / 0.55) : 0;

    rig.root.position.set(smoothedPose.x, smoothedPose.y + hitHop, smoothedPose.z);
    rig.root.rotation.y = smoothedPose.yaw;
    rig.bodyRig.rotation.z = hitTilt;

    const stepDist = Math.hypot(smoothedPose.x - prevX, smoothedPose.z - prevZ);
    const speed = Math.max(stepDist / Math.max(0.005, dt), Math.hypot(smoothedPose.vx, smoothedPose.vz));

    if (smoothedPose.ridingVehicle) {
      rig.shadow.visible = false;
      rig.bodyRig.position.y = -0.28;
      rig.torso.rotation.x = 0;
      rig.backpack.rotation.x = 0;
      rig.leftLeg.rotation.x = 1.38;
      rig.rightLeg.rotation.x = 1.38;
      rig.leftArm.rotation.x = 0.55;
      const armThrow = computeThrowArmAngle(throwAnimTimer, 0.55);
      rig.rightArm.rotation.x = armThrow.angle;
      rig.heldRock.visible = armThrow.showRock;
      rig.headGroup.rotation.x = smoothedPose.pitch * 0.4;
      nametag.sprite.position.y = 1.98;
      return;
    }

    rig.shadow.visible = !smoothedPose.inWater;
    rig.bodyRig.position.y = smoothedPose.crouching ? -0.34 : 0;
    rig.torso.rotation.x = smoothedPose.crouching ? -0.22 : 0;
    rig.backpack.rotation.x = smoothedPose.crouching ? -0.22 : 0;
    nametag.sprite.position.y = smoothedPose.crouching ? 1.88 : 2.22;

    walkPhase += stepDist * 2.8;
    const swing = smoothedPose.grounded || smoothedPose.inWater ? Math.min(0.85, speed * 0.14) : 0.38;
    const phase = smoothedPose.inWater ? elapsedSec * 5.2 : walkPhase;
    const crouchBend = smoothedPose.crouching ? -0.45 : 0;

    rig.leftLeg.rotation.x = crouchBend + Math.sin(phase) * swing;
    rig.rightLeg.rotation.x = crouchBend - Math.sin(phase) * swing;
    rig.leftArm.rotation.x = (smoothedPose.crouching ? -0.18 : 0) - Math.sin(phase) * swing * 0.85;
    const baseRightArm = (smoothedPose.crouching ? -0.18 : 0) + Math.sin(phase) * swing * 0.85;
    const armThrow = computeThrowArmAngle(throwAnimTimer, baseRightArm);
    rig.rightArm.rotation.x = armThrow.angle;
    rig.heldRock.visible = armThrow.showRock;
    rig.headGroup.rotation.x = smoothedPose.pitch * 0.35;
  };

  return {
    id: playerInfo.id,
    root: rig.root,
    setAppearance,
    triggerThrow,
    triggerHitReaction,
    updateRemote,
    dispose: () => {
      scene.remove(rig.root);
      nametag.dispose();
      for (const item of rig.disposables) item.dispose();
    },
  };
}

export function buildTourVehicleMesh(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  woodMat: THREE.Material,
  darkWoodMat: THREE.Material,
  brassMat: THREE.Material,
  contactShadowMat: THREE.MeshBasicMaterial,
): TourVehicleMeshHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3f5e42, roughness: 0.45, metalness: 0.25 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x202221, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc9c2b2, roughness: 0.35, metalness: 0.65 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.78 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xe3d6b8, roughness: 0.85 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d4,
    emissive: 0xffd382,
    emissiveIntensity: 0.6,
    roughness: 0.25,
  });
  disposables.push(bodyMat, tireMat, rimMat, seatMat, canopyMat, lampMat);

  const shadowGeo = new THREE.PlaneGeometry(3.1, 4.4);
  shadowGeo.rotateX(-Math.PI / 2);
  disposables.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, contactShadowMat);
  shadow.position.y = 0.03;
  root.add(shadow);

  const chassisTilt = new THREE.Group();
  root.add(chassisTilt);

  const tileUv = (geo: THREE.BufferGeometry, uScale: number, vScale: number) => {
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
    }
    uv.needsUpdate = true;
    return geo;
  };

  // Lower frame + wooden flatbed floor (with tiled wood grain UVs so long planks look crisp)
  const frameGeo = tileUv(new THREE.BoxGeometry(1.78, 0.22, 3.25), 2.2, 2.2);
  const floorGeo = tileUv(new THREE.BoxGeometry(1.56, 0.08, 2.55), 2.0, 2.0);
  const hoodGeo = new THREE.BoxGeometry(1.68, 0.56, 0.98);
  const sideGeo = tileUv(new THREE.BoxGeometry(0.12, 0.48, 2.15), 2.0, 1.0);
  const dashGeo = tileUv(new THREE.BoxGeometry(1.56, 0.42, 0.26), 1.5, 1.0);
  const seatGeo = new THREE.BoxGeometry(1.38, 0.16, 0.46);
  const frontBackGeo = new THREE.BoxGeometry(1.38, 0.36, 0.12);
  const backGeo = new THREE.BoxGeometry(1.38, 0.48, 0.14);
  const pillarGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.66, 7);
  const roofGeo = new THREE.BoxGeometry(1.74, 0.09, 2.35);
  const lampGeo = new THREE.CylinderGeometry(0.1, 0.11, 0.12, 10);
  lampGeo.rotateX(Math.PI / 2);
  const steerGeo = new THREE.TorusGeometry(0.17, 0.025, 6, 14);
  disposables.push(
    frameGeo,
    floorGeo,
    hoodGeo,
    sideGeo,
    dashGeo,
    seatGeo,
    frontBackGeo,
    backGeo,
    pillarGeo,
    roofGeo,
    lampGeo,
    steerGeo,
  );

  const frame = new THREE.Mesh(frameGeo, darkWoodMat);
  frame.position.set(0, 0.42, 0);
  const floor = new THREE.Mesh(floorGeo, woodMat);
  floor.position.set(0, 0.55, -0.25);
  const hood = new THREE.Mesh(hoodGeo, bodyMat);
  hood.position.set(0, 0.78, 1.12);
  const sideL = new THREE.Mesh(sideGeo, woodMat);
  sideL.position.set(-0.82, 0.76, -0.35);
  const sideR = new THREE.Mesh(sideGeo, woodMat);
  sideR.position.set(0.82, 0.76, -0.35);
  const dash = new THREE.Mesh(dashGeo, darkWoodMat);
  dash.position.set(0, 0.85, 0.58);

  // Two padded benches (front driver + rear scenic passenger)
  const frontSeat = new THREE.Mesh(seatGeo, seatMat);
  frontSeat.position.set(0, 0.72, 0.05);
  const frontBack = new THREE.Mesh(frontBackGeo, seatMat);
  frontBack.position.set(0, 0.9, -0.18);
  const rearSeat = new THREE.Mesh(seatGeo, seatMat);
  rearSeat.position.set(0, 0.76, -0.92);
  const rearBack = new THREE.Mesh(backGeo, seatMat);
  rearBack.position.set(0, 1.0, -1.18);

  // Brass canopy pillars & canvas roof (generous headroom above seated passenger)
  for (const px of [-0.78, 0.78]) {
    for (const pz of [0.58, -1.32]) {
      const pil = new THREE.Mesh(pillarGeo, brassMat);
      pil.position.set(px, 1.63, pz);
      chassisTilt.add(pil);
    }
  }
  const roof = new THREE.Mesh(roofGeo, canopyMat);
  roof.position.set(0, 2.46, -0.36);

  // Headlights
  for (const sx of [-0.56, 0.56]) {
    const hl = new THREE.Mesh(lampGeo, lampMat);
    hl.position.set(sx, 0.82, 1.62);
    chassisTilt.add(hl);
  }

  // Steering wheel
  const steeringWheel = new THREE.Mesh(steerGeo, darkWoodMat);
  steeringWheel.position.set(-0.36, 1.06, 0.42);
  steeringWheel.rotation.x = -0.55;
  chassisTilt.add(steeringWheel);

  for (const part of [frame, floor, hood, sideL, sideR, dash, frontSeat, frontBack, rearSeat, rearBack, roof]) {
    part.castShadow = !isSoftwareGl;
    part.receiveShadow = true;
    chassisTilt.add(part);
  }

  // 4 Rotating Wheels (front two steer + spin, rear two spin)
  const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.25, 10);
  rimGeo.rotateZ(Math.PI / 2);
  disposables.push(tireGeo, rimGeo);

  const wheelSteerPivots: THREE.Group[] = [];
  const wheelSpinMeshes: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, boolean]> = [
    [-0.92, 1.08, true],
    [0.92, 1.08, true],
    [-0.92, -1.04, false],
    [0.92, -1.04, false],
  ];

  for (const [wx, wz, isFront] of wheelCoords) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, 0.36, wz);
    const spinGrp = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    tire.castShadow = !isSoftwareGl;
    spinGrp.add(tire, rim);
    steerPivot.add(spinGrp);
    root.add(steerPivot);
    if (isFront) wheelSteerPivots.push(steerPivot);
    wheelSpinMeshes.push(spinGrp);
  }

  scene.add(root);

  const update = (state: TourVehicleState, isNight: boolean) => {
    root.position.set(state.x, state.y, state.z);
    root.rotation.order = 'YXZ';
    root.rotation.y = state.yaw;
    chassisTilt.rotation.x = state.pitch;
    chassisTilt.rotation.z = state.roll;

    for (const sp of wheelSteerPivots) {
      sp.rotation.y = state.steerAngle;
    }
    for (const wm of wheelSpinMeshes) {
      wm.rotation.x = state.wheelRot;
    }
    steeringWheel.rotation.z = -state.steerAngle * 2.2;
    lampMat.emissiveIntensity = isNight ? 2.4 : 0.45;
  };

  return {
    root,
    update,
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
