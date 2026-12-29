import * as THREE from 'three';
import { groundHeightAt } from './forestMath';
import { SERVICE_STATIONS, type ServiceStationDef } from './serviceStations';

export interface ServiceStationsSceneHandle {
  group: THREE.Group;
  update: (
    elapsedSec: number,
    campfireIntensity: number,
    lanternIntensity: number,
    lowSpecActive: boolean,
  ) => void;
  dispose: () => void;
}

function makeSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  borderHex: string,
  textHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, canvas.width - 44, canvas.height - 44);

    ctx.fillStyle = textHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 46px Georgia, serif';
    ctx.fillText(title, canvas.width / 2, 66);

    ctx.fillStyle = borderHex;
    ctx.font = '600 24px sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, 114);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeStripedAwningTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const stripes = 8;
    const sw = canvas.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
      ctx.fillRect(i * sw, 0, sw, canvas.height);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, canvas.height - 14, canvas.width, 14);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function addLantern(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  cordLen: number,
  lanternMat: THREE.MeshStandardMaterial,
  darkWoodMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): void {
  const cordGeo = new THREE.CylinderGeometry(0.015, 0.015, cordLen, 5);
  const bodyGeo = new THREE.CylinderGeometry(0.16, 0.14, 0.34, 8);
  const capGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.05, 8);
  disposables.push(cordGeo, bodyGeo, capGeo);

  const cord = new THREE.Mesh(cordGeo, darkWoodMat);
  cord.position.set(x, y - cordLen * 0.5, z);
  parent.add(cord);

  const body = new THREE.Mesh(bodyGeo, lanternMat);
  body.position.set(x, y - cordLen - 0.17, z);
  parent.add(body);

  const topCap = new THREE.Mesh(capGeo, darkWoodMat);
  topCap.position.set(x, y - cordLen, z);
  parent.add(topCap);

  const botCap = new THREE.Mesh(capGeo, darkWoodMat);
  botCap.position.set(x, y - cordLen - 0.34, z);
  parent.add(botCap);
}

function addStool(
  parent: THREE.Group,
  x: number,
  z: number,
  woodMat: THREE.Material,
  seatColorMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): void {
  const topGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.06, 10);
  const legGeo = new THREE.CylinderGeometry(0.032, 0.028, 0.48, 6);
  disposables.push(topGeo, legGeo);

  const top = new THREE.Mesh(topGeo, seatColorMat);
  top.position.set(x, 0.49, z);
  parent.add(top);

  const offs = [
    [-0.14, -0.14],
    [0.14, -0.14],
    [-0.14, 0.14],
    [0.14, 0.14],
  ];
  for (const [ox, oz] of offs) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(x + ox, 0.24, z + oz);
    parent.add(leg);
  }
}

export function buildServiceStations(
  sharedWoodMat: THREE.Material,
  sharedDarkWoodMat: THREE.Material,
  sharedStoneMat: THREE.Material,
  isSoftwareGl: boolean,
): ServiceStationsSceneHandle {
  const group = new THREE.Group();
  group.name = 'service_stations_group';

  const disposables: Array<{ dispose: () => void }> = [];
  const lanternGlowMats: THREE.MeshStandardMaterial[] = [];
  const hammocks: Array<{ pivot: THREE.Group; phase: number }> = [];
  const flames: Array<{ mesh: THREE.Mesh; baseScaleY: number; phase: number }> = [];
  const steamPuffs: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  const campfireLights: THREE.PointLight[] = [];

  const registerMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const makeLanternMat = (hex = 0xffca70) => {
    const m = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff3d1,
        emissive: hex,
        emissiveIntensity: 0.9,
        roughness: 0.35,
      }),
    );
    lanternGlowMats.push(m);
    return m;
  };

  const warmLanternMat = makeLanternMat(0xffbe59);
  const redLanternMat = makeLanternMat(0xff7043);
  const metalPotMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0xb8bec2, roughness: 0.32, metalness: 0.8 }),
  );
  const thatchMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x9b7c47, roughness: 0.95, metalness: 0.02 }),
  );
  const bambooMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0xbaa060, roughness: 0.72, metalness: 0.03 }),
  );
  const redStoolMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0xb53c2f, roughness: 0.62, metalness: 0.05 }),
  );
  const blueStoolMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x2674a8, roughness: 0.62, metalness: 0.05 }),
  );
  const tentCanvasMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9c29c,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const tentTrimMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b6e52,
      roughness: 0.85,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const hammockClothA = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2543a,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  const hammockClothB = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x2e6f68,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  const flameOuterMat = registerMat(
    new THREE.MeshBasicMaterial({
      color: 0xff7b29,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const flameInnerMat = registerMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const steamMat = registerMat(
    new THREE.MeshBasicMaterial({
      color: 0xf4f7f5,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );

  // Subtle floor ring marker showing interactive spot
  const ringGeo = new THREE.RingGeometry(2.85, 3.05, 28);
  ringGeo.rotateX(-Math.PI / 2);
  disposables.push(ringGeo);

  const buildFoodStall = (st: ServiceStationDef, root: THREE.Group) => {
    const awningTex = makeStripedAwningTexture('#a82e24', '#f2dec0');
    const signTex = makeSignTexture('QUÁN ĂN TÂY NINH', 'Bánh tráng · Bánh canh · Bò tơ', '#2b1b12', '#e8c468', '#fff4d6');
    disposables.push(awningTex, signTex);

    const awningMat = registerMat(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.82, side: THREE.DoubleSide }));
    const signMat = registerMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }));

    const baseGeo = new THREE.BoxGeometry(5.6, 0.24, 3.8);
    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.1, 8);
    const counterGeo = new THREE.BoxGeometry(4.6, 0.96, 1.05);
    const counterTopGeo = new THREE.BoxGeometry(4.85, 0.09, 1.24);
    const backWallGeo = new THREE.BoxGeometry(4.9, 2.25, 0.16);
    const roofGeo = new THREE.BoxGeometry(6.1, 0.16, 4.3);
    const signGeo = new THREE.BoxGeometry(3.3, 0.92, 0.1);
    const potGeo = new THREE.CylinderGeometry(0.32, 0.29, 0.42, 12);
    const steamGeo = new THREE.SphereGeometry(0.18, 7, 7);
    disposables.push(baseGeo, postGeo, counterGeo, counterTopGeo, backWallGeo, roofGeo, signGeo, potGeo, steamGeo);

    const base = new THREE.Mesh(baseGeo, sharedStoneMat);
    base.position.set(0, 0.12, 0);
    base.receiveShadow = true;
    root.add(base);

    for (const [px, pz] of [
      [-2.35, -1.45],
      [2.35, -1.45],
      [-2.35, 1.35],
      [2.35, 1.35],
    ]) {
      const p = new THREE.Mesh(postGeo, sharedDarkWoodMat);
      p.position.set(px, 1.65, pz);
      p.castShadow = !isSoftwareGl;
      root.add(p);
    }

    const backWall = new THREE.Mesh(backWallGeo, sharedWoodMat);
    backWall.position.set(0, 1.32, -1.45);
    backWall.castShadow = !isSoftwareGl;
    backWall.receiveShadow = true;
    root.add(backWall);

    const counter = new THREE.Mesh(counterGeo, sharedWoodMat);
    counter.position.set(0, 0.72, 0.72);
    counter.castShadow = !isSoftwareGl;
    counter.receiveShadow = true;
    root.add(counter);

    const counterTop = new THREE.Mesh(counterTopGeo, bambooMat);
    counterTop.position.set(0, 1.24, 0.72);
    counterTop.receiveShadow = true;
    root.add(counterTop);

    // Sloped striped awning roof
    const roof = new THREE.Mesh(roofGeo, awningMat);
    roof.position.set(0, 3.22, 0.15);
    roof.rotation.x = 0.2;
    roof.castShadow = !isSoftwareGl;
    root.add(roof);

    // Signboard above front eaves
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(0, 3.38, 1.85);
    root.add(sign);

    // Steaming broth pot on counter
    const pot = new THREE.Mesh(potGeo, metalPotMat);
    pot.position.set(-1.15, 1.48, 0.65);
    root.add(pot);

    for (let i = 0; i < 3; i += 1) {
      const puff = new THREE.Mesh(steamGeo, steamMat);
      puff.position.set(-1.15 + (i - 1) * 0.08, 1.78 + i * 0.26, 0.65);
      root.add(puff);
      steamPuffs.push({ mesh: puff, baseY: 1.76, phase: i * 1.9 + st.x });
    }

    // Bowls & condiment tray on counter
    const bowlGeo = new THREE.CylinderGeometry(0.14, 0.09, 0.09, 10);
    disposables.push(bowlGeo);
    for (let i = 0; i < 3; i += 1) {
      const bowl = new THREE.Mesh(bowlGeo, sharedStoneMat);
      bowl.position.set(0.3 + i * 0.45, 1.32, 0.75);
      root.add(bowl);
    }

    // Customer stools out front
    for (const sx of [-1.45, -0.45, 0.55, 1.55]) {
      addStool(root, sx, 2.02, sharedDarkWoodMat, redStoolMat, disposables);
    }

    addLantern(root, -1.95, 2.95, 1.45, 0.35, redLanternMat, sharedDarkWoodMat, disposables);
    addLantern(root, 1.95, 2.95, 1.45, 0.35, redLanternMat, sharedDarkWoodMat, disposables);
  };

  const buildDrinkKiosk = (st: ServiceStationDef, root: THREE.Group) => {
    const awningTex = makeStripedAwningTexture('#1b7f8e', '#f2f7f2');
    const signTex = makeSignTexture('NƯỚC GIẢI KHÁT', 'Nước mía · Trà tắc · Nước suối', '#10333b', '#87e5da', '#f2fffd');
    disposables.push(awningTex, signTex);

    const awningMat = registerMat(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78, side: THREE.DoubleSide }));
    const signMat = registerMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 }));
    const coolerMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x2682c4, roughness: 0.45 }));

    const baseGeo = new THREE.BoxGeometry(4.4, 0.2, 3.1);
    const postGeo = new THREE.CylinderGeometry(0.085, 0.1, 2.85, 8);
    const counterGeo = new THREE.BoxGeometry(3.6, 0.92, 0.95);
    const topGeo = new THREE.BoxGeometry(3.8, 0.08, 1.1);
    const roofGeo = new THREE.BoxGeometry(4.8, 0.14, 3.5);
    const signGeo = new THREE.BoxGeometry(2.85, 0.82, 0.09);
    const coolerGeo = new THREE.BoxGeometry(0.75, 0.56, 0.52);
    const pressGeo = new THREE.BoxGeometry(0.58, 0.88, 0.55);
    const cupGeo = new THREE.CylinderGeometry(0.075, 0.055, 0.19, 8);
    disposables.push(baseGeo, postGeo, counterGeo, topGeo, roofGeo, signGeo, coolerGeo, pressGeo, cupGeo);

    const base = new THREE.Mesh(baseGeo, sharedStoneMat);
    base.position.set(0, 0.1, 0);
    base.receiveShadow = true;
    root.add(base);

    for (const [px, pz] of [
      [-1.78, -1.12],
      [1.78, -1.12],
      [-1.78, 1.08],
      [1.78, 1.08],
    ]) {
      const p = new THREE.Mesh(postGeo, bambooMat);
      p.position.set(px, 1.52, pz);
      p.castShadow = !isSoftwareGl;
      root.add(p);
    }

    const counter = new THREE.Mesh(counterGeo, bambooMat);
    counter.position.set(0, 0.66, 0.55);
    counter.castShadow = !isSoftwareGl;
    root.add(counter);

    const top = new THREE.Mesh(topGeo, sharedWoodMat);
    top.position.set(0, 1.15, 0.55);
    root.add(top);

    const roof = new THREE.Mesh(roofGeo, awningMat);
    roof.position.set(0, 2.98, 0.08);
    roof.rotation.x = 0.22;
    roof.castShadow = !isSoftwareGl;
    root.add(roof);

    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(0, 3.16, 1.48);
    root.add(sign);

    // Sugarcane press machine & ice cooler
    const press = new THREE.Mesh(pressGeo, metalPotMat);
    press.position.set(-1.1, 1.58, 0.5);
    root.add(press);

    const cooler = new THREE.Mesh(coolerGeo, coolerMat);
    cooler.position.set(1.25, 0.48, -0.55);
    root.add(cooler);

    // Cups of nước mía / trà tắc
    const drinkMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.25 }));
    for (let i = 0; i < 3; i += 1) {
      const cup = new THREE.Mesh(cupGeo, drinkMat);
      cup.position.set(0.05 + i * 0.32, 1.28, 0.58);
      root.add(cup);
    }

    addStool(root, -0.95, 1.75, bambooMat, blueStoolMat, disposables);
    addStool(root, 0.95, 1.75, bambooMat, blueStoolMat, disposables);
    addLantern(root, 0, 2.75, 1.15, 0.28, warmLanternMat, sharedDarkWoodMat, disposables);
    void st;
  };

  const buildHammockCafe = (st: ServiceStationDef, root: THREE.Group) => {
    const signTex = makeSignTexture('CAFE VÕNG', 'Nghỉ trưa mát rượi · Tua sang Chiều', '#1f2d1e', '#eed796', '#fff6dc');
    disposables.push(signTex);
    const signMat = registerMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.58 }));

    const floorGeo = new THREE.BoxGeometry(7.2, 0.26, 4.8);
    const postGeo = new THREE.CylinderGeometry(0.12, 0.14, 3.3, 8);
    const roofSlopeGeo = new THREE.BoxGeometry(8.0, 0.2, 3.25);
    const ridgeGeo = new THREE.CylinderGeometry(0.14, 0.14, 8.1, 8);
    const beamGeo = new THREE.BoxGeometry(7.1, 0.14, 0.14);
    const signGeo = new THREE.BoxGeometry(3.1, 0.86, 0.1);
    const tableGeo = new THREE.BoxGeometry(0.95, 0.08, 0.58);
    const tLegGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.42, 6);
    const hammockGeo = new THREE.CylinderGeometry(0.46, 0.46, 2.45, 10, 1, true, 0, Math.PI);
    hammockGeo.rotateZ(Math.PI / 2);
    hammockGeo.rotateY(Math.PI / 2);
    const ropeGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.95, 5);
    disposables.push(
      floorGeo,
      postGeo,
      roofSlopeGeo,
      ridgeGeo,
      beamGeo,
      signGeo,
      tableGeo,
      tLegGeo,
      hammockGeo,
      ropeGeo,
    );

    const floor = new THREE.Mesh(floorGeo, sharedWoodMat);
    floor.position.set(0, 0.13, 0);
    floor.receiveShadow = true;
    root.add(floor);

    for (const px of [-3.1, 0, 3.1]) {
      for (const pz of [-1.95, 1.95]) {
        const p = new THREE.Mesh(postGeo, sharedDarkWoodMat);
        p.position.set(px, 1.78, pz);
        p.castShadow = !isSoftwareGl;
        root.add(p);
      }
    }

    // Overhead beams
    const frontBeam = new THREE.Mesh(beamGeo, sharedDarkWoodMat);
    frontBeam.position.set(0, 3.35, 1.95);
    root.add(frontBeam);
    const backBeam = new THREE.Mesh(beamGeo, sharedDarkWoodMat);
    backBeam.position.set(0, 3.35, -1.95);
    root.add(backBeam);

    // Thatched gable roof
    const roofA = new THREE.Mesh(roofSlopeGeo, thatchMat);
    roofA.position.set(0, 3.85, 1.38);
    roofA.rotation.x = 0.44;
    roofA.castShadow = !isSoftwareGl;
    root.add(roofA);

    const roofB = new THREE.Mesh(roofSlopeGeo, thatchMat);
    roofB.position.set(0, 3.85, -1.38);
    roofB.rotation.x = -0.44;
    roofB.castShadow = !isSoftwareGl;
    root.add(roofB);

    const ridge = new THREE.Mesh(ridgeGeo, sharedDarkWoodMat);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, 4.46, 0);
    root.add(ridge);

    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(0, 3.25, 2.28);
    root.add(sign);

    // 3 swaying hammocks hung between front & back posts
    const hammockXs = [-2.15, 0, 2.15];
    hammockXs.forEach((hx, idx) => {
      const pivot = new THREE.Group();
      pivot.position.set(hx, 1.85, 0);
      const cloth = new THREE.Mesh(
        hammockGeo,
        idx % 2 === 0 ? hammockClothA : hammockClothB,
      );
      cloth.position.set(0, -0.78, 0);
      cloth.castShadow = !isSoftwareGl;
      pivot.add(cloth);

      const ropeF = new THREE.Mesh(ropeGeo, bambooMat);
      ropeF.position.set(0, -0.46, 1.48);
      ropeF.rotation.x = 0.65;
      pivot.add(ropeF);

      const ropeB = new THREE.Mesh(ropeGeo, bambooMat);
      ropeB.position.set(0, -0.46, -1.48);
      ropeB.rotation.x = -0.65;
      pivot.add(ropeB);

      root.add(pivot);
      hammocks.push({ pivot, phase: idx * 1.65 + st.z });

      // Small low coffee table beside hammock
      const tx = hx + 0.78;
      const tTop = new THREE.Mesh(tableGeo, bambooMat);
      tTop.position.set(tx, 0.56, 0.55);
      tTop.scale.set(0.65, 1, 0.65);
      root.add(tTop);
      const tLeg = new THREE.Mesh(tLegGeo, sharedDarkWoodMat);
      tLeg.position.set(tx, 0.34, 0.55);
      root.add(tLeg);
    });

    addLantern(root, -2.1, 3.3, 1.95, 0.42, warmLanternMat, sharedDarkWoodMat, disposables);
    addLantern(root, 2.1, 3.3, 1.95, 0.42, warmLanternMat, sharedDarkWoodMat, disposables);
  };

  const buildCampsite = (st: ServiceStationDef, root: THREE.Group) => {
    const signTex = makeSignTexture('KHU CẮM TRẠI', 'Lửa trại ấm · Hồi đầy Máu qua đêm', '#2b1e16', '#f5a962', '#fff3e0');
    disposables.push(signTex);
    const signMat = registerMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }));

    // A-frame tent builder (2 tents facing campfire)
    const buildTent = (tx: number, tz: number, ry: number, mat: THREE.Material) => {
      const tGroup = new THREE.Group();
      tGroup.position.set(tx, 0, tz);
      tGroup.rotation.y = ry;

      const panelGeo = new THREE.PlaneGeometry(2.75, 2.15);
      const floorGeo = new THREE.BoxGeometry(2.75, 0.08, 2.4);
      const ridgeGeo = new THREE.CylinderGeometry(0.055, 0.055, 2.85, 6);
      const backGeo = new THREE.ConeGeometry(1.15, 1.85, 3);
      disposables.push(panelGeo, floorGeo, ridgeGeo, backGeo);

      const tFloor = new THREE.Mesh(floorGeo, sharedDarkWoodMat);
      tFloor.position.set(0, 0.04, 0);
      tGroup.add(tFloor);

      const leftP = new THREE.Mesh(panelGeo, mat);
      leftP.position.set(0, 0.92, -0.62);
      leftP.rotation.x = -0.62;
      leftP.castShadow = !isSoftwareGl;
      tGroup.add(leftP);

      const rightP = new THREE.Mesh(panelGeo, mat);
      rightP.position.set(0, 0.92, 0.62);
      rightP.rotation.x = 0.62;
      rightP.castShadow = !isSoftwareGl;
      tGroup.add(rightP);

      const ridge = new THREE.Mesh(ridgeGeo, sharedDarkWoodMat);
      ridge.rotation.z = Math.PI / 2;
      ridge.position.set(0, 1.78, 0);
      tGroup.add(ridge);

      const backFlap = new THREE.Mesh(backGeo, tentTrimMat);
      backFlap.position.set(-1.32, 0.92, 0);
      backFlap.rotation.y = -Math.PI / 2;
      backFlap.scale.set(1.05, 1, 0.14);
      tGroup.add(backFlap);

      root.add(tGroup);
    };

    buildTent(-2.85, -1.75, -0.58, tentCanvasMat);
    buildTent(2.75, -1.85, Math.PI + 0.62, tentTrimMat);

    // Stone-ring campfire at center
    const stoneGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const logGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.25, 7);
    const outerFlameGeo = new THREE.ConeGeometry(0.42, 1.15, 7);
    const innerFlameGeo = new THREE.ConeGeometry(0.24, 0.78, 6);
    const benchGeo = new THREE.CylinderGeometry(0.22, 0.24, 2.1, 8);
    const signPostGeo = new THREE.CylinderGeometry(0.08, 0.09, 2.4, 7);
    const signGeo = new THREE.BoxGeometry(2.85, 0.84, 0.1);
    disposables.push(stoneGeo, logGeo, outerFlameGeo, innerFlameGeo, benchGeo, signPostGeo, signGeo);

    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const rock = new THREE.Mesh(stoneGeo, sharedStoneMat);
      rock.position.set(Math.cos(a) * 0.92, 0.14, 0.45 + Math.sin(a) * 0.92);
      rock.rotation.set(i * 0.4, i * 0.7, 0.2);
      root.add(rock);
    }

    for (let i = 0; i < 3; i += 1) {
      const log = new THREE.Mesh(logGeo, sharedDarkWoodMat);
      log.position.set(0, 0.2, 0.45);
      log.rotation.set(0, (i * Math.PI) / 3, Math.PI * 0.42);
      root.add(log);
    }

    const outerFlame = new THREE.Mesh(outerFlameGeo, flameOuterMat);
    outerFlame.position.set(0, 0.68, 0.45);
    root.add(outerFlame);
    flames.push({ mesh: outerFlame, baseScaleY: 1.0, phase: 0.4 });

    const innerFlame = new THREE.Mesh(innerFlameGeo, flameInnerMat);
    innerFlame.position.set(0, 0.56, 0.45);
    root.add(innerFlame);
    flames.push({ mesh: innerFlame, baseScaleY: 1.0, phase: 2.1 });

    // Campfire warm point light
    const cLight = new THREE.PointLight(0xff8c3d, 2.2, 22, 1.6);
    cLight.position.set(0, 1.35, 0.45);
    root.add(cLight);
    campfireLights.push(cLight);

    // Log benches beside fire
    const benchL = new THREE.Mesh(benchGeo, sharedWoodMat);
    benchL.rotation.z = Math.PI / 2;
    benchL.rotation.y = 0.2;
    benchL.position.set(-1.95, 0.24, 1.45);
    root.add(benchL);

    const benchR = new THREE.Mesh(benchGeo, sharedWoodMat);
    benchR.rotation.z = Math.PI / 2;
    benchR.rotation.y = -0.2;
    benchR.position.set(1.95, 0.24, 1.45);
    root.add(benchR);

    // Wooden signboard beside path
    const post = new THREE.Mesh(signPostGeo, sharedDarkWoodMat);
    post.position.set(0.2, 1.2, 2.55);
    root.add(post);
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(0.2, 2.35, 2.55);
    root.add(sign);
    addLantern(root, 1.75, 2.25, 2.45, 0.3, warmLanternMat, sharedDarkWoodMat, disposables);
    void st;
  };

  for (const st of SERVICE_STATIONS) {
    const root = new THREE.Group();
    root.name = `station_${st.id}`;
    const gy = groundHeightAt(st.x, st.z);
    root.position.set(st.x, gy - 0.08, st.z);
    root.rotation.y = st.rotationY;

    const ringColor =
      st.kind === 'food'
        ? 0xf59e0b
        : st.kind === 'drink'
          ? 0x38bdf8
          : st.kind === 'hammock'
            ? 0xd4a373
            : 0xf97316;
    const rMat = registerMat(
      new THREE.MeshBasicMaterial({
        color: ringColor,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, rMat);
    ring.position.set(0, 0.16, 1.1);
    root.add(ring);

    if (st.kind === 'food') buildFoodStall(st, root);
    else if (st.kind === 'drink') buildDrinkKiosk(st, root);
    else if (st.kind === 'hammock') buildHammockCafe(st, root);
    else buildCampsite(st, root);

    group.add(root);
  }

  return {
    group,
    update: (elapsedSec, campfireIntensity, lanternIntensity, lowSpecActive) => {
      for (const m of lanternGlowMats) {
        m.emissiveIntensity = Math.max(0.35, lanternIntensity);
      }
      for (const h of hammocks) {
        h.pivot.rotation.x = Math.sin(elapsedSec * 1.15 + h.phase) * 0.075;
      }
      const flicker = 1 + Math.sin(elapsedSec * 11.2) * 0.12 + Math.cos(elapsedSec * 17.5) * 0.08;
      for (const f of flames) {
        f.mesh.scale.set(
          0.94 + Math.sin(elapsedSec * 9.5 + f.phase) * 0.09,
          f.baseScaleY * (0.86 + Math.sin(elapsedSec * 13.0 + f.phase) * 0.22),
          0.94 + Math.cos(elapsedSec * 8.4 + f.phase) * 0.09,
        );
      }
      for (const l of campfireLights) {
        l.intensity = lowSpecActive ? 0 : Math.max(0.35, campfireIntensity * flicker);
      }
      if (!lowSpecActive) {
        for (const s of steamPuffs) {
          const cycle = (elapsedSec * 0.55 + s.phase) % 1;
          s.mesh.position.y = s.baseY + cycle * 1.1;
          s.mesh.scale.setScalar(0.7 + cycle * 0.9);
          s.mesh.visible = true;
        }
      } else {
        for (const s of steamPuffs) s.mesh.visible = false;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
