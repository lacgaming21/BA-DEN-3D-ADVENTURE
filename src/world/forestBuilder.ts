import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CHUA_BA_X,
  CHUA_BA_Z,
  FOREST_WORLD_RADIUS,
  GATE_X,
  GATE_Z,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  WATER_SURFACE_Y,
  Y_PAGODA,
  groundHeightAt,
  getHikingTrailLanternPoints,
  isInHeritagePond,
  isInWaterArea,
  isOnMountainTrail,
  lakeNormalizedDist,
  streamCenterZ,
  trailBlend,
  type DynamicPropState,
  type ForestLayout,
  type PlayerState,
  type ThrowableState,
  type TourVehicleState,
  type CableRideState,
} from './forestMath';
import {
  createForestTextures,
  type ProceduralTextureSet,
  type TextureQuality,
} from './forestTextures';
import { createWildlifeSceneSystem } from './forestAnimalsBuilder';
import {
  buildPlayerAvatar,
  buildRemotePlayerAvatar,
  buildTourVehicleMesh,
  type RemotePlayerAvatarHandle,
} from './forestVehiclesAndAvatar';
import { buildMountainAndHeritageLandmarks } from './mountainLandmarks';
import { buildServiceStations } from './serviceStationsBuilder';
import { sampleDayNightLighting } from './survivalAndEconomy';
import type { AnimalState } from './forestWildlife';
import type { RemoteTargetEntry } from '../multiplayer/useMultiplayerClient';

export type WorldAtmosphere = 'morning' | 'afternoon' | 'sunset' | 'night';

export interface ForestSceneHandle {
  scene: THREE.Scene;
  sunLight: THREE.DirectionalLight;
  spawnWaterSplash: (x: number, y: number, z: number, count?: number, includeRing?: boolean) => void;
  spawnRockHitFx: (x: number, y: number, z: number, isPlayerHit?: boolean) => void;
  spawnAnimalHearts: (x: number, y: number, z: number, count?: number) => void;
  setTextureQuality: (quality: TextureQuality) => number;
  setLightingMode: (mode: 'standard' | 'ue5', shadowResolution: 0 | 1024 | 2048) => void;
  setLowSpecMode: (enabled: boolean) => void;
  setUltraLowMode: (enabled: boolean) => void;
  setAtmosphere: (atmosphere: WorldAtmosphere) => void;
  setTimeOfDay: (minutes: number) => void;
  setPlayerColor: (colorHex: string) => void;
  triggerLocalThrow: () => void;
  triggerRemotePlayerThrow: (peerId: string) => void;
  triggerRemotePlayerHit: (peerId: string) => void;
  syncRemotePlayers: (
    remoteTargets: ReadonlyMap<string, RemoteTargetEntry>,
    dt: number,
    elapsedSec: number,
  ) => void;
  updateDynamicElements: (
    elapsedSec: number,
    dt: number,
    dynamicProps: readonly DynamicPropState[],
    animals: readonly AnimalState[],
    player: PlayerState,
    showAvatar: boolean,
    tourVehicle: TourVehicleState,
    throwables: readonly ThrowableState[],
    cableRide?: CableRideState | null,
    remoteThrowables?: readonly ThrowableState[],
  ) => void;
  dispose: () => void;
}

export function buildForestScene(
  renderer: THREE.WebGLRenderer,
  layout: ForestLayout,
  isSoftwareGl: boolean,
  initialAnimals: readonly AnimalState[] = [],
  initialTextureQuality: TextureQuality = 'standard',
  initialLowSpec = false,
  initialUltraLow = false,
): ForestSceneHandle {
  const scene = new THREE.Scene();
  let ultraLowActive = initialUltraLow && !isSoftwareGl;
  let lowSpecActive = initialLowSpec || ultraLowActive || isSoftwareGl;
  const shadowCasterMeshes: THREE.Object3D[] = [];
  const decorFoliageMeshes: THREE.Object3D[] = [];

  const fogColor = new THREE.Color(0xd7e7db);
  scene.background = fogColor;
  scene.fog = new THREE.FogExp2(0xd7e7db, ultraLowActive ? 0.0092 : lowSpecActive ? 0.0054 : 0.0042);

  // Skip heavy PMREM environment baking on real ultra-low mobile devices (saves shader compile & VRAM)
  let envTex: THREE.Texture | null = null;
  if (!ultraLowActive) {
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = lowSpecActive ? 0.16 : 0.42;
    pmremGenerator.dispose();
  } else {
    scene.environment = null;
    scene.environmentIntensity = 0;
  }

  const sky = new Sky();
  sky.scale.setScalar(4500);
  sky.visible = !ultraLowActive;
  scene.add(sky);
  const skyUniforms = sky.material.uniforms;
  skyUniforms['turbidity'].value = 3.2;
  skyUniforms['rayleigh'].value = 1.15;
  skyUniforms['mieCoefficient'].value = 0.004;
  skyUniforms['mieDirectionalG'].value = 0.78;

  // Lightweight gradient sky dome used in ultra-low mobile mode (replaces heavy Rayleigh/Mie fragment shader)
  const liteSkyGeo = new THREE.SphereGeometry(280, 12, 8);
  const liteSkyPos = liteSkyGeo.attributes.position as THREE.BufferAttribute;
  const liteSkyColors = new Float32Array(liteSkyPos.count * 3);
  const skyTopCol = new THREE.Color(0x5fa2d8);
  const skyMidCol = new THREE.Color(0xbfdcf0);
  const skyHorCol = new THREE.Color(0xe6efe3);
  const tmpSkyCol = new THREE.Color();
  for (let i = 0; i < liteSkyPos.count; i++) {
    const ny = Math.max(0, liteSkyPos.getY(i) / 280);
    if (ny < 0.35) tmpSkyCol.copy(skyHorCol).lerp(skyMidCol, ny / 0.35);
    else tmpSkyCol.copy(skyMidCol).lerp(skyTopCol, Math.min(1, (ny - 0.35) / 0.65));
    liteSkyColors[i * 3] = tmpSkyCol.r;
    liteSkyColors[i * 3 + 1] = tmpSkyCol.g;
    liteSkyColors[i * 3 + 2] = tmpSkyCol.b;
  }
  liteSkyGeo.setAttribute('color', new THREE.BufferAttribute(liteSkyColors, 3));
  const liteSkyMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const liteSkyDome = new THREE.Mesh(liteSkyGeo, liteSkyMat);
  liteSkyDome.visible = ultraLowActive;
  scene.add(liteSkyDome);

  // Subtle night starfield dome (visible only during Đêm Đom Đóm)
  const starCount = 260;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const u = ((i * 73) % 257) / 257;
    const v = ((i * 139) % 263) / 263;
    const thetaS = u * Math.PI * 2;
    const phiS = 0.12 + v * 1.18;
    const r = 420;
    starPos[i * 3] = Math.cos(thetaS) * Math.sin(phiS) * r;
    starPos[i * 3 + 1] = Math.cos(phiS) * r;
    starPos[i * 3 + 2] = Math.sin(thetaS) * Math.sin(phiS) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe6efff,
    size: 2.4,
    sizeAttenuation: false,
    fog: false,
    transparent: true,
    opacity: 0.78,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.visible = false;
  scene.add(starPoints);

  const sunVec = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 30);
  const theta = THREE.MathUtils.degToRad(142);
  sunVec.setFromSphericalCoords(1, phi, theta);
  skyUniforms['sunPosition'].value.copy(sunVec);

  const hemiLight = new THREE.HemisphereLight(0xd9efff, 0x4f6841, 1.05);
  hemiLight.position.set(0, 60, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d4, 2.05);
  sunLight.target.position.set(0, 4, 8);
  scene.add(sunLight.target);
  sunLight.position.copy(sunVec).multiplyScalar(120).add(sunLight.target.position);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.near = 15;
  sunLight.shadow.camera.far = 280;
  const shadowBounds = 96;
  sunLight.shadow.camera.left = -shadowBounds;
  sunLight.shadow.camera.right = shadowBounds;
  sunLight.shadow.camera.top = shadowBounds;
  sunLight.shadow.camera.bottom = -shadowBounds;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  sunLight.shadow.radius = 3;
  scene.add(sunLight);

  const bounceFillLight = new THREE.DirectionalLight(0xc2e2ff, 0.32);
  bounceFillLight.position.set(-45, 28, -50);
  scene.add(bounceFillLight);

  let textures: ProceduralTextureSet = createForestTextures(
    renderer.capabilities.getMaxAnisotropy(),
    initialTextureQuality,
  );
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Expanded Mountain + Heritage Valley Terrain
  const terrainSize = FOREST_WORLD_RADIUS * 2.05;
  const terrainSegs = ultraLowActive ? 52 : lowSpecActive ? 88 : 180;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colorArray = new Float32Array(posAttr.count * 3);

  const grassLush = new THREE.Color(0x5b8045);
  const grassWarm = new THREE.Color(0x6f914d);
  const highlandForest = new THREE.Color(0x3f6b3c);
  const trailDirt = new THREE.Color(0xb89668);
  const trailEdge = new THREE.Color(0x9a8456);
  const stonePlaza = new THREE.Color(0xb9b09a);
  const shoreSand = new THREE.Color(0xa69b7c);
  const rockyPeak = new THREE.Color(0x767c72);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const pathFactor = trailBlend(x, z);
    const grassWave = 0.5 + 0.5 * Math.sin(x * 0.14 + z * 0.13);
    tmpColor.copy(grassLush).lerp(grassWarm, grassWave);

    if (y > 1.8) {
      tmpColor.lerp(highlandForest, Math.min(0.85, (y - 1.8) * 0.22));
    }

    // Heritage & Base Gate Sandstone Courtyard
    const inHeritageCourt =
      x >= -62 && x <= 14 && z >= 14 && z <= 78 && y < 1.2 && !isInHeritagePond(x, z);
    if (inHeritageCourt && pathFactor > 0.08) {
      tmpColor.lerp(stonePlaza, pathFactor * 0.85);
    }

    // Sandy gravel shoreline around lake, mountain brook & square Heritage ponds
    const lakeNorm = lakeNormalizedDist(x, z);
    const streamDist = x >= 11 && x < LAKE_CENTER_X ? Math.abs(z - streamCenterZ(x)) : 99;
    const inPond = isInHeritagePond(x, z);
    if (lakeNorm < 1.15 || streamDist < 3.4 || inPond) {
      const bankFactor = Math.max(
        lakeNorm < 1.15 ? Math.min(1, (1.15 - lakeNorm) / 0.25) : 0,
        streamDist < 3.4 ? Math.max(0, 1 - streamDist / 3.4) : 0,
        inPond ? 0.92 : 0,
      );
      tmpColor.lerp(shoreSand, bankFactor * 0.85);
    }

    // Mountain rocky ledges on steep elevation
    if (y > 4.2 && pathFactor < 0.35) {
      tmpColor.lerp(rockyPeak, Math.min(0.68, (y - 4.2) * 0.095));
    }

    if (pathFactor > 0.01 && !inHeritageCourt) {
      const isStairOrSummit = isOnMountainTrail(x, z) || y > 5.5;
      const centerTint = isStairOrSummit
        ? stonePlaza.clone()
        : trailEdge.clone().lerp(trailDirt, pathFactor);
      tmpColor.lerp(centerTint, pathFactor * 0.88);
    }

    colorArray[i * 3] = tmpColor.r;
    colorArray[i * 3 + 1] = tmpColor.g;
    colorArray[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
  terrainGeo.computeVertexNormals();
  disposables.push(terrainGeo);

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.groundMap,
    bumpMap: textures.groundBump,
    bumpScale: 0.08,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  disposables.push(terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 2. Subdivided Animated Water Surface covering Hồ Thủy Dương, Suối Núi Bà & Heritage Ponds
  const waterSegX = ultraLowActive ? 16 : lowSpecActive ? 32 : 96;
  const waterSegZ = ultraLowActive ? 10 : lowSpecActive ? 18 : 56;
  const waterGeo = new THREE.PlaneGeometry(165, 95, waterSegX, waterSegZ);
  waterGeo.rotateX(-Math.PI / 2);
  disposables.push(waterGeo);

  const waterPosAttr = waterGeo.attributes.position as THREE.BufferAttribute;
  const waterWorldX = new Float32Array(waterPosAttr.count);
  const waterWorldZ = new Float32Array(waterPosAttr.count);
  const waterOffsetX = 0;
  const waterOffsetZ = 32;
  for (let i = 0; i < waterPosAttr.count; i++) {
    waterWorldX[i] = waterPosAttr.getX(i) + waterOffsetX;
    waterWorldZ[i] = waterPosAttr.getZ(i) + waterOffsetZ;
  }

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xb7e4ef,
    map: textures.waterMap,
    roughness: 0.11,
    metalness: 0.16,
    transparent: true,
    opacity: 0.8,
  });
  disposables.push(waterMat);

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(waterOffsetX, WATER_SURFACE_Y, waterOffsetZ);
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // 3. Shared PBR Materials (with realistic fBm Normal & Roughness maps for bark & timber)
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.barkDarkMap,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: textures.barkRoughness,
    roughness: 1.0,
    metalness: 0.02,
  });
  const birchBarkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.barkBirchMap,
    bumpMap: textures.barkBump,
    bumpScale: 0.035,
    roughness: 0.78,
    metalness: 0.02,
  });
  const windTimeUniform = { value: 0 };
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.02,
  });
  leafMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTimeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWindTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float windPhase = position.y * 0.65 + position.x * 0.31 + position.z * 0.27;
#ifdef USE_INSTANCING
windPhase += instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.19;
#endif
float windAmp = clamp((position.y + 1.2) * 0.032, 0.012, 0.085);
transformed.x += sin(uWindTime * 1.45 + windPhase) * windAmp;
transformed.z += cos(uWindTime * 1.15 + windPhase * 0.85) * windAmp * 0.72;`,
      );
  };
  leafMat.customProgramCacheKey = () => 'forest-leaf-wind-sway-v1';
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.woodRoughness,
    roughness: 0.96,
    metalness: 0.03,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x7a593d,
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.woodRoughness,
    roughness: 1.0,
    metalness: 0.03,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.crateMap,
    roughness: 0.76,
    metalness: 0.04,
  });
  const tentMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.tentMap,
    roughness: 0.9,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    roughness: 0.86,
    metalness: 0.04,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3cb,
    emissive: 0xffc66d,
    emissiveIntensity: 0.95,
    roughness: 0.35,
  });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff9442,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.4,
    roughness: 0.5,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc8a45c,
    roughness: 0.32,
    metalness: 0.24,
  });
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });
  disposables.push(
    barkMat,
    birchBarkMat,
    leafMat,
    woodMat,
    darkWoodMat,
    crateMat,
    tentMat,
    stoneMat,
    lanternGlowMat,
    emberMat,
    brassMat,
    contactShadowMat,
  );

  // 4. Composite Multi-Part Instanced Trees (Pine, Oak, Birch, Autumn Maple)
  const pines = layout.trees.filter((t) => t.species === 'pine');
  const oaks = layout.trees.filter((t) => t.species === 'oak');
  const birches = layout.trees.filter((t) => t.species === 'birch');
  const maples = layout.trees.filter((t) => t.species === 'maple');

  const dummy = new THREE.Object3D();
  const instColor = new THREE.Color();

  // --- Pine (5 parts) ---
  if (pines.length > 0) {
    const pineTrunkGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.42, 0),
        new THREE.Vector2(0.28, 0.5),
        new THREE.Vector2(0.23, 2.2),
        new THREE.Vector2(0.14, 5.2),
        new THREE.Vector2(0.05, 7.6),
      ],
      8,
    );
    const pineT1 = new THREE.ConeGeometry(2.15, 2.7, 9);
    pineT1.translate(0, 3.6, 0);
    const pineT2 = new THREE.ConeGeometry(1.7, 2.5, 9);
    pineT2.translate(0, 5.2, 0);
    const pineT3 = new THREE.ConeGeometry(1.18, 2.2, 9);
    pineT3.translate(0, 6.7, 0);
    const pineCrown = new THREE.ConeGeometry(0.62, 1.5, 8);
    pineCrown.translate(0, 8.0, 0);
    disposables.push(pineTrunkGeo, pineT1, pineT2, pineT3, pineCrown);

    const imTrunk = new THREE.InstancedMesh(pineTrunkGeo, barkMat, pines.length);
    const im1 = new THREE.InstancedMesh(pineT1, leafMat, pines.length);
    const im2 = new THREE.InstancedMesh(pineT2, leafMat, pines.length);
    const im3 = new THREE.InstancedMesh(pineT3, leafMat, pines.length);
    const im4 = new THREE.InstancedMesh(pineCrown, leafMat, pines.length);

    pines.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.08, t.z);
      dummy.rotation.set(0, t.rotation, 0);
      dummy.scale.set(t.scale, t.scale * (0.95 + t.tint * 0.16), t.scale);
      dummy.updateMatrix();
      for (const im of [imTrunk, im1, im2, im3, im4]) im.setMatrixAt(i, dummy.matrix);

      instColor.setHSL(0.32 + (t.tint - 0.5) * 0.04, 0.42, 0.25 + t.tint * 0.08);
      im1.setColorAt(i, instColor);
      im2.setColorAt(i, instColor.clone().offsetHSL(0, 0, 0.03));
      im3.setColorAt(i, instColor.clone().offsetHSL(0, 0, 0.05));
      im4.setColorAt(i, instColor.clone().offsetHSL(0.01, 0.04, 0.07));
    });
    for (const im of [imTrunk, im1, im2, im3, im4]) {
      im.castShadow = !lowSpecActive;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      shadowCasterMeshes.push(im);
      scene.add(im);
    }
  }

  // --- Oak & Autumn Maple (shared 6-part broadleaf structure with distinct foliage palettes) ---
  const buildBroadleafSet = (
    subset: typeof oaks,
    hueBase: number,
    sat: number,
    lumBase: number,
  ) => {
    if (subset.length === 0) return;
    const trunkGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.56, 0),
        new THREE.Vector2(0.38, 0.55),
        new THREE.Vector2(0.31, 2.0),
        new THREE.Vector2(0.24, 3.6),
      ],
      9,
    );
    const limbL = new THREE.CylinderGeometry(0.11, 0.17, 1.9, 6);
    limbL.rotateZ(0.58);
    limbL.translate(-0.62, 3.75, 0.15);
    const limbR = new THREE.CylinderGeometry(0.1, 0.16, 1.8, 6);
    limbR.rotateZ(-0.52);
    limbR.translate(0.58, 3.65, -0.18);

    const cMain = new THREE.DodecahedronGeometry(1.75, 1);
    cMain.scale(1.1, 0.86, 1.05);
    cMain.translate(0, 5.15, 0);
    const cSideA = new THREE.DodecahedronGeometry(1.28, 1);
    cSideA.translate(-1.15, 4.45, 0.45);
    const cSideB = new THREE.DodecahedronGeometry(1.22, 1);
    cSideB.translate(1.12, 4.35, -0.42);
    disposables.push(trunkGeo, limbL, limbR, cMain, cSideA, cSideB);

    const imT = new THREE.InstancedMesh(trunkGeo, barkMat, subset.length);
    const imLL = new THREE.InstancedMesh(limbL, barkMat, subset.length);
    const imLR = new THREE.InstancedMesh(limbR, barkMat, subset.length);
    const imCM = new THREE.InstancedMesh(cMain, leafMat, subset.length);
    const imCA = new THREE.InstancedMesh(cSideA, leafMat, subset.length);
    const imCB = new THREE.InstancedMesh(cSideB, leafMat, subset.length);

    subset.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.08, t.z);
      dummy.rotation.set(0, t.rotation, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      for (const im of [imT, imLL, imLR, imCM, imCA, imCB]) im.setMatrixAt(i, dummy.matrix);

      instColor.setHSL(hueBase + (t.tint - 0.5) * 0.05, sat, lumBase + t.tint * 0.08);
      imCM.setColorAt(i, instColor);
      imCA.setColorAt(i, instColor.clone().offsetHSL(-0.01, 0, -0.03));
      imCB.setColorAt(i, instColor.clone().offsetHSL(0.015, 0.03, 0.03));
    });

    for (const im of [imT, imLL, imLR, imCM, imCA, imCB]) {
      im.castShadow = !lowSpecActive;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      shadowCasterMeshes.push(im);
      scene.add(im);
    }
  };

  buildBroadleafSet(oaks, 0.25, 0.44, 0.34);
  buildBroadleafSet(maples, 0.09, 0.62, 0.44);

  // --- Birch (4 parts) ---
  if (birches.length > 0) {
    const birchTrunkGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.25, 0),
        new THREE.Vector2(0.18, 0.6),
        new THREE.Vector2(0.13, 3.2),
        new THREE.Vector2(0.07, 5.4),
      ],
      7,
    );
    const birchForkGeo = new THREE.CylinderGeometry(0.04, 0.07, 1.5, 6);
    birchForkGeo.rotateZ(0.45);
    birchForkGeo.translate(-0.36, 4.4, 0);
    const birchTopGeo = new THREE.IcosahedronGeometry(1.18, 1);
    birchTopGeo.scale(0.95, 1.15, 0.95);
    birchTopGeo.translate(0.15, 5.75, 0);
    const birchLowGeo = new THREE.IcosahedronGeometry(0.95, 1);
    birchLowGeo.translate(-0.55, 4.9, 0.25);
    disposables.push(birchTrunkGeo, birchForkGeo, birchTopGeo, birchLowGeo);

    const imBT = new THREE.InstancedMesh(birchTrunkGeo, birchBarkMat, birches.length);
    const imBF = new THREE.InstancedMesh(birchForkGeo, birchBarkMat, birches.length);
    const imBTop = new THREE.InstancedMesh(birchTopGeo, leafMat, birches.length);
    const imBLow = new THREE.InstancedMesh(birchLowGeo, leafMat, birches.length);

    birches.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.08, t.z);
      dummy.rotation.set(0, t.rotation, 0);
      dummy.scale.set(t.scale, t.scale * (0.96 + t.tint * 0.14), t.scale);
      dummy.updateMatrix();
      for (const im of [imBT, imBF, imBTop, imBLow]) im.setMatrixAt(i, dummy.matrix);

      instColor.setHSL(0.21 + (t.tint - 0.5) * 0.04, 0.48, 0.44 + t.tint * 0.09);
      imBTop.setColorAt(i, instColor);
      imBLow.setColorAt(i, instColor.clone().offsetHSL(0.01, -0.02, -0.04));
    });
    for (const im of [imBT, imBF, imBTop, imBLow]) {
      im.castShadow = !lowSpecActive;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      shadowCasterMeshes.push(im);
      scene.add(im);
    }
  }

  // 5. Mossy Boulders + Stepping Stones across Western Brook
  if (layout.boulders.length > 0) {
    const boulderGeo = new THREE.DodecahedronGeometry(0.9, 1);
    const shadowDiscGeo = new THREE.CircleGeometry(1.05, 16);
    shadowDiscGeo.rotateX(-Math.PI / 2);
    disposables.push(boulderGeo, shadowDiscGeo);

    const boulderIM = new THREE.InstancedMesh(boulderGeo, stoneMat, layout.boulders.length);
    boulderIM.castShadow = !lowSpecActive;
    boulderIM.receiveShadow = true;
    shadowCasterMeshes.push(boulderIM);

    const shadowIM = new THREE.InstancedMesh(
      shadowDiscGeo,
      contactShadowMat,
      layout.boulders.length,
    );

    layout.boulders.forEach((b, i) => {
      dummy.position.set(b.x, b.y + b.scaleY * 0.42, b.z);
      dummy.rotation.set(0.12 * i, b.rotationY, 0.08 * i);
      dummy.scale.set(b.scaleX, b.scaleY, b.scaleZ);
      dummy.updateMatrix();
      boulderIM.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, groundHeightAt(b.x, b.z) + 0.025, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.scaleX * 1.05, 1, b.scaleZ * 1.05);
      dummy.updateMatrix();
      shadowIM.setMatrixAt(i, dummy.matrix);
    });
    boulderIM.instanceMatrix.needsUpdate = true;
    boulderIM.computeBoundingSphere();
    shadowIM.instanceMatrix.needsUpdate = true;
    shadowIM.computeBoundingSphere();
    scene.add(boulderIM, shadowIM);
  }

  // Stepping stones in western brook
  if (layout.steppingStones.length > 0) {
    const stepGeo = new THREE.CylinderGeometry(0.65, 0.78, 0.48, 8);
    disposables.push(stepGeo);
    const stepIM = new THREE.InstancedMesh(stepGeo, stoneMat, layout.steppingStones.length);
    stepIM.castShadow = !isSoftwareGl;
    stepIM.receiveShadow = true;
    layout.steppingStones.forEach((st, i) => {
      dummy.position.set(st.x, st.y - 0.24, st.z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(1, 1, 0.92);
      dummy.updateMatrix();
      stepIM.setMatrixAt(i, dummy.matrix);
    });
    stepIM.instanceMatrix.needsUpdate = true;
    stepIM.computeBoundingSphere();
    scene.add(stepIM);
  }

  // 6. Trail Stepping Pebbles along Núi Bà Đen trails & edges
  const pebbleGeo = new THREE.DodecahedronGeometry(0.16, 0);
  pebbleGeo.scale(1.2, 0.45, 0.95);
  disposables.push(pebbleGeo);
  const pebbleCount = 110;
  const pebbleIM = new THREE.InstancedMesh(pebbleGeo, stoneMat, pebbleCount);
  pebbleIM.receiveShadow = true;
  let pebIdx = 0;
  for (let i = 0; i < pebbleCount * 3 && pebIdx < pebbleCount; i++) {
    const t = i / (pebbleCount * 3);
    const x = -48 + Math.sin(i * 1.7) * 44;
    const z = 70 - t * 130 + Math.cos(i * 2.3) * 4;
    if (isInWaterArea(x, z)) continue;
    const y = groundHeightAt(x, z);
    dummy.position.set(x, y + 0.015, z);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.setScalar(0.7 + (i % 4) * 0.18);
    dummy.updateMatrix();
    pebbleIM.setMatrixAt(pebIdx++, dummy.matrix);
  }
  pebbleIM.count = pebIdx;
  pebbleIM.instanceMatrix.needsUpdate = true;
  pebbleIM.computeBoundingSphere();
  scene.add(pebbleIM);

  // 7. Understory Foliage (Ferns, 3-Lobe Bushes, Wildflowers, Mushrooms, Cattail Reeds)
  const ferns = layout.foliage.filter((f) => f.kind === 'fern');
  const bushes = layout.foliage.filter((f) => f.kind === 'bush');
  const flowers = layout.foliage.filter((f) => f.kind === 'flower');
  const mushrooms = layout.foliage.filter((f) => f.kind === 'mushroom');
  const reeds = layout.foliage.filter((f) => f.kind === 'reed');

  if (ferns.length > 0) {
    const fernBladeGeo = new THREE.ConeGeometry(0.24, 0.92, 4);
    fernBladeGeo.scale(1.3, 1, 0.22);
    fernBladeGeo.rotateX(0.72);
    fernBladeGeo.translate(0, 0.28, 0.24);
    disposables.push(fernBladeGeo);
    const fernMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    disposables.push(fernMat);
    const fernIM = new THREE.InstancedMesh(fernBladeGeo, fernMat, ferns.length * 3);
    fernIM.receiveShadow = true;
    ferns.forEach((f, idx) => {
      instColor.setHSL(0.28 + f.hueOffset * 0.04, 0.5, 0.34 + f.hueOffset * 0.08);
      for (let b = 0; b < 3; b++) {
        const i = idx * 3 + b;
        dummy.position.set(f.x, f.y - 0.03, f.z);
        dummy.rotation.set(0, f.rotationY + (b * Math.PI * 2) / 3, 0);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        fernIM.setMatrixAt(i, dummy.matrix);
        fernIM.setColorAt(i, instColor);
      }
    });
    fernIM.instanceMatrix.needsUpdate = true;
    if (fernIM.instanceColor) fernIM.instanceColor.needsUpdate = true;
    fernIM.computeBoundingSphere();
    fernIM.visible = !ultraLowActive;
    decorFoliageMeshes.push(fernIM);
    scene.add(fernIM);
  }

  if (bushes.length > 0) {
    const bMain = new THREE.IcosahedronGeometry(0.42, 0);
    bMain.scale(1.15, 0.88, 1.05);
    bMain.translate(0, 0.3, 0);
    const bLobeA = new THREE.IcosahedronGeometry(0.32, 0);
    bLobeA.translate(-0.3, 0.24, 0.18);
    const bLobeB = new THREE.IcosahedronGeometry(0.3, 0);
    bLobeB.translate(0.28, 0.22, -0.16);
    disposables.push(bMain, bLobeA, bLobeB);

    const bushMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      flatShading: true,
    });
    disposables.push(bushMat);
    const imBM = new THREE.InstancedMesh(bMain, bushMat, bushes.length);
    const imBA = new THREE.InstancedMesh(bLobeA, bushMat, bushes.length);
    const imBB = new THREE.InstancedMesh(bLobeB, bushMat, bushes.length);

    bushes.forEach((b, i) => {
      dummy.position.set(b.x, b.y - 0.04, b.z);
      dummy.rotation.set(0, b.rotationY, 0);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      for (const im of [imBM, imBA, imBB]) im.setMatrixAt(i, dummy.matrix);
      instColor.setHSL(0.27 + b.hueOffset * 0.05, 0.46, 0.29 + b.hueOffset * 0.07);
      imBM.setColorAt(i, instColor);
      imBA.setColorAt(i, instColor.clone().offsetHSL(0.01, 0, 0.03));
      imBB.setColorAt(i, instColor.clone().offsetHSL(-0.01, 0, -0.02));
    });
    for (const im of [imBM, imBA, imBB]) {
      im.castShadow = !lowSpecActive;
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      shadowCasterMeshes.push(im);
      scene.add(im);
    }
  }

  if (flowers.length > 0) {
    const stemGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.36, 5);
    stemGeo.translate(0, 0.18, 0);
    const blossomGeo = new THREE.DodecahedronGeometry(0.085, 0);
    blossomGeo.scale(1.1, 0.55, 1.1);
    blossomGeo.translate(0, 0.37, 0);
    disposables.push(stemGeo, blossomGeo);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x527a3d, roughness: 0.75 });
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    disposables.push(stemMat, petalMat);

    const stemIM = new THREE.InstancedMesh(stemGeo, stemMat, flowers.length);
    const petalIM = new THREE.InstancedMesh(blossomGeo, petalMat, flowers.length);
    flowers.forEach((fl, i) => {
      dummy.position.set(fl.x, fl.y - 0.02, fl.z);
      dummy.rotation.set(0, fl.rotationY, 0);
      dummy.scale.setScalar(fl.scale);
      dummy.updateMatrix();
      stemIM.setMatrixAt(i, dummy.matrix);
      petalIM.setMatrixAt(i, dummy.matrix);
      if (fl.hueOffset < 0.42) instColor.setHex(0xf9e596);
      else if (fl.hueOffset < 0.76) instColor.setHex(0xfbf7ea);
      else instColor.setHex(0xd4c1ec);
      petalIM.setColorAt(i, instColor);
    });
    stemIM.instanceMatrix.needsUpdate = true;
    petalIM.instanceMatrix.needsUpdate = true;
    if (petalIM.instanceColor) petalIM.instanceColor.needsUpdate = true;
    stemIM.computeBoundingSphere();
    petalIM.computeBoundingSphere();
    stemIM.visible = !ultraLowActive;
    petalIM.visible = !ultraLowActive;
    decorFoliageMeshes.push(stemIM, petalIM);
    scene.add(stemIM, petalIM);
  }

  if (mushrooms.length > 0) {
    const stalkGeo = new THREE.CylinderGeometry(0.035, 0.048, 0.18, 6);
    stalkGeo.translate(0, 0.09, 0);
    const capGeo = new THREE.ConeGeometry(0.13, 0.1, 8);
    capGeo.translate(0, 0.2, 0);
    disposables.push(stalkGeo, capGeo);
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 0.7 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xc9744d, roughness: 0.52 });
    disposables.push(stalkMat, capMat);
    const stalkIM = new THREE.InstancedMesh(stalkGeo, stalkMat, mushrooms.length);
    const capIM = new THREE.InstancedMesh(capGeo, capMat, mushrooms.length);
    mushrooms.forEach((m, i) => {
      dummy.position.set(m.x, m.y - 0.01, m.z);
      dummy.rotation.set(0, m.rotationY, 0);
      dummy.scale.setScalar(m.scale);
      dummy.updateMatrix();
      stalkIM.setMatrixAt(i, dummy.matrix);
      capIM.setMatrixAt(i, dummy.matrix);
    });
    stalkIM.instanceMatrix.needsUpdate = true;
    capIM.instanceMatrix.needsUpdate = true;
    stalkIM.computeBoundingSphere();
    capIM.computeBoundingSphere();
    scene.add(stalkIM, capIM);
  }

  if (reeds.length > 0) {
    const reedStemGeo = new THREE.CylinderGeometry(0.022, 0.03, 1.35, 5);
    reedStemGeo.translate(0, 0.67, 0);
    const cattailGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.26, 6);
    cattailGeo.translate(0, 1.15, 0);
    disposables.push(reedStemGeo, cattailGeo);
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x5c7f43, roughness: 0.72 });
    const cattailMat = new THREE.MeshStandardMaterial({ color: 0x6c4a32, roughness: 0.85 });
    disposables.push(reedMat, cattailMat);
    const imR = new THREE.InstancedMesh(reedStemGeo, reedMat, reeds.length);
    const imC = new THREE.InstancedMesh(cattailGeo, cattailMat, reeds.length);
    reeds.forEach((r, i) => {
      dummy.position.set(r.x, r.y - 0.08, r.z);
      dummy.rotation.set((r.hueOffset - 0.5) * 0.14, r.rotationY, (r.hueOffset - 0.5) * 0.14);
      dummy.scale.setScalar(r.scale);
      dummy.updateMatrix();
      imR.setMatrixAt(i, dummy.matrix);
      imC.setMatrixAt(i, dummy.matrix);
    });
    imR.instanceMatrix.needsUpdate = true;
    imC.instanceMatrix.needsUpdate = true;
    imR.computeBoundingSphere();
    imC.computeBoundingSphere();
    scene.add(imR, imC);
  }

  // Lily pads & blossoms on Forest Lake
  if (layout.lilyPads.length > 0) {
    const padGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.03, 12, 1, false, 0.25, Math.PI * 1.84);
    disposables.push(padGeo);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x4b7f44, roughness: 0.58 });
    disposables.push(padMat);
    const padIM = new THREE.InstancedMesh(padGeo, padMat, layout.lilyPads.length);

    const lotusFlowers = layout.lilyPads.filter((lp) => lp.hasFlower);
    const lotusGeo = new THREE.ConeGeometry(0.14, 0.16, 6);
    lotusGeo.rotateX(Math.PI);
    lotusGeo.translate(0, 0.09, 0);
    disposables.push(lotusGeo);
    const lotusMat = new THREE.MeshStandardMaterial({ color: 0xf7dbe3, roughness: 0.48 });
    disposables.push(lotusMat);
    const lotusIM = new THREE.InstancedMesh(lotusGeo, lotusMat, Math.max(1, lotusFlowers.length));

    let fIdx = 0;
    layout.lilyPads.forEach((lp, i) => {
      dummy.position.set(lp.x, WATER_SURFACE_Y + 0.015, lp.z);
      dummy.rotation.set(0, lp.rotation, 0);
      dummy.scale.setScalar(lp.scale);
      dummy.updateMatrix();
      padIM.setMatrixAt(i, dummy.matrix);
      if (lp.hasFlower) {
        lotusIM.setMatrixAt(fIdx++, dummy.matrix);
      }
    });
    padIM.instanceMatrix.needsUpdate = true;
    padIM.computeBoundingSphere();
    scene.add(padIM);
    if (lotusFlowers.length > 0) {
      lotusIM.instanceMatrix.needsUpdate = true;
      lotusIM.computeBoundingSphere();
      scene.add(lotusIM);
    }
  }

  // 8. Composite Multi-Part Landmarks & Núi Bà Đen + Historical Heritage Structures
  // A) Tourist Signpost beside Cổng Khu Du Lịch Núi Bà Đen (4.8, 63)
  const signX = GATE_X + 4.8;
  const signZ = GATE_Z - 3;
  const signGroup = new THREE.Group();
  signGroup.position.set(signX, groundHeightAt(signX, signZ), signZ);
  signGroup.rotation.y = -0.35;
  const signBaseGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.24, 8);
  const signPostGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.92, 8);
  const signBoardGeo = new THREE.BoxGeometry(1.56, 0.6, 0.09);
  const signCapGeo = new THREE.BoxGeometry(1.68, 0.08, 0.16);
  const signMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.signMap, roughness: 0.72 });
  disposables.push(signBaseGeo, signPostGeo, signBoardGeo, signCapGeo, signMat);

  const sBase = new THREE.Mesh(signBaseGeo, stoneMat);
  sBase.position.y = 0.1;
  const sPost = new THREE.Mesh(signPostGeo, darkWoodMat);
  sPost.position.y = 0.96;
  const sBoard = new THREE.Mesh(signBoardGeo, [darkWoodMat, darkWoodMat, darkWoodMat, darkWoodMat, signMat, woodMat]);
  sBoard.position.set(0, 1.62, 0.13);
  const sCap = new THREE.Mesh(signCapGeo, darkWoodMat);
  sCap.position.set(0, 1.94, 0.13);
  for (const part of [sBase, sPost, sBoard, sCap]) {
    part.castShadow = !isSoftwareGl;
    part.receiveShadow = true;
    signGroup.add(part);
  }
  scene.add(signGroup);

  // B) Arched Timber Footbridge spanning Suối Núi Bà (x = 16)
  const bridgeX = 16;
  const bridgeZ = streamCenterZ(bridgeX);
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(bridgeX, 0, bridgeZ);

  const plankGeo = new THREE.BoxGeometry(3.45, 0.12, 0.48);
  const railPostGeo = new THREE.CylinderGeometry(0.08, 0.09, 1.1, 8);
  const railBarGeo = new THREE.BoxGeometry(0.11, 0.11, 8.2);
  const abutmentGeo = new THREE.BoxGeometry(3.9, 0.52, 1.0);
  disposables.push(plankGeo, railPostGeo, railBarGeo, abutmentGeo);

  for (let i = 0; i < 17; i++) {
    const t = i / 16;
    const pz = -4.0 + t * 8.0;
    const archY = 0.04 + Math.cos((pz / 4.4) * (Math.PI * 0.5)) * 0.58;
    const slope = -Math.sin((pz / 4.4) * (Math.PI * 0.5)) * 0.18;
    const plank = new THREE.Mesh(plankGeo, i % 2 === 0 ? woodMat : darkWoodMat);
    plank.position.set(0, archY - 0.06, pz);
    plank.rotation.x = slope;
    plank.castShadow = !isSoftwareGl;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);
  }
  for (const side of [-1.64, 1.64]) {
    for (const pz of [-3.8, 0, 3.8]) {
      const archY = 0.04 + Math.cos((pz / 4.4) * (Math.PI * 0.5)) * 0.58;
      const post = new THREE.Mesh(railPostGeo, darkWoodMat);
      post.position.set(side, archY + 0.5, pz);
      post.castShadow = !isSoftwareGl;
      bridgeGroup.add(post);
    }
    const topRail = new THREE.Mesh(railBarGeo, woodMat);
    topRail.position.set(side, 1.25, 0);
    topRail.castShadow = !isSoftwareGl;
    bridgeGroup.add(topRail);
  }
  for (const endZ of [-4.4, 4.4]) {
    const ab = new THREE.Mesh(abutmentGeo, stoneMat);
    ab.position.set(0, -0.18, endZ);
    ab.receiveShadow = true;
    bridgeGroup.add(ab);
  }
  scene.add(bridgeGroup);

  // Turning Wooden Waterwheel along Suối Núi Bà at x = 18.2
  const wheelX = 18.2;
  const wheelZ = streamCenterZ(wheelX);
  const wheelBaseGroup = new THREE.Group();
  wheelBaseGroup.position.set(wheelX, WATER_SURFACE_Y + 0.95, wheelZ - 2.1);

  const wPierGeo = new THREE.BoxGeometry(0.9, 2.1, 0.8);
  const wAxleGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.8, 8);
  wAxleGeo.rotateX(Math.PI / 2);
  const wRimGeo = new THREE.TorusGeometry(1.35, 0.09, 6, 16);
  const wSpokeGeo = new THREE.BoxGeometry(0.09, 2.7, 0.08);
  const wPaddleGeo = new THREE.BoxGeometry(0.42, 0.1, 0.72);
  disposables.push(wPierGeo, wAxleGeo, wRimGeo, wSpokeGeo, wPaddleGeo);

  const wPier = new THREE.Mesh(wPierGeo, stoneMat);
  wPier.position.set(0, -0.65, -0.75);
  wheelBaseGroup.add(wPier);

  const wheelSpinner = new THREE.Group();
  const axle = new THREE.Mesh(wAxleGeo, darkWoodMat);
  const rimF = new THREE.Mesh(wRimGeo, woodMat);
  rimF.position.z = 0.34;
  const rimB = new THREE.Mesh(wRimGeo, woodMat);
  rimB.position.z = -0.34;
  wheelSpinner.add(axle, rimF, rimB);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    const spF = new THREE.Mesh(wSpokeGeo, darkWoodMat);
    spF.position.z = 0.34;
    spF.rotation.z = a;
    const spB = new THREE.Mesh(wSpokeGeo, darkWoodMat);
    spB.position.z = -0.34;
    spB.rotation.z = a;
    wheelSpinner.add(spF, spB);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pad = new THREE.Mesh(wPaddleGeo, woodMat);
    pad.position.set(Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0);
    pad.rotation.z = a;
    wheelSpinner.add(pad);
  }
  wheelBaseGroup.add(wheelSpinner);
  scene.add(wheelBaseGroup);

  // C) Hồ Thủy Dương Boat Pier (x = 19.5..28.5, z = LAKE_CENTER_Z = 24) & Moored Rowboat
  const pierGroup = new THREE.Group();
  const pierPlankGeo = new THREE.BoxGeometry(0.56, 0.12, 3.2);
  const pierBeamGeo = new THREE.BoxGeometry(9.2, 0.18, 0.2);
  const pilingGeo = new THREE.CylinderGeometry(0.14, 0.16, 2.6, 8);
  const lCoreGeo = new THREE.BoxGeometry(0.22, 0.28, 0.22);
  disposables.push(pierPlankGeo, pierBeamGeo, pilingGeo, lCoreGeo);

  for (let i = 0; i < 14; i++) {
    const px = 19.8 + i * 0.65;
    const t = Math.max(0, Math.min(1, (px - 19.5) / 1.4));
    const baseShore = groundHeightAt(19.5, LAKE_CENTER_Z);
    const py = baseShore + (0.32 - baseShore) * t;
    const plank = new THREE.Mesh(pierPlankGeo, i % 2 === 0 ? woodMat : darkWoodMat);
    plank.position.set(px, py - 0.06, LAKE_CENTER_Z);
    plank.castShadow = !isSoftwareGl;
    plank.receiveShadow = true;
    pierGroup.add(plank);
  }
  for (const bz of [LAKE_CENTER_Z - 1.4, LAKE_CENTER_Z + 1.4]) {
    const beam = new THREE.Mesh(pierBeamGeo, darkWoodMat);
    beam.position.set(24.1, 0.14, bz);
    pierGroup.add(beam);
    for (const bx of [21.5, 25.0, 28.2]) {
      const piling = new THREE.Mesh(pilingGeo, darkWoodMat);
      piling.position.set(bx, -0.45, bz);
      piling.castShadow = !isSoftwareGl;
      pierGroup.add(piling);
    }
  }
  const pierPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 6), darkWoodMat);
  pierPost.position.set(28.2, 1.0, LAKE_CENTER_Z - 1.4);
  const pierLamp = new THREE.Mesh(lCoreGeo, lanternGlowMat);
  pierLamp.position.set(28.2, 1.95, LAKE_CENTER_Z - 1.4);
  disposables.push(pierPost.geometry);
  pierGroup.add(pierPost, pierLamp);
  scene.add(pierGroup);

  // Moored Wooden Rowboat bobbing near Hồ Thủy Dương pier
  const boatGroup = new THREE.Group();
  boatGroup.position.set(27.0, WATER_SURFACE_Y + 0.05, LAKE_CENTER_Z + 3.6);
  boatGroup.rotation.y = 0.35;
  const boatHullGeo = new THREE.BoxGeometry(2.6, 0.36, 1.25);
  const boatBowGeo = new THREE.ConeGeometry(0.66, 1.0, 4);
  boatBowGeo.rotateZ(-Math.PI / 2);
  boatBowGeo.rotateX(Math.PI / 4);
  const boatSeatGeo = new THREE.BoxGeometry(0.32, 0.07, 1.15);
  const boatOarGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6);
  disposables.push(boatHullGeo, boatBowGeo, boatSeatGeo, boatOarGeo);

  const hull = new THREE.Mesh(boatHullGeo, darkWoodMat);
  const bow = new THREE.Mesh(boatBowGeo, woodMat);
  bow.position.x = 1.65;
  bow.scale.set(0.45, 0.9, 1.0);
  const bSeat1 = new THREE.Mesh(boatSeatGeo, woodMat);
  bSeat1.position.set(-0.45, 0.18, 0);
  const bSeat2 = new THREE.Mesh(boatSeatGeo, woodMat);
  bSeat2.position.set(0.55, 0.18, 0);
  const oar = new THREE.Mesh(boatOarGeo, woodMat);
  oar.rotation.z = Math.PI / 2;
  oar.rotation.y = 0.2;
  oar.position.set(0.1, 0.24, 0.42);
  boatGroup.add(hull, bow, bSeat1, bSeat2, oar);
  scene.add(boatGroup);

  // D) Walkable Fallen Mossy Log near mountain stream bank (11.2, 28.5)
  const fallenLogGeo = new THREE.CylinderGeometry(0.55, 0.62, 7.2, 10);
  fallenLogGeo.rotateX(Math.PI / 2);
  disposables.push(fallenLogGeo);
  const fallenLog = new THREE.Mesh(fallenLogGeo, barkMat);
  fallenLog.position.set(11.2, groundHeightAt(11.2, 28.5) + 0.34, 28.5);
  fallenLog.castShadow = !isSoftwareGl;
  fallenLog.receiveShadow = true;
  scene.add(fallenLog);

  // E) Khu Du Lịch Núi Bà Đen (Base, Chùa Bà, Tượng Phật Bà 986m) + Khu Di Tích Lịch Sử Việt Nam
  const mountainLandmarks = buildMountainAndHeritageLandmarks(scene, isSoftwareGl, {
    woodMat,
    darkWoodMat,
    stoneMat,
    brassMat,
    lanternGlowMat,
    emberMat,
    waterMat,
    contactShadowMat,
  });

  // E2) Stone Trail Lanterns marking Núi Bà Đen climbing paths (EAST_ASCENT_PATH & PAGODA_SUMMIT_PATH)
  const trailLanternPts = getHikingTrailLanternPoints();
  if (trailLanternPts.length > 0) {
    const tlBaseGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.24, 6);
    const tlPostGeo = new THREE.CylinderGeometry(0.085, 0.11, 0.92, 6);
    const tlCoreGeo = new THREE.BoxGeometry(0.2, 0.24, 0.2);
    const tlCapGeo = new THREE.ConeGeometry(0.32, 0.2, 4);
    tlCapGeo.rotateY(Math.PI / 4);
    disposables.push(tlBaseGeo, tlPostGeo, tlCoreGeo, tlCapGeo);

    const tlBaseIM = new THREE.InstancedMesh(tlBaseGeo, stoneMat, trailLanternPts.length);
    const tlPostIM = new THREE.InstancedMesh(tlPostGeo, darkWoodMat, trailLanternPts.length);
    const tlCoreIM = new THREE.InstancedMesh(tlCoreGeo, lanternGlowMat, trailLanternPts.length);
    const tlCapIM = new THREE.InstancedMesh(tlCapGeo, stoneMat, trailLanternPts.length);
    tlBaseIM.receiveShadow = true;
    tlPostIM.castShadow = !isSoftwareGl;

    trailLanternPts.forEach((pt, i) => {
      dummy.rotation.set(0, i * 0.4, 0);
      dummy.scale.setScalar(1);

      dummy.position.set(pt.x, pt.y + 0.12, pt.z);
      dummy.updateMatrix();
      tlBaseIM.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pt.x, pt.y + 0.7, pt.z);
      dummy.updateMatrix();
      tlPostIM.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pt.x, pt.y + 1.26, pt.z);
      dummy.updateMatrix();
      tlCoreIM.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pt.x, pt.y + 1.46, pt.z);
      dummy.updateMatrix();
      tlCapIM.setMatrixAt(i, dummy.matrix);
    });

    for (const im of [tlBaseIM, tlPostIM, tlCoreIM, tlCapIM]) {
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      scene.add(im);
    }
  }

  // 9. Dynamic Physics Meshes (Crates & Barrels synced from DynamicPropState[])
  const crateGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  const barrelGeo = new THREE.CylinderGeometry(0.38, 0.42, 1.0, 12);
  const barrelBandGeo = new THREE.CylinderGeometry(0.415, 0.415, 0.08, 12);
  disposables.push(crateGeo, barrelGeo, barrelBandGeo);

  const dynamicMeshes = new Map<number, THREE.Object3D>();
  for (const dp of layout.initialDynamicProps) {
    let obj: THREE.Object3D;
    if (dp.kind === 'crate') {
      const m = new THREE.Mesh(crateGeo, crateMat);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = true;
      obj = m;
    } else {
      const g = new THREE.Group();
      const body = new THREE.Mesh(barrelGeo, woodMat);
      const bandTop = new THREE.Mesh(barrelBandGeo, brassMat);
      bandTop.position.y = 0.28;
      const bandBot = new THREE.Mesh(barrelBandGeo, brassMat);
      bandBot.position.y = -0.28;
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = true;
      g.add(body, bandTop, bandBot);
      obj = g;
    }
    obj.position.set(dp.x, dp.y, dp.z);
    obj.rotation.y = dp.rotY;
    scene.add(obj);
    dynamicMeshes.set(dp.id, obj);
  }

  // 10. Animated Butterflies along wildflower meadows (InstancedMesh)
  const butterflyCount = 22;
  const wingGeo = new THREE.PlaneGeometry(0.18, 0.14);
  wingGeo.rotateX(-Math.PI / 2);
  disposables.push(wingGeo);
  const wingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  });
  disposables.push(wingMat);
  const butterflyIM = new THREE.InstancedMesh(wingGeo, wingMat, butterflyCount);
  const butterflyAnchors = Array.from({ length: butterflyCount }, (_, i) => {
    const a = i * 2.1;
    const d = 12 + (i * 4.5) % 58;
    let x = Math.cos(a) * d;
    let z = 14 + Math.sin(a) * d;
    if (isInWaterArea(x, z)) {
      x = -24 + (i % 5) * 4;
      z = 48 + (i % 4) * 3;
    }
    return {
      x,
      z,
      baseY: groundHeightAt(x, z) + 0.9 + (i % 4) * 0.25,
      phase: i * 0.85,
      color: i % 3 === 0 ? 0xf6d56f : i % 3 === 1 ? 0xfae8c8 : 0xbddff4,
    };
  });
  butterflyAnchors.forEach((b, i) => {
    instColor.setHex(b.color);
    butterflyIM.setColorAt(i, instColor);
  });
  if (butterflyIM.instanceColor) butterflyIM.instanceColor.needsUpdate = true;
  butterflyIM.frustumCulled = false;
  scene.add(butterflyIM);

  // 11. Pooled Sunlit Pollen Motes & Mountain Mist + Pooled Water Splash Droplets (Zero-GC!)
  const moteCount = 320;
  const motePositions = new Float32Array(moteCount * 3);
  const moteBaseY = new Float32Array(moteCount);
  const motePhases = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const radius = 4 + ((i * 23) % 104);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = groundHeightAt(x, z) + 0.8 + ((i * 7) % 55) * 0.08;
    motePositions[i * 3] = x;
    motePositions[i * 3 + 1] = y;
    motePositions[i * 3 + 2] = z;
    moteBaseY[i] = y;
    motePhases[i] = i * 0.37;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xfff3c4,
    map: textures.moteMap,
    size: 0.16,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  disposables.push(moteGeo, moteMat);
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.visible = !ultraLowActive;
  scene.add(motePoints);

  // Pooled water splash droplets (140 particles) + Expanding ripple rings
  const splashPoolSize = 140;
  const splashPos = new Float32Array(splashPoolSize * 3);
  const splashVel = new Float32Array(splashPoolSize * 3);
  const splashLife = new Float32Array(splashPoolSize);
  for (let i = 0; i < splashPoolSize; i++) {
    splashPos[i * 3 + 1] = -999;
    splashLife[i] = 0;
  }
  let splashHead = 0;
  const splashGeo = new THREE.BufferGeometry();
  splashGeo.setAttribute('position', new THREE.BufferAttribute(splashPos, 3));
  const splashMat = new THREE.PointsMaterial({
    color: 0xf0fbff,
    map: textures.moteMap,
    size: 0.25,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  disposables.push(splashGeo, splashMat);
  const splashPoints = new THREE.Points(splashGeo, splashMat);
  splashPoints.frustumCulled = false;
  scene.add(splashPoints);

  // Concentric expanding ripple rings on water surface
  const ripplePoolSize = 26;
  const rippleGeo = new THREE.PlaneGeometry(1.0, 1.0);
  rippleGeo.rotateX(-Math.PI / 2);
  disposables.push(rippleGeo);
  const ripplePool: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    maxAge: number;
    maxScale: number;
  }> = [];
  for (let i = 0; i < ripplePoolSize; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: textures.rippleRingMap,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    disposables.push(mat);
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    ripplePool.push({ mesh, mat, age: 0, maxAge: 1, maxScale: 1 });
  }
  let rippleHead = 0;

  const spawnWaterRipple = (x: number, y: number, z: number, maxScale = 2.4) => {
    const r = ripplePool[rippleHead];
    rippleHead = (rippleHead + 1) % ripplePoolSize;
    r.mesh.position.set(x, y + 0.03, z);
    r.mesh.scale.setScalar(0.35);
    r.mesh.visible = true;
    r.age = 0;
    r.maxAge = 0.95;
    r.maxScale = maxScale;
    r.mat.opacity = 0.72;
  };

  const spawnWaterSplash = (x: number, y: number, z: number, count = 16, includeRing = true) => {
    for (let k = 0; k < count; k++) {
      const idx = splashHead;
      splashHead = (splashHead + 1) % splashPoolSize;
      const a = (k / count) * Math.PI * 2 + Math.random() * 0.6;
      const speed = 1.2 + Math.random() * 2.4;
      splashPos[idx * 3] = x + Math.cos(a) * 0.24;
      splashPos[idx * 3 + 1] = y + 0.1;
      splashPos[idx * 3 + 2] = z + Math.sin(a) * 0.24;
      splashVel[idx * 3] = Math.cos(a) * speed;
      splashVel[idx * 3 + 1] = 2.6 + Math.random() * 2.6;
      splashVel[idx * 3 + 2] = Math.sin(a) * speed;
      splashLife[idx] = 0.55 + Math.random() * 0.3;
    }
    if (includeRing) {
      spawnWaterRipple(x, y, z, count >= 14 ? 2.8 : 1.75);
    }
  };

  // Pooled Hiking Footstep Dust Puffs & Fading Boot Footprint Decals (Zero-GC)
  const footDustPoolSize = 110;
  const footDustPos = new Float32Array(footDustPoolSize * 3);
  const footDustVel = new Float32Array(footDustPoolSize * 3);
  const footDustLife = new Float32Array(footDustPoolSize);
  for (let i = 0; i < footDustPoolSize; i++) {
    footDustPos[i * 3 + 1] = -999;
    footDustLife[i] = 0;
  }
  let footDustHead = 0;
  const footDustGeo = new THREE.BufferGeometry();
  footDustGeo.setAttribute('position', new THREE.BufferAttribute(footDustPos, 3));
  const footDustMat = new THREE.PointsMaterial({
    color: 0xead7b0,
    map: textures.moteMap,
    size: 0.32,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  disposables.push(footDustGeo, footDustMat);
  const footDustPoints = new THREE.Points(footDustGeo, footDustMat);
  footDustPoints.frustumCulled = false;
  scene.add(footDustPoints);

  const footprintPoolSize = 36;
  const footprintGeo = new THREE.PlaneGeometry(0.24, 0.38);
  footprintGeo.rotateX(-Math.PI / 2);
  disposables.push(footprintGeo);
  const footprintPool: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    maxAge: number;
  }> = [];
  for (let i = 0; i < footprintPoolSize; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe4ca8e,
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    disposables.push(mat);
    const mesh = new THREE.Mesh(footprintGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    footprintPool.push({ mesh, mat, age: 0, maxAge: 4.5 });
  }
  let footprintHead = 0;

  const spawnHikingStepFx = (
    x: number,
    y: number,
    z: number,
    yaw: number,
    stepIdx: number,
    speed: number,
    climbingSlope: boolean,
  ) => {
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const side = stepIdx % 2 === 0 ? -1 : 1;
    const fx = x + rightX * side * 0.16;
    const fz = z + rightZ * side * 0.16;
    const fy = Math.max(y, groundHeightAt(fx, fz)) + 0.035;

    const fp = footprintPool[footprintHead];
    footprintHead = (footprintHead + 1) % footprintPoolSize;
    fp.mesh.position.set(fx, fy, fz);
    fp.mesh.rotation.set(0, yaw, 0);
    fp.mesh.scale.setScalar(climbingSlope ? 1.1 : 0.96);
    fp.mesh.visible = true;
    fp.age = 0;
    fp.maxAge = climbingSlope ? 5.2 : 3.8;
    fp.mat.opacity = 0.56;

    const puffCount = climbingSlope || speed > 5.8 ? 8 : 5;
    for (let k = 0; k < puffCount; k++) {
      const idx = footDustHead;
      footDustHead = (footDustHead + 1) % footDustPoolSize;
      const spreadA = Math.random() * Math.PI * 2;
      const spreadR = 0.08 + Math.random() * 0.22;
      footDustPos[idx * 3] = fx + Math.cos(spreadA) * spreadR;
      footDustPos[idx * 3 + 1] = fy + 0.08 + Math.random() * 0.1;
      footDustPos[idx * 3 + 2] = fz + Math.sin(spreadA) * spreadR;
      footDustVel[idx * 3] = -fwdX * (0.4 + Math.random() * 0.5) + Math.cos(spreadA) * 0.45;
      footDustVel[idx * 3 + 1] = 0.65 + Math.random() * (climbingSlope ? 0.9 : 0.55);
      footDustVel[idx * 3 + 2] = -fwdZ * (0.4 + Math.random() * 0.5) + Math.sin(spreadA) * 0.45;
      footDustLife[idx] = 0.48 + Math.random() * 0.34;
    }
  };

  // Wildlife 3D rigs + rising hearts
  const wildlifeSystem = createWildlifeSceneSystem(
    scene,
    initialAnimals,
    isSoftwareGl,
    contactShadowMat,
    textures.heartMap,
  );

  // Explorer 3rd-person avatar + Remote multiplayer avatars + Autonomous Sightseeing Tour Buggy + Throwable Pinecones
  const playerAvatar = buildPlayerAvatar(scene, isSoftwareGl, contactShadowMat);
  const remoteAvatars = new Map<string, RemotePlayerAvatarHandle>();
  const tourVehicleMesh = buildTourVehicleMesh(
    scene,
    isSoftwareGl,
    woodMat,
    darkWoodMat,
    brassMat,
    contactShadowMat,
  );

  // Scenic Cable Car Gondola for player rides (tall panoramic cabin)
  const playerGondolaGroup = new THREE.Group();
  playerGondolaGroup.visible = false;
  const pgHangerGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.08, 6);
  const pgRoofGeo = new THREE.BoxGeometry(1.82, 0.18, 1.54);
  const pgGlassGeo = new THREE.BoxGeometry(1.68, 1.52, 1.40);
  const pgBaseGeo = new THREE.BoxGeometry(1.78, 0.36, 1.5);
  const pgTrimGeo = new THREE.BoxGeometry(1.8, 0.08, 1.52);
  const pgCornerPostGeo = new THREE.BoxGeometry(0.06, 1.54, 0.06);
  const pgBenchGeo = new THREE.BoxGeometry(1.42, 0.1, 0.34);
  const pgHangerMat = new THREE.MeshStandardMaterial({ color: 0xbec7ce, roughness: 0.25, metalness: 0.3 });
  const pgRoofMat = new THREE.MeshStandardMaterial({ color: 0xe3b84c, roughness: 0.24, metalness: 0.24 });
  const pgGlassMat = new THREE.MeshStandardMaterial({ color: 0x4f7d8b, roughness: 0.12, metalness: 0.18, transparent: true, opacity: 0.62 });
  const pgBaseMat = new THREE.MeshStandardMaterial({ color: 0x8f221d, roughness: 0.38, metalness: 0.06 });
  disposables.push(pgHangerGeo, pgRoofGeo, pgGlassGeo, pgBaseGeo, pgTrimGeo, pgCornerPostGeo, pgBenchGeo, pgHangerMat, pgRoofMat, pgGlassMat, pgBaseMat);

  const pgHanger = new THREE.Mesh(pgHangerGeo, pgHangerMat);
  pgHanger.position.y = -0.52;
  const pgRoof = new THREE.Mesh(pgRoofGeo, pgRoofMat);
  pgRoof.position.y = -1.04;
  const pgGlass = new THREE.Mesh(pgGlassGeo, pgGlassMat);
  pgGlass.position.y = -1.90;
  const pgBase = new THREE.Mesh(pgBaseGeo, pgBaseMat);
  pgBase.position.y = -2.85;
  const pgTrim = new THREE.Mesh(pgTrimGeo, pgRoofMat);
  pgTrim.position.y = -2.66;
  const pgBench = new THREE.Mesh(pgBenchGeo, woodMat);
  pgBench.position.set(0, -2.52, -0.35);
  playerGondolaGroup.add(pgHanger, pgRoof, pgGlass, pgBase, pgTrim, pgBench);
  for (const cx of [-0.80, 0.80]) {
    for (const cz of [-0.66, 0.66]) {
      const post = new THREE.Mesh(pgCornerPostGeo, pgHangerMat);
      post.position.set(cx, -1.90, cz);
      playerGondolaGroup.add(post);
    }
  }
  scene.add(playerGondolaGroup);

  const orbGeo = new THREE.DodecahedronGeometry(0.115, 0);
  orbGeo.scale(1.08, 0.84, 0.96);
  const remoteRockMat = new THREE.MeshStandardMaterial({
    color: 0x9b9589,
    map: textures.stoneMap,
    roughness: 0.9,
    metalness: 0.05,
  });
  disposables.push(orbGeo, remoteRockMat);
  const orbMeshes: THREE.Mesh[] = Array.from({ length: 12 }, () => {
    const m = new THREE.Mesh(orbGeo, stoneMat);
    m.visible = false;
    m.castShadow = !isSoftwareGl;
    scene.add(m);
    return m;
  });
  const remoteOrbMeshes: THREE.Mesh[] = Array.from({ length: 16 }, () => {
    const m = new THREE.Mesh(orbGeo, remoteRockMat);
    m.visible = false;
    m.castShadow = !isSoftwareGl;
    scene.add(m);
    return m;
  });

  // Pooled Rock Hit Sparks & Dust Burst (Zero-GC)
  const rockSparkPoolSize = 96;
  const rockSparkPos = new Float32Array(rockSparkPoolSize * 3);
  const rockSparkVel = new Float32Array(rockSparkPoolSize * 3);
  const rockSparkLife = new Float32Array(rockSparkPoolSize);
  for (let i = 0; i < rockSparkPoolSize; i++) {
    rockSparkPos[i * 3 + 1] = -999;
    rockSparkLife[i] = 0;
  }
  let rockSparkHead = 0;
  const rockSparkGeo = new THREE.BufferGeometry();
  rockSparkGeo.setAttribute('position', new THREE.BufferAttribute(rockSparkPos, 3));
  const rockSparkMat = new THREE.PointsMaterial({
    color: 0xffd578,
    map: textures.moteMap,
    size: 0.28,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  disposables.push(rockSparkGeo, rockSparkMat);
  const rockSparkPoints = new THREE.Points(rockSparkGeo, rockSparkMat);
  rockSparkPoints.frustumCulled = false;
  scene.add(rockSparkPoints);

  const spawnRockHitFx = (x: number, y: number, z: number, isPlayerHit = false) => {
    const count = isPlayerHit ? 16 : 8;
    for (let k = 0; k < count; k++) {
      const idx = rockSparkHead;
      rockSparkHead = (rockSparkHead + 1) % rockSparkPoolSize;
      const a = (k / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = (isPlayerHit ? 2.4 : 1.4) + Math.random() * 2.2;
      rockSparkPos[idx * 3] = x + Math.cos(a) * 0.14;
      rockSparkPos[idx * 3 + 1] = y + 0.05;
      rockSparkPos[idx * 3 + 2] = z + Math.sin(a) * 0.14;
      rockSparkVel[idx * 3] = Math.cos(a) * spd;
      rockSparkVel[idx * 3 + 1] = 2.0 + Math.random() * 2.4;
      rockSparkVel[idx * 3 + 2] = Math.sin(a) * spd;
      rockSparkLife[idx] = 0.42 + Math.random() * 0.24;
    }
  };

  // Warm temple incense cauldron point light at Chùa Bà courtyard
  const fireLight = new THREE.PointLight(0xff8e42, 0, 18, 1.7);
  fireLight.position.set(CHUA_BA_X, Y_PAGODA + 1.5, CHUA_BA_Z - 0.5);
  scene.add(fireLight);

  // Interactive Tây Ninh heritage service stations (Food, Drink x2, Hammock Cafe, Campsite)
  const serviceStationsScene = buildServiceStations(woodMat, darkWoodMat, stoneMat, isSoftwareGl);
  scene.add(serviceStationsScene.group);

  // Falling golden & green leaves InstancedMesh (180 tumbling leaves, 1 draw call)
  const LEAF_PARTICLE_COUNT = 180;
  const leafGeo = new THREE.PlaneGeometry(0.28, 0.15, 2, 1);
  const leafPos = leafGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < leafPos.count; i++) {
    const lx = leafPos.getX(i);
    leafPos.setZ(i, Math.abs(lx) * 0.35 - 0.02);
  }
  leafGeo.computeVertexNormals();
  const fallingLeafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const fallingLeavesIM = new THREE.InstancedMesh(leafGeo, fallingLeafMat, LEAF_PARTICLE_COUNT);
  fallingLeavesIM.frustumCulled = false;
  fallingLeavesIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const leafPalette = [
    new THREE.Color(0xe6b84c),
    new THREE.Color(0xd99b38),
    new THREE.Color(0x9fc255),
    new THREE.Color(0x6da34d),
    new THREE.Color(0xc97b36),
  ];
  const leafData: Array<{
    ox: number;
    oy: number;
    oz: number;
    fallSpeed: number;
    swayAmp: number;
    swayFreq: number;
    spinX: number;
    spinY: number;
    spinZ: number;
    phase: number;
    scale: number;
  }> = [];
  for (let i = 0; i < LEAF_PARTICLE_COUNT; i++) {
    leafData.push({
      ox: (Math.random() - 0.5) * 64,
      oy: Math.random() * 20,
      oz: (Math.random() - 0.5) * 64,
      fallSpeed: 0.95 + Math.random() * 1.15,
      swayAmp: 0.6 + Math.random() * 1.2,
      swayFreq: 0.6 + Math.random() * 0.9,
      spinX: (Math.random() - 0.5) * 2.8,
      spinY: (Math.random() - 0.5) * 3.1,
      spinZ: (Math.random() - 0.5) * 2.4,
      phase: Math.random() * Math.PI * 2,
      scale: 0.72 + Math.random() * 0.68,
    });
    fallingLeavesIM.setColorAt(i, leafPalette[i % leafPalette.length]);
  }
  if (fallingLeavesIM.instanceColor) fallingLeavesIM.instanceColor.needsUpdate = true;
  scene.add(fallingLeavesIM);
  disposables.push(leafGeo, fallingLeafMat);

  let wakeCooldown = 0;
  let wheelSplashCooldown = 0;
  let waveNormalTick = 0;
  let fxThrottleTick = 0;
  let lastFootStepIdx = -1;
  let prevStepPlayerX = 0;
  let prevStepPlayerZ = 75;
  let currentLightingMode: 'standard' | 'ue5' = 'standard';
  let currentAtmosphere: WorldAtmosphere = 'morning';
  let currentTimeOfDayMinutes: number | null = null;
  let currentCampfireIntensity = 0.8;
  let currentLanternIntensity = 0.9;

  const applyCombinedLighting = () => {
    const isUe5 = currentLightingMode === 'ue5';
    const mul = isUe5 ? 1.18 : 1.0;

    const isNight = currentAtmosphere === 'night';
    sky.visible = !isNight && !ultraLowActive;
    liteSkyDome.visible = !isNight && ultraLowActive;
    starPoints.visible = isNight;

    if (currentAtmosphere === 'morning') {
      const phiA = THREE.MathUtils.degToRad(90 - 29);
      const thetaA = THREE.MathUtils.degToRad(142);
      sunVec.setFromSphericalCoords(1, phiA, thetaA);
      skyUniforms['sunPosition'].value.copy(sunVec);
      skyUniforms['turbidity'].value = isUe5 ? 2.6 : 3.2;
      skyUniforms['rayleigh'].value = isUe5 ? 1.4 : 1.15;
      fogColor.setHex(0xd7e7db);
      (scene.fog as THREE.FogExp2).density = 0.0042;
      sunLight.color.setHex(isUe5 ? 0xffe9c2 : 0xfff1d4);
      sunLight.intensity = 2.08 * mul;
      hemiLight.color.setHex(0xd9efff);
      hemiLight.groundColor.setHex(0x4f6841);
      hemiLight.intensity = 1.05 * mul;
      bounceFillLight.color.setHex(0xc2e2ff);
      bounceFillLight.intensity = isUe5 ? 0.58 : 0.32;
      scene.environmentIntensity = isUe5 ? 0.62 : 0.42;
      renderer.toneMappingExposure = isUe5 ? 1.14 : 1.08;
      lanternGlowMat.emissiveIntensity = 0.9;
      moteMat.color.setHex(0xfff3c4);
      moteMat.size = 0.16;
      moteMat.opacity = 0.85;
      fireLight.intensity = 0.6;
    } else if (currentAtmosphere === 'afternoon') {
      const phiA = THREE.MathUtils.degToRad(90 - 46);
      const thetaA = THREE.MathUtils.degToRad(212);
      sunVec.setFromSphericalCoords(1, phiA, thetaA);
      skyUniforms['sunPosition'].value.copy(sunVec);
      skyUniforms['turbidity'].value = isUe5 ? 2.2 : 2.8;
      skyUniforms['rayleigh'].value = 0.92;
      fogColor.setHex(0xdfead0);
      (scene.fog as THREE.FogExp2).density = 0.0036;
      sunLight.color.setHex(0xfff4d8);
      sunLight.intensity = 2.35 * mul;
      hemiLight.color.setHex(0xe5f3ff);
      hemiLight.groundColor.setHex(0x5b6e3f);
      hemiLight.intensity = 1.16 * mul;
      bounceFillLight.color.setHex(0xd5e8ff);
      bounceFillLight.intensity = isUe5 ? 0.62 : 0.36;
      scene.environmentIntensity = isUe5 ? 0.68 : 0.48;
      renderer.toneMappingExposure = isUe5 ? 1.12 : 1.06;
      lanternGlowMat.emissiveIntensity = 0.45;
      moteMat.color.setHex(0xfff6d2);
      moteMat.size = 0.17;
      moteMat.opacity = 0.82;
      fireLight.intensity = 0.4;
    } else if (currentAtmosphere === 'sunset') {
      const phiA = THREE.MathUtils.degToRad(90 - 8);
      const thetaA = THREE.MathUtils.degToRad(252);
      sunVec.setFromSphericalCoords(1, phiA, thetaA);
      skyUniforms['sunPosition'].value.copy(sunVec);
      skyUniforms['turbidity'].value = 7.4;
      skyUniforms['rayleigh'].value = 3.1;
      fogColor.setHex(0xe2b494);
      (scene.fog as THREE.FogExp2).density = 0.0052;
      sunLight.color.setHex(0xff9f59);
      sunLight.intensity = 2.2 * mul;
      hemiLight.color.setHex(0xffbe94);
      hemiLight.groundColor.setHex(0x463628);
      hemiLight.intensity = 0.92 * mul;
      bounceFillLight.color.setHex(0x889fd6);
      bounceFillLight.intensity = isUe5 ? 0.65 : 0.4;
      scene.environmentIntensity = isUe5 ? 0.56 : 0.38;
      renderer.toneMappingExposure = isUe5 ? 1.16 : 1.08;
      lanternGlowMat.emissiveIntensity = 1.85;
      moteMat.color.setHex(0xffd27a);
      moteMat.size = 0.2;
      moteMat.opacity = 0.9;
      fireLight.intensity = 2.4;
    } else {
      // 'night' — Moonlit Fireflies Second World
      fogColor.setHex(0x0f1c2e);
      (scene.fog as THREE.FogExp2).density = 0.0076;
      sunLight.color.setHex(0x8cb4ff);
      sunLight.intensity = isUe5 ? 0.72 : 0.56;
      hemiLight.color.setHex(0x3a527a);
      hemiLight.groundColor.setHex(0x142119);
      hemiLight.intensity = isUe5 ? 0.76 : 0.6;
      bounceFillLight.color.setHex(0x5876a8);
      bounceFillLight.intensity = isUe5 ? 0.42 : 0.26;
      scene.environmentIntensity = 0.25;
      renderer.toneMappingExposure = 1.05;
      lanternGlowMat.emissiveIntensity = 2.7;
      moteMat.color.setHex(0xb8ff66);
      moteMat.size = 0.26;
      moteMat.opacity = 0.96;
      fireLight.intensity = 4.2;
    }

    if (currentTimeOfDayMinutes !== null) {
      const s = sampleDayNightLighting(currentTimeOfDayMinutes);
      const isNightNow = s.nightFactor >= 0.72;
      sky.visible = !isNightNow && !ultraLowActive;
      liteSkyDome.visible = !isNightNow && ultraLowActive;
      starPoints.visible = s.nightFactor > 0.32;
      if (starPoints.visible) {
        starMat.opacity = Math.min(0.88, Math.max(0.08, (s.nightFactor - 0.28) * 1.25));
      }

      const phiC = THREE.MathUtils.degToRad(90 - s.sunElevationDeg);
      const thetaC = THREE.MathUtils.degToRad(s.sunAzimuthDeg);
      sunVec.setFromSphericalCoords(1, phiC, thetaC);
      skyUniforms['sunPosition'].value.copy(sunVec);
      skyUniforms['turbidity'].value = s.skyTurbidity;
      skyUniforms['rayleigh'].value = s.skyRayleigh;

      fogColor.setHex(s.fogHex);
      (scene.fog as THREE.FogExp2).density = s.fogDensity;
      sunLight.color.setHex(s.sunColorHex);
      sunLight.intensity = s.sunIntensity * mul;
      hemiLight.color.setHex(s.hemiSkyHex);
      hemiLight.groundColor.setHex(s.hemiGroundHex);
      hemiLight.intensity = s.hemiIntensity * mul;
      bounceFillLight.color.setHex(isNightNow ? 0x5876a8 : 0xc2e2ff);
      bounceFillLight.intensity = (isUe5 ? 0.56 : 0.34) * (isNightNow ? 0.75 : 1.0);
      scene.environmentIntensity = (isUe5 ? 0.58 : 0.4) * (1 - s.nightFactor * 0.45);
      renderer.toneMappingExposure = s.exposure + (isUe5 ? 0.04 : 0);
      lanternGlowMat.emissiveIntensity = s.lanternIntensity;
      currentLanternIntensity = s.lanternIntensity;
      currentCampfireIntensity = s.campfireIntensity;
      moteMat.color.setHex(s.nightFactor > 0.45 ? 0xb8ff66 : 0xfff3c4);
      moteMat.size = s.nightFactor > 0.45 ? 0.25 : 0.16;
      moteMat.opacity = s.nightFactor > 0.45 ? 0.94 : 0.82;
      fireLight.intensity = s.campfireIntensity * 0.85;

      (scene.fog as THREE.FogExp2).color.copy(fogColor);
      if (lowSpecActive) {
        (scene.fog as THREE.FogExp2).density = Math.max((scene.fog as THREE.FogExp2).density, 0.0054);
        scene.environmentIntensity = Math.min(scene.environmentIntensity, 0.18);
      }
      scene.background = fogColor;
      sunLight.position.copy(sunVec).multiplyScalar(120).add(sunLight.target.position);
      if (isNightNow) {
        sunLight.position.set(-48, 68, -32);
      }
      return;
    }

    (scene.fog as THREE.FogExp2).color.copy(fogColor);
    if (lowSpecActive) {
      (scene.fog as THREE.FogExp2).density = Math.max((scene.fog as THREE.FogExp2).density, 0.0054);
      scene.environmentIntensity = Math.min(scene.environmentIntensity, 0.18);
    }
    scene.background = fogColor;
    sunLight.position.copy(sunVec).multiplyScalar(120).add(sunLight.target.position);
    if (isNight) {
      sunLight.position.set(-48, 68, -32);
    }
  };

  const setTextureQuality = (quality: TextureQuality): number => {
    if (textures.quality === quality) return textures.resolutionPx;
    const prev = textures;
    textures = createForestTextures(renderer.capabilities.getMaxAnisotropy(), quality);

    terrainMat.map = textures.groundMap;
    terrainMat.bumpMap = ultraLowActive ? null : textures.groundBump;
    terrainMat.needsUpdate = true;

    barkMat.map = textures.barkDarkMap;
    barkMat.normalMap = ultraLowActive ? null : textures.barkNormal;
    barkMat.roughnessMap = ultraLowActive ? null : textures.barkRoughness;
    barkMat.needsUpdate = true;

    birchBarkMat.map = textures.barkBirchMap;
    birchBarkMat.bumpMap = ultraLowActive ? null : textures.barkBump;
    birchBarkMat.needsUpdate = true;

    woodMat.map = textures.woodMap;
    woodMat.normalMap = ultraLowActive ? null : textures.woodNormal;
    woodMat.roughnessMap = ultraLowActive ? null : textures.woodRoughness;
    woodMat.needsUpdate = true;

    darkWoodMat.map = textures.woodMap;
    darkWoodMat.normalMap = ultraLowActive ? null : textures.woodNormal;
    darkWoodMat.roughnessMap = ultraLowActive ? null : textures.woodRoughness;
    darkWoodMat.needsUpdate = true;

    crateMat.map = textures.crateMap;
    crateMat.needsUpdate = true;

    tentMat.map = textures.tentMap;
    tentMat.needsUpdate = true;

    stoneMat.map = textures.stoneMap;
    stoneMat.needsUpdate = true;
    remoteRockMat.map = textures.stoneMap;
    remoteRockMat.needsUpdate = true;

    waterMat.map = textures.waterMap;
    waterMat.needsUpdate = true;

    signMat.map = textures.signMap;
    signMat.needsUpdate = true;

    contactShadowMat.map = textures.contactShadowMap;
    contactShadowMat.needsUpdate = true;

    moteMat.map = textures.moteMap;
    moteMat.needsUpdate = true;
    splashMat.map = textures.moteMap;
    splashMat.needsUpdate = true;
    footDustMat.map = textures.moteMap;
    footDustMat.needsUpdate = true;
    rockSparkMat.map = textures.moteMap;
    rockSparkMat.needsUpdate = true;

    for (const r of ripplePool) {
      r.mat.map = textures.rippleRingMap;
      r.mat.needsUpdate = true;
    }
    for (const fp of footprintPool) {
      fp.mat.map = textures.contactShadowMap;
      fp.mat.needsUpdate = true;
    }

    prev.dispose();
    return textures.resolutionPx;
  };

  const setLightingMode = (mode: 'standard' | 'ue5', shadowResolution: 0 | 1024 | 2048) => {
    currentLightingMode = mode;
    applyCombinedLighting();

    if (!isSoftwareGl) {
      const wantShadow = shadowResolution > 0 && !lowSpecActive;
      renderer.shadowMap.enabled = wantShadow;
      sunLight.castShadow = wantShadow;
      if (wantShadow && sunLight.shadow.mapSize.width !== shadowResolution) {
        sunLight.shadow.mapSize.set(shadowResolution, shadowResolution);
        sunLight.shadow.map?.dispose();
        sunLight.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = true;
    }
  };

  const syncDetailMaps = () => {
    const useMaps = !ultraLowActive;
    terrainMat.bumpMap = useMaps ? textures.groundBump : null;
    terrainMat.needsUpdate = true;
    barkMat.normalMap = useMaps ? textures.barkNormal : null;
    barkMat.roughnessMap = useMaps ? textures.barkRoughness : null;
    barkMat.needsUpdate = true;
    birchBarkMat.bumpMap = useMaps ? textures.barkBump : null;
    birchBarkMat.needsUpdate = true;
    woodMat.normalMap = useMaps ? textures.woodNormal : null;
    woodMat.roughnessMap = useMaps ? textures.woodRoughness : null;
    woodMat.needsUpdate = true;
    darkWoodMat.normalMap = useMaps ? textures.woodNormal : null;
    darkWoodMat.roughnessMap = useMaps ? textures.woodRoughness : null;
    darkWoodMat.needsUpdate = true;
    scene.environment = useMaps ? envTex : null;
    if (!useMaps) scene.environmentIntensity = 0;
    motePoints.visible = useMaps;
  };

  const setLowSpecMode = (enabled: boolean) => {
    lowSpecActive = enabled || ultraLowActive || isSoftwareGl;
    for (const m of shadowCasterMeshes) {
      m.castShadow = !lowSpecActive;
    }
    if (lowSpecActive) {
      renderer.shadowMap.enabled = false;
      sunLight.castShadow = false;
    }
    applyCombinedLighting();
  };

  const setUltraLowMode = (enabled: boolean) => {
    const next = enabled && !isSoftwareGl;
    if (ultraLowActive === next) return;
    ultraLowActive = next;
    if (next) lowSpecActive = true;
    for (let i = 0; i < decorFoliageMeshes.length; i += 1) {
      decorFoliageMeshes[i].visible = !next;
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = next ? 0.0092 : lowSpecActive ? 0.0054 : 0.0042;
    }
    syncDetailMaps();
    applyCombinedLighting();
  };

  if (ultraLowActive) {
    syncDetailMaps();
  }

  const setAtmosphere = (atmosphere: WorldAtmosphere) => {
    currentTimeOfDayMinutes = null;
    currentAtmosphere = atmosphere;
    currentLanternIntensity = atmosphere === 'night' ? 2.6 : atmosphere === 'sunset' ? 1.85 : 0.85;
    currentCampfireIntensity = atmosphere === 'night' ? 4.4 : atmosphere === 'sunset' ? 2.8 : 0.7;
    applyCombinedLighting();
  };

  let lastAppliedTodMinutes = -999;
  const setTimeOfDay = (minutes: number) => {
    if (Math.abs(minutes - lastAppliedTodMinutes) < 0.35) return;
    lastAppliedTodMinutes = minutes;
    currentTimeOfDayMinutes = minutes;
    applyCombinedLighting();
  };

  const updateDynamicElements = (
    elapsedSec: number,
    dt: number,
    dynamicProps: readonly DynamicPropState[],
    animals: readonly AnimalState[],
    player: PlayerState,
    showAvatar: boolean,
    tourVehicle: TourVehicleState,
    throwables: readonly ThrowableState[],
    cableRide?: CableRideState | null,
    remoteThrowables?: readonly ThrowableState[],
  ) => {
    // Waterwheel rotation, wind sway uniform, service stations & Núi Bà Đen landmarks
    wheelSpinner.rotation.z -= dt * 0.72;
    if (!ultraLowActive) {
      windTimeUniform.value = elapsedSec;
    }
    mountainLandmarks.update(elapsedSec);
    serviceStationsScene.update(
      elapsedSec,
      currentCampfireIntensity,
      currentLanternIntensity,
      lowSpecActive,
    );

    // Update player cable car gondola position & visibility
    if (cableRide && cableRide.active) {
      playerGondolaGroup.visible = true;
      playerGondolaGroup.position.set(cableRide.x, cableRide.y, cableRide.z);
      playerGondolaGroup.rotation.y = cableRide.yaw;
      playerGondolaGroup.rotation.z = cableRide.roll;
    } else {
      playerGondolaGroup.visible = false;
    }

    // Gentle waterwheel spray & ripple rings in brook (skip on ultra-low Mali-T830)
    if (!ultraLowActive) {
      wheelSplashCooldown -= dt;
      if (wheelSplashCooldown <= 0) {
        wheelSplashCooldown = 0.32;
        spawnWaterSplash(wheelX - 0.35, WATER_SURFACE_Y, wheelZ - 0.6, 5, true);
      }
    }

    // Gentle boat bobbing on lake
    boatGroup.position.y = WATER_SURFACE_Y + 0.06 + Math.sin(elapsedSec * 1.5) * 0.045;
    boatGroup.rotation.z = Math.sin(elapsedSec * 1.2) * 0.04;
    boatGroup.rotation.x = Math.cos(elapsedSec * 1.0) * 0.025;

    // Animated water surface vertex waves & scrolling ripples (skip heavy CPU vertex wave pass on Win 7 low-spec)
    textures.waterMap.offset.x = (elapsedSec * 0.055) % 1;
    textures.waterMap.offset.y = (elapsedSec * 0.024) % 1;
    if (!lowSpecActive) {
      for (let i = 0; i < waterPosAttr.count; i++) {
        const wx = waterWorldX[i];
        const wz = waterWorldZ[i];
        const wave =
          Math.sin(wx * 0.42 + elapsedSec * 1.85) * 0.028 +
          Math.cos(wz * 0.48 - elapsedSec * 1.4) * 0.022 +
          Math.sin((wx + wz) * 0.75 + elapsedSec * 2.6) * 0.012;
        waterPosAttr.setY(i, wave);
      }
      waterPosAttr.needsUpdate = true;
      waveNormalTick = (waveNormalTick + 1) % 2;
      if (waveNormalTick === 0) {
        waterGeo.computeVertexNormals();
      }
    }

    // Campfire ember shimmer
    const emberPulse = Math.sin(elapsedSec * 5.2) * 0.32;
    emberMat.emissiveIntensity = (currentAtmosphere === 'night' ? 2.1 : 1.25) + emberPulse;

    // Sync dynamic crates/barrels
    for (let i = 0; i < dynamicProps.length; i++) {
      const dp = dynamicProps[i];
      const obj = dynamicMeshes.get(dp.id);
      if (obj) {
        obj.position.set(dp.x, dp.y, dp.z);
        obj.rotation.set(dp.tiltX, dp.rotY, dp.tiltZ);
      }
    }

    // Update animated realistic wildlife, avatar & tour buggy
    wildlifeSystem.update(animals, elapsedSec, dt);
    const inSightseeingRide = tourVehicle.riderInside || (cableRide?.active ?? false);
    playerAvatar.update(player, showAvatar, inSightseeingRide, elapsedSec, dt);
    tourVehicleMesh.update(tourVehicle, currentAtmosphere === 'night' || currentAtmosphere === 'sunset');

    // Sync active throwable rocks (local & remote players)
    for (let i = 0; i < orbMeshes.length; i++) {
      const tState = throwables[i];
      const mesh = orbMeshes[i];
      if (tState && tState.active) {
        mesh.visible = true;
        mesh.position.set(tState.x, tState.y, tState.z);
        mesh.rotation.x += dt * 8.5;
        mesh.rotation.z += dt * 6.2;
      } else {
        mesh.visible = false;
      }
    }
    for (let i = 0; i < remoteOrbMeshes.length; i++) {
      const rState = remoteThrowables?.[i];
      const mesh = remoteOrbMeshes[i];
      if (rState && rState.active) {
        mesh.visible = true;
        mesh.position.set(rState.x, rState.y, rState.z);
        mesh.rotation.x += dt * 8.5;
        mesh.rotation.z += dt * 6.2;
      } else {
        mesh.visible = false;
      }
    }

    // Butterflies circling & fluttering (skip per-frame CPU buffer uploads on ultra-low mobile)
    fxThrottleTick = (fxThrottleTick + 1) % 6;
    butterflyIM.visible = currentAtmosphere !== 'night' && !ultraLowActive;
    if (butterflyIM.visible && (!lowSpecActive || fxThrottleTick === 0)) {
      for (let i = 0; i < butterflyCount; i++) {
        const b = butterflyAnchors[i];
        const t = elapsedSec * 1.1 + b.phase;
        const bx = b.x + Math.cos(t) * 1.8;
        const bz = b.z + Math.sin(t * 0.85) * 1.8;
        const by = b.baseY + Math.sin(t * 2.7) * 0.28;
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, -t, Math.sin(elapsedSec * 14 + b.phase) * 0.55);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        butterflyIM.setMatrixAt(i, dummy.matrix);
      }
      butterflyIM.instanceMatrix.needsUpdate = true;
    }

    // Pollen motes / glowing fireflies at night (throttle GPU upload on low-spec/mobile)
    if (!ultraLowActive && (!lowSpecActive || fxThrottleTick === 3)) {
      const mAttr = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        mAttr.setY(
          i,
          moteBaseY[i] + Math.sin(elapsedSec * (currentAtmosphere === 'night' ? 1.45 : 0.75) + motePhases[i]) * 0.34,
        );
      }
      mAttr.needsUpdate = true;
    }

    // Falling golden & green leaves drifting around player (180 high / 90 low / hidden ultra-low)
    fallingLeavesIM.visible = !ultraLowActive;
    if (fallingLeavesIM.visible && (!lowSpecActive || fxThrottleTick === 1)) {
      const activeLeafCount = lowSpecActive ? 90 : LEAF_PARTICLE_COUNT;
      fallingLeavesIM.count = activeLeafCount;
      const baseH = player.y;
      for (let i = 0; i < activeLeafCount; i++) {
        const lf = leafData[i];
        const yDrop = (lf.oy - elapsedSec * lf.fallSpeed) % 20;
        const localY = yDrop < 0 ? yDrop + 20 : yDrop;
        const driftX = (lf.ox + elapsedSec * 1.15) % 64;
        const wx = player.x + (driftX > 32 ? driftX - 64 : driftX < -32 ? driftX + 64 : driftX) + Math.sin(elapsedSec * lf.swayFreq + lf.phase) * lf.swayAmp;
        const driftZ = (lf.oz + elapsedSec * 0.52) % 64;
        const wz = player.z + (driftZ > 32 ? driftZ - 64 : driftZ < -32 ? driftZ + 64 : driftZ) + Math.cos(elapsedSec * lf.swayFreq * 0.85 + lf.phase) * lf.swayAmp * 0.8;
        const wy = baseH + localY - 1.5;
        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(
          elapsedSec * lf.spinX + lf.phase,
          elapsedSec * lf.spinY + lf.phase,
          elapsedSec * lf.spinZ,
        );
        dummy.scale.setScalar(lf.scale);
        dummy.updateMatrix();
        fallingLeavesIM.setMatrixAt(i, dummy.matrix);
      }
      fallingLeavesIM.instanceMatrix.needsUpdate = true;
    }

    // Continuous wake splashes + ripples while wading/swimming
    const playerSpeed = Math.hypot(player.vx, player.vz);
    if (player.inWater && playerSpeed > 0.9 && !tourVehicle.riderInside) {
      wakeCooldown -= dt;
      if (wakeCooldown <= 0) {
        wakeCooldown = 0.18;
        spawnWaterSplash(player.x, WATER_SURFACE_Y, player.z, 7, true);
      }
    }

    // Physical Hiking & Footstep Dust + Footprint Trail FX
    const stepJumpDist = Math.hypot(player.x - prevStepPlayerX, player.z - prevStepPlayerZ);
    prevStepPlayerX = player.x;
    prevStepPlayerZ = player.z;
    if (stepJumpDist > 3.5) {
      lastFootStepIdx = Math.floor(player.stepDistance / 1.15);
    } else if (!tourVehicle.riderInside && player.grounded && !player.inWater && playerSpeed > 0.45) {
      const stepIdx = Math.floor(player.stepDistance / 1.15);
      if (stepIdx !== lastFootStepIdx) {
        lastFootStepIdx = stepIdx;
        spawnHikingStepFx(
          player.x,
          player.y,
          player.z,
          player.yaw,
          stepIdx,
          playerSpeed,
          player.y > 1.2 || isOnMountainTrail(player.x, player.z),
        );
      }
    }

    // Step footstep dust puff particles
    let anyFootDust = false;
    for (let i = 0; i < footDustPoolSize; i++) {
      if (footDustLife[i] > 0) {
        anyFootDust = true;
        footDustLife[i] -= dt;
        footDustVel[i * 3] *= Math.exp(-3.2 * dt);
        footDustVel[i * 3 + 1] -= 0.75 * dt;
        footDustVel[i * 3 + 2] *= Math.exp(-3.2 * dt);
        footDustPos[i * 3] += footDustVel[i * 3] * dt;
        footDustPos[i * 3 + 1] += footDustVel[i * 3 + 1] * dt;
        footDustPos[i * 3 + 2] += footDustVel[i * 3 + 2] * dt;
        if (footDustLife[i] <= 0) {
          footDustPos[i * 3 + 1] = -999;
        }
      }
    }
    if (anyFootDust) {
      (footDustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Step fading boot footprints along trail
    for (let i = 0; i < footprintPoolSize; i++) {
      const fp = footprintPool[i];
      if (fp.mesh.visible) {
        fp.age += dt;
        const t = fp.age / fp.maxAge;
        if (t >= 1) {
          fp.mesh.visible = false;
        } else {
          fp.mat.opacity = 0.52 * (1 - t);
        }
      }
    }

    // Step splash droplet pool
    let anySplash = false;
    for (let i = 0; i < splashPoolSize; i++) {
      if (splashLife[i] > 0) {
        anySplash = true;
        splashLife[i] -= dt;
        splashVel[i * 3 + 1] -= 12.2 * dt;
        splashPos[i * 3] += splashVel[i * 3] * dt;
        splashPos[i * 3 + 1] += splashVel[i * 3 + 1] * dt;
        splashPos[i * 3 + 2] += splashVel[i * 3 + 2] * dt;
        if (splashLife[i] <= 0) {
          splashPos[i * 3 + 1] = -999;
        }
      }
    }
    if (anySplash) {
      (splashGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Step expanding water ripple rings
    for (let i = 0; i < ripplePoolSize; i++) {
      const r = ripplePool[i];
      if (r.mesh.visible) {
        r.age += dt;
        const t = r.age / r.maxAge;
        if (t >= 1) {
          r.mesh.visible = false;
        } else {
          const s = 0.4 + t * r.maxScale;
          r.mesh.scale.setScalar(s);
          r.mat.opacity = 0.68 * (1 - t);
        }
      }
    }

    // Step playful rock-hit spark bursts
    let anyRockSpark = false;
    for (let i = 0; i < rockSparkPoolSize; i++) {
      if (rockSparkLife[i] > 0) {
        anyRockSpark = true;
        rockSparkLife[i] -= dt;
        rockSparkVel[i * 3] *= Math.exp(-3.0 * dt);
        rockSparkVel[i * 3 + 1] -= 9.5 * dt;
        rockSparkVel[i * 3 + 2] *= Math.exp(-3.0 * dt);
        rockSparkPos[i * 3] += rockSparkVel[i * 3] * dt;
        rockSparkPos[i * 3 + 1] += rockSparkVel[i * 3 + 1] * dt;
        rockSparkPos[i * 3 + 2] += rockSparkVel[i * 3 + 2] * dt;
        if (rockSparkLife[i] <= 0) {
          rockSparkPos[i * 3 + 1] = -999;
        }
      }
    }
    if (anyRockSpark) {
      (rockSparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  };

  const triggerRemotePlayerThrow = (peerId: string) => {
    const handle = remoteAvatars.get(peerId);
    handle?.triggerThrow();
  };

  const triggerRemotePlayerHit = (peerId: string) => {
    const handle = remoteAvatars.get(peerId);
    handle?.triggerHitReaction();
  };

  const syncRemotePlayers = (
    remoteTargets: ReadonlyMap<string, RemoteTargetEntry>,
    dt: number,
    elapsedSec: number,
  ) => {
    for (const [id, handle] of remoteAvatars.entries()) {
      if (!remoteTargets.has(id)) {
        handle.dispose();
        remoteAvatars.delete(id);
      }
    }
    for (const [id, entry] of remoteTargets.entries()) {
      let handle = remoteAvatars.get(id);
      if (!handle) {
        handle = buildRemotePlayerAvatar(scene, isSoftwareGl, contactShadowMat, entry.info);
        remoteAvatars.set(id, handle);
      } else {
        handle.setAppearance(entry.info.name, entry.info.color);
      }
      handle.updateRemote(entry.target, dt, elapsedSec);
    }
  };

  return {
    scene,
    sunLight,
    spawnWaterSplash,
    spawnRockHitFx,
    spawnAnimalHearts: wildlifeSystem.spawnHearts,
    setTextureQuality,
    setLightingMode,
    setLowSpecMode,
    setUltraLowMode,
    setAtmosphere,
    setTimeOfDay,
    setPlayerColor: playerAvatar.setColor,
    triggerLocalThrow: playerAvatar.triggerThrow,
    triggerRemotePlayerThrow,
    triggerRemotePlayerHit,
    syncRemotePlayers,
    updateDynamicElements,
    dispose: () => {
      envTex?.dispose();
      liteSkyGeo.dispose();
      liteSkyMat.dispose();
      textures.dispose();
      starGeo.dispose();
      starMat.dispose();
      mountainLandmarks.dispose();
      serviceStationsScene.dispose();
      wildlifeSystem.dispose();
      playerAvatar.dispose();
      for (const remote of remoteAvatars.values()) {
        remote.dispose();
      }
      remoteAvatars.clear();
      tourVehicleMesh.dispose();
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
