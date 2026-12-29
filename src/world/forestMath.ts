export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  minY?: number;
  maxY?: number;
}

export interface SolidBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface VehicleObbCollider {
  x: number;
  z: number;
  yaw: number;
  halfW: number;
  halfL: number;
}

export interface PlatformSurface {
  id: string;
  surface: 'wood' | 'stone';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topYAt: (x: number, z: number) => number;
}

export interface DynamicPropState {
  id: number;
  kind: 'crate' | 'barrel' | 'log';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  halfHeight: number;
  rotY: number;
  tiltX: number;
  tiltZ: number;
  inWater: boolean;
}

export interface TreePlacement {
  x: number;
  z: number;
  y: number;
  species: 'pine' | 'oak' | 'birch' | 'maple';
  scale: number;
  rotation: number;
  trunkRadius: number;
  tint: number;
}

export interface BoulderPlacement {
  x: number;
  z: number;
  y: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotationY: number;
  radius: number;
}

export interface FoliagePlacement {
  x: number;
  z: number;
  y: number;
  kind: 'fern' | 'bush' | 'flower' | 'mushroom' | 'reed';
  scale: number;
  rotationY: number;
  hueOffset: number;
}

export type LandmarkId =
  | 'gate'
  | 'base-station'
  | 'lake'
  | 'kim-quang'
  | 'heritage-gate'
  | 'trong-dong'
  | 'khue-van-cac'
  | 'one-pillar'
  | 'chua-ba'
  | 'summit-buddha'
  | 'summit-986'
  | 'maitreya';

export interface LandmarkSpot {
  id: LandmarkId;
  name: string;
  x: number;
  z: number;
  radius: number;
}

export interface CableStationSpot {
  id: 'ga-ba-den' | 'ga-chua-hang' | 'ga-van-son';
  name: string;
  x: number;
  z: number;
  nextStationId: 'ga-ba-den' | 'ga-chua-hang' | 'ga-van-son';
  nextLabel: string;
  arrivalX: number;
  arrivalZ: number;
  arrivalYaw: number;
}

export type GroundSurfaceType = 'dirt' | 'grass' | 'wood' | 'stone' | 'water';

export interface ForestLayout {
  trees: TreePlacement[];
  boulders: BoulderPlacement[];
  foliage: FoliagePlacement[];
  steppingStones: Array<{ x: number; y: number; z: number; radius: number }>;
  lilyPads: Array<{ x: number; z: number; scale: number; rotation: number; hasFlower: boolean }>;
  colliders: CircleCollider[];
  boxColliders: SolidBoxCollider[];
  platforms: PlatformSurface[];
  initialDynamicProps: DynamicPropState[];
  landmarks: LandmarkSpot[];
  cableStations: CableStationSpot[];
  spawn: { x: number; y: number; z: number; yaw: number };
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  inWater: boolean;
  waterDepth: number;
  surface: GroundSurfaceType;
  coyoteTimer: number;
  jumpBufferTimer: number;
  stepDistance: number;
  justJumped: boolean;
  justLanded: boolean;
  justEnteredWater: boolean;
  landingSpeed: number;
  stamina: number;
  sprinting: boolean;
  crouching: boolean;
  eyeHeight: number;
}

export interface PlayerInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint?: boolean;
  crouch?: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
}

export interface ThrowableState {
  id: number;
  active: boolean;
  ownerId?: string;
  ownerName?: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  splashed: boolean;
  hitCooldown?: number;
}

export interface PlayerHitTarget {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  crouching?: boolean;
}

export interface ThrowableEvent {
  x: number;
  y: number;
  z: number;
  kind: 'water' | 'impact' | 'player-hit';
  targetId?: string;
  targetName?: string;
  ownerId?: string;
  ownerName?: string;
  vx?: number;
  vz?: number;
}

export interface TourVehicleState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  wheelRot: number;
  steerAngle: number;
  routeProgress: number;
  autoDriving: boolean;
  riderInside: boolean;
}

export const PLAYER_EYE_HEIGHT = 1.68;
export const PLAYER_CROUCH_EYE_HEIGHT = 0.98;
export const PLAYER_RADIUS = 0.48;
export const PLAYER_HEIGHT = 1.82;
export const FOREST_PLAYABLE_RADIUS = 114;
export const FOREST_WORLD_RADIUS = 168;
export const WALK_SPEED = 6.4;
export const SPRINT_SPEED = 10.6;
export const CROUCH_SPEED = 3.5;
export const SWIM_SPEED = 4.0;
export const GRAVITY = 19.5;
export const JUMP_VELOCITY = 7.3;
export const WATER_SURFACE_Y = -0.34;

// Key Núi Bà Đen & Di Tích Lịch Sử Việt Nam Anchor Coordinates
export const GATE_X = 0;
export const GATE_Z = 66;
export const BASE_STATION_X = 0;
export const BASE_STATION_Z = 44;

export const LAKE_CENTER_X = 36;
export const LAKE_CENTER_Z = 24;
export const LAKE_RADIUS_X = 16;
export const LAKE_RADIUS_Z = 13;

export const CAMPSITE_X = -12;
export const CAMPSITE_Z = 56;
export const WATCHTOWER_X = -14;
export const WATCHTOWER_Z = -40;

export const HERITAGE_GATE_X = -18;
export const HERITAGE_GATE_Z = 44;
export const TRONG_DONG_X = -31;
export const TRONG_DONG_Z = 44;
export const THIEN_QUANG_X = -47;
export const THIEN_QUANG_Z = 44;
export const KHUE_VAN_CAC_X = -47;
export const KHUE_VAN_CAC_Z = 35.8;
export const ONE_PILLAR_X = -43;
export const ONE_PILLAR_Z = 21;

export const CHUA_BA_X = 30;
export const CHUA_BA_Z = -10;
export const Y_PAGODA = 6.8;

export const SUMMIT_CENTER_X = -6;
export const SUMMIT_CENTER_Z = -58;
export const Y_SUMMIT = 15.2;

export const BUDDHA_X = -4;
export const BUDDHA_Z = -67;
export const MAITREYA_X = 15;
export const MAITREYA_Z = -56;
export const CHOP_986_X = -22;
export const CHOP_986_Z = -48;

export const CABLE_STATIONS: readonly CableStationSpot[] = [
  {
    id: 'ga-ba-den',
    name: 'Nhà Ga Bà Đen (Chân Núi)',
    x: 0,
    z: 49.5,
    nextStationId: 'ga-chua-hang',
    nextLabel: 'Lên Ga Chùa Hang',
    arrivalX: 27,
    arrivalZ: -3.5,
    arrivalYaw: -0.18,
  },
  {
    id: 'ga-chua-hang',
    name: 'Ga Chùa Hang (Khu Chùa Bà)',
    x: 20,
    z: -15.5,
    nextStationId: 'ga-van-son',
    nextLabel: 'Lên Đỉnh Vân Sơn 986m',
    arrivalX: -4,
    arrivalZ: -39,
    arrivalYaw: 0.04,
  },
  {
    id: 'ga-van-son',
    name: 'Nhà Ga Vân Sơn (Đỉnh 986m)',
    x: -14,
    z: -42,
    nextStationId: 'ga-ba-den',
    nextLabel: 'Xuống Chân Núi Bà Đen',
    arrivalX: 0,
    arrivalZ: 51,
    arrivalYaw: 0,
  },
];

export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PolyNode3D {
  x: number;
  z: number;
  y: number;
}

// Continuous walkable mountain stair trails:
// 1. East Pilgrim Stairway: Base Plaza -> Động Kim Quang -> Chùa Bà Terrace
const EAST_ASCENT_PATH: readonly PolyNode3D[] = [
  { x: 6, z: 36, y: 0.28 },
  { x: 6, z: 24, y: 0.95 },
  { x: 7, z: 14, y: 2.35 },
  { x: 13, z: 5, y: 4.35 },
  { x: 20, z: -2, y: 6.15 },
  { x: 25, z: -6, y: Y_PAGODA },
];

// 2. Pagoda-to-Summit Ridge Trail: Chùa Bà Terrace -> Đỉnh Núi Bà Đen (Tượng Phật Bà / Trụ Kinh)
const PAGODA_SUMMIT_PATH: readonly PolyNode3D[] = [
  { x: 22, z: -15, y: Y_PAGODA },
  { x: 14, z: -23, y: 9.0 },
  { x: 5, z: -31, y: 11.4 },
  { x: -3, z: -38, y: 13.7 },
  { x: -5, z: -45, y: Y_SUMMIT },
];

// 3. West Scenic Stairway: Heritage/Base -> Western Slope -> Nhà Ga Vân Sơn (Summit 986m)
const WEST_ASCENT_PATH: readonly PolyNode3D[] = [
  { x: -16, z: 16, y: 0.3 },
  { x: -17, z: 4, y: 2.2 },
  { x: -17, z: -10, y: 5.8 },
  { x: -16, z: -24, y: 10.2 },
  { x: -14, z: -36, y: 14.0 },
  { x: -14, z: -42, y: Y_SUMMIT },
];

function samplePolylineCorridor(
  x: number,
  z: number,
  nodes: readonly PolyNode3D[],
): { dist: number; y: number } {
  let minDist = Infinity;
  let bestY = 0;

  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const t =
      lenSq <= 0.0001 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
    const px = a.x + vx * t;
    const pz = a.z + vz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < minDist) {
      minDist = d;
      bestY = a.y + (b.y - a.y) * t;
    }
  }
  return { dist: minDist, y: bestY };
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 0.0001) return Math.hypot(wx, wz);
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function trailCenterX(z: number): number {
  if (z >= 26) return 0;
  return Math.sin(z * 0.04) * 3.2;
}

export function trailHalfWidth(z: number): number {
  if (z >= 40) return 5.2;
  if (z >= 24) return 3.8;
  return 2.6;
}

export function streamCenterZ(x: number): number {
  return 18.5 + Math.sin(x * 0.14) * 1.6;
}

export function isOnMountainTrail(x: number, z: number): boolean {
  const e = samplePolylineCorridor(x, z, EAST_ASCENT_PATH);
  if (e.dist < 2.6) return true;
  const p = samplePolylineCorridor(x, z, PAGODA_SUMMIT_PATH);
  if (p.dist < 2.6) return true;
  const w = samplePolylineCorridor(x, z, WEST_ASCENT_PATH);
  if (w.dist < 2.5) return true;
  return false;
}

export function distanceToTrail(x: number, z: number): number {
  // 1. Main Base Gate -> Nhà Ga Bà Đen Plaza Avenue
  const dBaseAve = distToSegment(x, z, 0, 78, 0, 48);
  // 2. Heritage Avenue: Base Plaza -> Cổng Tam Quan -> Trống Đồng -> Hồ Thiên Quang -> Chùa Một Cột
  const dHeritageAve = distToSegment(x, z, 0, 44, -47, 44);
  const dOnePillarPath = distToSegment(x, z, -31, 44, -43, 27);
  const dBravePath = distToSegment(x, z, -31, 44, -20, 22);
  // 3. Lake Promenade
  const dLakeShore = distToSegment(x, z, 8, 52, 18, 24);
  // 4. Mountain climbing stair trails
  const dEast = samplePolylineCorridor(x, z, EAST_ASCENT_PATH).dist;
  const dMidTop = samplePolylineCorridor(x, z, PAGODA_SUMMIT_PATH).dist;
  const dWest = samplePolylineCorridor(x, z, WEST_ASCENT_PATH).dist;
  // 5. Summit Plaza walks
  const dSummitMain = distToSegment(x, z, -22, -48, 15, -56);
  const dSummitBuddha = distToSegment(x, z, -5, -45, -4, -62);

  return Math.min(
    dBaseAve,
    dHeritageAve,
    dOnePillarPath,
    dBravePath,
    dLakeShore,
    dEast,
    dMidTop,
    dWest,
    dSummitMain,
    dSummitBuddha,
  );
}

export function trailBlend(x: number, z: number): number {
  const lakeNorm = lakeNormalizedDist(x, z);
  if (lakeNorm < 1.04) return 0;
  if (isInHeritagePond(x, z)) return 0;

  const dist = distanceToTrail(x, z);
  const hw = z >= 40 && Math.abs(x) < 12 ? 4.4 : 2.3;
  const t = Math.max(0, Math.min(1, 1 - (dist - hw * 0.58) / (hw * 0.62)));
  return t * t * (3 - 2 * t);
}

export function lakeNormalizedDist(x: number, z: number): number {
  const dx = (x - LAKE_CENTER_X) / LAKE_RADIUS_X;
  const dz = (z - LAKE_CENTER_Z) / LAKE_RADIUS_Z;
  const wobble = Math.sin(Math.atan2(dz, dx) * 3 + 0.6) * 0.07;
  return Math.hypot(dx, dz) + wobble;
}

export function isInHeritagePond(x: number, z: number): boolean {
  // Hồ Thiên Quang (below Khuê Văn Các)
  if (x >= -52.2 && x <= -41.8 && z >= 38.8 && z <= 49.2) return true;
  // Ao Sen Chùa Một Cột (leaving stone causeway walk at x=-44..-42, z>=21.6 dry via platform)
  if (x >= -48.5 && x <= -37.5 && z >= 15.5 && z <= 26.5) return true;
  return false;
}

export function isInWaterArea(x: number, z: number): boolean {
  if (lakeNormalizedDist(x, z) < 1.06 && groundHeightAt(x, z) < WATER_SURFACE_Y - 0.01) return true;
  if (
    x >= 11.4 &&
    x < LAKE_CENTER_X &&
    Math.abs(z - streamCenterZ(x)) < 2.8 &&
    groundHeightAt(x, z) < WATER_SURFACE_Y - 0.01
  ) {
    return true;
  }
  if (isInHeritagePond(x, z) && groundHeightAt(x, z) < WATER_SURFACE_Y - 0.01) return true;
  return false;
}

export function waterSurfaceAt(x: number, z: number): number | null {
  return isInWaterArea(x, z) ? WATER_SURFACE_Y : null;
}

export function groundHeightAt(x: number, z: number): number {
  // Base valley rolling ground
  const valleyHills =
    0.28 +
    Math.sin(x * 0.036) * Math.cos(z * 0.038) * 0.18 +
    Math.sin(x * 0.08 + 0.5) * Math.sin(z * 0.075 - 0.4) * 0.07;

  // Flatten Base Plaza, Heritage District, and Main Avenue
  const basePlazaPad = Math.exp(-Math.pow(Math.hypot(x - 0, z - 58) / 22, 2));
  const heritagePad = Math.exp(-Math.pow(Math.hypot(x + 34, z - 36) / 28, 2));
  const valleyFlat = Math.max(basePlazaPad, heritagePad);

  // 1. Mid-Mountain Chùa Bà Terrace at (30, -10), radius ~15m flat, falling to valley
  const dPagoda = Math.hypot((x - CHUA_BA_X) / 1.15, z - CHUA_BA_Z);
  const pagodaPlateau = 1 - smoothstep01((dPagoda - 12.5) / 18.0);

  // 2. Main Núi Bà Đen Summit Peak at (-6, -58), elliptical plateau radius ~24m flat, slopes out
  const dSummit = Math.hypot((x - SUMMIT_CENTER_X) / 27.0, (z - SUMMIT_CENTER_Z) / 22.0);
  const summitPlateau = 1 - smoothstep01((dSummit - 0.88) / 1.15);

  let mtnHeight = Math.max(
    pagodaPlateau * Y_PAGODA,
    summitPlateau * Y_SUMMIT,
  );

  // Smooth gentle foothills & shoulder transition
  const mountainSlopeFactor = smoothstep01((24 - z) / 55);
  mtnHeight = Math.max(mtnHeight, mountainSlopeFactor * 0.45);

  // Blend walkable stair trail corridors so WASD ascent is 100% smooth & steady
  const eastSample = samplePolylineCorridor(x, z, EAST_ASCENT_PATH);
  const midTopSample = samplePolylineCorridor(x, z, PAGODA_SUMMIT_PATH);
  const westSample = samplePolylineCorridor(x, z, WEST_ASCENT_PATH);

  const applyCorridor = (currentH: number, sample: { dist: number; y: number }, inner = 2.4, outer = 6.2) => {
    if (sample.dist >= outer) return currentH;
    const w = 1 - smoothstep01((sample.dist - inner) / (outer - inner));
    return currentH + (sample.y - currentH) * w;
  };

  let surfaceY = valleyHills * (1 - valleyFlat * 0.88) + mtnHeight;
  // Keep Base Plaza & Heritage District flat unless rising up the mountain trails
  const inMountainZone = z < 26 || x > 14;
  if (!inMountainZone) {
    surfaceY = 0.28 + valleyHills * (1 - valleyFlat) * 0.35;
  }

  surfaceY = applyCorridor(surfaceY, eastSample, 2.35, 6.2);
  surfaceY = applyCorridor(surfaceY, midTopSample, 2.35, 6.4);
  surfaceY = applyCorridor(surfaceY, westSample, 2.25, 5.8);

  // Re-assert level plateaus for Pagoda Courtyard and Summit Plaza so structures never float
  const pagodaCourtyardMask = 1 - smoothstep01((dPagoda - 11.0) / 5.0);
  if (pagodaCourtyardMask > 0) {
    surfaceY = surfaceY + (Y_PAGODA - surfaceY) * pagodaCourtyardMask;
  }
  const summitCourtyardMask = 1 - smoothstep01((dSummit - 0.82) / 0.18);
  if (summitCourtyardMask > 0) {
    surfaceY = surfaceY + (Y_SUMMIT - surfaceY) * summitCourtyardMask;
  }

  // Eastern Brook channel (Suối Núi Bà) feeding into Hồ Thủy Dương
  let waterDip = 0;
  if (x >= 11.0 && x < LAKE_CENTER_X) {
    const streamDist = Math.abs(z - streamCenterZ(x));
    const entryFade = smoothstep01((x - 11.0) / 2.2);
    const sDip = entryFade * Math.exp(-Math.pow(streamDist / 2.4, 2)) * -1.25;
    waterDip = Math.min(waterDip, sDip);
  }

  // Hồ Thủy Dương Basin
  const lakeNorm = lakeNormalizedDist(x, z);
  const lakeFactor = Math.max(0, Math.min(1, (1.16 - lakeNorm) / 0.42));
  const smoothLake = lakeFactor * lakeFactor * (3 - 2 * lakeFactor);
  waterDip = Math.min(waterDip, smoothLake * -2.35);

  // Hồ Thiên Quang & Ao Sen Chùa Một Cột Ornamental Heritage Ponds
  if (x >= -52.8 && x <= -41.2 && z >= 38.2 && z <= 49.8) {
    const dxEdge = Math.min(x - -52.8, -41.2 - x);
    const dzEdge = Math.min(z - 38.2, 49.8 - z);
    const edgeW = smoothstep01(Math.min(dxEdge, dzEdge) / 0.9);
    waterDip = Math.min(waterDip, edgeW * -1.08);
  }
  if (x >= -49.0 && x <= -37.0 && z >= 15.0 && z <= 27.0) {
    const dxEdge = Math.min(x - -49.0, -37.0 - x);
    const dzEdge = Math.min(z - 15.0, 27.0 - z);
    const edgeW = smoothstep01(Math.min(dxEdge, dzEdge) / 0.9);
    waterDip = Math.min(waterDip, edgeW * -1.06);
  }

  // Outer perimeter rim in lowlands only (never rising above the 986m Summit)
  const r = Math.hypot(x, z);
  const rimRaw = r > 106 ? Math.pow((r - 106) / 18, 1.45) * 3.8 : 0;
  const rim = Math.min(rimRaw, Math.max(0, 6.2 - surfaceY));

  if (waterDip < -0.05) {
    return 0.26 + waterDip + rim;
  }
  return surfaceY + rim;
}

export function buildPlatformsAndColliders(): {
  platforms: PlatformSurface[];
  boxColliders: SolidBoxCollider[];
  steppingStones: Array<{ x: number; y: number; z: number; radius: number }>;
} {
  const platforms: PlatformSurface[] = [];
  const boxColliders: SolidBoxCollider[] = [];

  // 1. Arched Timber Footbridge over Suối Núi Bà at x = 16
  const bridgeX = 16;
  const bridgeZ = streamCenterZ(bridgeX);
  const bridgeHalfW = 1.75;
  const bridgeHalfL = 4.2;

  platforms.push({
    id: 'bridge',
    surface: 'wood',
    minX: bridgeX - bridgeHalfW,
    maxX: bridgeX + bridgeHalfW,
    minZ: bridgeZ - bridgeHalfL,
    maxZ: bridgeZ + bridgeHalfL,
    topYAt: (_x, z) => {
      const lz = z - bridgeZ;
      const arch = Math.cos((lz / bridgeHalfL) * (Math.PI * 0.5)) * 0.55;
      return 0.18 + Math.max(0, arch);
    },
  });

  boxColliders.push(
    {
      minX: bridgeX - 1.88,
      maxX: bridgeX - 1.55,
      minZ: bridgeZ - 3.9,
      maxZ: bridgeZ + 3.9,
      minY: -0.2,
      maxY: 1.6,
    },
    {
      minX: bridgeX + 1.55,
      maxX: bridgeX + 1.88,
      minZ: bridgeZ - 3.9,
      maxZ: bridgeZ + 3.9,
      minY: -0.2,
      maxY: 1.6,
    },
  );

  // 2. Hồ Thủy Dương Timber Boat Pier (Bến Thuyền Hồ Thủy Dương) x = 19.5..28.5, z = 22.4..25.6
  const pierMinX = 19.5;
  const pierMaxX = 28.5;
  const pierMinZ = 22.4;
  const pierMaxZ = 25.6;
  platforms.push({
    id: 'pier',
    surface: 'wood',
    minX: pierMinX,
    maxX: pierMaxX,
    minZ: pierMinZ,
    maxZ: pierMaxZ,
    topYAt: (x) => {
      const t = Math.max(0, Math.min(1, (x - pierMinX) / 1.8));
      const baseShore = groundHeightAt(pierMinX, LAKE_CENTER_Z);
      return baseShore + (0.32 - baseShore) * t;
    },
  });

  // 3. Stone Approach Bridge into Chùa Một Cột across Ao Sen (-44.1..-41.9, z=22.4..27.4)
  platforms.push({
    id: 'one-pillar-bridge',
    surface: 'stone',
    minX: -44.2,
    maxX: -41.8,
    minZ: 22.4,
    maxZ: 27.6,
    topYAt: (_x, z) => {
      const t = (z - 22.4) / 5.2;
      return 0.34 + Math.sin(t * Math.PI) * 0.22;
    },
  });

  // 4. Trống Đồng Heritage Stone Terrace Dais at (-31, 44)
  platforms.push({
    id: 'trong-dong-dais',
    surface: 'stone',
    minX: TRONG_DONG_X - 4.4,
    maxX: TRONG_DONG_X + 4.4,
    minZ: TRONG_DONG_Z - 4.4,
    maxZ: TRONG_DONG_Z + 4.4,
    topYAt: (x, z) => {
      const d = Math.hypot(x - TRONG_DONG_X, z - TRONG_DONG_Z);
      const base = groundHeightAt(TRONG_DONG_X, TRONG_DONG_Z);
      if (d < 2.2) return base + 0.44;
      if (d < 3.8) return base + 0.22;
      return base;
    },
  });

  // 5. Summit Lady Buddha Circular Stepped Plaza & Front Steps (-4, -67)
  platforms.push({
    id: 'buddha-terrace',
    surface: 'stone',
    minX: BUDDHA_X - 9.2,
    maxX: BUDDHA_X + 9.2,
    minZ: BUDDHA_Z - 9.2,
    maxZ: BUDDHA_Z + 11.0,
    topYAt: (x, z) => {
      const d = Math.hypot(x - BUDDHA_X, z - BUDDHA_Z);
      if (d <= 9.0) return Y_SUMMIT + 0.45;
      if (Math.abs(x - BUDDHA_X) <= 2.25 && z > BUDDHA_Z + 8.5 && z <= BUDDHA_Z + 10.8) {
        const t = Math.max(0, Math.min(1, (z - (BUDDHA_Z + 8.6)) / 2.1));
        return Y_SUMMIT + 0.45 * (1 - t);
      }
      return Y_SUMMIT;
    },
  });

  // 5b. Nhà Ga Bà Đen Base Plinth Steps (walkable perimeter steps around station)
  const baseStationY = groundHeightAt(BASE_STATION_X, BASE_STATION_Z);
  platforms.push({
    id: 'base-station-steps',
    surface: 'stone',
    minX: -7.7,
    maxX: 7.7,
    minZ: BASE_STATION_Z - 4.9,
    maxZ: BASE_STATION_Z + 4.9,
    topYAt: () => baseStationY + 0.42,
  });

  // 6. Stepped stone plaza in front of Chùa Bà
  platforms.push({
    id: 'chua-ba-plaza',
    surface: 'stone',
    minX: CHUA_BA_X - 5.5,
    maxX: CHUA_BA_X + 5.5,
    minZ: CHUA_BA_Z - 8.4,
    maxZ: CHUA_BA_Z + 1.5,
    topYAt: (_x, z) => (z < CHUA_BA_Z - 0.8 ? Y_PAGODA + 0.54 : Y_PAGODA + 0.18),
  });

  // 7. Walkable Fallen Mossy Log along scenic brook edge (11, 28)
  const logX = 11.2;
  const logZ = 28.5;
  const logGround = groundHeightAt(logX, logZ);
  platforms.push({
    id: 'fallen-log',
    surface: 'wood',
    minX: logX - 0.56,
    maxX: logX + 0.56,
    minZ: logZ - 3.4,
    maxZ: logZ + 3.4,
    topYAt: () => logGround + 0.6,
  });
  boxColliders.push({
    minX: logX - 0.52,
    maxX: logX + 0.52,
    minZ: logZ - 3.35,
    maxZ: logZ + 3.35,
    minY: logGround - 0.2,
    maxY: logGround + 0.42,
  });

  // 8. Stepping stones across Suối Núi Bà near x = 13.4
  const steppingStones: Array<{ x: number; y: number; z: number; radius: number }> = [];
  const stepBaseX = 13.2;
  const centerStreamZ = streamCenterZ(stepBaseX);
  for (let i = 0; i < 4; i++) {
    const sz = centerStreamZ - 1.8 + i * 1.2;
    const sx = stepBaseX + (i % 2 === 0 ? -0.3 : 0.32);
    const sy = WATER_SURFACE_Y + 0.14;
    steppingStones.push({ x: sx, y: sy, z: sz, radius: 0.65 });
    platforms.push({
      id: `step-stone-${i}`,
      surface: 'stone',
      minX: sx - 0.62,
      maxX: sx + 0.62,
      minZ: sz - 0.62,
      maxZ: sz + 0.62,
      topYAt: () => sy,
    });
  }

  // --- Solid Architectural Colliders (Prevent clipping into walls, pillars, pond copings & statues!) ---
  // Cổng Khu Du Lịch Núi Bà Đen piers (opening -3.4..+3.4 is clear!)
  const gateY = groundHeightAt(GATE_X, GATE_Z);
  boxColliders.push(
    { minX: -5.4, maxX: -3.4, minZ: GATE_Z - 0.9, maxZ: GATE_Z + 0.9, minY: gateY - 0.3, maxY: gateY + 6.5 },
    { minX: 3.4, maxX: 5.4, minZ: GATE_Z - 0.9, maxZ: GATE_Z + 0.9, minY: gateY - 0.3, maxY: gateY + 6.5 },
    { minX: -6.0, maxX: 6.0, minZ: GATE_Z - 1.1, maxZ: GATE_Z + 1.1, minY: gateY + 4.3, maxY: gateY + 7.2 },
  );

  // Nhà Ga Bà Đen main hall + front colonnade (at x = 0, z = 44)
  boxColliders.push({
    minX: -6.8,
    maxX: 6.8,
    minZ: BASE_STATION_Z - 4.1,
    maxZ: BASE_STATION_Z + 4.2,
    minY: baseStationY - 0.3,
    maxY: baseStationY + 6.5,
  });

  // Cổng Tam Quan Di Tích (-18, 44) - central gate bay & side bays clear for walking through!
  const hgY = groundHeightAt(HERITAGE_GATE_X, HERITAGE_GATE_Z);
  boxColliders.push(
    { minX: -18.7, maxX: -17.3, minZ: 41.2, maxZ: 42.3, minY: hgY - 0.3, maxY: hgY + 5.5 },
    { minX: -18.7, maxX: -17.3, minZ: 45.7, maxZ: 46.8, minY: hgY - 0.3, maxY: hgY + 5.5 },
    { minX: -18.7, maxX: -17.3, minZ: 38.4, maxZ: 39.4, minY: hgY - 0.3, maxY: hgY + 4.5 },
    { minX: -18.7, maxX: -17.3, minZ: 48.6, maxZ: 49.6, minY: hgY - 0.3, maxY: hgY + 4.5 },
  );

  // Khuê Văn Các pavilion (-47, 35.8)
  const kvcY = groundHeightAt(KHUE_VAN_CAC_X, KHUE_VAN_CAC_Z);
  boxColliders.push({
    minX: KHUE_VAN_CAC_X - 3.3,
    maxX: KHUE_VAN_CAC_X + 3.3,
    minZ: KHUE_VAN_CAC_Z - 3.0,
    maxZ: KHUE_VAN_CAC_Z + 2.6,
    minY: kvcY - 0.3,
    maxY: kvcY + 8.5,
  });

  // Hồ Thiên Quang Stone Coping Frame around (-47, 44) matching exact visual walls (cz=38.6, 49.4; cx=-52.4, -41.6)
  boxColliders.push(
    { minX: -52.7, maxX: -41.3, minZ: 38.32, maxZ: 38.88, minY: -0.2, maxY: 0.95 },
    { minX: -52.7, maxX: -41.3, minZ: 49.12, maxZ: 49.68, minY: -0.2, maxY: 0.95 },
    { minX: -52.68, maxX: -52.12, minZ: 38.3, maxZ: 49.7, minY: -0.2, maxY: 0.95 },
    { minX: -41.88, maxX: -41.32, minZ: 38.3, maxZ: 49.7, minY: -0.2, maxY: 0.95 },
  );

  // Ao Sen Chùa Một Cột Stone Coping (-43, 21) leaving the South stone footbridge [-44.25..-41.75] unobstructed!
  boxColliders.push(
    { minX: -49.1, maxX: -36.9, minZ: 15.05, maxZ: 15.55, minY: -0.2, maxY: 0.95 },
    { minX: -49.1, maxX: -44.28, minZ: 26.45, maxZ: 26.95, minY: -0.2, maxY: 0.95 },
    { minX: -41.72, maxX: -36.9, minZ: 26.45, maxZ: 26.95, minY: -0.2, maxY: 0.95 },
    { minX: -48.95, maxX: -48.45, minZ: 15.05, maxZ: 26.95, minY: -0.2, maxY: 0.95 },
    { minX: -37.55, maxX: -37.05, minZ: 15.05, maxZ: 26.95, minY: -0.2, maxY: 0.95 },
    // Chùa Một Cột elevated deck/shrine (above pillar height)
    { minX: ONE_PILLAR_X - 1.75, maxX: ONE_PILLAR_X + 1.75, minZ: ONE_PILLAR_Z - 1.75, maxZ: ONE_PILLAR_Z + 1.65, minY: 1.4, maxY: 5.5 },
  );

  // Nhà Bia Tiến Sĩ pavilions at (-55.5, 44) and (-47, 52.8)
  boxColliders.push(
    { minX: -57.2, maxX: -53.8, minZ: 42.3, maxZ: 45.7, minY: -0.2, maxY: 4.5 },
    { minX: -48.7, maxX: -45.3, minZ: 51.1, maxZ: 54.5, minY: -0.2, maxY: 4.5 },
  );

  // Tượng Đài Dũng Sĩ Núi Bà Đen (-21, 24) square pedestal
  boxColliders.push({
    minX: -22.4,
    maxX: -19.6,
    minZ: 22.6,
    maxZ: 25.4,
    minY: -0.2,
    maxY: 6.5,
  });

  // Chùa Bà (Linh Sơn Tiên Thạch Tự) main sanctuary at (30, Y_PAGODA, -14.5)
  boxColliders.push({
    minX: CHUA_BA_X - 4.7,
    maxX: CHUA_BA_X + 4.7,
    minZ: CHUA_BA_Z - 7.4,
    maxZ: CHUA_BA_Z - 1.3,
    minY: Y_PAGODA - 0.3,
    maxY: Y_PAGODA + 7.5,
  });

  // Phật Thích Ca Niết Bàn dais at (38, Y_PAGODA, -15.5)
  boxColliders.push({
    minX: 35.8,
    maxX: 40.2,
    minZ: -16.5,
    maxZ: -14.5,
    minY: Y_PAGODA - 0.3,
    maxY: Y_PAGODA + 3.0,
  });

  // Ga Chùa Hang at (20, Y_PAGODA, -19.2)
  boxColliders.push({
    minX: 16.5,
    maxX: 23.5,
    minZ: -21.4,
    maxZ: -17.0,
    minY: Y_PAGODA - 0.3,
    maxY: Y_PAGODA + 5.8,
  });

  // Nhà Ga Vân Sơn at (-14, Y_SUMMIT, -39)
  boxColliders.push({
    minX: -18.0,
    maxX: -10.0,
    minZ: -41.4,
    maxZ: -36.6,
    minY: Y_SUMMIT - 0.4,
    maxY: Y_SUMMIT + 6.0,
  });

  return { platforms, boxColliders, steppingStones };
}

export function surfaceHeightAt(
  x: number,
  z: number,
  playerY: number,
  platforms: readonly PlatformSurface[],
  dynamicProps: readonly DynamicPropState[] = [],
): { y: number; surface: GroundSurfaceType } {
  const ground = groundHeightAt(x, z);
  const inWater = isInWaterArea(x, z);
  let bestY = ground;
  let surface: GroundSurfaceType = inWater
    ? 'water'
    : isOnMountainTrail(x, z) || Math.hypot(x + 34, z - 38) < 24 || Math.hypot(x - SUMMIT_CENTER_X, z - SUMMIT_CENTER_Z) < 20
      ? 'stone'
      : trailBlend(x, z) > 0.42
        ? 'dirt'
        : 'grass';

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
      const py = p.topYAt(x, z);
      if (playerY >= py - 0.55 && py > bestY) {
        bestY = py;
        surface = p.surface;
      }
    }
  }

  for (let i = 0; i < dynamicProps.length; i++) {
    const dp = dynamicProps[i];
    if (dp.kind !== 'crate') continue;
    if (Math.abs(x - dp.x) <= dp.radius * 0.95 && Math.abs(z - dp.z) <= dp.radius * 0.95) {
      const topY = dp.y + dp.halfHeight;
      if (playerY >= topY - 0.42 && topY > bestY) {
        bestY = topY;
        surface = 'wood';
      }
    }
  }

  return { y: bestY, surface };
}

export function resolveObbCollision(
  px: number,
  pz: number,
  radius: number,
  obb: VehicleObbCollider,
): { x: number; z: number } {
  const fwdX = Math.sin(obb.yaw);
  const fwdZ = Math.cos(obb.yaw);
  const rightX = Math.cos(obb.yaw);
  const rightZ = -Math.sin(obb.yaw);

  const dx = px - obb.x;
  const dz = pz - obb.z;
  let lx = dx * rightX + dz * rightZ;
  let lz = dx * fwdX + dz * fwdZ;

  const clx = Math.max(-obb.halfW, Math.min(lx, obb.halfW));
  const clz = Math.max(-obb.halfL, Math.min(lz, obb.halfL));
  const ox = lx - clx;
  const oz = lz - clz;
  const distSq = ox * ox + oz * oz;

  if (distSq === 0) {
    const penX = obb.halfW - Math.abs(lx);
    const penZ = obb.halfL - Math.abs(lz);
    if (penX <= penZ) {
      lx = (lx >= 0 ? 1 : -1) * (obb.halfW + radius);
    } else {
      lz = (lz >= 0 ? 1 : -1) * (obb.halfL + radius);
    }
  } else if (distSq < radius * radius) {
    const dist = Math.sqrt(distSq);
    lx = clx + (ox / dist) * radius;
    lz = clz + (oz / dist) * radius;
  } else {
    return { x: px, z: pz };
  }

  return {
    x: obb.x + rightX * lx + fwdX * lz,
    z: obb.z + rightZ * lx + fwdZ * lz,
  };
}

export function resolvePlayerCollision(
  x: number,
  y: number,
  z: number,
  playerRadius: number,
  colliders: readonly CircleCollider[],
  boxColliders: readonly SolidBoxCollider[] = [],
  dynamicProps: readonly DynamicPropState[] = [],
  vehicleObb: VehicleObbCollider | null = null,
): { x: number; z: number } {
  let px = x;
  let pz = z;

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.minY !== undefined && y + PLAYER_HEIGHT < c.minY) continue;
      if (c.maxY !== undefined && y > c.maxY) continue;
      const dx = px - c.x;
      const dz = pz - c.z;
      const minDist = playerRadius + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = minDist - dist;
          px += (dx / dist) * push;
          pz += (dz / dist) * push;
        } else {
          px += minDist;
        }
      }
    }

    if (vehicleObb) {
      const pushed = resolveObbCollision(px, pz, playerRadius, vehicleObb);
      px = pushed.x;
      pz = pushed.z;
    }

    for (let i = 0; i < dynamicProps.length; i++) {
      const dp = dynamicProps[i];
      if (y >= dp.y + dp.halfHeight - 0.12 || y + PLAYER_HEIGHT < dp.y - dp.halfHeight) continue;
      const dx = px - dp.x;
      const dz = pz - dp.z;
      const minDist = playerRadius + dp.radius * 0.92;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = minDist - dist;
        px += (dx / dist) * push;
        pz += (dz / dist) * push;
      }
    }

    for (let i = 0; i < boxColliders.length; i++) {
      const b = boxColliders[i];
      if (y + PLAYER_HEIGHT < b.minY || y > b.maxY) continue;
      const closestX = Math.max(b.minX, Math.min(px, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(pz, b.maxZ));
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < playerRadius * playerRadius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = playerRadius - dist;
          px += (dx / dist) * push;
          pz += (dz / dist) * push;
        } else {
          const dLeft = Math.abs(px - b.minX);
          const dRight = Math.abs(b.maxX - px);
          const dTop = Math.abs(pz - b.minZ);
          const dBot = Math.abs(b.maxZ - pz);
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) px = b.minX - playerRadius;
          else if (m === dRight) px = b.maxX + playerRadius;
          else if (m === dTop) pz = b.minZ - playerRadius;
          else pz = b.maxZ + playerRadius;
        }
      }
    }

    const r = Math.hypot(px, pz);
    if (r > FOREST_PLAYABLE_RADIUS) {
      const scale = FOREST_PLAYABLE_RADIUS / r;
      px *= scale;
      pz *= scale;
    }
  }

  return { x: px, z: pz };
}

export function resolveCameraObstruction(
  anchorX: number,
  anchorY: number,
  anchorZ: number,
  desiredX: number,
  desiredY: number,
  desiredZ: number,
  colliders: readonly CircleCollider[],
  boxColliders: readonly SolidBoxCollider[] = [],
  minClearance = 0.28,
): { x: number; y: number; z: number } {
  const dx = desiredX - anchorX;
  const dy = desiredY - anchorY;
  const dz = desiredZ - anchorZ;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.01) {
    return { x: desiredX, y: Math.max(desiredY, groundHeightAt(desiredX, desiredZ) + 0.35), z: desiredZ };
  }

  const steps = Math.max(6, Math.ceil(dist / 0.35));
  let safeT = 1.0;

  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const sx = anchorX + dx * t;
    const sy = anchorY + dy * t;
    const sz = anchorZ + dz * t;

    const gY = groundHeightAt(sx, sz) + 0.3;
    if (sy < gY) {
      safeT = Math.max(0.12, (s - 1) / steps);
      break;
    }

    let hit = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const cMinY = c.minY ?? groundHeightAt(c.x, c.z) - 0.4;
      const cMaxY = c.maxY ?? groundHeightAt(c.x, c.z) + 6.5;
      if (Math.hypot(sx - c.x, sz - c.z) < c.radius + minClearance && sy >= cMinY && sy <= cMaxY) {
        hit = true;
        break;
      }
    }
    if (!hit) {
      for (let i = 0; i < boxColliders.length; i++) {
        const b = boxColliders[i];
        if (
          sx >= b.minX - minClearance &&
          sx <= b.maxX + minClearance &&
          sz >= b.minZ - minClearance &&
          sz <= b.maxZ + minClearance &&
          sy >= b.minY - 0.15 &&
          sy <= b.maxY + 0.2
        ) {
          hit = true;
          break;
        }
      }
    }
    if (hit) {
      safeT = Math.max(0.08, (s - 1) / steps);
      break;
    }
  }

  const rx = anchorX + dx * safeT;
  const rz = anchorZ + dz * safeT;
  const ry = Math.max(anchorY + dy * safeT, groundHeightAt(rx, rz) + 0.34);
  return { x: rx, y: ry, z: rz };
}

export function stepDynamicProps(
  props: DynamicPropState[],
  player: { x: number; y: number; z: number; vx: number; vz: number },
  rawDt: number,
  colliders: readonly CircleCollider[],
  platforms: readonly PlatformSurface[],
  elapsedSec: number,
  boxColliders: readonly SolidBoxCollider[] = [],
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt === 0) return;

  for (let i = 0; i < props.length; i++) {
    const p = props[i];

    const dxP = p.x - player.x;
    const dzP = p.z - player.z;
    const minDistP = p.radius + PLAYER_RADIUS;
    const distSqP = dxP * dxP + dzP * dzP;
    if (
      distSqP < minDistP * minDistP &&
      player.y < p.y + p.halfHeight * 0.85 &&
      player.y + PLAYER_HEIGHT > p.y - p.halfHeight
    ) {
      const distP = Math.sqrt(distSqP) || 0.001;
      const nx = dxP / distP;
      const nz = dzP / distP;
      const overlap = minDistP - distP;
      p.x += nx * overlap * 0.65;
      p.z += nz * overlap * 0.65;

      const relSpeed = player.vx * nx + player.vz * nz;
      const pushSpeed = Math.max(1.8, relSpeed * 0.95);
      p.vx += nx * pushSpeed * Math.min(1, dt * 14);
      p.vz += nz * pushSpeed * Math.min(1, dt * 14);
    }

    for (let j = i + 1; j < props.length; j++) {
      const q = props[j];
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const minD = p.radius + q.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && Math.abs(p.y - q.y) < p.halfHeight + q.halfHeight) {
        const d = Math.sqrt(dSq) || 0.001;
        const nx = dx / d;
        const nz = dz / d;
        const sep = (minD - d) * 0.5;
        p.x -= nx * sep;
        p.z -= nz * sep;
        q.x += nx * sep;
        q.z += nz * sep;
        const avgVx = (p.vx + q.vx) * 0.5;
        const avgVz = (p.vz + q.vz) * 0.5;
        p.vx = p.vx * 0.5 + avgVx * 0.5;
        p.vz = p.vz * 0.5 + avgVz * 0.5;
        q.vx = q.vx * 0.5 + avgVx * 0.5;
        q.vz = q.vz * 0.5 + avgVz * 0.5;
      }
    }

    const waterY = waterSurfaceAt(p.x, p.z);
    const groundY = groundHeightAt(p.x, p.z);
    let supportY = groundY;
    for (const pl of platforms) {
      if (p.x >= pl.minX && p.x <= pl.maxX && p.z >= pl.minZ && p.z <= pl.maxZ) {
        const py = pl.topYAt(p.x, p.z);
        if (p.y - p.halfHeight >= py - 0.35 && py > supportY) {
          supportY = py;
        }
      }
    }

    const bottomY = p.y - p.halfHeight;
    if (waterY !== null && bottomY < waterY && supportY < waterY - 0.12) {
      p.inWater = true;
      const submergedRatio = Math.max(0, Math.min(1, (waterY - bottomY) / (p.halfHeight * 2)));
      const buoyancyForce = GRAVITY * 1.72 * submergedRatio;
      p.vy += (buoyancyForce - GRAVITY) * dt;
      p.vy *= Math.exp(-3.8 * dt);

      const bob = Math.sin(elapsedSec * 2.4 + p.id * 1.7) * 0.14;
      p.vy += bob * dt;
      if (p.x < LAKE_CENTER_X - LAKE_RADIUS_X * 0.7 && p.x > 10) {
        p.vx += (0.85 - p.vx) * dt * 1.4;
      }

      p.vx *= Math.exp(-2.2 * dt);
      p.vz *= Math.exp(-2.2 * dt);
      p.tiltX = Math.sin(elapsedSec * 2.1 + p.id) * 0.08;
      p.tiltZ = Math.cos(elapsedSec * 1.8 + p.id * 1.3) * 0.08;
    } else {
      p.inWater = false;
      p.vy -= GRAVITY * dt;
      const hX = groundHeightAt(p.x + 0.3, p.z) - groundHeightAt(p.x - 0.3, p.z);
      const hZ = groundHeightAt(p.x, p.z + 0.3) - groundHeightAt(p.x, p.z - 0.3);
      if (Math.hypot(hX, hZ) > 0.09) {
        p.vx -= (hX / 0.6) * 4.5 * dt;
        p.vz -= (hZ / 0.6) * 4.5 * dt;
      }
      p.vx *= Math.exp(-6.5 * dt);
      p.vz *= Math.exp(-6.5 * dt);
      p.tiltX *= Math.exp(-8 * dt);
      p.tiltZ *= Math.exp(-8 * dt);
    }

    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.y += p.vy * dt;

    const speed = Math.hypot(p.vx, p.vz);
    if (speed > 0.08) {
      p.rotY += (p.vx - p.vz) * dt * 0.45;
    }

    for (let cIdx = 0; cIdx < colliders.length; cIdx++) {
      const c = colliders[cIdx];
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const minD = p.radius + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq) || 0.001;
        p.x = c.x + (dx / d) * minD;
        p.z = c.z + (dz / d) * minD;
        p.vx *= -0.3;
        p.vz *= -0.3;
      }
    }
    for (let bIdx = 0; bIdx < boxColliders.length; bIdx++) {
      const b = boxColliders[bIdx];
      if (p.y + p.halfHeight < b.minY || p.y - p.halfHeight > b.maxY) continue;
      const cx = Math.max(b.minX, Math.min(p.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
      const dx = p.x - cx;
      const dz = p.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < p.radius * p.radius && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        p.x = cx + (dx / d) * p.radius;
        p.z = cz + (dz / d) * p.radius;
        p.vx *= -0.3;
        p.vz *= -0.3;
      }
    }

    const r = Math.hypot(p.x, p.z);
    if (r > FOREST_PLAYABLE_RADIUS - 1) {
      const s = (FOREST_PLAYABLE_RADIUS - 1) / r;
      p.x *= s;
      p.z *= s;
      p.vx *= -0.3;
      p.vz *= -0.3;
    }

    const floorAfter = Math.max(groundHeightAt(p.x, p.z), supportY);
    if (p.y - p.halfHeight < floorAfter) {
      p.y = floorAfter + p.halfHeight;
      if (p.vy < 0) p.vy = 0;
    }
  }
}

export function createInitialPlayerState(layout: ForestLayout): PlayerState {
  return {
    x: layout.spawn.x,
    y: layout.spawn.y,
    z: layout.spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: layout.spawn.yaw,
    pitch: 0.04,
    grounded: true,
    inWater: false,
    waterDepth: 0,
    surface: 'stone',
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    stepDistance: 0,
    justJumped: false,
    justLanded: false,
    justEnteredWater: false,
    landingSpeed: 0,
    stamina: 100,
    sprinting: false,
    crouching: false,
    eyeHeight: PLAYER_EYE_HEIGHT,
  };
}

export function stepPlayerPhysics(
  prev: PlayerState,
  input: PlayerInput,
  rawDt: number,
  colliders: readonly CircleCollider[],
  boxColliders: readonly SolidBoxCollider[] = [],
  platforms: readonly PlatformSurface[] = [],
  dynamicProps: readonly DynamicPropState[] = [],
  vehicleObb: VehicleObbCollider | null = null,
): PlayerState {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt === 0) {
    return {
      ...prev,
      justJumped: false,
      justLanded: false,
      justEnteredWater: false,
      landingSpeed: 0,
    };
  }

  const yaw = prev.yaw - input.lookDeltaX;
  const pitch = Math.max(-1.24, Math.min(1.24, prev.pitch - input.lookDeltaY));

  const moveForward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const moveStrafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  let wishX = 0;
  let wishZ = 0;
  if (moveForward !== 0 || moveStrafe !== 0) {
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    wishX = fwdX * moveForward + rightX * moveStrafe;
    wishZ = fwdZ * moveForward + rightZ * moveStrafe;
    const len = Math.hypot(wishX, wishZ);
    if (len > 0) {
      wishX /= len;
      wishZ /= len;
    }
  }

  const waterY = waterSurfaceAt(prev.x, prev.z);
  const prevSupport = surfaceHeightAt(prev.x, prev.z, prev.y, platforms, dynamicProps);
  const onDryBridgeOrPier = prevSupport.surface === 'wood' || prevSupport.surface === 'stone';
  const rawWaterDepth = waterY !== null && !onDryBridgeOrPier ? Math.max(0, waterY - prev.y) : 0;
  const inWater = rawWaterDepth > 0.05;
  const swimming = rawWaterDepth > 0.62;

  const isMoving = moveForward !== 0 || moveStrafe !== 0;
  const crouching = Boolean(input.crouch) && !swimming;
  const wantsSprint = Boolean(input.sprint) && isMoving && !crouching && prev.stamina > 4;
  const sprinting = wantsSprint && (prev.sprinting || prev.stamina > 12);

  let stamina = prev.stamina;
  if (sprinting) {
    stamina = Math.max(0, stamina - 18 * dt);
  } else {
    stamina = Math.min(100, stamina + (isMoving ? 15 : 25) * dt);
  }

  const targetEye = crouching ? PLAYER_CROUCH_EYE_HEIGHT : PLAYER_EYE_HEIGHT;
  const eyeHeight = prev.eyeHeight + (targetEye - prev.eyeHeight) * (1 - Math.exp(-14 * dt));

  const moveMaxSpeed = swimming
    ? sprinting
      ? SWIM_SPEED * 1.28
      : SWIM_SPEED
    : inWater
      ? WALK_SPEED * 0.74
      : crouching
        ? CROUCH_SPEED
        : sprinting
          ? SPRINT_SPEED
          : WALK_SPEED;

  const accelRate = swimming ? 6.5 : prev.grounded ? 14.5 : 5.8;
  const accelFactor = 1 - Math.exp(-accelRate * dt);
  const vx = prev.vx + (wishX * moveMaxSpeed - prev.vx) * accelFactor;
  const vz = prev.vz + (wishZ * moveMaxSpeed - prev.vz) * accelFactor;

  let coyoteTimer = prev.grounded ? 0.11 : Math.max(0, prev.coyoteTimer - dt);
  let jumpBufferTimer = input.jumpJustPressed
    ? 0.13
    : Math.max(0, prev.jumpBufferTimer - dt);

  let vy = prev.vy;
  let grounded = prev.grounded;
  let justJumped = false;

  if (swimming) {
    const targetSwimFeetY = (waterY ?? WATER_SURFACE_Y) - 1.05;
    const submersionError = targetSwimFeetY - prev.y;
    const buoyancyAccel = GRAVITY + submersionError * 14.0;
    vy += (buoyancyAccel - GRAVITY) * dt;
    if (input.jumpHeld) {
      vy = Math.max(vy, 3.8);
    }
    vy *= Math.exp(-4.2 * dt);
    coyoteTimer = 0.08;
  } else {
    if (jumpBufferTimer > 0 && coyoteTimer > 0) {
      vy = crouching ? JUMP_VELOCITY * 0.78 : JUMP_VELOCITY;
      grounded = false;
      coyoteTimer = 0;
      jumpBufferTimer = 0;
      justJumped = true;
    } else if (!input.jumpHeld && vy > 2.2) {
      vy *= Math.exp(-8 * dt);
    }
    vy -= GRAVITY * dt;
  }

  const stepDisp = Math.hypot(vx * dt, vz * dt);
  const subSteps = stepDisp > 0.14 ? Math.min(4, Math.ceil(stepDisp / 0.14)) : 1;
  const subDt = dt / subSteps;
  let curX = prev.x;
  let curZ = prev.z;
  let curVx = vx;
  let curVz = vz;

  for (let s = 0; s < subSteps; s++) {
    const tryX = curX + curVx * subDt;
    const tryZ = curZ + curVz * subDt;
    const res = resolvePlayerCollision(
      tryX,
      prev.y,
      tryZ,
      PLAYER_RADIUS,
      colliders,
      boxColliders,
      dynamicProps,
      vehicleObb,
    );
    const pushX = res.x - tryX;
    const pushZ = res.z - tryZ;
    const pushLen = Math.hypot(pushX, pushZ);
    if (pushLen > 0.0005) {
      const nx = pushX / pushLen;
      const nz = pushZ / pushLen;
      const vn = curVx * nx + curVz * nz;
      if (vn < 0) {
        curVx -= vn * nx;
        curVz -= vn * nz;
      }
    }
    curX = res.x;
    curZ = res.z;
  }
  const resolved = { x: curX, z: curZ };

  const nextSurfaceInfo = surfaceHeightAt(
    resolved.x,
    resolved.z,
    prev.y + Math.max(0, vy * dt),
    platforms,
    dynamicProps,
  );
  const floorY = nextSurfaceInfo.y;
  let nextY = prev.y + vy * dt;
  let justLanded = false;
  let landingSpeed = 0;

  if (nextY <= floorY) {
    if (!prev.grounded && vy < -2.0 && !swimming) {
      justLanded = true;
      landingSpeed = Math.abs(vy);
    }
    nextY = floorY;
    vy = 0;
    grounded = true;
  } else {
    if (prev.grounded && !justJumped && !swimming && nextY - floorY < 0.25 && vy <= 0) {
      nextY = floorY;
      vy = 0;
      grounded = true;
    } else {
      grounded = false;
    }
  }

  const nextWaterY = waterSurfaceAt(resolved.x, resolved.z);
  const nextDryPlatform = nextSurfaceInfo.surface === 'wood' || nextSurfaceInfo.surface === 'stone';
  const nextWaterDepth =
    nextWaterY !== null && !nextDryPlatform ? Math.max(0, nextWaterY - nextY) : 0;
  const nextInWater = nextWaterDepth > 0.05;
  const justEnteredWater = !prev.inWater && nextInWater;

  const activeSurface: GroundSurfaceType = nextInWater ? 'water' : nextSurfaceInfo.surface;

  const movedDist =
    grounded || nextInWater ? Math.hypot(resolved.x - prev.x, resolved.z - prev.z) : 0;

  return {
    x: resolved.x,
    y: nextY,
    z: resolved.z,
    vx: curVx,
    vy,
    vz: curVz,
    yaw,
    pitch,
    grounded,
    inWater: nextInWater,
    waterDepth: nextWaterDepth,
    surface: activeSurface,
    coyoteTimer,
    jumpBufferTimer,
    stepDistance: prev.stepDistance + movedDist,
    justJumped,
    justLanded,
    justEnteredWater,
    landingSpeed,
    stamina,
    sprinting,
    crouching,
    eyeHeight,
  };
}

// Scenic Núi Bà Đen & Di Tích Lịch Sử Electric Tour Buggy Loop
// Smooth, flat, obstacle-free dry boulevard loop circling Base Plaza, Hồ Thủy Dương & Heritage District
function tourHeightAt(x: number, z: number): number {
  return groundHeightAt(x, z);
}

const TOUR_LOOP_POINTS: ReadonlyArray<[number, number]> = [
  [10.0, 58.5], // Bến Xe Điện · Quảng Trường Chính
  [11.5, 46.5], // Đông Nhà Ga Bà Đen
  [15.8, 35.5], // Ngã Ba Hồ Thủy Dương (Tây)
  [28.0, 40.2], // Bờ Nam Hồ Thủy Dương
  [43.0, 41.0], // Đường Hoa Bờ Nam Hồ
  [53.0, 48.5], // Vòng Quay Đường Hoa Đông Nam
  [39.0, 56.5], // Đại Lộ Nam Hồ Thủy Dương
  [21.0, 58.5], // Đại Lộ Cổng Chính Đông
  [0.0, 55.8], // Quảng Trường Ga Bà Đen (Chính diện)
  [-16.0, 61.5], // Nam Tịnh Xá Ngọc Tuyền
  [-34.0, 60.5], // Đại Lộ Di Tích Phía Nam
  [-56.0, 56.5], // Tây Nam Văn Miếu
  [-60.5, 39.0], // Tây Khuê Văn Các & Nhà Bia
  [-54.5, 21.0], // Tây Ao Sen Chùa Một Cột
  [-45.0, 11.5], // Bắc Ao Sen Diên Hựu
  [-31.0, 16.5], // Đường Dạo Tượng Đài Dũng Sĩ
  [-25.0, 31.5], // Quảng Trường Trung Tâm Di Tích
  [-12.5, 35.5], // Đông Cổng Tam Quan
  [-11.2, 49.5], // Bắc Tịnh Xá Ngọc Tuyền
  [0.0, 54.5], // Cửa Ngõ Nhà Ga Bà Đen
];

function sampleClosedLoopRaw(tNorm: number): { x: number; z: number } {
  const n = TOUR_LOOP_POINTS.length;
  const wrapped = ((tNorm % 1) + 1) % 1;
  const f = wrapped * n;
  const idx1 = Math.floor(f) % n;
  const idx0 = (idx1 - 1 + n) % n;
  const idx2 = (idx1 + 1) % n;
  const idx3 = (idx1 + 2) % n;
  const u = f - Math.floor(f);
  const u2 = u * u;
  const u3 = u2 * u;

  const p0 = TOUR_LOOP_POINTS[idx0];
  const p1 = TOUR_LOOP_POINTS[idx1];
  const p2 = TOUR_LOOP_POINTS[idx2];
  const p3 = TOUR_LOOP_POINTS[idx3];

  const catmull = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * u +
      (2 * a - 5 * b + 4 * c - d) * u2 +
      (-a + 3 * b - 3 * c + d) * u3);

  return {
    x: catmull(p0[0], p1[0], p2[0], p3[0]),
    z: catmull(p0[1], p1[1], p2[1], p3[1]),
  };
}

// Arc-length parameterization lookup table so speed is 100% uniform with zero erratic surges
const TOUR_LUT_COUNT = 360;
const TOUR_ARC_X = new Float64Array(TOUR_LUT_COUNT + 1);
const TOUR_ARC_Z = new Float64Array(TOUR_LUT_COUNT + 1);
const TOUR_ARC_DIST = new Float64Array(TOUR_LUT_COUNT + 1);
let TOUR_TOTAL_LENGTH = 1;

(() => {
  const rawSteps = 720;
  const cumLen = new Float64Array(rawSteps + 1);
  const rawX = new Float64Array(rawSteps + 1);
  const rawZ = new Float64Array(rawSteps + 1);

  for (let i = 0; i <= rawSteps; i++) {
    const pt = sampleClosedLoopRaw(i / rawSteps);
    rawX[i] = pt.x;
    rawZ[i] = pt.z;
    if (i > 0) {
      cumLen[i] = cumLen[i - 1] + Math.hypot(pt.x - rawX[i - 1], pt.z - rawZ[i - 1]);
    }
  }
  TOUR_TOTAL_LENGTH = Math.max(1, cumLen[rawSteps]);

  let cursor = 0;
  for (let k = 0; k <= TOUR_LUT_COUNT; k++) {
    const targetDist = (k / TOUR_LUT_COUNT) * TOUR_TOTAL_LENGTH;
    while (cursor < rawSteps - 1 && cumLen[cursor + 1] < targetDist) {
      cursor++;
    }
    const segLen = Math.max(1e-6, cumLen[cursor + 1] - cumLen[cursor]);
    const frac = Math.max(0, Math.min(1, (targetDist - cumLen[cursor]) / segLen));
    TOUR_ARC_X[k] = rawX[cursor] + (rawX[cursor + 1] - rawX[cursor]) * frac;
    TOUR_ARC_Z[k] = rawZ[cursor] + (rawZ[cursor + 1] - rawZ[cursor]) * frac;
    TOUR_ARC_DIST[k] = targetDist;
  }
})();

export function sampleClosedLoop(tNorm: number): { x: number; z: number } {
  const wrapped = ((tNorm % 1) + 1) % 1;
  const f = wrapped * TOUR_LUT_COUNT;
  const i0 = Math.floor(f) % TOUR_LUT_COUNT;
  const i1 = i0 + 1;
  const u = f - Math.floor(f);
  return {
    x: TOUR_ARC_X[i0] + (TOUR_ARC_X[i1] - TOUR_ARC_X[i0]) * u,
    z: TOUR_ARC_Z[i0] + (TOUR_ARC_Z[i1] - TOUR_ARC_Z[i0]) * u,
  };
}

export function getTourRouteTotalLength(): number {
  return TOUR_TOTAL_LENGTH;
}

export function distanceToTourRoute(x: number, z: number): number {
  let minD = Infinity;
  for (let i = 0; i < TOUR_LUT_COUNT; i += 2) {
    const d = Math.hypot(x - TOUR_ARC_X[i], z - TOUR_ARC_Z[i]);
    if (d < minD) minD = d;
  }
  return minD;
}

export function createInitialTourVehicle(): TourVehicleState {
  const p0 = sampleClosedLoop(0);
  const pNext = sampleClosedLoop(0.008);
  const yaw = Math.atan2(pNext.x - p0.x, pNext.z - p0.z);
  return {
    x: p0.x,
    y: tourHeightAt(p0.x, p0.z),
    z: p0.z,
    yaw,
    pitch: 0,
    roll: 0,
    speed: 0,
    wheelRot: 0,
    steerAngle: 0,
    routeProgress: 0,
    autoDriving: false,
    riderInside: false,
  };
}

export function stepTourVehicle(
  v: TourVehicleState,
  rawDt: number,
  boostHeld = false,
  brakeHeld = false,
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt === 0) return;

  // Only allow boost/brake speed adjustments when a rider is actually aboard!
  const effectiveBoost = v.riderInside && boostHeld;
  const effectiveBrake = v.riderInside && brakeHeld;
  const targetSpeed = v.autoDriving
    ? effectiveBrake
      ? 1.8
      : effectiveBoost
        ? 7.4
        : 4.4
    : 0;

  v.speed += (targetSpeed - v.speed) * (1 - Math.exp(-3.4 * dt));
  if (!v.autoDriving && Math.abs(v.speed) < 0.05) {
    v.speed = 0;
    v.steerAngle *= Math.exp(-8 * dt);
    v.pitch *= Math.exp(-8 * dt);
    v.roll *= Math.exp(-8 * dt);
    return;
  }

  v.routeProgress = (v.routeProgress + (v.speed * dt) / TOUR_TOTAL_LENGTH) % 1;
  const curr = sampleClosedLoop(v.routeProgress);
  const ahead = sampleClosedLoop(v.routeProgress + 4.0 / TOUR_TOTAL_LENGTH);
  const targetYaw = Math.atan2(ahead.x - curr.x, ahead.z - curr.z);

  let dYaw = targetYaw - v.yaw;
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;

  // Smoothly damp heading & front steering wheels so turns never snap or jerk
  const yawAlpha = 1 - Math.exp(-7.5 * dt);
  v.yaw += dYaw * yawAlpha;
  while (v.yaw > Math.PI) v.yaw -= Math.PI * 2;
  while (v.yaw < -Math.PI) v.yaw += Math.PI * 2;

  const desiredSteer = Math.max(-0.36, Math.min(0.36, dYaw * 1.4));
  v.steerAngle += (desiredSteer - v.steerAngle) * (1 - Math.exp(-9.0 * dt));

  v.x = curr.x;
  v.z = curr.z;
  const groundY = tourHeightAt(v.x, v.z);
  v.y = v.y === 0 ? groundY : v.y + (groundY - v.y) * Math.min(1, dt * 16);
  v.wheelRot += (v.speed * dt) / 0.36;

  const fwdX = Math.sin(v.yaw);
  const fwdZ = Math.cos(v.yaw);
  const rightX = Math.cos(v.yaw);
  const rightZ = -Math.sin(v.yaw);
  const hFwd = tourHeightAt(v.x + fwdX * 1.1, v.z + fwdZ * 1.1);
  const hBack = tourHeightAt(v.x - fwdX * 1.1, v.z - fwdZ * 1.1);
  const hR = tourHeightAt(v.x + rightX * 0.85, v.z + rightZ * 0.85);
  const hL = tourHeightAt(v.x - rightX * 0.85, v.z - rightZ * 0.85);
  const rawPitch = -Math.atan2(hFwd - hBack, 2.2);
  const rawRoll = Math.atan2(hR - hL, 1.7);
  const targetPitch = Math.max(-0.18, Math.min(0.18, rawPitch));
  const targetRoll = Math.max(-0.14, Math.min(0.14, rawRoll));
  v.pitch += (targetPitch - v.pitch) * Math.min(1, dt * 7);
  v.roll += (targetRoll - v.roll) * Math.min(1, dt * 7);
}

export function getVehicleObbCollider(v: TourVehicleState): VehicleObbCollider {
  return {
    x: v.x,
    z: v.z,
    yaw: v.yaw,
    halfW: 0.96,
    halfL: 1.68,
  };
}

export function computeSafeVehicleExit(
  v: TourVehicleState,
  colliders: readonly CircleCollider[],
  boxColliders: readonly SolidBoxCollider[],
  platforms: readonly PlatformSurface[],
  dynamicProps: readonly DynamicPropState[],
): { x: number; y: number; z: number } {
  const rightX = Math.cos(v.yaw);
  const rightZ = -Math.sin(v.yaw);
  const fwdX = Math.sin(v.yaw);
  const fwdZ = Math.cos(v.yaw);
  const candidates: Array<[number, number]> = [
    [v.x + rightX * 1.95, v.z + rightZ * 1.95],
    [v.x - rightX * 1.95, v.z - rightZ * 1.95],
    [v.x - fwdX * 2.45, v.z - fwdZ * 2.45],
    [v.x + fwdX * 2.45, v.z + fwdZ * 2.45],
  ];
  const vehicleObb = getVehicleObbCollider(v);

  for (const [cx, cz] of candidates) {
    const resolved = resolvePlayerCollision(
      cx,
      v.y + 0.35,
      cz,
      PLAYER_RADIUS,
      colliders,
      boxColliders,
      dynamicProps,
      vehicleObb,
    );
    const surf = surfaceHeightAt(resolved.x, resolved.z, v.y + 0.5, platforms, dynamicProps);
    if (surf.surface !== 'water' && !isInWaterArea(resolved.x, resolved.z)) {
      return { x: resolved.x, y: surf.y, z: resolved.z };
    }
    if (surf.surface === 'wood' || surf.surface === 'stone') {
      return { x: resolved.x, y: surf.y, z: resolved.z };
    }
  }

  const backX = v.x - fwdX * 2.35;
  const backZ = v.z - fwdZ * 2.35;
  const surf = surfaceHeightAt(backX, backZ, v.y + 0.5, platforms, dynamicProps);
  return { x: backX, y: surf.y, z: backZ };
}

export function stepThrowables(
  orbs: ThrowableState[],
  rawDt: number,
  colliders: readonly CircleCollider[],
  dynamicProps: DynamicPropState[],
  boxColliders: readonly SolidBoxCollider[] = [],
  targets: readonly PlayerHitTarget[] = [],
): ThrowableEvent[] {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: ThrowableEvent[] = [];
  if (dt === 0) return events;

  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    if (!o.active) continue;
    o.life -= dt;
    if (o.hitCooldown && o.hitCooldown > 0) {
      o.hitCooldown = Math.max(0, o.hitCooldown - dt);
    }
    if (o.life <= 0) {
      o.active = false;
      continue;
    }

    o.vy -= 17.5 * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.z += o.vz * dt;

    // Playful rock-vs-player collision (skips owner and cooled-down rocks)
    if (targets.length > 0 && !(o.hitCooldown && o.hitCooldown > 0)) {
      let hitTarget = false;
      const speedSq = o.vx * o.vx + o.vy * o.vy + o.vz * o.vz;
      if (speedSq > 4.0) {
        for (let t = 0; t < targets.length; t++) {
          const target = targets[t];
          if (o.ownerId && target.id === o.ownerId) continue;
          const dx = o.x - target.x;
          const dz = o.z - target.z;
          const topY = target.y + (target.crouching ? 1.38 : 1.94);
          if (dx * dx + dz * dz < 0.62 * 0.62 && o.y >= target.y + 0.08 && o.y <= topY) {
            const impactVx = o.vx;
            const impactVz = o.vz;
            o.vx = -o.vx * 0.32;
            o.vz = -o.vz * 0.32;
            o.vy = Math.max(2.1, Math.abs(o.vy) * 0.42);
            o.hitCooldown = 0.65;
            o.life = Math.min(o.life, 0.85);
            events.push({
              x: o.x,
              y: o.y,
              z: o.z,
              kind: 'player-hit',
              targetId: target.id,
              targetName: target.name,
              ownerId: o.ownerId,
              ownerName: o.ownerName,
              vx: impactVx,
              vz: impactVz,
            });
            hitTarget = true;
            break;
          }
        }
      }
      if (hitTarget) continue;
    }

    for (let c = 0; c < colliders.length; c++) {
      const col = colliders[c];
      const maxH = col.maxY !== undefined ? col.maxY + 0.15 : groundHeightAt(col.x, col.z) + 5.5;
      const minH = col.minY !== undefined ? col.minY - 0.15 : -20;
      if (o.y < minH || o.y > maxH) continue;
      const dx = o.x - col.x;
      const dz = o.z - col.z;
      const minD = col.radius + 0.14;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq) || 0.001;
        const nx = dx / d;
        const nz = dz / d;
        o.x = col.x + nx * minD;
        o.z = col.z + nz * minD;
        const vn = o.vx * nx + o.vz * nz;
        if (vn < 0) {
          o.vx -= 1.55 * vn * nx;
          o.vz -= 1.55 * vn * nz;
          events.push({ x: o.x, y: o.y, z: o.z, kind: 'impact' });
        }
      }
    }

    for (let b = 0; b < boxColliders.length; b++) {
      const box = boxColliders[b];
      if (o.y < box.minY - 0.12 || o.y > box.maxY + 0.12) continue;
      const cx = Math.max(box.minX, Math.min(o.x, box.maxX));
      const cz = Math.max(box.minZ, Math.min(o.z, box.maxZ));
      const dx = o.x - cx;
      const dz = o.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < 0.025 && dSq > 0.00001) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        o.x = cx + nx * 0.16;
        o.z = cz + nz * 0.16;
        const vn = o.vx * nx + o.vz * nz;
        if (vn < 0) {
          o.vx -= 1.55 * vn * nx;
          o.vz -= 1.55 * vn * nz;
          events.push({ x: o.x, y: o.y, z: o.z, kind: 'impact' });
        }
      }
    }

    for (let p = 0; p < dynamicProps.length; p++) {
      const dp = dynamicProps[p];
      if (
        Math.hypot(o.x - dp.x, o.z - dp.z) < dp.radius + 0.16 &&
        Math.abs(o.y - dp.y) < dp.halfHeight + 0.2
      ) {
        dp.vx += o.vx * 0.22;
        dp.vz += o.vz * 0.22;
        o.vx *= -0.35;
        o.vz *= -0.35;
        o.vy = Math.max(1.5, Math.abs(o.vy) * 0.45);
        events.push({ x: o.x, y: o.y, z: o.z, kind: 'impact' });
      }
    }

    const wy = waterSurfaceAt(o.x, o.z);
    if (wy !== null && o.y <= wy && !o.splashed) {
      o.splashed = true;
      o.vy = -o.vy * 0.2;
      o.vx *= 0.4;
      o.vz *= 0.4;
      events.push({ x: o.x, y: wy, z: o.z, kind: 'water' });
    }

    const gy = groundHeightAt(o.x, o.z) + 0.1;
    if (o.y <= gy) {
      o.y = gy;
      o.vy = Math.abs(o.vy) > 2.2 ? Math.abs(o.vy) * 0.42 : 0;
      o.vx *= 0.72;
      o.vz *= 0.72;
    }
  }
  return events;
}

export function findNearestCableStation(
  x: number,
  z: number,
  maxDist = 6.2,
): CableStationSpot | null {
  let best: CableStationSpot | null = null;
  let bestD = maxDist;
  for (const st of CABLE_STATIONS) {
    const d = Math.hypot(x - st.x, z - st.z);
    if (d <= bestD) {
      bestD = d;
      best = st;
    }
  }
  return best;
}

export function generateForestLayout(seed = 20260419): ForestLayout {
  const rng = createRng(seed);
  const trees: TreePlacement[] = [];
  const boulders: BoulderPlacement[] = [];
  const foliage: FoliagePlacement[] = [];
  const colliders: CircleCollider[] = [];

  const { platforms, boxColliders, steppingStones } = buildPlatformsAndColliders();

  const spawnZ = 75;
  const spawnX = 0;
  const spawnY = groundHeightAt(spawnX, spawnZ);
  const spawnYaw = 0; // Facing North (-Z) straight through Cổng Khu Du Lịch toward Núi Bà Đen & Phật Bà!

  const landmarks: LandmarkSpot[] = [
    { id: 'gate', name: 'Cổng Khu Du Lịch Núi Bà Đen', x: GATE_X, z: GATE_Z, radius: 13 },
    { id: 'base-station', name: 'Quảng Trường Ga Bà Đen', x: BASE_STATION_X, z: BASE_STATION_Z, radius: 13 },
    { id: 'lake', name: 'Hồ Thủy Dương & Bến Thuyền', x: 25, z: LAKE_CENTER_Z, radius: 16 },
    { id: 'kim-quang', name: 'Động Kim Quang', x: 10.5, z: 12, radius: 8.5 },
    { id: 'heritage-gate', name: 'Cổng Tam Quan Di Tích', x: HERITAGE_GATE_X, z: HERITAGE_GATE_Z, radius: 8.5 },
    { id: 'trong-dong', name: 'Quảng Trường Trống Đồng Đông Sơn', x: TRONG_DONG_X, z: TRONG_DONG_Z, radius: 10 },
    { id: 'khue-van-cac', name: 'Văn Miếu — Khuê Văn Các', x: KHUE_VAN_CAC_X, z: THIEN_QUANG_Z, radius: 13 },
    { id: 'one-pillar', name: 'Chùa Một Cột — Ao Sen Diên Hựu', x: ONE_PILLAR_X, z: ONE_PILLAR_Z, radius: 10 },
    { id: 'chua-ba', name: 'Chùa Bà — Linh Sơn Tiên Thạch Tự', x: CHUA_BA_X, z: CHUA_BA_Z, radius: 17 },
    { id: 'summit-buddha', name: 'Đỉnh Núi Bà Đen · Tượng Phật Bà', x: BUDDHA_X, z: BUDDHA_Z + 8, radius: 22 },
    { id: 'summit-986', name: 'Chóp Đỉnh Núi Bà Đen 986m', x: CHOP_986_X, z: CHOP_986_Z, radius: 11 },
    { id: 'maitreya', name: 'Tượng Phật Di Lặc · Vườn Vô Ngã', x: MAITREYA_X, z: MAITREYA_Z, radius: 13 },
  ];

  // Solid CircleColliders for architectural pillars, statues, signs, monument plinths
  colliders.push({ x: 4.8, z: 63, radius: 0.68, minY: 0, maxY: 3.0 }); // Signpost
  colliders.push({ x: TRONG_DONG_X, z: TRONG_DONG_Z, radius: 1.95, minY: 0, maxY: 3.5 }); // Bronze Dong Son Drum monument
  colliders.push({ x: -31, z: 34.5, radius: 1.12, minY: 0, maxY: 9.5 }); // Heritage National Flagpole Base
  colliders.push({ x: ONE_PILLAR_X, z: ONE_PILLAR_Z, radius: 1.32, minY: -0.6, maxY: 5.5 }); // Single Pillar Pagoda stone pillar
  colliders.push({ x: -12, z: 56, radius: 2.05, minY: 0, maxY: 5.0 }); // Tịnh Xá Ngọc Tuyền shrine
  colliders.push({ x: 10.5, z: 12.2, radius: 2.15, minY: 0, maxY: 5.0 }); // Động Kim Quang rocky grotto outcrop

  // Mid-Mountain Pagoda landmarks colliders
  colliders.push({ x: CHUA_BA_X, z: CHUA_BA_Z + 1.1, radius: 0.72, minY: Y_PAGODA - 0.3, maxY: Y_PAGODA + 2.2 }); // Chùa Bà Incense Cauldron
  colliders.push({ x: 20, z: -6, radius: 2.35, minY: Y_PAGODA - 0.3, maxY: Y_PAGODA + 6.0 }); // Đại Hồng Chung bell pavilion
  colliders.push({ x: 40, z: -6, radius: 2.0, minY: Y_PAGODA - 0.3, maxY: Y_PAGODA + 7.0 }); // Tháp Tổ stupa

  // Summit Plateau landmarks colliders
  colliders.push({ x: BUDDHA_X, z: BUDDHA_Z, radius: 7.05, minY: Y_SUMMIT - 0.4, maxY: Y_SUMMIT + 22.0 }); // Tượng Phật Bà Tây Bổ Đà Sơn Exhibition Drum & Lotus Base
  colliders.push({ x: 0, z: -52, radius: 1.75, minY: Y_SUMMIT - 0.4, maxY: Y_SUMMIT + 9.0 }); // Trụ Kinh Bát Nhã (Heart Sutra Pillar)
  colliders.push({ x: MAITREYA_X, z: MAITREYA_Z, radius: 2.65, minY: Y_SUMMIT - 0.4, maxY: Y_SUMMIT + 7.0 }); // Tượng Phật Di Lặc pedestal
  colliders.push({ x: CHOP_986_X, z: CHOP_986_Z, radius: 1.65, minY: Y_SUMMIT - 0.4, maxY: Y_SUMMIT + 5.5 }); // Chóp Đỉnh 986m monument
  colliders.push({ x: -27, z: -62.4, radius: 0.85, minY: Y_SUMMIT - 0.4, maxY: Y_SUMMIT + 6.5 }); // Cổng Trời West Pillar
  colliders.push({ x: -27, z: -57.6, radius: 0.85, minY: Y_SUMMIT - 0.4, maxY: Y_SUMMIT + 6.5 }); // Cổng Trời East Pillar

  // Waterwheel & moored rowboat near Hồ Thủy Dương
  const wheelX = 18.2;
  colliders.push({ x: wheelX, z: streamCenterZ(wheelX) - 2.2, radius: 1.18 });
  colliders.push({ x: 27.0, z: 27.6, radius: 1.35 });

  // Dynamic pushable & buoyant wooden crates & barrels near Hồ Thủy Dương Pier & Base Plaza
  const initialDynamicProps: DynamicPropState[] = [
    {
      id: 1,
      kind: 'crate',
      x: 17.8,
      y: groundHeightAt(17.8, 28.0) + 0.45,
      z: 28.0,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.48,
      halfHeight: 0.45,
      rotY: 0.25,
      tiltX: 0,
      tiltZ: 0,
      inWater: false,
    },
    {
      id: 2,
      kind: 'barrel',
      x: 18.6,
      y: groundHeightAt(18.6, 26.8) + 0.5,
      z: 26.8,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.42,
      halfHeight: 0.5,
      rotY: 0,
      tiltX: 0,
      tiltZ: 0,
      inWater: false,
    },
    {
      id: 3,
      kind: 'crate',
      x: -7.5,
      y: groundHeightAt(-7.5, 62.5) + 0.45,
      z: 62.5,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.48,
      halfHeight: 0.45,
      rotY: 0.5,
      tiltX: 0,
      tiltZ: 0,
      inWater: false,
    },
    {
      id: 4,
      kind: 'barrel',
      x: -8.6,
      y: groundHeightAt(-8.6, 61.5) + 0.5,
      z: 61.5,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.42,
      halfHeight: 0.5,
      rotY: 0.1,
      tiltX: 0,
      tiltZ: 0,
      inWater: false,
    },
    {
      id: 5,
      kind: 'barrel',
      x: 31.5,
      y: WATER_SURFACE_Y + 0.12,
      z: 20.5,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.42,
      halfHeight: 0.5,
      rotY: 0.8,
      tiltX: 0,
      tiltZ: 0,
      inWater: true,
    },
    {
      id: 6,
      kind: 'crate',
      x: 33.8,
      y: WATER_SURFACE_Y + 0.08,
      z: 27.2,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.48,
      halfHeight: 0.45,
      rotY: 0.4,
      tiltX: 0,
      tiltZ: 0,
      inWater: true,
    },
  ];

  // Clear zones where trees must not block monuments, trails, plazas, or cableway corridor
  const isClearForTree = (x: number, z: number) => {
    if (distanceToTrail(x, z) < 4.3) return false;
    if (distanceToTourRoute(x, z) < 3.6) return false;
    if (lakeNormalizedDist(x, z) < 1.24) return false;
    if (isInHeritagePond(x, z)) return false;
    if (x >= 10 && x < LAKE_CENTER_X && Math.abs(z - streamCenterZ(x)) < 4.2) return false;
    if (groundHeightAt(x, z) < WATER_SURFACE_Y + 0.3) return false;

    // Keep Base Plaza & Spawn Avenue open so Núi Bà Đen rises majestically into view
    if (Math.abs(x) < 12 && z > 34 && z < 84) return false;
    // Keep Heritage Courtyard open for monumental clarity
    if (x > -58 && x < -15 && z > 13 && z < 56) return false;
    // Keep Mid-Mountain Chùa Bà courtyard clear
    if (Math.hypot(x - CHUA_BA_X, z - CHUA_BA_Z) < 15.5) return false;
    // Keep Summit Peak Plateau monuments clear
    if (Math.hypot((x - SUMMIT_CENTER_X) / 28, (z - SUMMIT_CENTER_Z) / 23) < 0.92) return false;
    // Keep Cable Car line sightlines clear
    if (distToSegment(x, z, 0, 44, 20, -16) < 4.5) return false;
    if (distToSegment(x, z, 20, -16, -14, -40) < 4.5) return false;
    return true;
  };

  let attempts = 0;
  while (trees.length < 300 && attempts < 7500) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const radius = trees.length < 210 ? 8 + Math.sqrt(rng()) * 102 : 104 + rng() * 38;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    if (!isClearForTree(x, z)) continue;

    let tooClose = false;
    for (let i = 0; i < trees.length; i++) {
      const dx = trees[i].x - x;
      const dz = trees[i].z - z;
      if (dx * dx + dz * dz < 16.0) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const roll = rng();
    const species: TreePlacement['species'] =
      roll < 0.4 ? 'pine' : roll < 0.72 ? 'oak' : roll < 0.88 ? 'birch' : 'maple';
    const scale = 0.85 + rng() * 0.65;
    const trunkRadius = (species === 'oak' ? 0.56 : 0.44) * scale;
    const y = groundHeightAt(x, z);

    trees.push({
      x,
      z,
      y,
      species,
      scale,
      rotation: rng() * Math.PI * 2,
      trunkRadius,
      tint: rng(),
    });

    if (Math.hypot(x, z) <= FOREST_PLAYABLE_RADIUS + 2) {
      colliders.push({ x, z, radius: trunkRadius + 0.14 });
    }
  }

  // Granite mountain boulders around Núi Bà Đen cliffs, brook & lake shoreline
  attempts = 0;
  while (boulders.length < 68 && attempts < 1800) {
    attempts++;
    let x = (rng() - 0.5) * 210;
    let z = (rng() - 0.5) * 210;

    if (boulders.length < 18) {
      // Mountain granite outcrops along slopes
      x = -38 + rng() * 88;
      z = -72 + rng() * 82;
    } else if (boulders.length < 34) {
      const a = rng() * Math.PI * 2;
      x = LAKE_CENTER_X + Math.cos(a) * (LAKE_RADIUS_X * (0.98 + rng() * 0.15));
      z = LAKE_CENTER_Z + Math.sin(a) * (LAKE_RADIUS_Z * (0.98 + rng() * 0.15));
    }

    if (distanceToTrail(x, z) < 3.6) continue;
    if (distanceToTourRoute(x, z) < 3.2) continue;
    if (isInWaterArea(x, z)) continue;
    if (x > -58 && x < -14 && z > 13 && z < 57) continue;
    if (Math.abs(x) < 10 && z > 34) continue;
    if (Math.hypot(x - CHUA_BA_X, z - CHUA_BA_Z) < 14) continue;
    if (Math.hypot((x - SUMMIT_CENTER_X) / 26, (z - SUMMIT_CENTER_Z) / 21) < 0.85) continue;

    let overlap = false;
    for (const c of colliders) {
      if (Math.hypot(c.x - x, c.z - z) < c.radius + 1.5) {
        overlap = true;
        break;
      }
    }
    if (overlap) continue;

    const baseScale = 0.78 + rng() * 1.25;
    const r = 0.78 * baseScale;
    boulders.push({
      x,
      z,
      y: groundHeightAt(x, z) - 0.16,
      scaleX: baseScale * (0.95 + rng() * 0.5),
      scaleY: baseScale * (0.7 + rng() * 0.55),
      scaleZ: baseScale * (0.9 + rng() * 0.5),
      rotationY: rng() * Math.PI * 2,
      radius: r,
    });
    colliders.push({ x, z, radius: r });
  }

  // Lily & Lotus pads on Hồ Thủy Dương, Hồ Thiên Quang & Ao Sen Chùa Một Cột
  const lilyPads: ForestLayout['lilyPads'] = [];
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2;
    const d = 0.25 + rng() * 0.56;
    const lx = LAKE_CENTER_X + Math.cos(a) * LAKE_RADIUS_X * d;
    const lz = LAKE_CENTER_Z + Math.sin(a) * LAKE_RADIUS_Z * d;
    if (lx < 29 && Math.abs(lz - LAKE_CENTER_Z) < 3.2) continue;
    lilyPads.push({
      x: lx,
      z: lz,
      scale: 0.75 + rng() * 0.65,
      rotation: rng() * Math.PI * 2,
      hasFlower: rng() < 0.45,
    });
  }
  // Lotus blossoms in Ao Sen Chùa Một Cột & Hồ Thiên Quang
  for (let i = 0; i < 14; i++) {
    const lx = ONE_PILLAR_X + (rng() - 0.5) * 9.2;
    const lz = ONE_PILLAR_Z + (rng() - 0.5) * 9.2;
    if (Math.hypot(lx - ONE_PILLAR_X, lz - ONE_PILLAR_Z) < 1.8) continue;
    if (lx > -44.5 && lx < -41.5 && lz > 21) continue;
    lilyPads.push({
      x: lx,
      z: lz,
      scale: 0.72 + rng() * 0.45,
      rotation: rng() * Math.PI * 2,
      hasFlower: rng() < 0.72,
    });
  }
  for (let i = 0; i < 10; i++) {
    const lx = THIEN_QUANG_X + (rng() - 0.5) * 8.4;
    const lz = THIEN_QUANG_Z + (rng() - 0.5) * 8.4;
    lilyPads.push({
      x: lx,
      z: lz,
      scale: 0.7 + rng() * 0.42,
      rotation: rng() * Math.PI * 2,
      hasFlower: rng() < 0.6,
    });
  }

  // Understory foliage: tropical ferns, bushes, mountain wildflowers, mushrooms, reeds
  for (let i = 0; i < 460; i++) {
    let x = 0;
    let z = 0;
    let forceReed = false;

    if (i < 55) {
      const a = rng() * Math.PI * 2;
      x = LAKE_CENTER_X + Math.cos(a) * (LAKE_RADIUS_X * (0.9 + rng() * 0.12));
      z = LAKE_CENTER_Z + Math.sin(a) * (LAKE_RADIUS_Z * (0.9 + rng() * 0.12));
      forceReed = true;
    } else if (i < 160) {
      // Wildflower & bush accents lining Base Plaza, Heritage walkways & Summit Vườn Vô Ngã
      const a = rng() * Math.PI * 2;
      const d = 14 + rng() * 78;
      x = Math.cos(a) * d;
      z = Math.sin(a) * d;
    } else {
      const a = rng() * Math.PI * 2;
      const d = 6 + Math.sqrt(rng()) * 98;
      x = Math.cos(a) * d;
      z = Math.sin(a) * d;
    }

    const gy = groundHeightAt(x, z);
    const r = rng();
    if (!forceReed) {
      if (distanceToTrail(x, z) < 3.4) continue;
      if (distanceToTourRoute(x, z) < 2.8) continue;
      if (isInWaterArea(x, z) || gy < WATER_SURFACE_Y + 0.18) continue;
      if (Math.abs(x) < 5.6 && z > 40) continue;
      if (x > -57 && x < -14 && z > 14 && z < 55 && r < 0.72) continue;
      if (Math.hypot(x - CHUA_BA_X, z - CHUA_BA_Z) < 12) continue;
      if (Math.hypot(x - BUDDHA_X, z - BUDDHA_Z) < 11) continue;
    } else {
      if (gy > WATER_SURFACE_Y + 0.2 || gy < WATER_SURFACE_Y - 0.45) continue;
    }
    if (x >= 18 && x <= 29 && Math.abs(z - LAKE_CENTER_Z) < 3.0) continue;

    const kind: FoliagePlacement['kind'] = forceReed
      ? 'reed'
      : r < 0.36
        ? 'fern'
        : r < 0.66
          ? 'bush'
          : r < 0.92
            ? 'flower'
            : 'mushroom';

    foliage.push({
      x,
      z,
      y: gy,
      kind,
      scale: 0.78 + rng() * 0.66,
      rotationY: rng() * Math.PI * 2,
      hueOffset: rng(),
    });
  }

  return {
    trees,
    boulders,
    foliage,
    steppingStones,
    lilyPads,
    colliders,
    boxColliders,
    platforms,
    initialDynamicProps,
    landmarks,
    cableStations: [...CABLE_STATIONS],
    spawn: { x: spawnX, y: spawnY, z: spawnZ, yaw: spawnYaw },
  };
}

export function getNearestLandmark(
  x: number,
  z: number,
  landmarks: readonly LandmarkSpot[],
): LandmarkSpot | null {
  let closest: LandmarkSpot | null = null;
  let bestDist = Infinity;
  for (const lm of landmarks) {
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d <= lm.radius && d < bestDist) {
      bestDist = d;
      closest = lm;
    }
  }
  return closest;
}

export function yawToCardinalVi(yaw: number): string {
  const norm = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  if (norm < 22.5 || norm >= 337.5) return 'Bắc';
  if (norm < 67.5) return 'Đông Bắc';
  if (norm < 112.5) return 'Đông';
  if (norm < 157.5) return 'Đông Nam';
  if (norm < 202.5) return 'Nam';
  if (norm < 247.5) return 'Tây Nam';
  if (norm < 292.5) return 'Tây';
  return 'Tây Bắc';
}

export const HIKING_TRAILER_DURATION_SEC = 26;

export interface HikingTrailerSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  progress01: number;
  altitudeMeters: number;
  stageTitle: string;
  stageSubtitle: string;
  cameraSideRad: number;
  cameraDist: number;
  cameraHeight: number;
}

export function elevationToAltitudeMeters(y: number): number {
  const norm = Math.max(0, Math.min(1, (y - 0.28) / (Y_SUMMIT - 0.28)));
  return Math.round(35 + norm * (986 - 35));
}

const HIKING_TRAILER_WAYPOINTS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: 74 },
  { x: 0, z: 60 },
  { x: 8.6, z: 49 },
  { x: 8.6, z: 39 },
  { x: 6, z: 36 },
  { x: 6, z: 24 },
  { x: 7, z: 14 },
  { x: 13, z: 5 },
  { x: 20, z: -2 },
  { x: 25, z: -6 },
  { x: 24.2, z: -10.5 },
  { x: 22, z: -15 },
  { x: 14, z: -23 },
  { x: 5, z: -31 },
  { x: -3, z: -38 },
  { x: -5, z: -45 },
  { x: -4, z: -55 },
];

export function evaluateHikingTrailer(progress01: number): HikingTrailerSample {
  const p = Math.max(0, Math.min(1, progress01));
  const segCount = HIKING_TRAILER_WAYPOINTS.length - 1;
  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < segCount; i++) {
    const a = HIKING_TRAILER_WAYPOINTS[i];
    const b = HIKING_TRAILER_WAYPOINTS[i + 1];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    segLengths.push(d);
    totalLen += d;
  }

  let targetDist = p * totalLen;
  let segIdx = 0;
  while (segIdx < segCount - 1 && targetDist > segLengths[segIdx]) {
    targetDist -= segLengths[segIdx];
    segIdx++;
  }
  const segLen = Math.max(0.001, segLengths[segIdx]);
  const localT = Math.max(0, Math.min(1, targetDist / segLen));
  const a = HIKING_TRAILER_WAYPOINTS[segIdx];
  const b = HIKING_TRAILER_WAYPOINTS[segIdx + 1];
  const x = a.x + (b.x - a.x) * localT;
  const z = a.z + (b.z - a.z) * localT;
  const y = groundHeightAt(x, z);

  // Smooth look-ahead tangent for natural heading & velocity
  const lookP = Math.min(1, p + 0.02);
  let lookDist = lookP * totalLen;
  let lIdx = 0;
  while (lIdx < segCount - 1 && lookDist > segLengths[lIdx]) {
    lookDist -= segLengths[lIdx];
    lIdx++;
  }
  const la = HIKING_TRAILER_WAYPOINTS[lIdx];
  const lb = HIKING_TRAILER_WAYPOINTS[lIdx + 1];
  const lT = Math.max(0, Math.min(1, lookDist / Math.max(0.001, segLengths[lIdx])));
  const lx = la.x + (lb.x - la.x) * lT;
  const lz = la.z + (lb.z - la.z) * lT;

  const dx = lx - x;
  const dz = lz - z;
  const dMag = Math.hypot(dx, dz);
  // Facing direction along Three.js camera convention: yaw = atan2(-dx, -dz)
  const yaw = dMag > 0.001 ? Math.atan2(-dx, -dz) : 0;
  const speedScale = totalLen / HIKING_TRAILER_DURATION_SEC;
  const vx = dMag > 0.001 ? (dx / dMag) * speedScale : 0;
  const vz = dMag > 0.001 ? (dz / dMag) * speedScale : -speedScale;

  let stageTitle = 'Chặng 1/4 · Khởi hành Chân Núi Bà Đen';
  let stageSubtitle = 'Bước qua Cổng Khu Du Lịch & Quảng Trường Nhà Ga Bà Đen';
  if (p >= 0.72) {
    stageTitle = 'Chặng 4/4 · Chạm Đỉnh 986m Nóc Nhà Nam Bộ';
    stageSubtitle = 'Chiêm bái Tượng Phật Bà Tây Bổ Đà Sơn & Vườn Vô Ngã giữa biển mây';
  } else if (p >= 0.45) {
    stageTitle = 'Chặng 3/4 · Chinh phục Chùa Bà & Đường Mòn Đỉnh Núi';
    stageSubtitle = 'Đi qua Linh Sơn Tiên Thạch Tự, men theo bậc đá lên đỉnh Vân Sơn';
  } else if (p >= 0.2) {
    stageTitle = 'Chặng 2/4 · Bậc Thang Đá Qua Động Kim Quang';
    stageSubtitle = 'Leo dốc rừng thông xanh rì với vệt bụi đá dưới gót chân';
  }

  return {
    x,
    y,
    z,
    yaw,
    vx,
    vz,
    progress01: p,
    altitudeMeters: elevationToAltitudeMeters(y),
    stageTitle,
    stageSubtitle,
    cameraSideRad: 0.34 * Math.sin(p * Math.PI * 3.2),
    cameraDist: p > 0.88 ? 6.2 : 4.35,
    cameraHeight: p > 0.88 ? 2.4 : 1.75,
  };
}

export function getHikingTrailLanternPoints(): ReadonlyArray<{ x: number; y: number; z: number }> {
  const points: Array<{ x: number; y: number; z: number }> = [];
  const trails = [EAST_ASCENT_PATH, PAGODA_SUMMIT_PATH];
  for (const path of trails) {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const len = Math.max(0.01, Math.hypot(vx, vz));
      const nx = -vz / len;
      const nz = vx / len;
      const side = i % 2 === 0 ? 1 : -1;
      const px = (a.x + b.x) * 0.5 + nx * side * 2.15;
      const pz = (a.z + b.z) * 0.5 + nz * side * 2.15;
      points.push({ x: px, y: groundHeightAt(px, pz), z: pz });
    }
  }
  return points;
}

export interface CableRideState {
  active: boolean;
  stationId: CableStationSpot['id'];
  fromStationName: string;
  toStationName: string;
  targetArrival: { x: number; y: number; z: number; yaw: number };
  progress: number;
  elapsed: number;
  duration: number;
  x: number;
  y: number;
  z: number;
  cabinFloorY: number;
  yaw: number;
  pitch: number;
  roll: number;
  altitudeMeters: number;
  speedKmh: number;
}

function evalCableSegment(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  sagY: number,
  t: number,
): { x: number; y: number; z: number; tx: number; ty: number; tz: number } {
  const u = Math.max(0, Math.min(1, t));
  const cx = (ax + bx) * 0.5;
  const cy = (ay + by) * 0.5 - sagY * 2;
  const cz = (az + bz) * 0.5;
  const inv = 1 - u;

  const x = inv * inv * ax + 2 * inv * u * cx + u * u * bx;
  const y = inv * inv * ay + 2 * inv * u * cy + u * u * by;
  const z = inv * inv * az + 2 * inv * u * cz + u * u * bz;

  const tx = 2 * inv * (cx - ax) + 2 * u * (bx - cx);
  const ty = 2 * inv * (cy - ay) + 2 * u * (by - cy);
  const tz = 2 * inv * (cz - az) + 2 * u * (bz - cz);
  return { x, y, z, tx, ty, tz };
}

export function evaluateCableCarRide(
  stationId: CableStationSpot['id'],
  elapsedSec: number,
  durationSec = 14.0,
): CableRideState {
  const st = CABLE_STATIONS.find((s) => s.id === stationId) ?? CABLE_STATIONS[0];
  const dur = Math.max(2, durationSec);
  const rawProgress = Math.max(0, Math.min(1, elapsedSec / dur));
  // Smooth ease-in / cruise / ease-out curve for realistic gondola departure & arrival
  const eased =
    rawProgress < 0.5
      ? 4 * rawProgress * rawProgress * rawProgress
      : 1 - Math.pow(-2 * rawProgress + 2, 3) / 2;

  const baseAnchorY = groundHeightAt(BASE_STATION_X, BASE_STATION_Z) + 5.8;
  const a0 = { x: BASE_STATION_X, y: baseAnchorY, z: BASE_STATION_Z - 2.0 };
  const a1 = { x: 20, y: Y_PAGODA + 5.0, z: -18.5 };
  const a2 = { x: -14, y: Y_SUMMIT + 4.8, z: -39.0 };

  let pt: { x: number; y: number; z: number; tx: number; ty: number; tz: number };
  let segLengthM = 68;

  if (st.id === 'ga-ba-den') {
    const segT = 0.065 + eased * 0.935;
    pt = evalCableSegment(a0.x - 0.85, a0.y, a0.z, a1.x - 0.85, a1.y, a1.z, 1.65, segT);
    segLengthM = Math.hypot(a1.x - a0.x, a1.z - a0.z);
  } else if (st.id === 'ga-chua-hang') {
    pt = evalCableSegment(a1.x - 0.85, a1.y, a1.z, a2.x - 0.85, a2.y, a2.z, 1.65, eased);
    segLengthM = Math.hypot(a2.x - a1.x, a2.z - a1.z);
  } else {
    // Return descent along the right cable (+0.85) from Vân Sơn -> Chùa Hang -> Chân Núi
    segLengthM =
      Math.hypot(a1.x - a2.x, a1.z - a2.z) + Math.hypot(a0.x - a1.x, a0.z - a1.z);
    if (eased < 0.44) {
      pt = evalCableSegment(
        a2.x + 0.85,
        a2.y,
        a2.z,
        a1.x + 0.85,
        a1.y,
        a1.z,
        1.65,
        eased / 0.44,
      );
    } else {
      pt = evalCableSegment(
        a1.x + 0.85,
        a1.y,
        a1.z,
        a0.x + 0.85,
        a0.y,
        a0.z,
        1.65,
        (eased - 0.44) / 0.56,
      );
    }
  }

  const horizSpeedNorm = Math.max(0.001, Math.hypot(pt.tx, pt.tz));
  const yaw = Math.atan2(pt.tx, pt.tz);
  const pitch = Math.atan2(pt.ty, horizSpeedNorm);
  const roll = Math.sin(elapsedSec * 1.55) * 0.028 * (1 - Math.abs(rawProgress * 2 - 1) * 0.45);
  const easeDeriv =
    rawProgress < 0.5
      ? 12 * rawProgress * rawProgress
      : 12 * (1 - rawProgress) * (1 - rawProgress);
  const speedKmh = Math.round(((segLengthM / dur) * easeDeriv * 3.6) * 1.35);

  const cabinFloorY = pt.y - 2.66;
  const arrivalY = groundHeightAt(st.arrivalX, st.arrivalZ);

  return {
    active: rawProgress < 1,
    stationId: st.id,
    fromStationName: st.name,
    toStationName: st.nextLabel,
    targetArrival: {
      x: st.arrivalX,
      y: arrivalY,
      z: st.arrivalZ,
      yaw: st.arrivalYaw,
    },
    progress: rawProgress,
    elapsed: elapsedSec,
    duration: dur,
    x: pt.x,
    y: pt.y,
    z: pt.z,
    cabinFloorY,
    yaw,
    pitch,
    roll,
    altitudeMeters: elevationToAltitudeMeters(Math.max(0.28, cabinFloorY)),
    speedKmh: Math.max(0, speedKmh),
  };
}


