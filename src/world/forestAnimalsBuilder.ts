import * as THREE from 'three';
import { groundHeightAt } from './forestMath';
import type { AnimalSpecies, AnimalState } from './forestWildlife';

interface LegAssembly {
  hipPivot: THREE.Group;
  kneePivot: THREE.Group;
}

interface AnimalRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoMesh: THREE.Mesh;
  headPivot: THREE.Group;
  earLeft: THREE.Object3D;
  earRight: THREE.Object3D;
  tailSegments: THREE.Group[];
  legs: LegAssembly[];
  treatMesh: THREE.Mesh;
}

export interface WildlifeSceneSystem {
  spawnHearts: (x: number, y: number, z: number, count?: number) => void;
  update: (animals: readonly AnimalState[], elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

function buildAnimalRig(
  species: AnimalSpecies,
  isSoftwareGl: boolean,
  contactShadowMat: THREE.MeshBasicMaterial,
  disposables: Array<{ dispose: () => void }>,
): AnimalRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const headPivot = new THREE.Group();
  root.add(bodyPivot);

  const shadowGeo = new THREE.PlaneGeometry(1.3, 1.3);
  shadowGeo.rotateX(-Math.PI / 2);
  disposables.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, contactShadowMat);
  shadow.position.y = 0.025;
  root.add(shadow);

  const palette: Record<
    AnimalSpecies,
    {
      coat: number;
      belly: number;
      accent: number;
      earInner: number;
      nose: number;
      legUpper: number;
      legLower: number;
      bodyLen: number;
      bodyR: number;
    }
  > = {
    dog: {
      coat: 0xd3984d,
      belly: 0xf4e2c6,
      accent: 0x356488,
      earInner: 0xb97a4b,
      nose: 0x1d1714,
      legUpper: 0.21,
      legLower: 0.19,
      bodyLen: 0.72,
      bodyR: 0.21,
    },
    cat: {
      coat: 0xe3c29c,
      belly: 0xf9f2e7,
      accent: 0x5c4333,
      earInner: 0xeb9da8,
      nose: 0xdf8896,
      legUpper: 0.14,
      legLower: 0.13,
      bodyLen: 0.5,
      bodyR: 0.14,
    },
    fox: {
      coat: 0xd85e24,
      belly: 0xf8f0e4,
      accent: 0x211c19,
      earInner: 0xd49c7e,
      nose: 0x161311,
      legUpper: 0.19,
      legLower: 0.17,
      bodyLen: 0.64,
      bodyR: 0.17,
    },
    tiger: {
      coat: 0xe38428,
      belly: 0xf8ecda,
      accent: 0x1c1714,
      earInner: 0xc27b56,
      nose: 0xbf6862,
      legUpper: 0.27,
      legLower: 0.24,
      bodyLen: 1.04,
      bodyR: 0.27,
    },
    deer: {
      coat: 0xb6804d,
      belly: 0xf3e8d4,
      accent: 0xf8f2e4,
      earInner: 0xdab090,
      nose: 0x201a16,
      legUpper: 0.32,
      legLower: 0.3,
      bodyLen: 0.82,
      bodyR: 0.22,
    },
    rabbit: {
      coat: 0xf1ece3,
      belly: 0xffffff,
      accent: 0xf2b5c4,
      earInner: 0xf0a6b8,
      nose: 0xe38f9f,
      legUpper: 0.1,
      legLower: 0.08,
      bodyLen: 0.38,
      bodyR: 0.15,
    },
  };
  const cfg = palette[species];

  const coatMat = new THREE.MeshStandardMaterial({ color: cfg.coat, roughness: 0.86, metalness: 0.02 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: cfg.belly, roughness: 0.9, metalness: 0.01 });
  const accentMat = new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.78, metalness: 0.04 });
  const earInnerMat = new THREE.MeshStandardMaterial({ color: cfg.earInner, roughness: 0.72, metalness: 0.01 });
  const noseMat = new THREE.MeshStandardMaterial({ color: cfg.nose, roughness: 0.22, metalness: 0.1 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x141311, roughness: 0.08, metalness: 0.18 });
  const eyeGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(coatMat, bellyMat, accentMat, earInnerMat, noseMat, eyeMat, eyeGlintMat);

  const legTotal = cfg.legUpper + cfg.legLower;
  const hipY = legTotal * 0.92 + cfg.bodyR * 0.68;

  // Sculpted ribcage + muscular haunch
  const torsoGeo = new THREE.CapsuleGeometry(cfg.bodyR, cfg.bodyLen * 0.62, 8, 12);
  torsoGeo.rotateX(Math.PI / 2);
  disposables.push(torsoGeo);
  const torsoMesh = new THREE.Mesh(torsoGeo, coatMat);
  torsoMesh.position.y = hipY;
  torsoMesh.scale.set(0.92, 1.0, 1.0);
  torsoMesh.castShadow = !isSoftwareGl;
  torsoMesh.receiveShadow = true;
  bodyPivot.add(torsoMesh);

  // Chest puff & soft underbelly
  const chestGeo = new THREE.SphereGeometry(cfg.bodyR * 0.86, 12, 10);
  disposables.push(chestGeo);
  const chest = new THREE.Mesh(chestGeo, bellyMat);
  chest.position.set(0, hipY - cfg.bodyR * 0.14, cfg.bodyLen * 0.27);
  chest.scale.set(0.84, 0.92, 0.95);
  bodyPivot.add(chest);

  const haunchGeo = new THREE.SphereGeometry(cfg.bodyR * 0.94, 10, 8);
  disposables.push(haunchGeo);
  const haunch = new THREE.Mesh(haunchGeo, coatMat);
  haunch.position.set(0, hipY - 0.02, -cfg.bodyLen * 0.26);
  haunch.scale.set(0.92, 0.96, 1.05);
  bodyPivot.add(haunch);

  // Tapered muscular neck connecting torso to head
  const neckLen = species === 'deer' ? 0.38 : cfg.bodyR * 1.15;
  const neckGeo = new THREE.CylinderGeometry(cfg.bodyR * 0.56, cfg.bodyR * 0.74, neckLen, 10);
  disposables.push(neckGeo);
  const neck = new THREE.Mesh(neckGeo, coatMat);
  neck.position.set(0, hipY + cfg.bodyR * 0.52, cfg.bodyLen * 0.36);
  neck.rotation.x = species === 'deer' ? 0.38 : 0.62;
  bodyPivot.add(neck);

  // Detailed markings
  if (species === 'dog') {
    const collarGeo = new THREE.TorusGeometry(cfg.bodyR * 0.65, 0.032, 6, 14);
    collarGeo.rotateX(Math.PI / 2);
    const tagGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.015, 8);
    tagGeo.rotateX(Math.PI / 2);
    const tagMat = new THREE.MeshStandardMaterial({ color: 0xe6be5a, metalness: 0.7, roughness: 0.25 });
    disposables.push(collarGeo, tagGeo, tagMat);
    const collar = new THREE.Mesh(collarGeo, accentMat);
    collar.position.set(0, hipY + cfg.bodyR * 0.38, cfg.bodyLen * 0.36);
    const tag = new THREE.Mesh(tagGeo, tagMat);
    tag.position.set(0, hipY + cfg.bodyR * 0.24, cfg.bodyLen * 0.49);
    bodyPivot.add(collar, tag);
  } else if (species === 'tiger') {
    const stripeGeo = new THREE.TorusGeometry(cfg.bodyR * 0.97, 0.028, 5, 14);
    disposables.push(stripeGeo);
    for (const sz of [-0.3, -0.15, 0.0, 0.15, 0.28]) {
      const st = new THREE.Mesh(stripeGeo, accentMat);
      st.position.set(0, hipY, sz);
      st.scale.set(0.95, 1.02, 0.58);
      bodyPivot.add(st);
    }
  } else if (species === 'deer') {
    const spotGeo = new THREE.SphereGeometry(0.034, 6, 5);
    disposables.push(spotGeo);
    for (const [sx, sy, sz] of [
      [-0.16, 0.13, -0.14],
      [0.16, 0.11, 0.08],
      [-0.14, 0.1, 0.16],
      [0.14, 0.14, -0.18],
      [-0.11, 0.16, 0.0],
      [0.12, 0.08, 0.22],
    ]) {
      const sp = new THREE.Mesh(spotGeo, accentMat);
      sp.position.set(sx, hipY + sy, sz);
      bodyPivot.add(sp);
    }
  } else if (species === 'cat') {
    const patchGeo = new THREE.SphereGeometry(cfg.bodyR * 0.7, 8, 6);
    disposables.push(patchGeo);
    const p1 = new THREE.Mesh(patchGeo, accentMat);
    p1.position.set(0.04, hipY + 0.04, -0.08);
    p1.scale.set(0.85, 0.72, 1.2);
    const p2 = new THREE.Mesh(patchGeo, bellyMat);
    p2.position.set(-0.04, hipY + 0.02, 0.1);
    p2.scale.set(0.75, 0.65, 0.9);
    bodyPivot.add(p1, p2);
  }

  // Head & Face Sculpt
  const headSize = species === 'rabbit' ? 0.132 : cfg.bodyR * 0.82;
  const headZ = cfg.bodyLen * 0.46 + (species === 'deer' ? 0.08 : 0.04);
  const headY = species === 'deer' ? hipY + cfg.bodyR * 1.65 : hipY + cfg.bodyR * 0.98;
  headPivot.position.set(0, headY, headZ);

  const skullGeo = new THREE.SphereGeometry(headSize, 12, 10);
  disposables.push(skullGeo);
  const skull = new THREE.Mesh(skullGeo, coatMat);
  skull.scale.set(0.95, 0.9, 1.06);
  skull.castShadow = !isSoftwareGl;
  headPivot.add(skull);

  // Cheek ruffs (especially visible on tiger, fox, cat)
  const cheekGeo = new THREE.SphereGeometry(headSize * 0.56, 8, 6);
  disposables.push(cheekGeo);
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(cheekGeo, species === 'fox' || species === 'tiger' ? bellyMat : coatMat);
    cheek.position.set(side * headSize * 0.52, -headSize * 0.2, headSize * 0.18);
    cheek.scale.set(0.85, 0.72, 0.9);
    headPivot.add(cheek);
  }

  // Sculpted Snout Bridge + Lower Jaw + Wet Nose
  const snoutLen = species === 'fox' ? headSize * 1.15 : species === 'rabbit' ? headSize * 0.45 : headSize * 0.85;
  const snoutGeo = new THREE.CapsuleGeometry(headSize * 0.36, snoutLen * 0.5, 6, 8);
  snoutGeo.rotateX(Math.PI / 2);
  disposables.push(snoutGeo);
  const snout = new THREE.Mesh(snoutGeo, species === 'fox' || species === 'tiger' ? bellyMat : coatMat);
  snout.position.set(0, -headSize * 0.2, headSize * 0.78);
  snout.scale.set(0.92, 0.78, 1.0);
  headPivot.add(snout);

  const noseGeo = new THREE.SphereGeometry(headSize * 0.17, 8, 6);
  disposables.push(noseGeo);
  const nose = new THREE.Mesh(noseGeo, noseMat);
  nose.position.set(0, -headSize * 0.12, headSize * 0.82 + snoutLen * 0.44);
  nose.scale.set(1.1, 0.82, 0.8);
  headPivot.add(nose);

  // Glossy Eyes + Catchlight Glint
  const eyeGeo = new THREE.SphereGeometry(headSize * 0.145, 8, 6);
  const glintGeo = new THREE.SphereGeometry(headSize * 0.045, 5, 4);
  disposables.push(eyeGeo, glintGeo);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * headSize * 0.48, headSize * 0.18, headSize * 0.74);
    const glint = new THREE.Mesh(glintGeo, eyeGlintMat);
    glint.position.set(side * headSize * 0.45, headSize * 0.22, headSize * 0.86);
    headPivot.add(eye, glint);
  }

  // Detailed Ears & Antlers
  const earLeft = new THREE.Group();
  const earRight = new THREE.Group();
  headPivot.add(earLeft, earRight);

  if (species === 'dog') {
    const earGeo = new THREE.CapsuleGeometry(0.038, 0.12, 4, 6);
    disposables.push(earGeo);
    for (const [grp, side] of [
      [earLeft, -1],
      [earRight, 1],
    ] as const) {
      grp.position.set(side * headSize * 0.82, headSize * 0.28, -0.02);
      const ear = new THREE.Mesh(earGeo, coatMat);
      ear.position.set(0, -0.08, 0);
      ear.rotation.z = side * 0.25;
      grp.add(ear);
    }
  } else if (species === 'rabbit') {
    const earOuterGeo = new THREE.CapsuleGeometry(0.034, 0.19, 4, 6);
    const earInnerGeo = new THREE.CapsuleGeometry(0.018, 0.15, 4, 5);
    disposables.push(earOuterGeo, earInnerGeo);
    for (const [grp, side] of [
      [earLeft, -1],
      [earRight, 1],
    ] as const) {
      grp.position.set(side * headSize * 0.42, headSize * 0.78, -0.03);
      const outer = new THREE.Mesh(earOuterGeo, coatMat);
      outer.position.y = 0.11;
      const inner = new THREE.Mesh(earInnerGeo, earInnerMat);
      inner.position.set(0, 0.11, 0.016);
      grp.rotation.z = -side * 0.14;
      grp.rotation.x = -0.12;
      grp.add(outer, inner);
    }
  } else {
    const earOuterGeo = new THREE.ConeGeometry(headSize * 0.34, headSize * 0.66, 5);
    const earInnerGeo = new THREE.ConeGeometry(headSize * 0.18, headSize * 0.44, 4);
    disposables.push(earOuterGeo, earInnerGeo);
    for (const [grp, side] of [
      [earLeft, -1],
      [earRight, 1],
    ] as const) {
      grp.position.set(side * headSize * 0.56, headSize * 0.68, -0.04);
      const outer = new THREE.Mesh(earOuterGeo, species === 'fox' ? accentMat : coatMat);
      outer.position.y = headSize * 0.26;
      const inner = new THREE.Mesh(earInnerGeo, earInnerMat);
      inner.position.set(0, headSize * 0.24, headSize * 0.1);
      grp.rotation.z = -side * 0.26;
      grp.add(outer, inner);
    }
    if (species === 'deer') {
      const antStemGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.32, 6);
      const antForkGeo = new THREE.CylinderGeometry(0.011, 0.015, 0.16, 5);
      disposables.push(antStemGeo, antForkGeo);
      for (const side of [-1, 1]) {
        const ant = new THREE.Group();
        ant.position.set(side * headSize * 0.38, headSize * 0.85, -0.06);
        ant.rotation.z = -side * 0.34;
        const stem = new THREE.Mesh(antStemGeo, bellyMat);
        stem.position.y = 0.16;
        const fork = new THREE.Mesh(antForkGeo, bellyMat);
        fork.position.set(side * 0.05, 0.22, 0.04);
        fork.rotation.z = -side * 0.55;
        fork.rotation.x = 0.35;
        ant.add(stem, fork);
        headPivot.add(ant);
      }
    }
  }
  bodyPivot.add(headPivot);

  // 4 Two-Jointed Articulated Legs (Upper Thigh + Lower Shin + Paw)
  const legs: LegAssembly[] = [];
  const upperGeo = new THREE.CapsuleGeometry(cfg.bodyR * 0.23, cfg.legUpper * 0.72, 5, 8);
  upperGeo.translate(0, -cfg.legUpper * 0.48, 0);
  const lowerGeo = new THREE.CapsuleGeometry(cfg.bodyR * 0.16, cfg.legLower * 0.75, 5, 8);
  lowerGeo.translate(0, -cfg.legLower * 0.5, 0);
  const pawGeo = new THREE.SphereGeometry(cfg.bodyR * 0.21, 7, 6);
  disposables.push(upperGeo, lowerGeo, pawGeo);

  const legPositions: Array<[number, number]> = [
    [-cfg.bodyR * 0.54, cfg.bodyLen * 0.28],
    [cfg.bodyR * 0.54, cfg.bodyLen * 0.28],
    [-cfg.bodyR * 0.54, -cfg.bodyLen * 0.28],
    [cfg.bodyR * 0.54, -cfg.bodyLen * 0.28],
  ];
  for (const [lx, lz] of legPositions) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(lx, legTotal * 0.96, lz);
    const upperMesh = new THREE.Mesh(upperGeo, coatMat);
    upperMesh.castShadow = !isSoftwareGl;

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -cfg.legUpper * 0.92, 0);
    const lowerMat = species === 'fox' ? accentMat : species === 'cat' ? bellyMat : coatMat;
    const lowerMesh = new THREE.Mesh(lowerGeo, lowerMat);
    lowerMesh.castShadow = !isSoftwareGl;

    const pawMesh = new THREE.Mesh(pawGeo, species === 'fox' ? accentMat : bellyMat);
    pawMesh.position.set(0, -cfg.legLower * 0.92, 0.02);
    pawMesh.scale.set(0.95, 0.65, 1.25);

    kneePivot.add(lowerMesh, pawMesh);
    hipPivot.add(upperMesh, kneePivot);
    bodyPivot.add(hipPivot);
    legs.push({ hipPivot, kneePivot });
  }

  // Multi-Segment Expressive Tail
  const tailSegments: THREE.Group[] = [];
  const tailRoot = new THREE.Group();
  tailRoot.position.set(0, hipY + cfg.bodyR * 0.22, -cfg.bodyLen * 0.48);
  bodyPivot.add(tailRoot);
  tailSegments.push(tailRoot);

  if (species === 'rabbit' || species === 'deer') {
    const puffGeo = new THREE.SphereGeometry(cfg.bodyR * 0.36, 7, 6);
    disposables.push(puffGeo);
    const puff = new THREE.Mesh(puffGeo, bellyMat);
    puff.position.z = -0.05;
    tailRoot.add(puff);
  } else {
    const segLen = species === 'tiger' ? 0.22 : species === 'cat' ? 0.16 : 0.14;
    const segR = species === 'fox' ? 0.068 : 0.036;
    const segGeo = new THREE.CapsuleGeometry(segR, segLen, 5, 7);
    segGeo.translate(0, segLen * 0.55, 0);
    disposables.push(segGeo);

    let parent: THREE.Group = tailRoot;
    for (let s = 0; s < 3; s++) {
      const segPivot = new THREE.Group();
      if (s > 0) segPivot.position.set(0, segLen * 0.9, 0);
      else segPivot.rotation.x = -0.95;
      const isWhiteTip = species === 'fox' && s === 2;
      const isBlackTip = (species === 'tiger' || species === 'cat') && s === 2;
      const segMesh = new THREE.Mesh(
        segGeo,
        isWhiteTip ? bellyMat : isBlackTip ? accentMat : coatMat,
      );
      segMesh.scale.setScalar(1 - s * 0.15);
      segPivot.add(segMesh);
      parent.add(segPivot);
      tailSegments.push(segPivot);
      parent = segPivot;
    }
  }

  // Treat crumb mesh
  const treatGeo = new THREE.DodecahedronGeometry(0.11, 0);
  const treatMat = new THREE.MeshStandardMaterial({ color: 0xf4bd5a, roughness: 0.6 });
  disposables.push(treatGeo, treatMat);
  const treatMesh = new THREE.Mesh(treatGeo, treatMat);
  treatMesh.visible = false;

  return {
    root,
    bodyPivot,
    torsoMesh,
    headPivot,
    earLeft,
    earRight,
    tailSegments,
    legs,
    treatMesh,
  };
}

export function createWildlifeSceneSystem(
  scene: THREE.Scene,
  initialAnimals: readonly AnimalState[],
  isSoftwareGl: boolean,
  contactShadowMat: THREE.MeshBasicMaterial,
  heartMap: THREE.Texture,
): WildlifeSceneSystem {
  const disposables: Array<{ dispose: () => void }> = [];
  const rigs = new Map<number, AnimalRig>();

  for (const animal of initialAnimals) {
    const rig = buildAnimalRig(animal.species, isSoftwareGl, contactShadowMat, disposables);
    rig.root.scale.setScalar(animal.scale);
    rig.root.position.set(animal.x, animal.y, animal.z);
    rig.root.rotation.y = animal.yaw;
    scene.add(rig.root);
    scene.add(rig.treatMesh);
    rigs.set(animal.id, rig);
  }

  const heartCount = 24;
  const heartSprites: Array<{ sprite: THREE.Sprite; life: number; vy: number; vx: number }> = [];
  const heartMat = new THREE.SpriteMaterial({
    map: heartMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.95,
  });
  disposables.push(heartMat);

  for (let i = 0; i < heartCount; i++) {
    const sp = new THREE.Sprite(heartMat);
    sp.scale.set(0.32, 0.32, 0.32);
    sp.visible = false;
    scene.add(sp);
    heartSprites.push({ sprite: sp, life: 0, vy: 0, vx: 0 });
  }
  let heartHead = 0;

  const spawnHearts = (x: number, y: number, z: number, count = 5) => {
    for (let i = 0; i < count; i++) {
      const h = heartSprites[heartHead];
      heartHead = (heartHead + 1) % heartCount;
      h.sprite.position.set(
        x + (Math.random() - 0.5) * 0.45,
        y + 0.95 + Math.random() * 0.25,
        z + (Math.random() - 0.5) * 0.45,
      );
      h.sprite.visible = true;
      h.life = 1.15 + Math.random() * 0.35;
      h.vy = 0.85 + Math.random() * 0.4;
      h.vx = (Math.random() - 0.5) * 0.35;
    }
  };

  const update = (animals: readonly AnimalState[], elapsedSec: number, dt: number) => {
    for (let i = 0; i < animals.length; i++) {
      const a = animals[i];
      const rig = rigs.get(a.id);
      if (!rig) continue;

      rig.root.position.set(a.x, a.y, a.z);
      rig.root.rotation.y = a.yaw;

      const speed = Math.hypot(a.vx, a.vz);
      const strideAmp = Math.min(0.62, speed * 0.25);

      // Ribcage gentle breathing
      const breath = 1 + Math.sin(elapsedSec * 2.7 + a.id) * 0.025;
      rig.torsoMesh.scale.set(0.92 * breath, 1.0 + (breath - 1) * 0.5, 1.0);

      // Diagonal quadruped 2-joint stride with knee flex
      const phases = [0, Math.PI, Math.PI, 0];
      for (let l = 0; l < 4; l++) {
        const s = Math.sin(a.walkPhase + phases[l]);
        const c = Math.max(0, Math.cos(a.walkPhase + phases[l]));
        rig.legs[l].hipPivot.rotation.x = s * strideAmp;
        rig.legs[l].kneePivot.rotation.x = speed > 0.15 ? -c * strideAmp * 0.72 : 0;
      }

      // Expressive hop & posture
      const happyHop = a.happyTimer > 0 ? Math.abs(Math.sin(elapsedSec * 9.5)) * 0.14 : 0;
      const rabbitHop =
        a.species === 'rabbit' && speed > 0.2 ? Math.abs(Math.sin(a.walkPhase)) * 0.12 : 0;
      rig.bodyPivot.position.y = happyHop + rabbitHop;

      // Ear twitching & head motion
      const twitch = Math.sin(elapsedSec * 5.2 + a.id * 2.1) > 0.94 ? 0.18 : 0;
      rig.earLeft.rotation.x = twitch;
      rig.earRight.rotation.x = -twitch * 0.6;

      if (a.mood === 'eat' && a.treatX !== null) {
        rig.headPivot.rotation.x = 0.46 + Math.sin(elapsedSec * 12) * 0.16;
        rig.headPivot.rotation.z = 0;
      } else if (a.happyTimer > 0) {
        rig.headPivot.rotation.x = -0.15;
        rig.headPivot.rotation.z = Math.sin(elapsedSec * 7) * 0.18;
      } else {
        rig.headPivot.rotation.x = Math.sin(elapsedSec * 1.6 + a.id) * 0.06;
        rig.headPivot.rotation.z = Math.sin(elapsedSec * 0.9 + a.id) * 0.04;
      }

      // Multi-segment sinuous tail wave
      const wagAmp = a.happyTimer > 0 ? 0.42 : 0.16;
      for (let s = 0; s < rig.tailSegments.length; s++) {
        rig.tailSegments[s].rotation.y = Math.sin(a.tailPhase - s * 0.55) * wagAmp;
        if (s > 0) {
          rig.tailSegments[s].rotation.x = (a.species === 'cat' ? 0.28 : 0.14) + Math.cos(a.tailPhase - s) * 0.08;
        }
      }

      if (a.treatX !== null && a.treatZ !== null) {
        rig.treatMesh.visible = true;
        rig.treatMesh.position.set(a.treatX, groundHeightAt(a.treatX, a.treatZ) + 0.09, a.treatZ);
        rig.treatMesh.rotation.y += dt * 1.6;
      } else {
        rig.treatMesh.visible = false;
      }
    }

    for (let i = 0; i < heartSprites.length; i++) {
      const h = heartSprites[i];
      if (h.life > 0) {
        h.life -= dt;
        h.sprite.position.y += h.vy * dt;
        h.sprite.position.x += h.vx * dt;
        const sc = 0.28 + Math.sin(Math.min(1, h.life) * Math.PI) * 0.12;
        h.sprite.scale.set(sc, sc, sc);
        if (h.life <= 0) {
          h.sprite.visible = false;
        }
      }
    }
  };

  return {
    spawnHearts,
    update,
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
