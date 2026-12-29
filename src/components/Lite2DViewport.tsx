import { useEffect, useRef, type MutableRefObject } from 'react';
import {
  BUDDHA_X,
  BUDDHA_Z,
  CABLE_STATIONS,
  CHOP_986_X,
  CHOP_986_Z,
  CHUA_BA_X,
  CHUA_BA_Z,
  FOREST_WORLD_RADIUS,
  GATE_X,
  GATE_Z,
  HERITAGE_GATE_X,
  HERITAGE_GATE_Z,
  HIKING_TRAILER_DURATION_SEC,
  KHUE_VAN_CAC_X,
  KHUE_VAN_CAC_Z,
  MAITREYA_X,
  MAITREYA_Z,
  ONE_PILLAR_X,
  ONE_PILLAR_Z,
  TRONG_DONG_X,
  TRONG_DONG_Z,
  WATER_SURFACE_Y,
  computeSafeVehicleExit,
  createInitialPlayerState,
  createInitialTourVehicle,
  elevationToAltitudeMeters,
  evaluateCableCarRide,
  evaluateHikingTrailer,
  findNearestCableStation,
  generateForestLayout,
  getNearestLandmark,
  getVehicleObbCollider,
  groundHeightAt,
  isInHeritagePond,
  isInWaterArea,
  isOnMountainTrail,
  resolvePlayerCollision,
  stepDynamicProps,
  stepPlayerPhysics,
  stepThrowables,
  stepTourVehicle,
  surfaceHeightAt,
  trailBlend,
  yawToCardinalVi,
  type CableRideState,
  type DynamicPropState,
  type ForestLayout,
  type PlayerHitTarget,
  type PlayerInput,
  type PlayerState,
  type ThrowableState,
  type TourVehicleState,
} from '../world/forestMath';
import {
  createInitialWildlife,
  feedAnimal,
  findNearestInteractableAnimal,
  petAnimal,
  stepWildlife,
  type AnimalState,
} from '../world/forestWildlife';
import {
  ADMIN_MASTER_DESK_POS,
  ADMIN_PORTAL_POS,
  ADMIN_ROOM_HALF_D,
  ADMIN_ROOM_HALF_W,
  ADMIN_SERVER_RACK_POSITIONS,
  ADMIN_WORKSTATIONS,
  adminFloorHeightAt,
  createInitialAdminPlayerState,
  findNearestAdminStation,
  stepAdminPlayerPhysics,
} from '../world/adminRoomMath';
import { ForestAudioEngine } from '../world/forestAudio';
import {
  SERVICE_STATIONS,
  SERVICE_STATION_BADGE_LABEL,
  SERVICE_STATION_COLORS,
  findNearestServiceStation,
  type ServiceStationDef,
} from '../world/serviceStations';
import { sampleDayNightLighting } from '../world/survivalAndEconomy';
import type {
  ActiveKeysSnapshot,
  CableRideHud,
  GamePhase,
  HikingTrailerHud,
  HudTelemetry,
  ViewportControlHandle,
} from './ForestViewport';
import type {
  AdminRoomControlHandle,
  AdminRoomHudTelemetry,
} from './AdminRoomViewport';
import type { GraphicsSettings, PerformanceTelemetry } from './GraphicsSettingsModal';
import type { VirtualTouchInput } from './MobileTouchControls';
import type {
  AdminComputerInfo,
  AdminSnapshotPayload,
  PlayerPoseSnapshot,
  RockHitPayload,
  ThrowEventPayload,
} from '../multiplayer/protocol';
import type { RemoteTargetEntry } from '../multiplayer/useMultiplayerClient';

interface Lite2DViewportProps {
  mode: 'mountain' | 'admin-room';
  phase: GamePhase;
  muted: boolean;
  resetSignal: number;
  trailerActive?: boolean;
  graphicsSettings: GraphicsSettings;
  playerColor: string;
  playerName?: string;
  selfId?: string | null;
  spectatingTargetId?: string | null;
  adminSnapshot?: AdminSnapshotPayload | null;
  virtualTouchRef: MutableRefObject<VirtualTouchInput>;
  remoteTargetsRef: MutableRefObject<Map<string, RemoteTargetEntry>>;
  inputBlockedRef: MutableRefObject<boolean>;
  onLocalPose?: (pose: PlayerPoseSnapshot) => void;
  onThrowRock?: (input: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
  }) => void;
  onRockHit?: (input: {
    targetId: string;
    targetName: string;
    x: number;
    y: number;
    z: number;
  }) => void;
  setRockCallbacks?: (callbacks: {
    onRemoteThrow?: (ev: ThrowEventPayload) => void;
    onRemoteRockHit?: (ev: RockHitPayload) => void;
  }) => void;
  onCanvasInteract?: () => void;
  onActiveKeysChange: (keys: ActiveKeysSnapshot) => void;
  onHudUpdate: (hud: HudTelemetry) => void;
  onAdminHudUpdate?: (hud: AdminRoomHudTelemetry) => void;
  onTrailerUpdate?: (info: HikingTrailerHud | null) => void;
  onTrailerEnd?: () => void;
  onCableRideUpdate?: (info: CableRideHud | null) => void;
  onPerfUpdate: (perf: PerformanceTelemetry) => void;
  onControlsReady?: (controls: ViewportControlHandle) => void;
  onOpenServiceStation?: (station: ServiceStationDef) => void;
  onAdminControlsReady?: (controls: AdminRoomControlHandle) => void;
  onSpectateComputer?: (computer: AdminComputerInfo) => void;
  onOpenControlDashboard?: () => void;
  onSwitchToMountain?: () => void;
}

interface FxBurst {
  x: number;
  z: number;
  age: number;
  maxAge: number;
  color: string;
  maxRadius: number;
}

function isTextInputTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

const TERRAIN_BAKE_SIZE = 512;
const WORLD_SPAN = FOREST_WORLD_RADIUS * 1.9;

function bakeMountainTerrainCanvas(layout: ForestLayout): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = TERRAIN_BAKE_SIZE;
  c.height = TERRAIN_BAKE_SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const img = ctx.createImageData(TERRAIN_BAKE_SIZE, TERRAIN_BAKE_SIZE);
  const data = img.data;
  const half = WORLD_SPAN * 0.5;

  for (let py = 0; py < TERRAIN_BAKE_SIZE; py++) {
    const wz = (py / TERRAIN_BAKE_SIZE) * WORLD_SPAN - half;
    for (let px = 0; px < TERRAIN_BAKE_SIZE; px++) {
      const wx = (px / TERRAIN_BAKE_SIZE) * WORLD_SPAN - half;
      const y = groundHeightAt(wx, wz);
      const inWater = isInWaterArea(wx, wz) || isInHeritagePond(wx, wz);
      const path = trailBlend(wx, wz);

      let r = 92;
      let g = 132;
      let b = 74;

      if (inWater) {
        r = 76;
        g = 152;
        b = 178;
      } else {
        // Elevation gradient from valley grass -> highland forest -> rocky summit
        if (y > 1.5) {
          const t = Math.min(1, (y - 1.5) / 6.0);
          r = r * (1 - t) + 64 * t;
          g = g * (1 - t) + 106 * t;
          b = b * (1 - t) + 62 * t;
        }
        if (y > 5.0) {
          const t = Math.min(1, (y - 5.0) / 9.0);
          r = r * (1 - t) + 132 * t;
          g = g * (1 - t) + 134 * t;
          b = b * (1 - t) + 124 * t;
        }
        // Subtle contour bands every ~2.2 units for clear elevation readability
        const contour = Math.abs(((y * 0.5) % 1) - 0.5);
        if (contour < 0.045 && y > 1.0) {
          r -= 14;
          g -= 14;
          b -= 12;
        }
        // Trails & stone courtyard
        if (path > 0.05) {
          const isStone = isOnMountainTrail(wx, wz) || (wx >= -62 && wx <= 14 && wz >= 14 && wz <= 78);
          const tr = isStone ? 202 : 188;
          const tg = isStone ? 190 : 158;
          const tb = isStone ? 162 : 112;
          const k = Math.min(0.9, path);
          r = r * (1 - k) + tr * k;
          g = g * (1 - k) + tg * k;
          b = b * (1 - k) + tb * k;
        }
      }

      const idx = (py * TERRAIN_BAKE_SIZE + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Bake static boulders & trees directly onto terrain layer for ultra-fast drawing
  const toPx = (wx: number) => ((wx + half) / WORLD_SPAN) * TERRAIN_BAKE_SIZE;
  const toPy = (wz: number) => ((wz + half) / WORLD_SPAN) * TERRAIN_BAKE_SIZE;
  const scalePx = TERRAIN_BAKE_SIZE / WORLD_SPAN;

  ctx.fillStyle = 'rgba(116, 120, 114, 0.85)';
  for (let i = 0; i < layout.boulders.length; i++) {
    const b = layout.boulders[i];
    const br = Math.max(1.2, b.radius * scalePx);
    ctx.beginPath();
    ctx.arc(toPx(b.x), toPy(b.z), br, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < layout.trees.length; i++) {
    const t = layout.trees[i];
    const tx = toPx(t.x);
    const ty = toPy(t.z);
    const tr = Math.max(1.6, t.scale * 1.45 * scalePx);
    ctx.fillStyle = 'rgba(20, 40, 22, 0.25)';
    ctx.beginPath();
    ctx.arc(tx + 0.8, ty + 0.8, tr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle =
      t.species === 'maple'
        ? '#b86842'
        : t.species === 'birch'
          ? '#6f9650'
          : t.species === 'pine'
            ? '#2f5d38'
            : '#46743d';
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

const MOUNTAIN_LANDMARK_PINS: ReadonlyArray<{
  x: number;
  z: number;
  label: string;
  color: string;
  r: number;
}> = [
  { x: GATE_X, z: GATE_Z, label: 'Cổng Núi Bà Đen', color: '#eed796', r: 10 },
  { x: HERITAGE_GATE_X, z: HERITAGE_GATE_Z, label: 'Cổng Di Tích', color: '#e5a264', r: 8 },
  { x: TRONG_DONG_X, z: TRONG_DONG_Z, label: 'Trống Đồng', color: '#f0b84e', r: 7 },
  { x: KHUE_VAN_CAC_X, z: KHUE_VAN_CAC_Z, label: 'Khuê Văn Các', color: '#dc6b4d', r: 7 },
  { x: ONE_PILLAR_X, z: ONE_PILLAR_Z, label: 'Chùa Một Cột', color: '#f0d98c', r: 7 },
  { x: CHUA_BA_X, z: CHUA_BA_Z, label: 'Chùa Bà', color: '#f2c15d', r: 10 },
  { x: BUDDHA_X, z: BUDDHA_Z, label: 'Tượng Phật Bà 986m', color: '#ffe59c', r: 13 },
  { x: MAITREYA_X, z: MAITREYA_Z, label: 'Tượng Di Lặc', color: '#e8d094', r: 9 },
  { x: CHOP_986_X, z: CHOP_986_Z, label: 'Chóp 986m', color: '#a8cf8c', r: 7 },
];

export function Lite2DViewport({
  mode,
  phase,
  muted,
  resetSignal,
  trailerActive = false,
  graphicsSettings,
  playerColor,
  playerName = 'Explorer',
  selfId = null,
  spectatingTargetId = null,
  adminSnapshot = null,
  virtualTouchRef,
  remoteTargetsRef,
  inputBlockedRef,
  onLocalPose,
  onThrowRock,
  onRockHit,
  setRockCallbacks,
  onCanvasInteract,
  onActiveKeysChange,
  onHudUpdate,
  onAdminHudUpdate,
  onTrailerUpdate,
  onTrailerEnd,
  onCableRideUpdate,
  onPerfUpdate,
  onControlsReady,
  onOpenServiceStation,
  onAdminControlsReady,
  onSpectateComputer,
  onOpenControlDashboard,
  onSwitchToMountain,
}: Lite2DViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  const trailerActiveRef = useRef(trailerActive);
  const settingsRef = useRef(graphicsSettings);
  const playerColorRef = useRef(playerColor);
  const playerNameRef = useRef(playerName);
  const selfIdRef = useRef(selfId);
  const spectatingRef = useRef(spectatingTargetId);
  const snapshotRef = useRef(adminSnapshot);
  const audioRef = useRef<ForestAudioEngine | null>(null);
  const resetFnRef = useRef<(() => void) | null>(null);

  const cbRef = useRef({
    onLocalPose,
    onThrowRock,
    onRockHit,
    setRockCallbacks,
    onCanvasInteract,
    onActiveKeysChange,
    onHudUpdate,
    onAdminHudUpdate,
    onTrailerUpdate,
    onTrailerEnd,
    onCableRideUpdate,
    onPerfUpdate,
    onControlsReady,
    onOpenServiceStation,
    onAdminControlsReady,
    onSpectateComputer,
    onOpenControlDashboard,
    onSwitchToMountain,
  });

  phaseRef.current = phase;
  trailerActiveRef.current = trailerActive;
  settingsRef.current = graphicsSettings;
  playerColorRef.current = playerColor;
  playerNameRef.current = playerName;
  selfIdRef.current = selfId;
  spectatingRef.current = spectatingTargetId;
  snapshotRef.current = adminSnapshot;
  cbRef.current = {
    onLocalPose,
    onThrowRock,
    onRockHit,
    setRockCallbacks,
    onCanvasInteract,
    onActiveKeysChange,
    onHudUpdate,
    onAdminHudUpdate,
    onTrailerUpdate,
    onTrailerEnd,
    onCableRideUpdate,
    onPerfUpdate,
    onControlsReady,
    onOpenServiceStation,
    onAdminControlsReady,
    onSpectateComputer,
    onOpenControlDashboard,
    onSwitchToMountain,
  };

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.setMuted(muted);
      audioRef.current.setPaused(phase === 'paused');
      if (phase === 'playing') audioRef.current.unlock();
    }
  }, [muted, phase]);

  useEffect(() => {
    audioRef.current?.setSoundPreferences({
      windEnabled: graphicsSettings.windEnabled,
      windVolume: graphicsSettings.windVolume,
      windGustsEnabled: graphicsSettings.windGustsEnabled,
      windProfile: graphicsSettings.windProfile,
      sfxEnabled: graphicsSettings.sfxEnabled,
    });
  }, [
    graphicsSettings.sfxEnabled,
    graphicsSettings.windEnabled,
    graphicsSettings.windGustsEnabled,
    graphicsSettings.windProfile,
    graphicsSettings.windVolume,
  ]);

  useEffect(() => {
    if (resetSignal > 0) {
      resetFnRef.current?.();
    }
  }, [resetSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const audio = new ForestAudioEngine();
    audio.setMuted(muted);
    audio.setPaused(phaseRef.current === 'paused');
    audio.setSoundPreferences({
      windEnabled: settingsRef.current.windEnabled,
      windVolume: settingsRef.current.windVolume,
      windGustsEnabled: settingsRef.current.windGustsEnabled,
      windProfile: settingsRef.current.windProfile,
      sfxEnabled: settingsRef.current.sfxEnabled,
    });
    audioRef.current = audio;

    // Shared mountain world state
    const layout = mode === 'mountain' ? generateForestLayout(20260419) : null;
    const terrainBake = layout ? bakeMountainTerrainCanvas(layout) : null;
    let player: PlayerState | null = layout ? createInitialPlayerState(layout) : null;
    let animals: AnimalState[] = layout ? createInitialWildlife() : [];
    let dynamicProps: DynamicPropState[] = layout
      ? layout.initialDynamicProps.map((p) => ({ ...p }))
      : [];
    let tourVehicle: TourVehicleState = createInitialTourVehicle();
    let adminPlayer = createInitialAdminPlayerState();

    const throwables: ThrowableState[] = Array.from({ length: 12 }, (_, i) => ({
      id: i,
      active: false,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      splashed: false,
    }));
    const remoteThrowables: ThrowableState[] = Array.from({ length: 16 }, (_, i) => ({
      id: i,
      active: false,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      splashed: false,
    }));
    let throwHead = 0;
    let remoteThrowHead = 0;
    const hitTargetsScratch: PlayerHitTarget[] = [];
    const localHitTargetArr: PlayerHitTarget[] = [
      { id: 'local', name: 'Explorer', x: 0, y: 0, z: 0, crouching: false },
    ];
    const bursts: FxBurst[] = [];

    let cableRideState: CableRideState = {
      active: false,
      stationId: 'ga-ba-den',
      fromStationName: '',
      toStationName: '',
      targetArrival: { x: 0, y: 0, z: 0, yaw: 0 },
      progress: 0,
      elapsed: 0,
      duration: 14.0,
      x: 0,
      y: 0,
      z: 0,
      cabinFloorY: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      altitudeMeters: 35,
      speedKmh: 0,
    };

    let interactionFeedback: string | null = null;
    let interactionTimer = 0;
    let throwCooldown = 0;
    let rockHitsLanded = 0;
    let rockHitsTaken = 0;
    let crouchToggle = false;
    let jumpJustPressed = false;
    let trailerElapsed = 0;
    let trailerEndedNotified = false;
    let wasTrailerActive = trailerActiveRef.current;

    const heldCodes = new Set<string>();
    const emitKeys = () => {
      cbRef.current.onActiveKeysChange({
        w: heldCodes.has('KeyW') || heldCodes.has('ArrowUp'),
        a: heldCodes.has('KeyA') || heldCodes.has('ArrowLeft'),
        s: heldCodes.has('KeyS') || heldCodes.has('ArrowDown'),
        d: heldCodes.has('KeyD') || heldCodes.has('ArrowRight'),
        space: heldCodes.has('Space'),
        shift: heldCodes.has('ShiftLeft') || heldCodes.has('ShiftRight'),
        crouch: crouchToggle || heldCodes.has('ControlLeft'),
        dragging: false,
      });
    };

    const spawnBurst = (x: number, z: number, color: string, maxRadius = 2.6) => {
      if (bursts.length > 24) bursts.shift();
      bursts.push({ x, z, age: 0, maxAge: 0.45, color, maxRadius });
    };

    const emitMountainHud = () => {
      if (!player || !layout) return;
      const landmark = getNearestLandmark(player.x, player.z, layout.landmarks);
      const nearestAnimal = findNearestInteractableAnimal(animals, player.x, player.z, 5.2);
      const nearStation = findNearestCableStation(player.x, player.z, 6.2);
      const nearServiceStation = !tourVehicle.riderInside && !cableRideState.active
        ? findNearestServiceStation(player.x, player.z)
        : null;
      const nearVehicle =
        !tourVehicle.riderInside &&
        Math.hypot(player.x - tourVehicle.x, player.z - tourVehicle.z) < 4.4;
      cbRef.current.onHudUpdate({
        zoneName: cableRideState.active
          ? `Đang đi Cáp Treo: ${cableRideState.toStationName}`
          : (landmark?.name ?? 'Khu Du Lịch Núi Bà Đen'),
        cardinal: yawToCardinalVi(player.yaw),
        altitudeMeters: cableRideState.active
          ? cableRideState.altitudeMeters
          : elevationToAltitudeMeters(player.y),
        x: player.x,
        z: player.z,
        yaw: player.yaw,
        grounded: player.grounded,
        inWater: player.inWater,
        swimming: player.inWater && player.waterDepth > 0.65,
        sprinting: player.sprinting,
        crouching: player.crouching,
        zooming: false,
        stamina: Math.round(player.stamina),
        crosshairSpread: 0.25,
        pointerLocked: false,
        nearestAnimal,
        nearStation: cableRideState.active ? null : nearStation,
        nearServiceStation,
        nearVehicle,
        ridingVehicle: tourVehicle.riderInside,
        vehicleSpeedKmh: Math.round(Math.abs(tourVehicle.speed) * 3.6),
        interactionFeedback,
        rockHitsLanded,
        rockHitsTaken,
        cableRide: cableRideState.active
          ? {
              active: true,
              stationId: cableRideState.stationId,
              fromStationName: cableRideState.fromStationName,
              toStationName: cableRideState.toStationName,
              progress01: cableRideState.progress,
              altitudeMeters: cableRideState.altitudeMeters,
              speedKmh: cableRideState.speedKmh,
              elapsedSec: cableRideState.elapsed,
              durationSec: cableRideState.duration,
            }
          : null,
      });
    };

    const throwRockFromPlayer = () => {
      if (!player || phaseRef.current !== 'playing' || cableRideState.active || throwCooldown > 0) {
        return;
      }
      throwCooldown = 0.28;
      const orb = throwables[throwHead];
      throwHead = (throwHead + 1) % throwables.length;
      const fx = -Math.sin(player.yaw);
      const fz = -Math.cos(player.yaw);
      orb.active = true;
      orb.x = player.x + fx * 0.7;
      orb.y = player.y + 1.35;
      orb.z = player.z + fz * 0.7;
      orb.vx = fx * 17.5 + player.vx * 0.35;
      orb.vy = 3.2;
      orb.vz = fz * 17.5 + player.vz * 0.35;
      orb.life = 0;
      orb.splashed = false;
      audio.unlock();
      audio.playThrow();
      cbRef.current.onThrowRock?.({
        x: orb.x,
        y: orb.y,
        z: orb.z,
        vx: orb.vx,
        vy: orb.vy,
        vz: orb.vz,
        yaw: player.yaw,
      });
    };

    const interactNearestAnimal = (action: 'pet' | 'feed') => {
      if (!player || cableRideState.active) return;
      const nearest = findNearestInteractableAnimal(animals, player.x, player.z, 5.2);
      if (!nearest) return;
      const animal = animals.find((a) => a.id === nearest.id);
      if (!animal) return;
      if (action === 'pet') {
        petAnimal(animals, animal.id, player.x, player.z);
        interactionFeedback = `Đã xoa đầu ${nearest.name} (+Thân thiện)`;
      } else {
        feedAnimal(animals, animal.id, player.x, player.z, player.yaw);
        interactionFeedback = `Đã cho ${nearest.name} ăn (+Vui vẻ)`;
      }
      interactionTimer = 2.6;
      audio.unlock();
      audio.playAnimalSound(animal.species, action);
      spawnBurst(animal.x, animal.z, '#ff85a2', 2.0);
      emitMountainHud();
    };

    const boardCableCar = () => {
      if (!player || cableRideState.active || tourVehicle.riderInside) return;
      const station = findNearestCableStation(player.x, player.z, 6.2);
      if (!station) return;
      const nextStation = CABLE_STATIONS.find((s) => s.id === station.nextStationId) ?? CABLE_STATIONS[0];
      const arrivalY = groundHeightAt(station.arrivalX, station.arrivalZ);
      cableRideState = {
        active: true,
        stationId: station.id,
        fromStationName: station.name,
        toStationName: nextStation.name,
        targetArrival: {
          x: station.arrivalX,
          y: arrivalY,
          z: station.arrivalZ,
          yaw: station.arrivalYaw,
        },
        progress: 0,
        elapsed: 0,
        duration: 12.0,
        x: station.x,
        y: groundHeightAt(station.x, station.z) + 4,
        z: station.z,
        cabinFloorY: groundHeightAt(station.x, station.z) + 3,
        yaw: station.arrivalYaw,
        pitch: 0,
        roll: 0,
        altitudeMeters: elevationToAltitudeMeters(groundHeightAt(station.x, station.z)),
        speedKmh: 28,
      };
      emitMountainHud();
    };

    const skipCableCarRide = () => {
      if (!player || !cableRideState.active) return;
      player = {
        ...player,
        x: cableRideState.targetArrival.x,
        y: cableRideState.targetArrival.y,
        z: cableRideState.targetArrival.z,
        yaw: cableRideState.targetArrival.yaw,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
      };
      cableRideState = { ...cableRideState, active: false, progress: 0 };
      cbRef.current.onCableRideUpdate?.(null);
      interactionFeedback = `Đã xuống tại ${cableRideState.toStationName}`;
      interactionTimer = 2.4;
      emitMountainHud();
    };

    const toggleRideVehicle = () => {
      if (!player || !layout || cableRideState.active) return;
      if (tourVehicle.riderInside) {
        tourVehicle.riderInside = false;
        const exit = computeSafeVehicleExit(
          tourVehicle,
          layout.colliders,
          layout.boxColliders,
          layout.platforms,
          dynamicProps,
        );
        player = { ...player, x: exit.x, y: exit.y, z: exit.z, vx: 0, vy: 0, vz: 0, grounded: true };
        interactionFeedback = 'Đã xuống xe tham quan';
        interactionTimer = 2.0;
      } else if (Math.hypot(player.x - tourVehicle.x, player.z - tourVehicle.z) < 4.8) {
        tourVehicle.riderInside = true;
        interactionFeedback = 'Đang ngồi xe tham quan · [X] xuống xe';
        interactionTimer = 2.5;
      }
      emitMountainHud();
    };

    const teleportToSpot = (x: number, z: number, yaw: number, label: string) => {
      if (!player || !layout) return;
      const safe = resolvePlayerCollision(
        x,
        groundHeightAt(x, z),
        z,
        0.48,
        layout.colliders,
        layout.boxColliders,
      );
      const surf = surfaceHeightAt(safe.x, safe.z, 30, layout.platforms, dynamicProps);
      player = {
        ...player,
        x: safe.x,
        y: surf.y,
        z: safe.z,
        yaw,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
      };
      cableRideState = { ...cableRideState, active: false };
      cbRef.current.onCableRideUpdate?.(null);
      tourVehicle.riderInside = false;
      interactionFeedback = `Đã tới ${label}`;
      interactionTimer = 2.2;
      emitMountainHud();
    };

    let currentTimeOfDayMinutes: number | null = null;
    const teleportToExactPose = (x: number, y: number, z: number, yaw: number) => {
      if (!player || !layout) return;
      const surf = surfaceHeightAt(x, z, 30, layout.platforms, dynamicProps);
      player = {
        ...player,
        x,
        y: Number.isFinite(y) && y > surf.y - 0.5 ? y : surf.y,
        z,
        yaw,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
      };
      cableRideState = { ...cableRideState, active: false };
      cbRef.current.onCableRideUpdate?.(null);
      tourVehicle.riderInside = false;
      emitMountainHud();
    };
    const setTimeOfDay = (minutes: number) => {
      currentTimeOfDayMinutes = minutes;
    };

    resetFnRef.current = () => {
      if (mode === 'admin-room') {
        adminPlayer = createInitialAdminPlayerState();
      } else if (layout) {
        player = createInitialPlayerState(layout);
        animals = createInitialWildlife();
        dynamicProps = layout.initialDynamicProps.map((p) => ({ ...p }));
        tourVehicle = createInitialTourVehicle();
        cableRideState = { ...cableRideState, active: false, progress: 0 };
        cbRef.current.onCableRideUpdate?.(null);
        for (const o of throwables) o.active = false;
        for (const o of remoteThrowables) o.active = false;
        interactionFeedback = null;
        interactionTimer = 0;
        emitMountainHud();
      }
    };

    const handleAdminInteract = () => {
      const target = findNearestAdminStation(
        adminPlayer.x,
        adminPlayer.z,
        snapshotRef.current?.computers ?? [],
      );
      if (!target) return;
      if (target.kind === 'portal-mountain') {
        cbRef.current.onSwitchToMountain?.();
      } else if (target.kind === 'master-desk') {
        cbRef.current.onOpenControlDashboard?.();
      } else if (target.kind === 'pc') {
        if (target.computer) cbRef.current.onSpectateComputer?.(target.computer);
        else cbRef.current.onOpenControlDashboard?.();
      }
    };

    if (mode === 'mountain') {
      cbRef.current.onControlsReady?.({
        togglePointerLock: () => {
          // 2D mode doesn't need pointer lock
        },
        interactNearestAnimal,
        boardCableCar,
        skipCableCarRide,
        teleportToSpot,
        teleportToExactPose,
        setTimeOfDay,
        toggleRideVehicle,
        throwOrb: throwRockFromPlayer,
        triggerJump: () => {
          jumpJustPressed = true;
        },
        applyMultiplayerSpawnOffset: (peerCount: number) => {
          if (!player || peerCount <= 1) return;
          const idx = Math.max(0, peerCount - 1);
          const angle = idx * 1.1;
          player = {
            ...player,
            x: player.x + Math.cos(angle) * 2.4,
            z: player.z + Math.sin(angle) * 2.4,
          };
        },
        focusCanvas: () => canvas.focus(),
      });
      cbRef.current.setRockCallbacks?.({
        onRemoteThrow: (ev) => {
          const orb = remoteThrowables[remoteThrowHead];
          remoteThrowHead = (remoteThrowHead + 1) % remoteThrowables.length;
          orb.active = true;
          orb.x = ev.x;
          orb.y = ev.y;
          orb.z = ev.z;
          orb.vx = ev.vx;
          orb.vy = ev.vy;
          orb.vz = ev.vz;
          orb.life = 0;
          orb.splashed = false;
          orb.ownerName = ev.name;
          spawnBurst(ev.x, ev.z, '#eed796', 1.2);
        },
        onRemoteRockHit: (ev) => {
          if (selfIdRef.current && ev.targetId === selfIdRef.current) {
            rockHitsTaken += 1;
            interactionFeedback = `Bạn bị ${ev.attackerName} ném đá trúng!`;
            interactionTimer = 2.4;
            audio.playRockBonk();
            spawnBurst(ev.x, ev.z, '#ff9f66', 2.4);
            emitMountainHud();
          }
        },
      });
    } else {
      cbRef.current.onAdminControlsReady?.({
        togglePointerLock: () => {
          // 2D mode
        },
        triggerJump: () => {
          jumpJustPressed = true;
        },
        interactNearest: handleAdminInteract,
        focusCanvas: () => canvas.focus(),
      });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target) || inputBlockedRef.current || phaseRef.current !== 'playing') {
        return;
      }
      heldCodes.add(e.code);
      if (e.code === 'Space') jumpJustPressed = true;
      if (e.code === 'KeyC' && !e.repeat) crouchToggle = !crouchToggle;
      if (mode === 'mountain') {
        if (e.code === 'KeyQ' && !e.repeat) throwRockFromPlayer();
        if (e.code === 'KeyX' && !e.repeat) {
          if (cableRideState.active) skipCableCarRide();
          else toggleRideVehicle();
        }
        if (e.code === 'KeyE' && !e.repeat) {
          const nearSvc = player ? findNearestServiceStation(player.x, player.z) : null;
          if (player && findNearestCableStation(player.x, player.z, 6.2)) boardCableCar();
          else if (nearSvc && cbRef.current.onOpenServiceStation) cbRef.current.onOpenServiceStation(nearSvc);
          else interactNearestAnimal('pet');
        }
        if (e.code === 'KeyF' && !e.repeat) interactNearestAnimal('feed');
      } else if (e.code === 'KeyE' && !e.repeat) {
        handleAdminInteract();
      }
      emitKeys();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldCodes.delete(e.code);
      emitKeys();
    };

    const clearInputs = () => {
      heldCodes.clear();
      jumpJustPressed = false;
      emitKeys();
    };

    // Click / tap on canvas aims facing direction & throws rock (or selects PC in Admin Room)
    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing' || inputBlockedRef.current) return;
      cbRef.current.onCanvasInteract?.();
      canvas.focus();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (mode === 'mountain' && player) {
        const dx = sx - rect.width * 0.5;
        const dy = sy - rect.height * 0.5;
        if (Math.hypot(dx, dy) > 10) {
          // Top-down: +X right, -Z up -> yaw 0 faces -Z
          player = { ...player, yaw: Math.atan2(-dx, -dy) };
        }
        if (e.button === 0 && !cableRideState.active && !trailerActiveRef.current) {
          throwRockFromPlayer();
        }
      } else if (mode === 'admin-room') {
        const ppm = Math.min(rect.width / (ADMIN_ROOM_HALF_W * 2.2), rect.height / (ADMIN_ROOM_HALF_D * 2.3));
        const wx = (sx - rect.width * 0.5) / ppm;
        const wz = (sy - rect.height * 0.5) / ppm;
        const computers = snapshotRef.current?.computers ?? [];
        for (let i = 0; i < ADMIN_WORKSTATIONS.length; i++) {
          const slot = ADMIN_WORKSTATIONS[i];
          if (Math.abs(wx - slot.x) <= 1.35 && Math.abs(wz - slot.z) <= 1.25) {
            const pc = computers[i];
            if (pc) cbRef.current.onSpectateComputer?.(pc);
            else cbRef.current.onOpenControlDashboard?.();
            return;
          }
        }
        if (Math.hypot(wx - ADMIN_PORTAL_POS.x, wz - ADMIN_PORTAL_POS.z) < 2.2) {
          cbRef.current.onSwitchToMountain?.();
        } else if (Math.hypot(wx - ADMIN_MASTER_DESK_POS.x, wz - ADMIN_MASTER_DESK_POS.z) < 2.5) {
          cbRef.current.onOpenControlDashboard?.();
        }
      }
    };

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect?.width || window.innerWidth));
      const h = Math.max(1, Math.round(rect?.height || window.innerHeight));
      // Keep DPR at 1 on 2D Lite for maximum FPS on old phones
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();

    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    canvas.addEventListener('pointerdown', onPointerDown);

    let rafId = 0;
    let disposed = false;
    let lastMs = performance.now();
    let elapsedSec = 0;
    let perfFrames = 0;
    let perfAccMs = 0;
    let hudAcc = 0;
    let poseAcc = 0;
    let lastTrailerEmit = 0;
    let lastCableEmit = 0;

    const drawMountain = (w: number, h: number, camX: number, camZ: number, ppm: number) => {
      const half = WORLD_SPAN * 0.5;
      const isNight = settingsRef.current.atmosphere === 'night';
      const isSunset = settingsRef.current.atmosphere === 'sunset';

      ctx.fillStyle = isNight ? '#111d2b' : isSunset ? '#5e4b45' : '#4a6b48';
      ctx.fillRect(0, 0, w, h);

      // Blit pre-baked terrain + trails + trees + boulders in a single drawImage call
      if (terrainBake) {
        const sx = ((camX - w * 0.5 / ppm + half) / WORLD_SPAN) * TERRAIN_BAKE_SIZE;
        const sy = ((camZ - h * 0.5 / ppm + half) / WORLD_SPAN) * TERRAIN_BAKE_SIZE;
        const sw = (w / ppm / WORLD_SPAN) * TERRAIN_BAKE_SIZE;
        const sh = (h / ppm / WORLD_SPAN) * TERRAIN_BAKE_SIZE;
        ctx.drawImage(terrainBake, sx, sy, sw, sh, 0, 0, w, h);
      }

      const toX = (wx: number) => (wx - camX) * ppm + w * 0.5;
      const toY = (wz: number) => (wz - camZ) * ppm + h * 0.5;

      // Cable Car lines & moving gondolas
      ctx.strokeStyle = 'rgba(255, 244, 210, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      for (let i = 0; i < CABLE_STATIONS.length; i++) {
        const st = CABLE_STATIONS[i];
        if (i === 0) ctx.moveTo(toX(st.x), toY(st.z));
        else ctx.lineTo(toX(st.x), toY(st.z));
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Animated ambient cabins along line
      for (let i = 0; i < 2; i++) {
        const a = CABLE_STATIONS[i];
        const b = CABLE_STATIONS[i + 1];
        const t = ((elapsedSec * 0.1 + i * 0.4) % 1);
        const cx = a.x + (b.x - a.x) * t;
        const cz = a.z + (b.z - a.z) * t;
        ctx.fillStyle = '#e3b84c';
        ctx.strokeStyle = '#8f221d';
        ctx.lineWidth = 1.5;
        ctx.fillRect(toX(cx) - 5, toY(cz) - 5, 10, 10);
        ctx.strokeRect(toX(cx) - 5, toY(cz) - 5, 10, 10);
      }

      // Cable stations
      for (const st of CABLE_STATIONS) {
        const sx = toX(st.x);
        const sy = toY(st.z);
        ctx.fillStyle = '#8f221d';
        ctx.strokeStyle = '#eed796';
        ctx.lineWidth = 2;
        ctx.fillRect(sx - 9, sy - 9, 18, 18);
        ctx.strokeRect(sx - 9, sy - 9, 18, 18);
        ctx.fillStyle = '#fff6dc';
        ctx.font = '600 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(st.name, sx, sy - 13);
      }

      // Landmarks (Chùa Bà, Tượng Phật Bà, Khu Di Tích...)
      for (const pin of MOUNTAIN_LANDMARK_PINS) {
        const px = toX(pin.x);
        const py = toY(pin.z);
        if (px < -80 || px > w + 80 || py < -60 || py > h + 60) continue;
        ctx.fillStyle = pin.color;
        ctx.strokeStyle = '#1d291e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, pin.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#152016';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pin.label, px + 1, py - pin.r - 5);
        ctx.fillStyle = '#fffdf4';
        ctx.fillText(pin.label, px, py - pin.r - 6);
      }

      // Service Stations (Food, Drink, Hammock Cafe, Campsite)
      for (const st of SERVICE_STATIONS) {
        const sx = toX(st.x);
        const sy = toY(st.z);
        if (sx < -80 || sx > w + 80 || sy < -60 || sy > h + 60) continue;
        ctx.fillStyle = SERVICE_STATION_COLORS[st.kind];
        ctx.strokeStyle = '#152016';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sx - 10, sy - 8, 20, 16, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#152016';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(SERVICE_STATION_BADGE_LABEL[st.kind], sx + 1, sy - 12);
        ctx.fillStyle = '#fff9e6';
        ctx.fillText(SERVICE_STATION_BADGE_LABEL[st.kind], sx, sy - 13);
      }

      // Subtle continuous day/night overlay tint when clock drives time
      if (currentTimeOfDayMinutes !== null) {
        const light = sampleDayNightLighting(currentTimeOfDayMinutes);
        if (light.nightFactor > 0.08) {
          ctx.fillStyle = `rgba(10, 22, 42, ${Math.min(0.45, light.nightFactor * 0.42).toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
        }
      }

      // Dynamic Crates / Barrels
      for (const dp of dynamicProps) {
        const dx = toX(dp.x);
        const dy = toY(dp.z);
        if (dx < -20 || dx > w + 20 || dy < -20 || dy > h + 20) continue;
        ctx.fillStyle = dp.kind === 'barrel' ? '#7d4d2c' : '#a87c4f';
        ctx.strokeStyle = '#3f2816';
        ctx.lineWidth = 1;
        if (dp.kind === 'barrel') {
          ctx.beginPath();
          ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(dx - 4.5, dy - 4.5, 9, 9);
          ctx.strokeRect(dx - 4.5, dy - 4.5, 9, 9);
        }
      }

      // Tour Buggy
      const vx = toX(tourVehicle.x);
      const vy = toY(tourVehicle.z);
      ctx.save();
      ctx.translate(vx, vy);
      ctx.rotate(-tourVehicle.yaw);
      ctx.fillStyle = '#eed796';
      ctx.strokeStyle = '#1e2b1f';
      ctx.lineWidth = 2;
      ctx.fillRect(-9, -15, 18, 30);
      ctx.strokeRect(-9, -15, 18, 30);
      ctx.fillStyle = '#8f221d';
      ctx.fillRect(-7, -8, 14, 14);
      ctx.restore();

      // Wildlife Animals
      for (const a of animals) {
        const ax = toX(a.x);
        const ay = toY(a.z);
        if (ax < -24 || ax > w + 24 || ay < -24 || ay > h + 24) continue;
        ctx.fillStyle =
          a.species === 'deer'
            ? '#d1975e'
            : a.species === 'rabbit'
              ? '#efe8dc'
              : '#9adcf0';
        ctx.strokeStyle = '#182419';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(ax, ay, a.species === 'deer' ? 5.2 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // FX Bursts (splashes / rock hits / hearts)
      for (const b of bursts) {
        const t = b.age / b.maxAge;
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(toX(b.x), toY(b.z), (0.3 + t * b.maxRadius) * ppm, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Throwable rocks (local & remote)
      ctx.fillStyle = '#e5ded2';
      ctx.strokeStyle = '#2d2924';
      ctx.lineWidth = 1;
      for (const r of throwables) {
        if (!r.active) continue;
        ctx.beginPath();
        ctx.arc(toX(r.x), toY(r.z), 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#f2a65a';
      for (const r of remoteThrowables) {
        if (!r.active) continue;
        ctx.beginPath();
        ctx.arc(toX(r.x), toY(r.z), 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Remote multiplayer players
      for (const [, entry] of remoteTargetsRef.current.entries()) {
        const rx = toX(entry.target.x);
        const ry = toY(entry.target.z);
        if (rx < -40 || rx > w + 40 || ry < -40 || ry > h + 40) continue;
        ctx.fillStyle = entry.info.color || '#6ec1e4';
        ctx.strokeStyle = '#121a13';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx, ry, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#141e15';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(entry.info.name, rx + 1, ry - 11);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(entry.info.name, rx, ry - 12);
      }

      // Local player
      if (player) {
        const drawX = cableRideState.active ? cableRideState.x : player.x;
        const drawZ = cableRideState.active ? cableRideState.z : player.z;
        const px = toX(drawX);
        const py = toY(drawZ);

        // Direction cone
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-player.yaw);
        ctx.fillStyle = 'rgba(238, 215, 150, 0.25)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 26, -Math.PI * 0.5 - 0.45, -Math.PI * 0.5 + 0.45);
        ctx.closePath();
        ctx.fill();

        // Player dot
        ctx.fillStyle = cableRideState.active ? '#e3b84c' : playerColorRef.current;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Forward arrow
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(-4.5, -7);
        ctx.lineTo(4.5, -7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Light tint for atmosphere modes (cheap single fillRect)
      if (isNight) {
        ctx.fillStyle = 'rgba(10, 20, 42, 0.34)';
        ctx.fillRect(0, 0, w, h);
      } else if (isSunset) {
        ctx.fillStyle = 'rgba(220, 118, 52, 0.14)';
        ctx.fillRect(0, 0, w, h);
      }

      // Top-left 2D Mode watermark badge (compact on phones so it stays clear of the room panel)
      const isCompactHud = w < 640;
      const badgeLabel = isCompactHud ? '2D · Ko WebGL' : '2D Siêu Mượt · Không cần WebGL';
      ctx.font = isCompactHud ? '600 10px sans-serif' : '600 11px sans-serif';
      const badgePadX = isCompactHud ? 7 : 8;
      const badgeW = Math.ceil(ctx.measureText(badgeLabel).width) + badgePadX * 2;
      const badgeX = isCompactHud ? 10 : 14;
      const badgeY = isCompactHud ? 52 : 54;
      const badgeH = isCompactHud ? 20 : 22;
      ctx.fillStyle = 'rgba(16, 28, 19, 0.8)';
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
      ctx.fillStyle = '#9adcf0';
      ctx.textAlign = 'left';
      ctx.fillText(badgeLabel, badgeX + badgePadX, badgeY + (isCompactHud ? 14 : 15));
    };

    const drawAdminRoom = (w: number, h: number) => {
      ctx.fillStyle = '#0f1914';
      ctx.fillRect(0, 0, w, h);

      const ppm = Math.min(w / (ADMIN_ROOM_HALF_W * 2.2), h / (ADMIN_ROOM_HALF_D * 2.3));
      const toX = (wx: number) => wx * ppm + w * 0.5;
      const toY = (wz: number) => wz * ppm + h * 0.5;

      // Room Floor
      const fw = ADMIN_ROOM_HALF_W * 2 * ppm;
      const fh = ADMIN_ROOM_HALF_D * 2 * ppm;
      ctx.fillStyle = '#17251e';
      ctx.strokeStyle = '#6ec48c';
      ctx.lineWidth = 3;
      ctx.fillRect(toX(-ADMIN_ROOM_HALF_W), toY(-ADMIN_ROOM_HALF_D), fw, fh);
      ctx.strokeRect(toX(-ADMIN_ROOM_HALF_W), toY(-ADMIN_ROOM_HALF_D), fw, fh);

      // Command Stage
      ctx.fillStyle = '#1e3026';
      ctx.fillRect(toX(-3.3), toY(-11.6), 6.6 * ppm, 4.7 * ppm);

      // Master Desk
      ctx.fillStyle = '#eed796';
      ctx.fillRect(toX(-1.9), toY(-9.15), 3.8 * ppm, 1.3 * ppm);
      ctx.fillStyle = '#182419';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BÀN CHỈ HUY', toX(0), toY(-8.35));

      // Mountain Portal
      ctx.fillStyle = '#1c404b';
      ctx.strokeStyle = '#9adcf0';
      ctx.lineWidth = 2;
      ctx.fillRect(toX(ADMIN_PORTAL_POS.x - 1.5), toY(ADMIN_PORTAL_POS.z - 0.6), 3.0 * ppm, 1.2 * ppm);
      ctx.strokeRect(toX(ADMIN_PORTAL_POS.x - 1.5), toY(ADMIN_PORTAL_POS.z - 0.6), 3.0 * ppm, 1.2 * ppm);
      ctx.fillStyle = '#9adcf0';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('CỔNG NÚI', toX(ADMIN_PORTAL_POS.x), toY(ADMIN_PORTAL_POS.z + 1.3));

      // Server Racks
      ctx.fillStyle = '#253130';
      for (const r of ADMIN_SERVER_RACK_POSITIONS) {
        ctx.fillRect(toX(r.x - 0.58), toY(r.z - 0.55), 1.16 * ppm, 1.1 * ppm);
      }

      // 16 PC Workstations
      const computers = snapshotRef.current?.computers ?? [];
      for (let i = 0; i < ADMIN_WORKSTATIONS.length; i++) {
        const slot = ADMIN_WORKSTATIONS[i];
        const comp = computers[i];
        const sx = toX(slot.x);
        const sy = toY(slot.z);
        ctx.fillStyle = comp ? '#1b472b' : '#1b2621';
        ctx.strokeStyle = comp ? '#86efac' : '#4f6357';
        ctx.lineWidth = comp ? 2 : 1.2;
        ctx.fillRect(sx - 1.0 * ppm, sy - 0.8 * ppm, 2.0 * ppm, 1.6 * ppm);
        ctx.strokeRect(sx - 1.0 * ppm, sy - 0.8 * ppm, 2.0 * ppm, 1.6 * ppm);

        ctx.fillStyle = comp ? '#d5f7df' : '#9fb0a5';
        ctx.font = '600 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(comp ? `${slot.code}: ${comp.name.slice(0, 8)}` : slot.code, sx, sy + 3);
      }

      // Remote players inside Admin Room
      for (const [, entry] of remoteTargetsRef.current.entries()) {
        ctx.fillStyle = entry.info.color || '#6ec1e4';
        ctx.beginPath();
        ctx.arc(toX(entry.target.x), toY(entry.target.z), 7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Local Admin player
      const px = toX(adminPlayer.x);
      const py = toY(adminPlayer.z);
      ctx.fillStyle = playerColorRef.current;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const isCompactAdminHud = w < 640;
      const adminBadgeLabel = isCompactAdminHud ? 'Phòng 2D' : 'Phòng Máy 2D · Không cần WebGL';
      ctx.font = isCompactAdminHud ? '600 10px sans-serif' : '600 11px sans-serif';
      const adminBadgePadX = isCompactAdminHud ? 7 : 8;
      const adminBadgeW = Math.ceil(ctx.measureText(adminBadgeLabel).width) + adminBadgePadX * 2;
      const adminBadgeX = isCompactAdminHud ? 10 : 14;
      const adminBadgeY = isCompactAdminHud ? 52 : 54;
      const adminBadgeH = isCompactAdminHud ? 20 : 22;
      ctx.fillStyle = 'rgba(16, 28, 19, 0.8)';
      ctx.fillRect(adminBadgeX, adminBadgeY, adminBadgeW, adminBadgeH);
      ctx.fillStyle = '#9adcf0';
      ctx.textAlign = 'left';
      ctx.fillText(adminBadgeLabel, adminBadgeX + adminBadgePadX, adminBadgeY + (isCompactAdminHud ? 14 : 15));
    };

    const tick = (nowMs: number) => {
      if (disposed) return;
      const frameDeltaMs = nowMs - lastMs;
      lastMs = nowMs;
      const dt = Math.min(Math.max(frameDeltaMs / 1000, 0.001), 0.05);

      perfFrames += 1;
      perfAccMs += frameDeltaMs;
      if (perfAccMs >= 500) {
        const avgMs = perfAccMs / perfFrames;
        cbRef.current.onPerfUpdate({
          fps: Math.max(1, Math.round(1000 / Math.max(1, avgMs))),
          frameTimeMs: Math.round(avgMs),
          renderWidth: canvas.width,
          renderHeight: canvas.height,
          drawCalls: 1,
          gpuName: '2D Canvas Lite (Không cần WebGL)',
          textureResolutionPx: 128,
          isSoftwareGl: false,
          mode: '2d',
        });
        perfFrames = 0;
        perfAccMs = 0;
      }

      if (phaseRef.current !== 'paused') {
        elapsedSec += dt;
      }
      if (interactionTimer > 0) {
        interactionTimer = Math.max(0, interactionTimer - dt);
        if (interactionTimer === 0) interactionFeedback = null;
      }
      if (throwCooldown > 0) throwCooldown = Math.max(0, throwCooldown - dt);

      for (let i = bursts.length - 1; i >= 0; i--) {
        bursts[i].age += dt;
        if (bursts[i].age >= bursts[i].maxAge) bursts.splice(i, 1);
      }

      const w = canvas.width;
      const h = canvas.height;
      const vt = virtualTouchRef.current;

      if (mode === 'admin-room') {
        if (phaseRef.current === 'playing' && !inputBlockedRef.current) {
          adminPlayer = stepAdminPlayerPhysics(
            adminPlayer,
            {
              forward: heldCodes.has('KeyW') || heldCodes.has('ArrowUp'),
              backward: heldCodes.has('KeyS') || heldCodes.has('ArrowDown'),
              left: heldCodes.has('KeyA') || heldCodes.has('ArrowLeft'),
              right: heldCodes.has('KeyD') || heldCodes.has('ArrowRight'),
              sprint: heldCodes.has('ShiftLeft') || heldCodes.has('ShiftRight') || vt.sprint,
              crouch: crouchToggle || heldCodes.has('ControlLeft') || vt.crouch,
              jump: jumpJustPressed || vt.jumpHeld,
              moveAnalogX: vt.moveX,
              moveAnalogY: vt.moveY,
            },
            dt,
          );
          jumpJustPressed = false;
        }
        drawAdminRoom(w, h);
        hudAcc += dt;
        if (hudAcc >= 0.16) {
          hudAcc = 0;
          const nearest = findNearestAdminStation(
            adminPlayer.x,
            adminPlayer.z,
            snapshotRef.current?.computers ?? [],
          );
          cbRef.current.onAdminHudUpdate?.({
            zoneName:
              nearest?.kind === 'pc'
                ? `Phòng Máy Admin · ${nearest.slot.code}`
                : adminFloorHeightAt(adminPlayer.x, adminPlayer.z) > 0.05
                  ? 'Bục Chỉ Huy Trung Tâm'
                  : 'Phòng Máy Tính Admin (2D Lite)',
            cardinal: yawToCardinalVi(adminPlayer.yaw),
            x: adminPlayer.x,
            z: adminPlayer.z,
            sprinting: adminPlayer.sprinting,
            crouching: adminPlayer.crouching,
            stamina: adminPlayer.stamina,
            pointerLocked: false,
            nearestTarget: nearest,
          });
        }
        poseAcc += dt;
        if (poseAcc >= 0.08) {
          poseAcc = 0;
          cbRef.current.onLocalPose?.({
            x: adminPlayer.x,
            y: adminPlayer.y,
            z: adminPlayer.z,
            yaw: adminPlayer.yaw,
            pitch: 0,
            vx: adminPlayer.vx,
            vz: adminPlayer.vz,
            grounded: true,
            inWater: false,
            crouching: adminPlayer.crouching,
            ridingVehicle: false,
          });
        }
      } else if (layout && player) {
        let camX = player.x;
        let camZ = player.z;
        const ppm = Math.max(4.5, Math.min(8.5, Math.min(w, h) / 76));

        if (phaseRef.current === 'title') {
          camX = Math.sin(elapsedSec * 0.15) * 20;
          camZ = 22 + Math.cos(elapsedSec * 0.12) * 18;
          stepWildlife(animals, -999, -999, dt, layout.colliders, elapsedSec);
        } else if (phaseRef.current === 'playing') {
          const isTrailerNow = trailerActiveRef.current;
          if (isTrailerNow !== wasTrailerActive) {
            wasTrailerActive = isTrailerNow;
            if (isTrailerNow) {
              trailerElapsed = 0;
              trailerEndedNotified = false;
            } else {
              cbRef.current.onTrailerUpdate?.(null);
            }
          }

          if (isTrailerNow) {
            trailerElapsed += dt;
            const progress01 = Math.min(1, trailerElapsed / HIKING_TRAILER_DURATION_SEC);
            const sample = evaluateHikingTrailer(progress01);
            player = {
              ...player,
              x: sample.x,
              y: sample.y,
              z: sample.z,
              yaw: sample.yaw,
              vx: sample.vx,
              vz: sample.vz,
            };
            camX = sample.x;
            camZ = sample.z;
            if (nowMs - lastTrailerEmit > 140) {
              lastTrailerEmit = nowMs;
              cbRef.current.onTrailerUpdate?.({
                active: true,
                progress01,
                altitudeMeters: sample.altitudeMeters,
                stageTitle: sample.stageTitle,
                stageSubtitle: sample.stageSubtitle,
                elapsedSec: Math.min(HIKING_TRAILER_DURATION_SEC, trailerElapsed),
                durationSec: HIKING_TRAILER_DURATION_SEC,
              });
            }
            if (trailerElapsed >= HIKING_TRAILER_DURATION_SEC + 1.2 && !trailerEndedNotified) {
              trailerEndedNotified = true;
              cbRef.current.onTrailerEnd?.();
            }
          } else {
            const forward = heldCodes.has('KeyW') || heldCodes.has('ArrowUp') || vt.moveY > 0.25;
            const backward = heldCodes.has('KeyS') || heldCodes.has('ArrowDown') || vt.moveY < -0.25;
            const left = heldCodes.has('KeyA') || heldCodes.has('ArrowLeft') || vt.moveX < -0.25;
            const right = heldCodes.has('KeyD') || heldCodes.has('ArrowRight') || vt.moveX > 0.25;
            const sprint = heldCodes.has('ShiftLeft') || heldCodes.has('ShiftRight') || vt.sprint;
            const crouch = crouchToggle || heldCodes.has('ControlLeft') || vt.crouch;

            stepTourVehicle(
              tourVehicle,
              dt,
              tourVehicle.riderInside && (forward || sprint),
              tourVehicle.riderInside && backward,
            );
            const vehicleObb = getVehicleObbCollider(tourVehicle);

            stepDynamicProps(
              dynamicProps,
              {
                x: tourVehicle.riderInside ? tourVehicle.x : player.x,
                y: tourVehicle.riderInside ? tourVehicle.y : player.y,
                z: tourVehicle.riderInside ? tourVehicle.z : player.z,
                vx: player.vx,
                vz: player.vz,
              },
              dt,
              layout.colliders,
              layout.platforms,
              elapsedSec,
              layout.boxColliders,
            );
            stepWildlife(animals, player.x, player.z, dt, layout.colliders, elapsedSec, layout.boxColliders);

            if (cableRideState.active) {
              const nextElapsed = cableRideState.elapsed + dt;
              const nextRide = evaluateCableCarRide(
                cableRideState.stationId,
                nextElapsed,
                cableRideState.duration,
              );
              cableRideState = nextRide;
              if (nextRide.progress >= 1) {
                skipCableCarRide();
              } else if (nowMs - lastCableEmit > 140) {
                lastCableEmit = nowMs;
                cbRef.current.onCableRideUpdate?.({
                  active: true,
                  stationId: cableRideState.stationId,
                  fromStationName: cableRideState.fromStationName,
                  toStationName: cableRideState.toStationName,
                  progress01: cableRideState.progress,
                  altitudeMeters: cableRideState.altitudeMeters,
                  speedKmh: cableRideState.speedKmh,
                  elapsedSec: cableRideState.elapsed,
                  durationSec: cableRideState.duration,
                });
              }
              camX = cableRideState.x;
              camZ = cableRideState.z;
            } else if (tourVehicle.riderInside) {
              player = {
                ...player,
                x: tourVehicle.x,
                y: tourVehicle.y + 0.45,
                z: tourVehicle.z,
                yaw: tourVehicle.yaw + Math.PI,
                vx: Math.sin(tourVehicle.yaw) * tourVehicle.speed,
                vz: Math.cos(tourVehicle.yaw) * tourVehicle.speed,
              };
              camX = player.x;
              camZ = player.z;
            } else if (!inputBlockedRef.current) {
              // Screen-relative cardinal movement in 2D top-down mode (intuitive on phones & Win 7!)
              const moveX = (right ? 1 : 0) - (left ? 1 : 0);
              const moveZ = (backward ? 1 : 0) - (forward ? 1 : 0);
              const desiredYaw =
                moveX !== 0 || moveZ !== 0 ? Math.atan2(-moveX, -moveZ) : player.yaw;

              const input: PlayerInput = {
                forward: moveX !== 0 || moveZ !== 0,
                backward: false,
                left: false,
                right: false,
                sprint,
                crouch,
                jumpHeld: heldCodes.has('Space') || vt.jumpHeld,
                jumpJustPressed,
                lookDeltaX: 0,
                lookDeltaY: 0,
              };
              jumpJustPressed = false;
              player = { ...player, yaw: desiredYaw };
              player = stepPlayerPhysics(
                player,
                input,
                dt,
                layout.colliders,
                layout.boxColliders,
                layout.platforms,
                dynamicProps,
                vehicleObb,
              );
              camX = player.x;
              camZ = player.z;
            }

            // Follow spectated player if Admin is spectating
            if (spectatingRef.current) {
              const target = remoteTargetsRef.current.get(spectatingRef.current);
              if (target) {
                camX = target.target.x;
                camZ = target.target.z;
              }
            }

            // Step throwables
            hitTargetsScratch.length = 0;
            for (const [peerId, entry] of remoteTargetsRef.current.entries()) {
              hitTargetsScratch.push({
                id: peerId,
                name: entry.info.name,
                x: entry.target.x,
                y: entry.target.y,
                z: entry.target.z,
                crouching: entry.target.crouching,
              });
            }
            const evs = stepThrowables(
              throwables,
              dt,
              layout.colliders,
              dynamicProps,
              layout.boxColliders,
              hitTargetsScratch,
            );
            for (const ev of evs) {
              if (ev.kind === 'water') {
                spawnBurst(ev.x, ev.z, '#9adcf0', 2.2);
                audio.playWaterSplash(0.12);
              } else if (ev.kind === 'player-hit' && ev.targetId && ev.targetName) {
                spawnBurst(ev.x, ev.z, '#ffd578', 2.8);
                audio.playRockBonk();
                rockHitsLanded += 1;
                interactionFeedback = `Ném đá trúng ${ev.targetName}!`;
                interactionTimer = 2.4;
                cbRef.current.onRockHit?.({
                  targetId: ev.targetId,
                  targetName: ev.targetName,
                  x: ev.x,
                  y: ev.y,
                  z: ev.z,
                });
              } else {
                spawnBurst(ev.x, ev.z, '#e8dcc6', 1.4);
              }
            }

            localHitTargetArr[0].id = selfIdRef.current ?? 'local';
            localHitTargetArr[0].name = playerNameRef.current;
            localHitTargetArr[0].x = player.x;
            localHitTargetArr[0].y = player.y;
            localHitTargetArr[0].z = player.z;
            localHitTargetArr[0].crouching = player.crouching;
            const rEvs = stepThrowables(
              remoteThrowables,
              dt,
              layout.colliders,
              dynamicProps,
              layout.boxColliders,
              localHitTargetArr,
            );
            for (const ev of rEvs) {
              if (ev.kind === 'water') spawnBurst(ev.x, ev.z, '#9adcf0', 2.0);
              else if (ev.kind === 'player-hit') {
                rockHitsTaken += 1;
                spawnBurst(ev.x, ev.z, '#ff9f66', 2.5);
                interactionFeedback = `Bạn bị ${ev.ownerName || 'bạn chơi'} ném đá trúng!`;
                interactionTimer = 2.4;
                audio.playRockBonk();
              }
            }

            audio.updateFootstepsAndBirds(
              player.stepDistance,
              !tourVehicle.riderInside && !cableRideState.active && Math.hypot(player.vx, player.vz) > 0.6,
              player.inWater ? 'water' : player.surface,
              elapsedSec,
            );
            audio.updateWind(elevationToAltitudeMeters(player.y), elapsedSec);
          }

          poseAcc += dt;
          if (poseAcc >= 0.08 && !spectatingRef.current) {
            poseAcc = 0;
            cbRef.current.onLocalPose?.({
              x: player.x,
              y: player.y,
              z: player.z,
              yaw: player.yaw,
              pitch: 0,
              vx: player.vx,
              vz: player.vz,
              grounded: player.grounded,
              inWater: player.inWater && player.y <= WATER_SURFACE_Y + 0.1,
              crouching: player.crouching,
              ridingVehicle: tourVehicle.riderInside,
            });
          }
        }

        drawMountain(w, h, camX, camZ, ppm);
        hudAcc += dt;
        if (hudAcc >= 0.14) {
          hudAcc = 0;
          emitMountainHud();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      canvas.removeEventListener('pointerdown', onPointerDown);
      audio.dispose();
    };
  }, [inputBlockedRef, mode, remoteTargetsRef, virtualTouchRef]);

  return (
    <canvas
      ref={canvasRef}
      tabIndex={0}
      data-testid={mode === 'admin-room' ? 'lite2d-admin-canvas' : 'lite2d-mountain-canvas'}
      aria-label={mode === 'admin-room' ? 'Phòng Máy Admin 2D' : 'Bản đồ Núi Bà Đen 2D'}
      className="block h-full w-full cursor-crosshair touch-none outline-none"
    />
  );
}
