import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  SPRINT_SPEED,
  WATER_SURFACE_Y,
  HIKING_TRAILER_DURATION_SEC,
  computeSafeVehicleExit,
  createInitialPlayerState,
  createInitialTourVehicle,
  elevationToAltitudeMeters,
  evaluateHikingTrailer,
  findNearestCableStation,
  generateForestLayout,
  getNearestLandmark,
  getVehicleObbCollider,
  groundHeightAt,
  resolveCameraObstruction,
  resolvePlayerCollision,
  stepDynamicProps,
  stepPlayerPhysics,
  stepThrowables,
  stepTourVehicle,
  surfaceHeightAt,
  yawToCardinalVi,
  evaluateCableCarRide,
  type CableRideState,
  type CableStationSpot,
  type DynamicPropState,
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
  type NearestAnimalInfo,
} from '../world/forestWildlife';
import { buildForestScene, type ForestSceneHandle } from '../world/forestBuilder';
import { ForestAudioEngine } from '../world/forestAudio';
import {
  findNearestServiceStation,
  type ServiceStationDef,
} from '../world/serviceStations';
import {
  isWin7OrLowSpecDevice,
  type GraphicsSettings,
  type PerformanceTelemetry,
} from './GraphicsSettingsModal';
import {
  detectLegacyOrOldMobileSpec,
  evaluateAdaptiveQuality,
  getOptimizedCameraFar,
  getOptimizedFrameIntervalMs,
  getOptimizedPixelRatio,
  isLegacyMaliOrBelowRenderer,
  isSoftwareGlRenderer,
  type SupportedRenderScale,
} from '../world/deviceCompat';
import type { VirtualTouchInput } from './MobileTouchControls';
import type {
  PlayerPoseSnapshot,
  RockHitPayload,
  ThrowEventPayload,
} from '../multiplayer/protocol';
import type { RemoteTargetEntry } from '../multiplayer/useMultiplayerClient';

export type GamePhase = 'title' | 'playing' | 'paused';

export interface ActiveKeysSnapshot {
  w: boolean;
  a: boolean;
  s: boolean;
  d: boolean;
  space: boolean;
  shift: boolean;
  crouch: boolean;
  dragging: boolean;
}

export interface HudTelemetry {
  zoneName: string;
  cardinal: string;
  altitudeMeters: number;
  x: number;
  z: number;
  yaw: number;
  grounded: boolean;
  inWater: boolean;
  swimming: boolean;
  sprinting: boolean;
  crouching: boolean;
  zooming: boolean;
  stamina: number;
  crosshairSpread: number;
  pointerLocked: boolean;
  nearestAnimal: NearestAnimalInfo | null;
  nearStation: CableStationSpot | null;
  nearServiceStation: ServiceStationDef | null;
  nearVehicle: boolean;
  ridingVehicle: boolean;
  vehicleSpeedKmh: number;
  interactionFeedback: string | null;
  rockHitsLanded: number;
  rockHitsTaken: number;
  cableRide: CableRideHud | null;
}

export interface CableRideHud {
  active: boolean;
  stationId: string;
  fromStationName: string;
  toStationName: string;
  progress01: number;
  altitudeMeters: number;
  speedKmh: number;
  elapsedSec: number;
  durationSec: number;
}

export interface HikingTrailerHud {
  active: boolean;
  progress01: number;
  altitudeMeters: number;
  stageTitle: string;
  stageSubtitle: string;
  elapsedSec: number;
  durationSec: number;
}

export interface ViewportControlHandle {
  togglePointerLock: () => void;
  interactNearestAnimal: (action: 'pet' | 'feed') => void;
  boardCableCar: () => void;
  skipCableCarRide: () => void;
  teleportToSpot: (x: number, z: number, yaw: number, label: string) => void;
  teleportToExactPose: (x: number, y: number, z: number, yaw: number) => void;
  setTimeOfDay: (minutes: number) => void;
  playConsumeSfx?: (kind: 'bag' | 'food' | 'drink') => void;
  toggleRideVehicle: () => void;
  throwOrb: () => void;
  triggerJump: () => void;
  applyMultiplayerSpawnOffset: (peerCount: number) => void;
  focusCanvas: () => void;
}

interface ForestViewportProps {
  phase: GamePhase;
  muted: boolean;
  resetSignal: number;
  trailerActive?: boolean;
  graphicsSettings: GraphicsSettings;
  playerColor: string;
  playerName?: string;
  selfId?: string | null;
  spectatingTargetId?: string | null;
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
  onTrailerUpdate?: (info: HikingTrailerHud | null) => void;
  onTrailerEnd?: () => void;
  onCableRideUpdate?: (info: CableRideHud | null) => void;
  onPerfUpdate: (perf: PerformanceTelemetry) => void;
  onControlsReady?: (controls: ViewportControlHandle) => void;
  onOpenServiceStation?: (station: ServiceStationDef) => void;
  onContextError?: (msg: string) => void;
  onFallbackTo2D?: (reason: string) => void;
  onAutoDowngradePreset?: (preset: 'ultralow', nextScale: SupportedRenderScale, reason: string) => void;
  onSuggest2D?: () => void;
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

const MotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVelocity: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uVelocity;
    varying vec2 vUv;
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      float velLen = length(uVelocity);
      if (velLen < 0.0005) {
        gl_FragColor = base;
        return;
      }
      vec4 acc = base;
      for (int i = 1; i <= 6; i++) {
        float offset = (float(i) / 6.0 - 0.5) * 2.0;
        vec2 sampleUv = clamp(vUv + uVelocity * offset, vec2(0.002), vec2(0.998));
        acc += texture2D(tDiffuse, sampleUv);
      }
      gl_FragColor = acc / 7.0;
    }
  `,
};

function detectGpuInfo(): {
  isSoftwareGl: boolean;
  isLowSpecGpu: boolean;
  isUltraLowGpu: boolean;
  gpuName: string;
} {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      return {
        isSoftwareGl: false,
        isLowSpecGpu: true,
        isUltraLowGpu: true,
        gpuName: 'No WebGL',
      };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuName = String(gl.getParameter(param) ?? 'WebGL2 GPU');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = isSoftwareGlRenderer(gpuName);
    const spec = detectLegacyOrOldMobileSpec({
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      hardwareConcurrency:
        typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined,
      deviceMemory:
        typeof navigator !== 'undefined'
          ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
          : undefined,
      gpuName,
      isCoarsePointer:
        typeof window !== 'undefined' &&
        window.matchMedia?.('(pointer: coarse)')?.matches === true,
    });
    return {
      isSoftwareGl,
      isLowSpecGpu: spec.tier !== 'normal',
      isUltraLowGpu: spec.tier === 'ultra-low' && !isSoftwareGl,
      gpuName,
    };
  } catch {
    return {
      isSoftwareGl: false,
      isLowSpecGpu: false,
      isUltraLowGpu: false,
      gpuName: 'WebGL2 GPU',
    };
  }
}

export function ForestViewport({
  phase,
  muted,
  resetSignal,
  trailerActive = false,
  graphicsSettings,
  playerColor,
  playerName = 'Explorer',
  selfId = null,
  spectatingTargetId = null,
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
  onTrailerUpdate,
  onTrailerEnd,
  onCableRideUpdate,
  onPerfUpdate,
  onControlsReady,
  onOpenServiceStation,
  onContextError,
  onFallbackTo2D,
  onAutoDowngradePreset,
  onSuggest2D,
}: ForestViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  const trailerActiveRef = useRef<boolean>(trailerActive);
  const settingsRef = useRef<GraphicsSettings>(graphicsSettings);
  const playerColorRef = useRef<string>(playerColor);
  const playerNameRef = useRef<string>(playerName);
  const selfIdRef = useRef<string | null>(selfId);
  const spectatingTargetIdRef = useRef<string | null>(spectatingTargetId);
  const onLocalPoseRef = useRef(onLocalPose);
  const onThrowRockRef = useRef(onThrowRock);
  const onRockHitRef = useRef(onRockHit);
  const setRockCallbacksRef = useRef(setRockCallbacks);
  const onCanvasInteractRef = useRef(onCanvasInteract);
  const onKeysRef = useRef(onActiveKeysChange);
  const onHudRef = useRef(onHudUpdate);
  const onTrailerUpdateRef = useRef(onTrailerUpdate);
  const onTrailerEndRef = useRef(onTrailerEnd);
  const onCableRideUpdateRef = useRef(onCableRideUpdate);
  const onPerfRef = useRef(onPerfUpdate);
  const onControlsReadyRef = useRef(onControlsReady);
  const onOpenServiceStationRef = useRef(onOpenServiceStation);
  const onErrRef = useRef(onContextError);
  const onFallbackTo2DRef = useRef(onFallbackTo2D);
  const onAutoDowngradeRef = useRef(onAutoDowngradePreset);
  const onSuggest2DRef = useRef(onSuggest2D);

  const audioRef = useRef<ForestAudioEngine | null>(null);
  const resetPlayerFnRef = useRef<(() => void) | null>(null);
  const applySettingsFnRef = useRef<((s: GraphicsSettings) => void) | null>(null);
  const applyColorFnRef = useRef<((color: string) => void) | null>(null);

  phaseRef.current = phase;
  trailerActiveRef.current = trailerActive;
  settingsRef.current = graphicsSettings;
  spectatingTargetIdRef.current = spectatingTargetId;
  playerColorRef.current = playerColor;
  playerNameRef.current = playerName;
  selfIdRef.current = selfId;
  onLocalPoseRef.current = onLocalPose;
  onThrowRockRef.current = onThrowRock;
  onRockHitRef.current = onRockHit;
  setRockCallbacksRef.current = setRockCallbacks;
  onCanvasInteractRef.current = onCanvasInteract;
  onKeysRef.current = onActiveKeysChange;
  onHudRef.current = onHudUpdate;
  onTrailerUpdateRef.current = onTrailerUpdate;
  onTrailerEndRef.current = onTrailerEnd;
  onCableRideUpdateRef.current = onCableRideUpdate;
  onPerfRef.current = onPerfUpdate;
  onControlsReadyRef.current = onControlsReady;
  onOpenServiceStationRef.current = onOpenServiceStation;
  onErrRef.current = onContextError;
  onFallbackTo2DRef.current = onFallbackTo2D;
  onAutoDowngradeRef.current = onAutoDowngradePreset;
  onSuggest2DRef.current = onSuggest2D;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.setMuted(muted);
      audioRef.current.setPaused(phase === 'paused');
      if (phase === 'playing') {
        audioRef.current.unlock();
      }
    }
    if (phase !== 'playing' && document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  }, [muted, phase]);

  useEffect(() => {
    if (resetSignal > 0 && resetPlayerFnRef.current) {
      resetPlayerFnRef.current();
    }
  }, [resetSignal]);

  useEffect(() => {
    if (applySettingsFnRef.current) {
      applySettingsFnRef.current(graphicsSettings);
    }
  }, [graphicsSettings]);

  useEffect(() => {
    applyColorFnRef.current?.(playerColor);
  }, [playerColor]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { isSoftwareGl, isLowSpecGpu, isUltraLowGpu, gpuName } = detectGpuInfo();
    const isLowSpecEnv = isSoftwareGl || isLowSpecGpu || isWin7OrLowSpecDevice();
    const layout = generateForestLayout(20260419);
    const audio = new ForestAudioEngine();
    audio.setMuted(muted);
    audio.setPaused(phaseRef.current === 'paused');
    audioRef.current = audio;

    const initSettings = settingsRef.current;
    let activeMaliLegacy =
      !isSoftwareGl &&
      (isLegacyMaliOrBelowRenderer(gpuName) || initSettings.preset === 'ultralow');
    let activeUltraLow =
      !isSoftwareGl && (isUltraLowGpu || activeMaliLegacy || initSettings.preset === 'ultralow');
    let activeLowSpec =
      isLowSpecEnv ||
      activeUltraLow ||
      initSettings.preset === 'win7' ||
      initSettings.preset === 'performance';

    if (activeMaliLegacy) {
      document.body.dataset.gpuTier = 'mali-ultra';
    } else if (document.body.dataset.gpuTier === 'mali-ultra') {
      delete document.body.dataset.gpuTier;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !activeLowSpec,
        alpha: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: activeUltraLow ? 'low-power' : 'high-performance',
        precision: activeUltraLow ? 'mediump' : 'highp',
      });
    } catch {
      const msg = 'Thiết bị không hỗ trợ WebGL, đã chuyển sang bản đồ 2D siêu mượt.';
      if (onFallbackTo2DRef.current) onFallbackTo2DRef.current(msg);
      else onErrRef.current?.(msg);
      return;
    }

    const resolvePixelRatio = (s: GraphicsSettings) =>
      getOptimizedPixelRatio(s.renderScale, {
        isLegacyMali: activeMaliLegacy,
        isLowSpec: activeLowSpec,
        isSoftwareGl,
      });

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = activeMaliLegacy ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(resolvePixelRatio(initSettings));
    renderer.shadowMap.enabled = !activeLowSpec && initSettings.shadowResolution > 0;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    renderer.setSize(initW, initH);

    const canvas = renderer.domElement;
    canvas.dataset.testid = 'forest-canvas';
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';
    canvas.style.outline = 'none';
    canvas.tabIndex = 0;
    container.appendChild(canvas);

    const camera = new THREE.PerspectiveCamera(
      64,
      initW / initH,
      0.1,
      getOptimizedCameraFar({
        isLegacyMali: activeMaliLegacy,
        isUltraLow: activeUltraLow,
        isLowSpec: activeLowSpec,
      }),
    );
    camera.rotation.order = 'YXZ';

    let animals: AnimalState[] = createInitialWildlife();
    const initTexQuality = activeUltraLow
      ? 'lite'
      : activeLowSpec && initSettings.textureQuality === 'ultra64x'
        ? 'standard'
        : initSettings.textureQuality;
    const forestScene: ForestSceneHandle = buildForestScene(
      renderer,
      layout,
      isSoftwareGl,
      animals,
      initTexQuality,
      activeLowSpec,
      activeUltraLow,
    );

    // Lazily allocate EffectComposer ONLY on capable GPUs when bloom/motionBlur is enabled (saves huge VRAM on old phones!)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let motionBlurPass: ShaderPass | null = null;
    const ensureComposer = (w: number, h: number, s: GraphicsSettings) => {
      if (isSoftwareGl || activeLowSpec || composer) return;
      const want = (s.bloomEnabled && s.lightingEngine === 'ue5') || s.motionBlur !== 'off';
      if (!want) return;
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(resolvePixelRatio(s));
      composer.setSize(w, h);
      composer.addPass(new RenderPass(forestScene.scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.26, 0.36, 0.86);
      composer.addPass(bloomPass);
      motionBlurPass = new ShaderPass(MotionBlurShader);
      composer.addPass(motionBlurPass);
      composer.addPass(new OutputPass());
    };
    ensureComposer(initW, initH, initSettings);

    let currentTexRes =
      initTexQuality === 'lite'
        ? 128
        : initTexQuality === 'ultra64x'
          ? 2048
          : initTexQuality === 'high'
            ? 1024
            : 256;

    const applySettings = (s: GraphicsSettings) => {
      activeMaliLegacy =
        !isSoftwareGl && (isLegacyMaliOrBelowRenderer(gpuName) || s.preset === 'ultralow');
      activeUltraLow = !isSoftwareGl && (activeMaliLegacy || s.preset === 'ultralow');
      activeLowSpec =
        isSoftwareGl ||
        activeUltraLow ||
        s.preset === 'win7' ||
        s.preset === 'performance';
      if (activeMaliLegacy) {
        document.body.dataset.gpuTier = 'mali-ultra';
      } else if (document.body.dataset.gpuTier === 'mali-ultra') {
        delete document.body.dataset.gpuTier;
      }
      renderer.toneMapping = activeMaliLegacy ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      const pr = resolvePixelRatio(s);
      renderer.setPixelRatio(pr);
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h);
      const desiredFar = getOptimizedCameraFar({
        isLegacyMali: activeMaliLegacy,
        isUltraLow: activeUltraLow,
        isLowSpec: activeLowSpec,
      });
      if (camera.far !== desiredFar) {
        camera.far = desiredFar;
        camera.updateProjectionMatrix();
      }
      if (!activeLowSpec && !isSoftwareGl) {
        ensureComposer(w, h, s);
      }
      if (composer && !isSoftwareGl) {
        composer.setPixelRatio(pr);
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.enabled = !activeLowSpec && s.bloomEnabled && s.lightingEngine === 'ue5';
      }
      if (motionBlurPass) {
        motionBlurPass.enabled = !activeLowSpec && s.motionBlur !== 'off';
      }
      forestScene.setUltraLowMode(activeUltraLow);
      forestScene.setLowSpecMode(activeLowSpec);
      forestScene.setLightingMode(
        activeLowSpec ? 'standard' : s.lightingEngine,
        activeLowSpec ? 0 : s.shadowResolution,
      );
      forestScene.setAtmosphere(s.atmosphere);
      currentTexRes = forestScene.setTextureQuality(
        activeUltraLow
          ? 'lite'
          : activeLowSpec && s.textureQuality === 'ultra64x'
            ? 'standard'
            : s.textureQuality,
      );
      audio.setSoundPreferences({
        windEnabled: s.windEnabled,
        windVolume: s.windVolume,
        windGustsEnabled: s.windGustsEnabled,
        windProfile: s.windProfile,
        sfxEnabled: s.sfxEnabled,
      });
    };
    applySettingsFnRef.current = applySettings;
    applySettings(initSettings);
    applyColorFnRef.current = forestScene.setPlayerColor;
    forestScene.setPlayerColor(playerColorRef.current);

    let player: PlayerState = createInitialPlayerState(layout);
    let dynamicProps: DynamicPropState[] = layout.initialDynamicProps.map((p) => ({ ...p }));
    let tourVehicle: TourVehicleState = createInitialTourVehicle();
    let throwables: ThrowableState[] = Array.from({ length: 12 }, (_, i) => ({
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
    let throwOrbHead = 0;
    let remoteThrowables: ThrowableState[] = Array.from({ length: 16 }, (_, i) => ({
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
    let remoteThrowHead = 0;
    const hitTargetsScratch: PlayerHitTarget[] = [];

    let smoothYaw = player.yaw;
    let smoothPitch = player.pitch;
    let prevSmoothYaw = smoothYaw;
    let prevSmoothPitch = smoothPitch;
    let landingDip = 0;
    let currentFov = 64;
    let crouchToggle = false;
    let rightMouseHeld = false;
    let interactionFeedback: string | null = null;
    let interactionTimer = 0;
    let throwCooldown = 0;
    let hitShakeTimer = 0;
    let recentLocalBonkCooldown = 0;
    let rockHitsLanded = 0;
    let rockHitsTaken = 0;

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

    resetPlayerFnRef.current = () => {
      player = createInitialPlayerState(layout);
      dynamicProps = layout.initialDynamicProps.map((p) => ({ ...p }));
      animals = createInitialWildlife();
      tourVehicle = createInitialTourVehicle();
      cableRideState = {
        ...cableRideState,
        active: false,
        progress: 0,
      };
      for (const orb of throwables) orb.active = false;
      for (const orb of remoteThrowables) orb.active = false;
      smoothYaw = player.yaw;
      smoothPitch = player.pitch;
      prevSmoothYaw = smoothYaw;
      prevSmoothPitch = smoothPitch;
      landingDip = 0;
      crouchToggle = false;
      interactionFeedback = null;
      interactionTimer = 0;
      throwCooldown = 0;
      hitShakeTimer = 0;
      recentLocalBonkCooldown = 0;
      onCableRideUpdateRef.current?.(null);
    };

    const heldCodes = new Set<string>();
    let jumpJustPressed = false;
    let lookDeltaX = 0;
    let lookDeltaY = 0;
    let isDragging = false;
    let activePointerId: number | null = null;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let isPointerLocked = false;

    const emitHudNow = () => {
      const lm = getNearestLandmark(player.x, player.z, layout.landmarks);
      const nearestAnimal = !cableRideState.active
        ? findNearestInteractableAnimal(animals, player.x, player.z, 4.2)
        : null;
      const nearStation =
        !tourVehicle.riderInside && !cableRideState.active
          ? findNearestCableStation(player.x, player.z, 6.2)
          : null;
      const nearServiceStation =
        !tourVehicle.riderInside && !cableRideState.active
          ? findNearestServiceStation(player.x, player.z)
          : null;
      const distVehicle = Math.hypot(player.x - tourVehicle.x, player.z - tourVehicle.z);
      const nearVehicle = distVehicle < 4.5 && !tourVehicle.riderInside && !cableRideState.active;
      const speedHoriz = Math.hypot(player.vx, player.vz);
      const zooming =
        rightMouseHeld || heldCodes.has('KeyV') || virtualTouchRef.current.zoomHeld;

      canvas.dataset.px = player.x.toFixed(2);
      canvas.dataset.py = player.y.toFixed(2);
      canvas.dataset.pz = player.z.toFixed(2);

      onHudRef.current({
        zoneName: cableRideState.active
          ? `Cáp treo · ${cableRideState.toStationName}`
          : lm
            ? lm.name
            : 'Quảng Trường Núi Bà Đen',
        cardinal: yawToCardinalVi(player.yaw),
        altitudeMeters: cableRideState.active
          ? cableRideState.altitudeMeters
          : elevationToAltitudeMeters(player.y),
        x: Math.round(player.x),
        z: Math.round(player.z),
        yaw: player.yaw,
        grounded: player.grounded,
        inWater: player.inWater,
        swimming: player.waterDepth > 0.62,
        sprinting: player.sprinting,
        crouching: player.crouching,
        zooming,
        stamina: Math.round(player.stamina),
        crosshairSpread: zooming
          ? 0.08
          : player.crouching
            ? 0.22
            : Math.min(1, 0.28 + speedHoriz / SPRINT_SPEED + (player.grounded ? 0 : 0.35)),
        pointerLocked: isPointerLocked,
        nearestAnimal,
        nearStation,
        nearServiceStation,
        nearVehicle,
        ridingVehicle: tourVehicle.riderInside,
        vehicleSpeedKmh: Math.round(tourVehicle.speed * 3.6),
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

    const applySelfRockBonk = (attackerName: string, pushVx?: number, pushVz?: number) => {
      if (recentLocalBonkCooldown > 0) return;
      recentLocalBonkCooldown = 0.45;
      audio.playRockBonk();
      hitShakeTimer = 0.35;
      rockHitsTaken += 1;
      if (!tourVehicle.riderInside && !cableRideState.active) {
        const horizLen = Math.hypot(pushVx ?? 0, pushVz ?? 0);
        const nx = horizLen > 0.1 ? (pushVx ?? 0) / horizLen : 0;
        const nz = horizLen > 0.1 ? (pushVz ?? 0) / horizLen : 0;
        player = {
          ...player,
          vx: player.vx + nx * 4.4,
          vz: player.vz + nz * 4.4,
          vy: player.grounded ? Math.max(player.vy, 3.1) : player.vy,
          grounded: false,
        };
      }
      interactionFeedback = `💥 Bị ${attackerName} ném đá trúng! (Chơi giỡn)`;
      interactionTimer = 2.6;
      emitHudNow();
    };

    setRockCallbacksRef.current?.({
      onRemoteThrow: (ev) => {
        const rOrb = remoteThrowables[remoteThrowHead];
        remoteThrowHead = (remoteThrowHead + 1) % remoteThrowables.length;
        rOrb.active = true;
        rOrb.ownerId = ev.id;
        rOrb.ownerName = ev.name;
        rOrb.splashed = false;
        rOrb.hitCooldown = 0;
        rOrb.life = 4.2;
        rOrb.x = ev.x;
        rOrb.y = ev.y;
        rOrb.z = ev.z;
        rOrb.vx = ev.vx;
        rOrb.vy = ev.vy;
        rOrb.vz = ev.vz;
        forestScene.triggerRemotePlayerThrow(ev.id);
        const dist = Math.hypot(ev.x - player.x, ev.z - player.z);
        if (dist < 32) {
          audio.playThrow();
        }
        if (dist < 40 && interactionTimer <= 0.2) {
          interactionFeedback = `🪨 ${ev.name} vừa ném đá!`;
          interactionTimer = 1.6;
          emitHudNow();
        }
      },
      onRemoteRockHit: (ev) => {
        forestScene.spawnRockHitFx(ev.x, ev.y, ev.z, true);
        const selfIdentifier = selfIdRef.current;
        if (selfIdentifier && ev.targetId === selfIdentifier) {
          applySelfRockBonk(ev.attackerName);
        } else {
          forestScene.triggerRemotePlayerHit(ev.targetId);
          if (Math.hypot(ev.x - player.x, ev.z - player.z) < 38) {
            audio.playRockBonk();
            interactionFeedback = `🪨 ${ev.attackerName} ném đá trúng ${ev.targetName}!`;
            interactionTimer = 2.2;
            emitHudNow();
          }
        }
      },
    });

    const togglePointerLock = () => {
      if (phaseRef.current !== 'playing') return;
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      } else {
        try {
          const maybePromise = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Pointer lock blocked in restricted iframe; drag-look remains active
        }
      }
    };

    const interactNearestAnimal = (action: 'pet' | 'feed') => {
      if (phaseRef.current !== 'playing') return;
      const near = findNearestInteractableAnimal(animals, player.x, player.z, 4.2);
      if (!near) return;
      audio.unlock();
      if (action === 'pet') {
        const a = petAnimal(animals, near.id, player.x, player.z);
        if (a) {
          forestScene.spawnAnimalHearts(a.x, a.y, a.z, 6);
          audio.playAnimalSound(a.species, 'pet');
          interactionFeedback = `Đã xoa đầu ${a.name} · Thân thiện ${a.affection}%`;
          interactionTimer = 2.6;
          emitHudNow();
        }
      } else {
        const res = feedAnimal(animals, near.id, player.x, player.z, player.yaw);
        if (res) {
          forestScene.spawnAnimalHearts(res.animal.x, res.animal.y, res.animal.z, 5);
          audio.playAnimalSound(res.animal.species, 'feed');
          interactionFeedback = `Đã cho ${res.animal.name} ăn · Thân thiện ${res.animal.affection}%`;
          interactionTimer = 2.8;
          emitHudNow();
        }
      }
    };

    const toggleRideVehicle = () => {
      if (phaseRef.current !== 'playing') return;
      audio.unlock();
      if (tourVehicle.riderInside) {
        tourVehicle.riderInside = false;
        tourVehicle.autoDriving = false;
        const safeExit = computeSafeVehicleExit(
          tourVehicle,
          layout.colliders,
          layout.boxColliders,
          layout.platforms,
          dynamicProps,
        );
        player = {
          ...player,
          x: safeExit.x,
          y: safeExit.y,
          z: safeExit.z,
          vx: 0,
          vy: 0,
          vz: 0,
          grounded: true,
        };
        interactionFeedback = 'Đã xuống xe tham quan';
        interactionTimer = 2.2;
        emitHudNow();
        return;
      }

      const distV = Math.hypot(player.x - tourVehicle.x, player.z - tourVehicle.z);
      if (distV < 5.0) {
        tourVehicle.riderInside = true;
        tourVehicle.autoDriving = true;
        crouchToggle = false;
        // Align passenger view smoothly forward along buggy heading
        const forwardYaw = tourVehicle.yaw + Math.PI;
        player = {
          ...player,
          yaw: forwardYaw,
          pitch: -0.05,
        };
        smoothYaw = forwardYaw;
        smoothPitch = -0.05;
        prevSmoothYaw = smoothYaw;
        prevSmoothPitch = smoothPitch;
        interactionFeedback = 'Đang trên xe tự lái · Giữ [W] đi nhanh, [S] đi chậm, [X] xuống xe';
        interactionTimer = 3.2;
        emitHudNow();
      }
    };

    const finishCableCarRide = (immediate: boolean) => {
      const dest = cableRideState.targetArrival;
      const destLabel = cableRideState.toStationName || 'Ga đến';
      cableRideState = {
        ...cableRideState,
        active: false,
        progress: 1,
      };
      const surf = surfaceHeightAt(dest.x, dest.z, dest.y + 1.5, layout.platforms, dynamicProps);
      player = {
        ...player,
        x: dest.x,
        y: surf.y,
        z: dest.z,
        yaw: dest.yaw,
        pitch: -0.04,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
        inWater: false,
        waterDepth: 0,
        eyeHeight: 1.66,
      };
      smoothYaw = dest.yaw;
      smoothPitch = -0.04;
      prevSmoothYaw = smoothYaw;
      prevSmoothPitch = smoothPitch;
      onCableRideUpdateRef.current?.(null);
      audio.playLanding('stone');
      interactionFeedback = immediate
        ? `Đã xuống cáp treo tại: ${destLabel}`
        : `Đã tới ga: ${destLabel}`;
      interactionTimer = 2.8;
      emitHudNow();
    };

    const skipCableCarRide = () => {
      if (!cableRideState.active) return;
      finishCableCarRide(true);
    };

    const boardCableCar = () => {
      if (phaseRef.current !== 'playing' || tourVehicle.riderInside || cableRideState.active) {
        return;
      }
      const st = findNearestCableStation(player.x, player.z, 6.2);
      if (!st) return;
      audio.unlock();
      crouchToggle = false;
      const initialRide = evaluateCableCarRide(st.id, 0, 14.0);
      cableRideState = initialRide;
      const scenicYaw = initialRide.yaw + Math.PI;
      player = {
        ...player,
        x: initialRide.x,
        y: initialRide.cabinFloorY,
        z: initialRide.z,
        yaw: scenicYaw,
        pitch: -0.06,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
        inWater: false,
        waterDepth: 0,
        sprinting: false,
        crouching: false,
        eyeHeight: 0.96,
      };
      smoothYaw = scenicYaw;
      smoothPitch = -0.06;
      prevSmoothYaw = smoothYaw;
      prevSmoothPitch = smoothPitch;
      audio.playJump();
      interactionFeedback = `Đang ngồi cabin cáp treo · ${st.nextLabel} (Xoay 360° ngắm cảnh)`;
      interactionTimer = 3.2;
      onCableRideUpdateRef.current?.({
        active: true,
        stationId: initialRide.stationId,
        fromStationName: initialRide.fromStationName,
        toStationName: initialRide.toStationName,
        progress01: initialRide.progress,
        altitudeMeters: initialRide.altitudeMeters,
        speedKmh: initialRide.speedKmh,
        elapsedSec: initialRide.elapsed,
        durationSec: initialRide.duration,
      });
      emitHudNow();
    };

    const teleportToSpot = (x: number, z: number, yaw: number, label: string) => {
      if (phaseRef.current !== 'playing') return;
      audio.unlock();
      if (cableRideState.active) {
        cableRideState = { ...cableRideState, active: false, progress: 0 };
        onCableRideUpdateRef.current?.(null);
      }
      if (tourVehicle.riderInside) {
        tourVehicle.riderInside = false;
        tourVehicle.autoDriving = false;
      }
      const surf = surfaceHeightAt(x, z, 4, layout.platforms);
      player = {
        ...player,
        x,
        y: surf.y,
        z,
        yaw,
        pitch: -0.04,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
        inWater: false,
        waterDepth: 0,
        eyeHeight: 1.66,
      };
      smoothYaw = yaw;
      smoothPitch = -0.04;
      prevSmoothYaw = smoothYaw;
      prevSmoothPitch = smoothPitch;
      audio.playJump();
      interactionFeedback = `Đã đến: ${label}`;
      interactionTimer = 2.6;
      emitHudNow();
    };

    const teleportToExactPose = (x: number, y: number, z: number, yaw: number) => {
      if (cableRideState.active) {
        cableRideState = { ...cableRideState, active: false, progress: 0 };
        onCableRideUpdateRef.current?.(null);
      }
      if (tourVehicle.riderInside) {
        tourVehicle.riderInside = false;
        tourVehicle.autoDriving = false;
      }
      const surf = surfaceHeightAt(x, z, 4, layout.platforms);
      const safeY = Number.isFinite(y) && y > surf.y - 0.5 ? y : surf.y;
      player = {
        ...player,
        x,
        y: safeY,
        z,
        yaw,
        pitch: -0.04,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
        inWater: false,
        waterDepth: 0,
        eyeHeight: 1.66,
      };
      smoothYaw = yaw;
      smoothPitch = -0.04;
      prevSmoothYaw = smoothYaw;
      prevSmoothPitch = smoothPitch;
      emitHudNow();
    };

    const setTimeOfDay = (minutes: number) => {
      forestScene.setTimeOfDay(minutes);
    };

    const playConsumeSfx = (kind: 'bag' | 'food' | 'drink') => {
      audio.unlock();
      if (kind === 'bag') audio.playBagAdd();
      else if (kind === 'food') audio.playEatCrunch();
      else audio.playDrinkSip();
    };

    const throwOrb = () => {
      if (phaseRef.current !== 'playing') return;
      if (throwCooldown > 0) return;
      throwCooldown = 0.22;
      audio.unlock();
      const orb = throwables[throwOrbHead];
      throwOrbHead = (throwOrbHead + 1) % throwables.length;

      const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
      const rightX = Math.cos(player.yaw);
      const rightZ = -Math.sin(player.yaw);
      const spawnAhead = settingsRef.current.cameraMode === 'fps' ? 0.95 : 1.05;
      orb.active = true;
      orb.ownerId = selfIdRef.current ?? 'local-self';
      orb.ownerName = playerNameRef.current;
      orb.splashed = false;
      orb.hitCooldown = 0;
      orb.life = 4.2;
      orb.x = player.x + rightX * 0.24 + fwd.x * spawnAhead;
      orb.y = player.y + player.eyeHeight - 0.14 + fwd.y * spawnAhead;
      orb.z = player.z + rightZ * 0.24 + fwd.z * spawnAhead;
      const launchSpeed = 22.0;
      orb.vx = fwd.x * launchSpeed + player.vx * 0.35;
      orb.vy = fwd.y * launchSpeed + 3.4;
      orb.vz = fwd.z * launchSpeed + player.vz * 0.35;

      forestScene.triggerLocalThrow();
      audio.playThrow();
      onThrowRockRef.current?.({
        x: orb.x,
        y: orb.y,
        z: orb.z,
        vx: orb.vx,
        vy: orb.vy,
        vz: orb.vz,
        yaw: player.yaw,
      });
    };

    const triggerJump = () => {
      if (phaseRef.current !== 'playing') return;
      audio.unlock();
      jumpJustPressed = true;
    };

    const applyMultiplayerSpawnOffset = (peerCount: number) => {
      if (peerCount <= 0) return;
      if (Math.hypot(player.x - layout.spawn.x, player.z - layout.spawn.z) > 2.2) return;
      const side = peerCount % 2 === 1 ? -1 : 1;
      const row = Math.floor((peerCount - 1) / 2);
      const rawZ = 72.5 - row * 1.6;
      const rawX = side * 1.3;
      const vehicleObb = getVehicleObbCollider(tourVehicle);
      const safePos = resolvePlayerCollision(
        rawX,
        player.y,
        rawZ,
        0.55,
        layout.colliders,
        layout.boxColliders,
        dynamicProps,
        vehicleObb,
      );
      const surf = surfaceHeightAt(safePos.x, safePos.z, 4, layout.platforms);
      player = {
        ...player,
        x: safePos.x,
        y: surf.y,
        z: safePos.z,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
      };
      onLocalPoseRef.current?.({
        x: player.x,
        y: player.y,
        z: player.z,
        yaw: player.yaw,
        pitch: player.pitch,
        vx: 0,
        vz: 0,
        grounded: true,
        inWater: false,
        crouching: false,
        ridingVehicle: false,
      });
    };

    const focusCanvas = () => {
      if (document.activeElement instanceof HTMLElement && document.activeElement !== canvas) {
        document.activeElement.blur();
      }
      canvas.focus({ preventScroll: true });
    };

    onControlsReadyRef.current?.({
      togglePointerLock,
      interactNearestAnimal,
      boardCableCar,
      skipCableCarRide,
      teleportToSpot,
      teleportToExactPose,
      setTimeOfDay,
      playConsumeSfx,
      toggleRideVehicle,
      throwOrb,
      triggerJump,
      applyMultiplayerSpawnOffset,
      focusCanvas,
    });

    let lastEmittedKeys = '';
    const emitKeys = () => {
      const vt = virtualTouchRef.current;
      const snap: ActiveKeysSnapshot = {
        w: heldCodes.has('KeyW') || heldCodes.has('ArrowUp') || vt.moveY > 0.25,
        a: heldCodes.has('KeyA') || heldCodes.has('ArrowLeft') || vt.moveX < -0.25,
        s: heldCodes.has('KeyS') || heldCodes.has('ArrowDown') || vt.moveY < -0.25,
        d: heldCodes.has('KeyD') || heldCodes.has('ArrowRight') || vt.moveX > 0.25,
        space: heldCodes.has('Space') || vt.jumpHeld,
        shift: heldCodes.has('ShiftLeft') || heldCodes.has('ShiftRight') || vt.sprint,
        crouch: crouchToggle || heldCodes.has('ControlLeft') || vt.crouch,
        dragging: isDragging || isPointerLocked,
      };
      const sig = `${snap.w}${snap.a}${snap.s}${snap.d}${snap.space}${snap.shift}${snap.crouch}${snap.dragging}`;
      if (sig !== lastEmittedKeys) {
        lastEmittedKeys = sig;
        onKeysRef.current(snap);
      }
    };

    const clearAllInputs = () => {
      heldCodes.clear();
      isDragging = false;
      rightMouseHeld = false;
      activePointerId = null;
      lookDeltaX = 0;
      lookDeltaY = 0;
      canvas.style.cursor = isPointerLocked ? 'none' : 'grab';
      emitKeys();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'playing') return;
      if (
        inputBlockedRef.current ||
        isTextInputTarget(e.target) ||
        isTextInputTarget(document.activeElement)
      ) {
        return;
      }
      if (e.code === 'KeyL' && !e.repeat) {
        e.preventDefault();
        togglePointerLock();
        return;
      }
      if (cableRideState.active) {
        if ((e.code === 'Space' || e.code === 'Escape' || e.code === 'KeyX') && !e.repeat) {
          e.preventDefault();
          skipCableCarRide();
        }
        return;
      }
      if (e.code === 'KeyX' && !e.repeat) {
        e.preventDefault();
        toggleRideVehicle();
        return;
      }
      if (e.code === 'KeyQ' && !e.repeat) {
        e.preventDefault();
        throwOrb();
        return;
      }
      if (e.code === 'KeyC' && !e.repeat) {
        e.preventDefault();
        crouchToggle = !crouchToggle;
        emitKeys();
        return;
      }
      if (e.code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        const nearSt = findNearestCableStation(player.x, player.z, 6.2);
        const nearSvc = findNearestServiceStation(player.x, player.z);
        const nearA = findNearestInteractableAnimal(animals, player.x, player.z, 3.6);
        const distV = Math.hypot(player.x - tourVehicle.x, player.z - tourVehicle.z);
        if (tourVehicle.riderInside) {
          toggleRideVehicle();
        } else if (nearSt) {
          boardCableCar();
        } else if (nearSvc && onOpenServiceStationRef.current) {
          if (document.pointerLockElement) document.exitPointerLock?.();
          onOpenServiceStationRef.current(nearSvc);
        } else if (nearA) {
          interactNearestAnimal('pet');
        } else if (distV < 5.0) {
          toggleRideVehicle();
        } else {
          interactNearestAnimal('pet');
        }
        return;
      }
      if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault();
        interactNearestAnimal('feed');
        return;
      }
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space' ||
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'ControlLeft' ||
        e.code === 'KeyV'
      ) {
        if (e.code === 'Space') {
          e.preventDefault();
          if (!e.repeat) jumpJustPressed = true;
        }
        heldCodes.add(e.code);
        audio.unlock();
        emitKeys();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (heldCodes.delete(e.code)) {
        emitKeys();
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isTextInputTarget(e.target)) {
        clearAllInputs();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      onCanvasInteractRef.current?.();
      focusCanvas();
      audio.unlock();

      if (e.button === 2) {
        rightMouseHeld = true;
        return;
      }
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      if (document.pointerLockElement === canvas && e.pointerType === 'mouse') {
        throwOrb();
        return;
      }

      if (
        settingsRef.current.pointerLockPreferred &&
        e.pointerType === 'mouse' &&
        document.pointerLockElement !== canvas
      ) {
        togglePointerLock();
      }

      isDragging = true;
      activePointerId = e.pointerId;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      canvas.style.cursor = isPointerLocked ? 'none' : 'grabbing';
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      emitKeys();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      const zoomingNow =
        rightMouseHeld || heldCodes.has('KeyV') || virtualTouchRef.current.zoomHeld;
      const sensScale = settingsRef.current.mouseSensitivity * (zoomingNow ? 0.55 : 1.0);

      if (document.pointerLockElement === canvas) {
        lookDeltaX += e.movementX * 0.0024 * sensScale;
        lookDeltaY += e.movementY * 0.0024 * sensScale;
        return;
      }

      if (!isDragging) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      const sensitivity = (e.pointerType === 'touch' ? 0.0055 : 0.0038) * sensScale;
      lookDeltaX += dx * sensitivity;
      lookDeltaY += dy * sensitivity;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2) {
        rightMouseHeld = false;
        return;
      }
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      isDragging = false;
      activePointerId = null;
      canvas.style.cursor = isPointerLocked ? 'none' : 'grab';
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      emitKeys();
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onPointerLockChange = () => {
      isPointerLocked = document.pointerLockElement === canvas;
      canvas.style.cursor = isPointerLocked ? 'none' : 'grab';
      emitKeys();
      emitHudNow();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      const msg = 'WebGL bị gián đoạn trên thiết bị này, đã tự chuyển sang bản đồ 2D siêu mượt.';
      if (onFallbackTo2DRef.current) onFallbackTo2DRef.current(msg);
      else onErrRef.current?.(msg);
    };

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer && !isSoftwareGl) {
        composer.setSize(w, h);
      }
      renderer.render(forestScene.scene, camera);
    });
    resizeObserver.observe(container);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('blur', clearAllInputs);
    document.addEventListener('visibilitychange', clearAllInputs);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('webglcontextlost', onContextLost);

    const lookTarget = new THREE.Vector3();
    const perfSizeVec = new THREE.Vector2();
    const prevInWaterFlags: boolean[] = new Array(dynamicProps.length).fill(false);
    const localHitTargetScratch: PlayerHitTarget[] = [
      { id: 'local-self', name: 'Explorer', x: 0, y: 0, z: 0, crouching: false },
    ];
    let frameId = 0;
    let disposed = false;
    let lastTimeMs = performance.now();
    let elapsedSec = 0;
    let lastHudEmitTime = 0;
    let lastPerfEmitTime = 0;
    let perfFrames = 0;
    let perfAccumMs = 0;
    let lowFpsStreak = 0;
    let suggested2DOnce = false;
    let lastPhase: GamePhase = phaseRef.current;
    let wasTrailerActive = trailerActiveRef.current;
    let trailerElapsed = 0;
    let trailerEndedNotified = false;
    let lastTrailerEmitTime = 0;
    let lastCableEmitTime = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    let lastMaliRenderMs = 0;
    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const targetInterval = getOptimizedFrameIntervalMs(activeMaliLegacy);
      if (targetInterval > 0 && nowMs - lastMaliRenderMs < targetInterval) {
        frameId = requestAnimationFrame(tick);
        return;
      }
      lastMaliRenderMs = nowMs;
      const frameDeltaMs = nowMs - lastTimeMs;
      lastTimeMs = nowMs;
      const rawDt = frameDeltaMs / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      perfFrames += 1;
      perfAccumMs += frameDeltaMs;
      if (nowMs - lastPerfEmitTime > 450 && perfFrames > 0) {
        const avgMs = perfAccumMs / perfFrames;
        const measuredFps = Math.max(1, Math.round(1000 / Math.max(1, avgMs)));
        renderer.getDrawingBufferSize(perfSizeVec);
        onPerfRef.current({
          fps: measuredFps,
          frameTimeMs: Math.round(avgMs),
          renderWidth: perfSizeVec.x,
          renderHeight: perfSizeVec.y,
          drawCalls: renderer.info.render.calls,
          gpuName,
          textureResolutionPx: currentTexRes,
          isSoftwareGl,
          mode: '3d',
        });

        // Automatic lag protection for old phones / weak PCs (rescues from 1 FPS)
        if (phaseRef.current === 'playing' && !isSoftwareGl) {
          const decision = evaluateAdaptiveQuality({
            avgFps: measuredFps,
            currentScale: settingsRef.current.renderScale,
            lowFpsStreak,
            isUltraLow: activeUltraLow,
            isSoftwareGl,
            autoQualityEnabled: settingsRef.current.autoQuality,
          });
          lowFpsStreak = decision.nextStreak;
          if (decision.action === 'switch-ultralow') {
            onAutoDowngradeRef.current?.(
              'ultralow',
              decision.nextScale,
              'Phát hiện máy yếu (<20 FPS), đã tự chuyển sang chế độ Siêu nhẹ để mượt hơn.',
            );
          } else if (decision.action === 'lower-scale') {
            onAutoDowngradeRef.current?.(
              'ultralow',
              decision.nextScale,
              `Đã tự giảm độ phân giải xuống ${decision.nextScale}× để tăng FPS.`,
            );
          } else if (decision.action === 'suggest-2d' && !suggested2DOnce) {
            suggested2DOnce = true;
            onSuggest2DRef.current?.();
          }
        }

        lastPerfEmitTime = nowMs;
        perfFrames = 0;
        perfAccumMs = 0;
      }

      const currentPhase = phaseRef.current;
      if (currentPhase !== lastPhase) {
        if (currentPhase !== 'playing') {
          clearAllInputs();
        } else {
          smoothYaw = player.yaw;
          smoothPitch = player.pitch;
          prevSmoothYaw = smoothYaw;
          prevSmoothPitch = smoothPitch;
          emitHudNow();
        }
        lastPhase = currentPhase;
      }

      if (currentPhase !== 'paused') {
        elapsedSec += dt;
      }

      if (interactionTimer > 0) {
        interactionTimer = Math.max(0, interactionTimer - dt);
        if (interactionTimer === 0) interactionFeedback = null;
      }
      if (throwCooldown > 0) {
        throwCooldown = Math.max(0, throwCooldown - dt);
      }
      if (hitShakeTimer > 0) {
        hitShakeTimer = Math.max(0, hitShakeTimer - dt);
      }
      if (recentLocalBonkCooldown > 0) {
        recentLocalBonkCooldown = Math.max(0, recentLocalBonkCooldown - dt);
      }

      if (currentPhase === 'title') {
        const tourAngle = elapsedSec * 0.14;
        const tourX = -10 + Math.sin(tourAngle) * 32;
        const tourZ = 64 - Math.cos(tourAngle * 0.7) * 26;
        const surf = surfaceHeightAt(tourX, tourZ, 4, layout.platforms);
        const tourY = Math.max(surf.y + 8.5, 11.5) + Math.sin(elapsedSec * 0.35) * 1.2;
        camera.position.set(tourX, tourY, tourZ);

        lookTarget.set(
          -2 + Math.sin(elapsedSec * 0.18) * 12,
          9.2 + Math.cos(elapsedSec * 0.22) * 2.5,
          -22,
        );
        camera.lookAt(lookTarget);

        stepDynamicProps(
          dynamicProps,
          { x: -999, y: -999, z: -999, vx: 0, vz: 0 },
          dt,
          layout.colliders,
          layout.platforms,
          elapsedSec,
        );
        stepWildlife(animals, -999, -999, dt, layout.colliders, elapsedSec);
        forestScene.updateDynamicElements(
          elapsedSec,
          dt,
          dynamicProps,
          animals,
          player,
          false,
          tourVehicle,
          throwables,
          null,
          remoteThrowables,
        );
        forestScene.syncRemotePlayers(remoteTargetsRef.current, dt, elapsedSec);
      } else if (currentPhase === 'playing') {
        const isTrailerNow = trailerActiveRef.current;
        if (isTrailerNow !== wasTrailerActive) {
          wasTrailerActive = isTrailerNow;
          if (isTrailerNow) {
            trailerElapsed = 0;
            trailerEndedNotified = false;
            clearAllInputs();
            if (document.pointerLockElement === canvas) {
              try {
                document.exitPointerLock();
              } catch {
                // Ignore
              }
            }
            if (cableRideState.active) {
              cableRideState = { ...cableRideState, active: false, progress: 0 };
              onCableRideUpdateRef.current?.(null);
            }
            if (tourVehicle.riderInside) {
              tourVehicle.riderInside = false;
              tourVehicle.autoDriving = false;
            }
            audio.unlock();
          } else {
            const surf = surfaceHeightAt(player.x, player.z, player.y + 0.8, layout.platforms, dynamicProps);
            player = {
              ...player,
              y: surf.y,
              vx: 0,
              vy: 0,
              vz: 0,
              grounded: true,
              pitch: -0.02,
            };
            smoothYaw = player.yaw;
            smoothPitch = player.pitch;
            prevSmoothYaw = smoothYaw;
            prevSmoothPitch = smoothPitch;
            onTrailerUpdateRef.current?.(null);
            emitHudNow();
          }
        }

        if (isTrailerNow) {
          trailerElapsed += dt;
          const progress01 = Math.min(1, trailerElapsed / HIKING_TRAILER_DURATION_SEC);
          const sample = evaluateHikingTrailer(progress01);
          const atSummitEnd = progress01 >= 1;

          player = {
            ...player,
            x: sample.x,
            y: sample.y,
            z: sample.z,
            yaw: sample.yaw,
            pitch: -0.06,
            vx: atSummitEnd ? 0 : sample.vx,
            vz: atSummitEnd ? 0 : sample.vz,
            vy: 0,
            grounded: true,
            inWater: false,
            waterDepth: 0,
            surface: 'stone',
            sprinting: !atSummitEnd && progress01 > 0.2 && progress01 < 0.88,
            crouching: false,
            stepDistance: atSummitEnd ? Math.floor(HIKING_TRAILER_DURATION_SEC * 3.15) : trailerElapsed * 3.15,
            justJumped: false,
            justLanded: false,
            justEnteredWater: false,
          };

          stepTourVehicle(tourVehicle, dt, false);
          stepDynamicProps(
            dynamicProps,
            { x: player.x, y: player.y, z: player.z, vx: player.vx, vz: player.vz },
            dt,
            layout.colliders,
            layout.platforms,
            elapsedSec,
            layout.boxColliders,
          );
          stepWildlife(animals, player.x, player.z, dt, layout.colliders, elapsedSec, layout.boxColliders);

          audio.updateFootstepsAndBirds(player.stepDistance, !atSummitEnd, 'stone', elapsedSec);

          // Cinematic third-person orbiting & climbing tracking camera
          const camAngle = sample.yaw + sample.cameraSideRad;
          const desiredCamX = sample.x + Math.sin(camAngle) * sample.cameraDist;
          const desiredCamZ = sample.z + Math.cos(camAngle) * sample.cameraDist;
          const desiredCamY = sample.y + sample.cameraHeight;
          const safeCam = resolveCameraObstruction(
            sample.x,
            sample.y + 1.45,
            sample.z,
            desiredCamX,
            desiredCamY,
            desiredCamZ,
            layout.colliders,
            layout.boxColliders,
            0.35,
          );
          camera.position.set(safeCam.x, safeCam.y, safeCam.z);
          lookTarget.set(
            sample.x - Math.sin(sample.yaw) * 2.2,
            sample.y + (progress01 > 0.85 ? 2.15 : 1.38),
            sample.z - Math.cos(sample.yaw) * 2.2,
          );
          camera.lookAt(lookTarget);

          const trailerFov = 58;
          if (Math.abs(camera.fov - trailerFov) > 0.05) {
            camera.fov = trailerFov;
            camera.updateProjectionMatrix();
          }
          if (motionBlurPass) {
            (motionBlurPass.uniforms['uVelocity'].value as THREE.Vector2).set(0, 0);
          }

          forestScene.updateDynamicElements(
            elapsedSec,
            dt,
            dynamicProps,
            animals,
            player,
            true,
            tourVehicle,
            throwables,
            null,
            remoteThrowables,
          );
          forestScene.syncRemotePlayers(remoteTargetsRef.current, dt, elapsedSec);

          onLocalPoseRef.current?.({
            x: player.x,
            y: player.y,
            z: player.z,
            yaw: player.yaw,
            pitch: player.pitch,
            vx: player.vx,
            vz: player.vz,
            grounded: true,
            inWater: false,
            crouching: false,
            ridingVehicle: false,
          });

          if (nowMs - lastTrailerEmitTime > 120) {
            lastTrailerEmitTime = nowMs;
            onTrailerUpdateRef.current?.({
              active: true,
              progress01,
              altitudeMeters: sample.altitudeMeters,
              stageTitle: sample.stageTitle,
              stageSubtitle: sample.stageSubtitle,
              elapsedSec: Math.min(HIKING_TRAILER_DURATION_SEC, trailerElapsed),
              durationSec: HIKING_TRAILER_DURATION_SEC,
            });
          }
          if (nowMs - lastHudEmitTime > 120) {
            lastHudEmitTime = nowMs;
            emitHudNow();
          }

          if (trailerElapsed >= HIKING_TRAILER_DURATION_SEC + 1.4 && !trailerEndedNotified) {
            trailerEndedNotified = true;
            onTrailerEndRef.current?.();
          }
        } else {
        const vt = virtualTouchRef.current;
        const sprintActive =
          heldCodes.has('ShiftLeft') || heldCodes.has('ShiftRight') || vt.sprint;
        const crouchActive = crouchToggle || heldCodes.has('ControlLeft') || vt.crouch;

        const input: PlayerInput = {
          forward: heldCodes.has('KeyW') || heldCodes.has('ArrowUp') || vt.moveY > 0.25,
          backward: heldCodes.has('KeyS') || heldCodes.has('ArrowDown') || vt.moveY < -0.25,
          left: heldCodes.has('KeyA') || heldCodes.has('ArrowLeft') || vt.moveX < -0.25,
          right: heldCodes.has('KeyD') || heldCodes.has('ArrowRight') || vt.moveX > 0.25,
          sprint: sprintActive,
          crouch: crouchActive,
          jumpHeld: heldCodes.has('Space') || vt.jumpHeld,
          jumpJustPressed,
          lookDeltaX,
          lookDeltaY,
        };
        jumpJustPressed = false;
        lookDeltaX = 0;
        lookDeltaY = 0;

        // Step Sightseeing Tour Buggy (only boost/brake when rider is inside!)
        const prevVehicleYaw = tourVehicle.yaw;
        stepTourVehicle(
          tourVehicle,
          dt,
          tourVehicle.riderInside && (input.forward || sprintActive),
          tourVehicle.riderInside && input.backward,
        );
        audio.updateVehicleHum(tourVehicle.speed, tourVehicle.riderInside, elapsedSec);
        const vehicleObb = getVehicleObbCollider(tourVehicle);

        for (let i = 0; i < dynamicProps.length; i++) {
          prevInWaterFlags[i] = dynamicProps[i].inWater;
        }
        stepDynamicProps(
          dynamicProps,
          {
            x: tourVehicle.riderInside ? tourVehicle.x : player.x,
            y: tourVehicle.riderInside ? tourVehicle.y : player.y,
            z: tourVehicle.riderInside ? tourVehicle.z : player.z,
            vx: tourVehicle.riderInside ? Math.sin(tourVehicle.yaw) * tourVehicle.speed : player.vx,
            vz: tourVehicle.riderInside ? Math.cos(tourVehicle.yaw) * tourVehicle.speed : player.vz,
          },
          dt,
          layout.colliders,
          layout.platforms,
          elapsedSec,
          layout.boxColliders,
        );
        for (let i = 0; i < dynamicProps.length; i++) {
          if (!prevInWaterFlags[i] && dynamicProps[i].inWater) {
            forestScene.spawnWaterSplash(
              dynamicProps[i].x,
              WATER_SURFACE_Y,
              dynamicProps[i].z,
              18,
              true,
            );
            audio.playWaterSplash(0.18);
          }
        }

        // Build remote player hitbox targets without allocations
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

        // Step Local Throwable Rocks
        const throwEvents = stepThrowables(
          throwables,
          dt,
          layout.colliders,
          dynamicProps,
          layout.boxColliders,
          hitTargetsScratch,
        );
        for (const ev of throwEvents) {
          if (ev.kind === 'water') {
            forestScene.spawnWaterSplash(ev.x, ev.y, ev.z, 16, true);
            audio.playWaterSplash(0.15);
          } else if (ev.kind === 'player-hit' && ev.targetId && ev.targetName) {
            forestScene.spawnRockHitFx(ev.x, ev.y, ev.z, true);
            forestScene.triggerRemotePlayerHit(ev.targetId);
            audio.playRockBonk();
            rockHitsLanded += 1;
            interactionFeedback = `🪨 Ném đá trúng ${ev.targetName}!`;
            interactionTimer = 2.5;
            onRockHitRef.current?.({
              targetId: ev.targetId,
              targetName: ev.targetName,
              x: ev.x,
              y: ev.y,
              z: ev.z,
            });
            emitHudNow();
          } else {
            forestScene.spawnRockHitFx(ev.x, ev.y, ev.z, false);
            audio.playImpact();
          }
        }

        // Step Remote Players' Throwable Rocks against environment & local player (zero-GC)
        localHitTargetScratch[0].id = selfIdRef.current ?? 'local-self';
        localHitTargetScratch[0].name = playerNameRef.current;
        localHitTargetScratch[0].x = player.x;
        localHitTargetScratch[0].y = player.y;
        localHitTargetScratch[0].z = player.z;
        localHitTargetScratch[0].crouching = player.crouching;
        const remoteThrowEvents = stepThrowables(
          remoteThrowables,
          dt,
          layout.colliders,
          dynamicProps,
          layout.boxColliders,
          localHitTargetScratch,
        );
        for (const ev of remoteThrowEvents) {
          if (ev.kind === 'water') {
            forestScene.spawnWaterSplash(ev.x, ev.y, ev.z, 14, true);
            audio.playWaterSplash(0.12);
          } else if (ev.kind === 'player-hit') {
            forestScene.spawnRockHitFx(ev.x, ev.y, ev.z, true);
            applySelfRockBonk(ev.ownerName || 'Bạn chơi', ev.vx, ev.vz);
          } else {
            forestScene.spawnRockHitFx(ev.x, ev.y, ev.z, false);
          }
        }

        if (tourVehicle.riderInside) {
          // Rider sits comfortably on panoramic rear deck with 360° free look & gentle heading follow
          let dVehYaw = tourVehicle.yaw - prevVehicleYaw;
          while (dVehYaw > Math.PI) dVehYaw -= Math.PI * 2;
          while (dVehYaw < -Math.PI) dVehYaw += Math.PI * 2;
          const nextYaw = player.yaw + dVehYaw - input.lookDeltaX;
          const nextPitch = Math.max(-0.95, Math.min(0.95, player.pitch - input.lookDeltaY));
          const seatBackDist = -0.88;
          const rx = tourVehicle.x + Math.sin(tourVehicle.yaw) * seatBackDist;
          const rz = tourVehicle.z + Math.cos(tourVehicle.yaw) * seatBackDist;
          player = {
            ...player,
            x: rx,
            y: tourVehicle.y + 0.50,
            z: rz,
            vx: Math.sin(tourVehicle.yaw) * tourVehicle.speed,
            vz: Math.cos(tourVehicle.yaw) * tourVehicle.speed,
            yaw: nextYaw,
            pitch: nextPitch,
            grounded: true,
            inWater: false,
            waterDepth: 0,
            sprinting: false,
            crouching: false,
            eyeHeight: 1.15,
            stamina: Math.min(100, player.stamina + 25 * dt),
            justJumped: false,
            justLanded: false,
            justEnteredWater: false,
          };
        } else if (cableRideState.active) {
          const nextElapsed = cableRideState.elapsed + dt;
          const nextSample = evaluateCableCarRide(
            cableRideState.stationId,
            nextElapsed,
            cableRideState.duration,
          );
          cableRideState = nextSample;
          const nextYaw = player.yaw - input.lookDeltaX;
          const nextPitch = Math.max(-0.95, Math.min(1.05, player.pitch - input.lookDeltaY));

          player = {
            ...player,
            x: nextSample.x,
            y: nextSample.cabinFloorY,
            z: nextSample.z,
            vx: 0,
            vz: 0,
            vy: 0,
            yaw: nextYaw,
            pitch: nextPitch,
            grounded: true,
            inWater: false,
            waterDepth: 0,
            sprinting: false,
            crouching: false,
            eyeHeight: 0.96,
            stamina: Math.min(100, player.stamina + 30 * dt),
            justJumped: false,
            justLanded: false,
            justEnteredWater: false,
          };

          if (nowMs - lastCableEmitTime > 120) {
            lastCableEmitTime = nowMs;
            onCableRideUpdateRef.current?.({
              active: true,
              stationId: nextSample.stationId,
              fromStationName: nextSample.fromStationName,
              toStationName: nextSample.toStationName,
              progress01: nextSample.progress,
              altitudeMeters: nextSample.altitudeMeters,
              speedKmh: nextSample.speedKmh,
              elapsedSec: nextSample.elapsed,
              durationSec: nextSample.duration,
            });
          }

          if (!nextSample.active) {
            finishCableCarRide(false);
          }
        } else {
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

          if (player.waterDepth > 0.62) {
            crouchToggle = false;
          }
          if (player.justEnteredWater) {
            forestScene.spawnWaterSplash(player.x, WATER_SURFACE_Y, player.z, 22, true);
            audio.playWaterSplash(0.22);
          }
          if (player.justJumped) {
            audio.playJump();
          }
          if (player.justLanded) {
            audio.playLanding(player.surface);
            landingDip = Math.min(0.14, player.landingSpeed * 0.015);
          }
          audio.updateFootstepsAndBirds(
            player.stepDistance,
            player.grounded,
            player.surface,
            elapsedSec,
          );
        }
        audio.updateWind(
          elevationToAltitudeMeters(Math.max(player.y, groundHeightAt(player.x, player.z))),
          elapsedSec,
        );

        stepWildlife(
          animals,
          player.x,
          player.z,
          dt,
          layout.colliders,
          elapsedSec,
          layout.boxColliders,
          vehicleObb,
        );

        const rotLerp = 1 - Math.exp(-26 * dt);
        smoothYaw += (player.yaw - smoothYaw) * rotLerp;
        smoothPitch += (player.pitch - smoothPitch) * rotLerp;
        landingDip *= Math.exp(-12 * dt);

        // Dynamic FPS FOV (ADS Zoom vs Sprint boost)
        const zoomingNow =
          rightMouseHeld || heldCodes.has('KeyV') || virtualTouchRef.current.zoomHeld;
        const speedMag = Math.hypot(player.vx, player.vz);
        const targetFov = zoomingNow
          ? 34
          : player.sprinting || (tourVehicle.riderInside && tourVehicle.speed > 9)
            ? 73
            : 64;
        currentFov += (targetFov - currentFov) * (1 - Math.exp(-12 * dt));
        if (Math.abs(camera.fov - currentFov) > 0.05) {
          camera.fov = currentFov;
          camera.updateProjectionMatrix();
        }

        const bobWeight =
          !tourVehicle.riderInside && !cableRideState.active && player.grounded
            ? Math.min(1, speedMag / 5.2)
            : 0;
        const climbSlopeBoost = !tourVehicle.riderInside && !cableRideState.active && player.grounded && player.y > 1.2 ? 1.28 : 1.0;
        const swimBob = player.waterDepth > 0.6 ? Math.sin(elapsedSec * 3.1) * 0.055 : 0;
        const headBobY =
          Math.sin(player.stepDistance * 3.1) * (player.sprinting ? 0.056 : 0.04) * climbSlopeBoost * bobWeight +
          swimBob;
        const headBobX = Math.cos(player.stepDistance * 1.55) * 0.022 * bobWeight;

        const minSwimEyeY = WATER_SURFACE_Y + 0.42;
        const anchorY = cableRideState.active
          ? player.y + 0.96
          : player.inWater
            ? Math.max(minSwimEyeY, player.y + player.eyeHeight)
            : player.y + player.eyeHeight;

        const spectateId = spectatingTargetIdRef.current;
        const spectateEntry = spectateId ? remoteTargetsRef.current.get(spectateId) : undefined;
        const camMode = settingsRef.current.cameraMode;
        // Never render own avatar hat/head in FPS mode or when Admin is spectating another player
        const showAvatar = camMode !== 'fps' && !spectateEntry;

        const hitWobble = hitShakeTimer > 0 ? Math.sin(hitShakeTimer * 42) * 0.045 * (hitShakeTimer / 0.35) : 0;

        if (spectateEntry) {
          const sp = spectateEntry.target;
          const specEyeY = sp.y + (sp.crouching ? 1.25 : 1.75);
          const orbitYaw = smoothYaw;
          const orbitPitch = Math.max(-0.85, Math.min(0.45, smoothPitch - 0.14));
          const fwdX = -Math.sin(orbitYaw) * Math.cos(orbitPitch);
          const fwdY = Math.sin(orbitPitch);
          const fwdZ = -Math.cos(orbitYaw) * Math.cos(orbitPitch);
          const backDist = 4.6;
          const desiredX = sp.x - fwdX * backDist;
          const desiredY = specEyeY - fwdY * backDist + 0.75;
          const desiredZ = sp.z - fwdZ * backDist;
          const safeCam = resolveCameraObstruction(
            sp.x,
            specEyeY,
            sp.z,
            desiredX,
            desiredY,
            desiredZ,
            layout.colliders,
            layout.boxColliders,
            0.35,
          );
          camera.position.set(safeCam.x, safeCam.y, safeCam.z);
          lookTarget.set(sp.x, specEyeY + 0.15, sp.z);
          camera.lookAt(lookTarget);
        } else if (camMode === 'fps') {
          camera.position.set(
            player.x + Math.cos(smoothYaw) * headBobX,
            anchorY + headBobY - landingDip,
            player.z - Math.sin(smoothYaw) * headBobX,
          );
          camera.rotation.set(smoothPitch + hitWobble * 0.5, smoothYaw, hitWobble, 'YXZ');
        } else {
          const ridingCab = tourVehicle.riderInside || cableRideState.active;
          const backDist =
            camMode === 'tps-near'
              ? ridingCab
                ? 4.6
                : 2.95
              : ridingCab
                ? 7.2
                : 5.4;
          const rightOff = camMode === 'tps-near' && !ridingCab ? 0.56 : 0;
          const upOff = camMode === 'tps-near' ? 0.42 : 1.18;

          const fwdX = -Math.sin(smoothYaw) * Math.cos(smoothPitch);
          const fwdY = Math.sin(smoothPitch);
          const fwdZ = -Math.cos(smoothYaw) * Math.cos(smoothPitch);
          const rX = Math.cos(smoothYaw);
          const rZ = -Math.sin(smoothYaw);

          const desiredX = player.x - fwdX * backDist + rX * rightOff;
          const desiredY = anchorY - fwdY * backDist + upOff;
          const desiredZ = player.z - fwdZ * backDist + rZ * rightOff;

          const safeCam = resolveCameraObstruction(
            player.x,
            anchorY,
            player.z,
            desiredX,
            desiredY,
            desiredZ,
            layout.colliders,
            layout.boxColliders,
            0.34,
          );
          camera.position.set(safeCam.x, safeCam.y, safeCam.z);
          camera.rotation.set(smoothPitch, smoothYaw, 0, 'YXZ');
        }

        // Update Motion Blur Shader Velocity
        if (motionBlurPass && !activeLowSpec && settingsRef.current.motionBlur !== 'off') {
          const yawDelta = smoothYaw - prevSmoothYaw;
          const pitchDelta = smoothPitch - prevSmoothPitch;
          const mbStrength = settingsRef.current.motionBlur === 'strong' ? 0.95 : 0.42;
          const forwardBlur =
            Math.max(0, (speedMag - 4.5) / SPRINT_SPEED) * 0.008 * mbStrength;
          const vx = Math.max(-0.028, Math.min(0.028, yawDelta * 0.45 * mbStrength));
          const vy = Math.max(
            -0.024,
            Math.min(0.024, -pitchDelta * 0.45 * mbStrength - forwardBlur),
          );
          (motionBlurPass.uniforms['uVelocity'].value as THREE.Vector2).set(vx, vy);
        } else if (motionBlurPass) {
          (motionBlurPass.uniforms['uVelocity'].value as THREE.Vector2).set(0, 0);
        }
        prevSmoothYaw = smoothYaw;
        prevSmoothPitch = smoothPitch;

        forestScene.updateDynamicElements(
          elapsedSec,
          dt,
          dynamicProps,
          animals,
          player,
          showAvatar,
          tourVehicle,
          throwables,
          cableRideState.active ? cableRideState : null,
          remoteThrowables,
        );
        forestScene.syncRemotePlayers(remoteTargetsRef.current, dt, elapsedSec);

        onLocalPoseRef.current?.({
          x: player.x,
          y: player.y,
          z: player.z,
          yaw: player.yaw,
          pitch: player.pitch,
          vx: player.vx,
          vz: player.vz,
          grounded: player.grounded,
          inWater: player.inWater,
          crouching: player.crouching,
          ridingVehicle: tourVehicle.riderInside,
        });

        if (nowMs - lastHudEmitTime > (activeLowSpec ? 160 : 125)) {
          lastHudEmitTime = nowMs;
          emitHudNow();
        }
        }
      } else if (motionBlurPass) {
        (motionBlurPass.uniforms['uVelocity'].value as THREE.Vector2).set(0, 0);
      }

      const needComposer =
        !isSoftwareGl &&
        !activeLowSpec &&
        composer &&
        ((settingsRef.current.bloomEnabled && settingsRef.current.lightingEngine === 'ue5') ||
          settingsRef.current.motionBlur !== 'off');

      if (needComposer && composer) {
        composer.render();
      } else {
        renderer.render(forestScene.scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('blur', clearAllInputs);
      document.removeEventListener('visibilitychange', clearAllInputs);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
      composer?.dispose();
      audio.dispose();
      forestScene.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full" />;
}
