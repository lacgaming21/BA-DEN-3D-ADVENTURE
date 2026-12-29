import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Car,
  ChevronDown,
  Compass,
  Film,
  Hand,
  Heart,
  Lock,
  MapPin,
  Monitor,
  Mountain,
  Pause,
  RotateCcw,
  Save,
  ShieldAlert,
  Sliders,
  Smartphone,
  Sparkles,
  Store,
  Unlock,
  Utensils,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import {
  ForestViewport,
  type ActiveKeysSnapshot,
  type CableRideHud,
  type GamePhase,
  type HikingTrailerHud,
  type HudTelemetry,
  type ViewportControlHandle,
} from './components/ForestViewport';
import { KeyGuideCorner } from './components/KeyGuideCorner';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  GraphicsSettingsModal,
  INITIAL_WEBGL_PROBE,
  applyQualityPreset,
  type CameraViewMode,
  type GraphicsSettings,
  type PerformanceTelemetry,
  type QualityPreset,
} from './components/GraphicsSettingsModal';
import { Lite2DViewport } from './components/Lite2DViewport';
import { MobileTouchControls, type VirtualTouchInput } from './components/MobileTouchControls';
import { WelcomeLoadingModal } from './components/WelcomeLoadingModal';
import { MultiplayerHud } from './components/MultiplayerHud';
import { QuickChatBox } from './components/QuickChatBox';
import { WhatsNewModal } from './components/WhatsNewModal';
import {
  AdminControlRoomModal,
  type AuthSessionState,
} from './components/AdminControlRoomModal';
import {
  AdminRoomViewport,
  type AdminRoomControlHandle,
  type AdminRoomHudTelemetry,
} from './components/AdminRoomViewport';
import {
  ROOM_ADMIN_PC,
  ROOM_NUI_BA_DEN,
  hasAdminAccess,
  isOwnerRole,
  type AdminComputerInfo,
} from './multiplayer/protocol';
import { useMultiplayerClient } from './multiplayer/useMultiplayerClient';
import { StoryIntroOverlay } from './components/StoryIntroOverlay';
import { SaveSlotsModal } from './components/SaveSlotsModal';
import { SurvivalHud } from './components/SurvivalHud';
import { Minimap } from './components/Minimap';
import { ServiceStationModal } from './components/ServiceStationModal';
import { InventoryModal } from './components/InventoryModal';
import {
  ConsumeEffectOverlay,
  type ActiveConsumeEffect,
} from './components/ConsumeEffectOverlay';
import { RestTrailerOverlay } from './components/RestTrailerOverlay';
import {
  addItemToInventory,
  canAddInventoryItem,
  consumeInventoryItem,
  dropInventoryItem,
  getTotalInventoryCount,
  sanitizeInventory,
  type InventoryItemEntry,
} from './world/inventorySystem';
import type {
  RestTrailerKind,
  RestTrailerParticipant,
} from './world/restTrailerTimeline';
import {
  DEFAULT_MONEY_VND,
  DEFAULT_START_TIME_MINUTES,
  createNewSaveRecord,
  formatVnd,
  loadSaveSlotsFromStorage,
  removeSaveSlot,
  upsertSaveSlot,
  writeSaveSlotsToStorage,
  type SaveSlotIndex,
  type SaveSlotList,
} from './world/saveSystem';
import {
  applyKnockoutRespawn,
  applyServicePurchase,
  stepSurvivalAndClock,
  type SurvivalState,
} from './world/survivalAndEconomy';
import {
  findNearestRestRespawn,
  type ServiceMenuItem,
  type ServiceStationDef,
} from './world/serviceStations';

function isTextInputActive(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

const EMPTY_KEYS: ActiveKeysSnapshot = {
  w: false,
  a: false,
  s: false,
  d: false,
  space: false,
  shift: false,
  crouch: false,
  dragging: false,
};

const INITIAL_HUD: HudTelemetry = {
  zoneName: 'Cổng Khu Du Lịch Núi Bà Đen',
  cardinal: 'Bắc',
  altitudeMeters: 35,
  x: 0,
  z: 75,
  yaw: 0,
  grounded: true,
  inWater: false,
  swimming: false,
  sprinting: false,
  crouching: false,
  zooming: false,
  stamina: 100,
  crosshairSpread: 0.28,
  pointerLocked: false,
  nearestAnimal: null,
  nearStation: null,
  nearServiceStation: null,
  nearVehicle: false,
  ridingVehicle: false,
  vehicleSpeedKmh: 0,
  interactionFeedback: null,
  rockHitsLanded: 0,
  rockHitsTaken: 0,
  cableRide: null,
};

const INITIAL_PERF: PerformanceTelemetry = {
  fps: 60,
  frameTimeMs: 16,
  renderWidth: 1280,
  renderHeight: 720,
  drawCalls: 0,
  gpuName: 'WebGL2 GPU',
  textureResolutionPx: 256,
  isSoftwareGl: false,
};

const CAMERA_LABEL: Record<CameraViewMode, string> = {
  fps: 'Góc 1',
  'tps-near': 'Vai 3',
  'tps-wide': 'Xa 3',
};

const PRESET_LABEL: Record<QualityPreset, string> = {
  canvas2d: '2D · Ko WebGL',
  ultralow: 'Mali ≤T830',
  win7: 'Win 7 · FPS Cao',
  performance: 'Mượt (FPS)',
  balanced: 'Cân bằng',
  ue5: 'UE5 / Lumen',
  ultra64x: '64x + DLSS 5',
};

const QUICK_SPOTS = [
  { id: 'gate', label: 'Cổng Núi Bà Đen & Nhà Ga', x: 0, z: 75, yaw: 0 },
  { id: 'station', label: 'Ga Cáp Treo Bà Đen', x: 0, z: 48.5, yaw: 0 },
  { id: 'heritage', label: 'Khu Di Tích Lịch Sử Việt Nam', x: -21, z: 51, yaw: Math.PI * 0.35 },
  { id: 'lake', label: 'Hồ Thủy Dương & Cầu Gỗ', x: 16, z: 25, yaw: -Math.PI * 0.5 },
  { id: 'chua-ba', label: 'Chùa Bà (Linh Sơn Tự)', x: 27, z: -3.5, yaw: -0.18 },
  { id: 'summit', label: 'Đỉnh 986m · Tượng Phật Bà', x: -4, z: -39, yaw: 0.04 },
] as const;

export default function App() {
  const [phase, setPhase] = useState<GamePhase>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'playing';
    }
    return 'title';
  });
  const [muted, setMuted] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [activeKeys, setActiveKeys] = useState<ActiveKeysSnapshot>(EMPTY_KEYS);
  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [perf, setPerf] = useState<PerformanceTelemetry>(INITIAL_PERF);
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(
    DEFAULT_GRAPHICS_SETTINGS,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<'all' | 'sound' | 'graphics'>('all');
  const [zoneMenuOpen, setZoneMenuOpen] = useState(false);
  const [guideCollapsed, setGuideCollapsed] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [trailerActive, setTrailerActive] = useState(false);
  const [trailerInfo, setTrailerInfo] = useState<HikingTrailerHud | null>(null);
  const [cableRideInfo, setCableRideInfo] = useState<CableRideHud | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);
  const [fallback2DReason, setFallback2DReason] = useState<string | null>(() =>
    INITIAL_WEBGL_PROBE.available
      ? null
      : 'Thiết bị không hỗ trợ WebGL, đã tự mở chế độ 2D siêu mượt.',
  );
  const [perfNotice, setPerfNotice] = useState<string | null>(null);
  const [suggest2D, setSuggest2D] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSessionState | null>(null);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [spectatingPeerId, setSpectatingPeerId] = useState<string | null>(null);
  const [adminHud, setAdminHud] = useState<AdminRoomHudTelemetry | null>(null);
  const [saveSlots, setSaveSlots] = useState<SaveSlotList>(() => loadSaveSlotsFromStorage());
  const [activeSlotIndex, setActiveSlotIndex] = useState<SaveSlotIndex | null>(null);
  const [saveModalMode, setSaveModalMode] = useState<'new' | 'continue' | null>(null);
  const [storyIntroOpen, setStoryIntroOpen] = useState(false);
  const hasSeenOpeningTrailerRef = useRef<boolean>(false);
  const [activeServiceStation, setActiveServiceStation] = useState<ServiceStationDef | null>(null);
  const [inventory, setInventory] = useState<InventoryItemEntry[]>([]);
  const inventoryRef = useRef<InventoryItemEntry[]>(inventory);
  inventoryRef.current = inventory;
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [consumeEffect, setConsumeEffect] = useState<ActiveConsumeEffect | null>(null);
  const consumeEffectSeqRef = useRef(0);
  const [activeRestTrailer, setActiveRestTrailer] = useState<{
    kind: RestTrailerKind;
    startTimeMinutes: number;
    targetTimeMinutes: number;
    participants: RestTrailerParticipant[];
  } | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [survival, setSurvival] = useState<SurvivalState>(() => ({
    hp: 100,
    hunger: 100,
    thirst: 100,
    money: DEFAULT_MONEY_VND,
    timeOfDayMinutes: DEFAULT_START_TIME_MINUTES,
    dayNumber: 1,
  }));
  const survivalRef = useRef<SurvivalState>(survival);
  survivalRef.current = survival;
  const activeKeysRef = useRef<ActiveKeysSnapshot>(activeKeys);
  activeKeysRef.current = activeKeys;
  const hudRef = useRef<HudTelemetry>(hud);
  hudRef.current = hud;
  const pendingLoadPoseRef = useRef<{ x: number; y: number; z: number; yaw: number } | null>(null);
  const lastPoseSnapshotRef = useRef<{ x: number; y: number; z: number; yaw: number }>({
    x: 0,
    y: 0,
    z: 75,
    yaw: 0,
  });

  const controlsRef = useRef<ViewportControlHandle | null>(null);
  const adminRoomControlsRef = useRef<AdminRoomControlHandle | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const inputBlockedRef = useRef<boolean>(false);
  const virtualTouchRef = useRef<VirtualTouchInput>({
    moveX: 0,
    moveY: 0,
    sprint: false,
    crouch: false,
    jumpHeld: false,
    zoomHeld: false,
  });

  const multiplayer = useMultiplayerClient(phase === 'playing', (peerCount) => {
    controlsRef.current?.applyMultiplayerSpawnOffset(peerCount);
  });
  const { setAuthToken: setMpAuthToken, subscribeAdmin, unsubscribeAdmin } = multiplayer;
  const isOwnerUser = isOwnerRole(authSession?.user.role);
  const isAdminUser = hasAdminAccess(authSession?.user.role);
  const isAdminRoomMap =
    isAdminUser && multiplayer.identity.roomId === ROOM_ADMIN_PC && !spectatingPeerId;

  inputBlockedRef.current =
    settingsOpen ||
    whatsNewOpen ||
    adminOpen ||
    storyIntroOpen ||
    inventoryOpen ||
    Boolean(activeRestTrailer) ||
    Boolean(saveModalMode) ||
    Boolean(activeServiceStation) ||
    Boolean(multiplayer.playerWarning);

  useEffect(() => {
    if (multiplayer.playerWarning && document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  }, [multiplayer.playerWarning]);

  useEffect(() => {
    setMpAuthToken(authSession?.token ?? null);
  }, [authSession, setMpAuthToken]);

  useEffect(() => {
    if (isAdminUser && (adminOpen || isAdminRoomMap) && authSession) {
      subscribeAdmin(authSession.token);
      return () => {
        unsubscribeAdmin();
      };
    }
    return undefined;
  }, [adminOpen, authSession, isAdminRoomMap, isAdminUser, subscribeAdmin, unsubscribeAdmin]);

  useEffect(() => {
    if (multiplayer.moderationNotice) {
      setSpectatingPeerId(null);
      setTrailerActive(false);
      setSettingsOpen(false);
      setPhase('title');
    }
  }, [multiplayer.moderationNotice]);

  useEffect(() => {
    if (!perfNotice) return;
    const t = window.setTimeout(() => setPerfNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [perfNotice]);

  useEffect(() => {
    if (!saveToast) return;
    const t = window.setTimeout(() => setSaveToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [saveToast]);

  useEffect(() => {
    if (!consumeEffect) return;
    const t = window.setTimeout(() => setConsumeEffect(null), 1450);
    return () => window.clearTimeout(t);
  }, [consumeEffect]);

  const activeSaveRecord = activeSlotIndex ? saveSlots[activeSlotIndex - 1] : null;
  const savedSlotCount = saveSlots.filter(Boolean).length;
  const isQuickHighGraphics =
    graphicsSettings.preset !== 'canvas2d' &&
    graphicsSettings.preset !== 'ultralow' &&
    graphicsSettings.preset !== 'win7' &&
    graphicsSettings.preset !== 'performance';

  const persistCurrentSlot = useCallback(
    (
      overrideSurvival?: SurvivalState,
      overrideSlot?: SaveSlotIndex | null,
      showToast = false,
      overridePose?: { x: number; y: number; z: number; yaw: number },
      overrideInventory?: InventoryItemEntry[],
    ) => {
      const targetSlot = overrideSlot ?? activeSlotIndex;
      if (!targetSlot) {
        if (showToast) {
          setSaveToast('Hãy tạo phiên lưu ở "Chơi mới" trước khi lưu.');
        }
        return;
      }
      const existing = saveSlots[targetSlot - 1];
      if (!existing) return;
      const st = overrideSurvival ?? survivalRef.current;
      const pose = overridePose ?? lastPoseSnapshotRef.current;
      const bag = overrideInventory ?? inventoryRef.current;
      const updated = {
        ...existing,
        money: Math.round(st.money),
        hp: st.hp,
        hunger: st.hunger,
        thirst: st.thirst,
        timeOfDayMinutes: st.timeOfDayMinutes,
        dayNumber: st.dayNumber,
        position: { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw },
        inventory: bag,
        graphicsMode: isQuickHighGraphics ? ('high' as const) : ('low' as const),
        updatedAt: Date.now(),
      };
      setSaveSlots((prev) => {
        const next = upsertSaveSlot(prev, updated);
        writeSaveSlotsToStorage(next);
        return next;
      });
      if (showToast) {
        setSaveToast(`Đã lưu vào ${existing.saveName}!`);
      }
    },
    [activeSlotIndex, isQuickHighGraphics, saveSlots],
  );

  // Sync continuous day/night clock to viewport + step survival at 4Hz (zero 60Hz setState)
  useEffect(() => {
    if (
      phase !== 'playing' ||
      isAdminRoomMap ||
      settingsOpen ||
      storyIntroOpen ||
      inventoryOpen ||
      Boolean(activeRestTrailer) ||
      Boolean(saveModalMode) ||
      Boolean(activeServiceStation) ||
      Boolean(multiplayer.playerWarning)
    ) {
      return;
    }
    let lastMs = performance.now();
    let autoSaveAcc = 0;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, Math.max(0, (now - lastMs) / 1000));
      lastMs = now;
      const keys = activeKeysRef.current;
      const h = hudRef.current;
      const moving = keys.w || keys.a || keys.s || keys.d;
      const stepRes = stepSurvivalAndClock(survivalRef.current, {
        dt,
        moving,
        sprinting: keys.shift && moving,
        climbing: moving && h.altitudeMeters > 55,
        ridingVehicle: h.ridingVehicle,
        inCableCar: Boolean(h.cableRide?.active),
        paused: false,
      });

      if (stepRes.knockedOut) {
        const respawn = findNearestRestRespawn(
          lastPoseSnapshotRef.current.x,
          lastPoseSnapshotRef.current.z,
        );
        const ko = applyKnockoutRespawn(stepRes.next);
        survivalRef.current = ko.next;
        setSurvival(ko.next);
        controlsRef.current?.teleportToSpot(respawn.x, respawn.z, respawn.yaw, respawn.name);
        setSaveToast(
          `Kiệt sức! Đã đưa về ${respawn.name} (-${formatVnd(ko.feePaid)})`,
        );
        persistCurrentSlot(ko.next, activeSlotIndex, false, {
          x: respawn.x,
          y: lastPoseSnapshotRef.current.y,
          z: respawn.z,
          yaw: respawn.yaw,
        });
        return;
      }

      survivalRef.current = stepRes.next;
      setSurvival(stepRes.next);
      controlsRef.current?.setTimeOfDay(stepRes.next.timeOfDayMinutes);

      autoSaveAcc += dt;
      if (autoSaveAcc >= 15 && activeSlotIndex) {
        autoSaveAcc = 0;
        persistCurrentSlot(stepRes.next, activeSlotIndex, false);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [
    phase,
    isAdminRoomMap,
    settingsOpen,
    storyIntroOpen,
    inventoryOpen,
    activeRestTrailer,
    saveModalMode,
    activeServiceStation,
    multiplayer.playerWarning,
    activeSlotIndex,
    persistCurrentSlot,
  ]);

  const useLite2D = graphicsSettings.preset === 'canvas2d' || Boolean(fallback2DReason);

  const handleFallbackTo2D = useCallback((reason: string) => {
    setFallback2DReason(reason);
    setContextError(null);
    setSuggest2D(false);
    setGraphicsSettings((prev) =>
      prev.preset === 'canvas2d' ? prev : applyQualityPreset(prev, 'canvas2d'),
    );
    setPerfNotice(reason);
  }, []);

  const handleSettingsChange = useCallback((next: GraphicsSettings) => {
    if (next.preset !== 'canvas2d' && INITIAL_WEBGL_PROBE.available) {
      setFallback2DReason(null);
    }
    if (next.preset === 'canvas2d') {
      setSuggest2D(false);
    }
    setGraphicsSettings(next);
  }, []);

  const focusViewportCanvas = useCallback(() => {
    requestAnimationFrame(() => {
      if (isAdminRoomMap) adminRoomControlsRef.current?.focusCanvas();
      else controlsRef.current?.focusCanvas();
    });
  }, [isAdminRoomMap]);

  const toggleQuickGraphics = useCallback(() => {
    setGraphicsSettings((prev) => {
      const currentlyHigh =
        prev.preset !== 'canvas2d' &&
        prev.preset !== 'ultralow' &&
        prev.preset !== 'win7' &&
        prev.preset !== 'performance';
      if (currentlyHigh) {
        setSaveToast('Đã chuyển Đồ họa: Nhẹ (tối ưu FPS)');
        return applyQualityPreset(prev, 'performance');
      }
      if (INITIAL_WEBGL_PROBE.available) {
        setFallback2DReason(null);
        setSaveToast('Đã chuyển Đồ họa: Cao (Bóng mềm + Lá bay)');
        return applyQualityPreset(prev, 'balanced');
      }
      setSaveToast('Thiết bị không hỗ trợ WebGL, giữ chế độ 2D nhẹ.');
      return prev;
    });
  }, []);

  const handleCreateNewSave = useCallback(
    (slotIndex: SaveSlotIndex, rawName: string) => {
      const record = createNewSaveRecord({
        slotIndex,
        rawName,
        playerColor: multiplayer.identity.color,
        graphicsMode: isQuickHighGraphics ? 'high' : 'low',
      });
      const nextSlots = upsertSaveSlot(saveSlots, record);
      writeSaveSlotsToStorage(nextSlots);
      setSaveSlots(nextSlots);
      setActiveSlotIndex(slotIndex);
      const freshSurvival: SurvivalState = {
        hp: 100,
        hunger: 100,
        thirst: 100,
        money: DEFAULT_MONEY_VND,
        timeOfDayMinutes: DEFAULT_START_TIME_MINUTES,
        dayNumber: 1,
      };
      survivalRef.current = freshSurvival;
      setSurvival(freshSurvival);
      inventoryRef.current = [];
      setInventory([]);
      setInventoryOpen(false);
      setActiveRestTrailer(null);
      lastPoseSnapshotRef.current = { ...record.position };
      pendingLoadPoseRef.current = { ...record.position };
      setSaveModalMode(null);
      setTrailerActive(false);
      setActiveServiceStation(null);
      hasSeenOpeningTrailerRef.current = true;
      setStoryIntroOpen(true);
      multiplayer.joinRoom({
        roomId: ROOM_NUI_BA_DEN,
        name: record.playerName,
        color: record.playerColor,
        authToken: authSession?.token ?? null,
      });
      setResetSignal((n) => n + 1);
      setPhase('playing');
      setSaveToast(`Đã tạo ${record.saveName} · 50.000.000đ`);
    },
    [authSession, isQuickHighGraphics, multiplayer, saveSlots],
  );

  const handleContinueSave = useCallback(
    (slotIndex: SaveSlotIndex) => {
      const rec = saveSlots[slotIndex - 1];
      if (!rec) return;
      setActiveSlotIndex(slotIndex);
      const loadedSurvival: SurvivalState = {
        hp: rec.hp,
        hunger: rec.hunger,
        thirst: rec.thirst,
        money: rec.money,
        timeOfDayMinutes: rec.timeOfDayMinutes,
        dayNumber: rec.dayNumber,
      };
      survivalRef.current = loadedSurvival;
      setSurvival(loadedSurvival);
      const loadedBag = sanitizeInventory(rec.inventory);
      inventoryRef.current = loadedBag;
      setInventory(loadedBag);
      setInventoryOpen(false);
      setActiveRestTrailer(null);
      lastPoseSnapshotRef.current = { ...rec.position };
      pendingLoadPoseRef.current = { ...rec.position };
      setSaveModalMode(null);
      setStoryIntroOpen(false);
      setTrailerActive(false);
      setActiveServiceStation(null);
      multiplayer.joinRoom({
        roomId: ROOM_NUI_BA_DEN,
        name: rec.playerName,
        color: rec.playerColor,
        authToken: authSession?.token ?? null,
      });
      setPhase('playing');
      setSaveToast(`Đã tải ${rec.saveName}`);
      window.setTimeout(() => {
        if (pendingLoadPoseRef.current) {
          const p = pendingLoadPoseRef.current;
          pendingLoadPoseRef.current = null;
          controlsRef.current?.teleportToExactPose(p.x, p.y, p.z, p.yaw);
          controlsRef.current?.setTimeOfDay(loadedSurvival.timeOfDayMinutes);
        }
        focusViewportCanvas();
      }, 220);
    },
    [authSession, focusViewportCanvas, multiplayer, saveSlots],
  );

  const handleDeleteSave = useCallback(
    (slotIndex: SaveSlotIndex) => {
      const next = removeSaveSlot(saveSlots, slotIndex);
      writeSaveSlotsToStorage(next);
      setSaveSlots(next);
      if (activeSlotIndex === slotIndex) {
        setActiveSlotIndex(null);
      }
      setSaveToast(`Đã xóa Slot ${slotIndex}`);
    },
    [activeSlotIndex, saveSlots],
  );

  const handlePurchaseService = useCallback(
    (item: ServiceMenuItem) => {
      const stationKind = activeServiceStation?.kind;
      const curSurvival = survivalRef.current;

      // Food & drink purchases go into the 200-item backpack instead of consuming instantly
      if (stationKind === 'food' || stationKind === 'drink') {
        if (curSurvival.money < item.priceVnd) {
          setSaveToast('Không đủ tiền để mua món này.');
          return;
        }
        if (!canAddInventoryItem(inventoryRef.current, 1)) {
          setSaveToast('Túi đồ đã đầy (200/200 món). Hãy ăn/uống hoặc bỏ bớt.');
          return;
        }
        const addRes = addItemToInventory(
          inventoryRef.current,
          {
            itemId: item.id,
            name: item.name,
            category: stationKind,
            effectLabel: item.effectLabel,
            effect: { ...item.effect, costVnd: 0 },
          },
          1,
        );
        if (!addRes.ok) {
          setSaveToast(addRes.reason ?? 'Không thể bỏ vào túi đồ.');
          return;
        }
        const nextSurvival: SurvivalState = {
          ...curSurvival,
          money: Math.max(0, curSurvival.money - item.priceVnd),
        };
        survivalRef.current = nextSurvival;
        setSurvival(nextSurvival);
        inventoryRef.current = addRes.items;
        setInventory(addRes.items);
        controlsRef.current?.playConsumeSfx?.('bag');
        setSaveToast(`Đã bỏ "${item.name}" vào túi đồ (${addRes.totalCount}/200)`);
        persistCurrentSlot(nextSurvival, activeSlotIndex, false, undefined, addRes.items);
        return;
      }

      // Hammock nap & overnight campfire apply stats and trigger animated trailers
      const startTime = curSurvival.timeOfDayMinutes;
      const res = applyServicePurchase(curSurvival, item.effect);
      if (!res.ok) {
        setSaveToast(res.reason ?? 'Không đủ tiền.');
        return;
      }
      survivalRef.current = res.next;
      setSurvival(res.next);
      controlsRef.current?.setTimeOfDay(res.next.timeOfDayMinutes);
      setActiveServiceStation(null);
      persistCurrentSlot(res.next, activeSlotIndex, false);

      const selfParticipant: RestTrailerParticipant = {
        id: multiplayer.selfId || 'local-player',
        name: activeSaveRecord?.playerName ?? multiplayer.identity.name,
        color: activeSaveRecord?.playerColor ?? multiplayer.identity.color,
        isPlayer: true,
      };

      if (stationKind === 'hammock') {
        setActiveRestTrailer({
          kind: 'hammock',
          startTimeMinutes: startTime,
          targetTimeMinutes: res.next.timeOfDayMinutes,
          participants: [selfParticipant],
        });
        setSaveToast(`Đang nghỉ trưa tại Cafe Võng (-${formatVnd(item.priceVnd)})`);
        return;
      }

      if (stationKind === 'camp') {
        const peerParticipants: RestTrailerParticipant[] = multiplayer.onlinePlayers
          .filter((p) => p.id !== multiplayer.selfId)
          .map((p) => ({
            id: p.id,
            name: p.name,
            color: p.color,
            isPlayer: false,
          }));
        setActiveRestTrailer({
          kind: 'camp_gathering',
          startTimeMinutes: startTime,
          targetTimeMinutes: res.next.timeOfDayMinutes,
          participants: [selfParticipant, ...peerParticipants],
        });
        setSaveToast(
          `Bắt đầu lửa trại đêm (${peerParticipants.length + 1} người) (-${formatVnd(item.priceVnd)})`,
        );
        return;
      }

      setSaveToast(`Đã dùng ${item.name} (-${formatVnd(item.priceVnd)})`);
      focusViewportCanvas();
    },
    [
      activeSaveRecord?.playerColor,
      activeSaveRecord?.playerName,
      activeServiceStation?.kind,
      activeSlotIndex,
      focusViewportCanvas,
      multiplayer.identity.color,
      multiplayer.identity.name,
      multiplayer.onlinePlayers,
      multiplayer.selfId,
      persistCurrentSlot,
    ],
  );

  const handleConsumeInventoryItem = useCallback(
    (itemId: string) => {
      const res = consumeInventoryItem(inventoryRef.current, itemId);
      if (!res.ok || !res.consumed) {
        setSaveToast(res.reason ?? 'Không thể sử dụng vật phẩm.');
        return;
      }
      const statRes = applyServicePurchase(survivalRef.current, {
        ...res.consumed.effect,
        costVnd: 0,
      });
      inventoryRef.current = res.items;
      setInventory(res.items);
      survivalRef.current = statRes.next;
      setSurvival(statRes.next);
      controlsRef.current?.playConsumeSfx?.(res.consumed.category);
      consumeEffectSeqRef.current += 1;
      setConsumeEffect({
        id: consumeEffectSeqRef.current,
        category: res.consumed.category,
        itemName: res.consumed.name,
        effectLabel: res.consumed.effectLabel,
      });
      setSaveToast(
        `${res.consumed.category === 'food' ? 'Đã ăn' : 'Đã uống'} ${res.consumed.name} · ${res.consumed.effectLabel}`,
      );
      persistCurrentSlot(statRes.next, activeSlotIndex, false, undefined, res.items);
    },
    [activeSlotIndex, persistCurrentSlot],
  );

  const handleDropInventoryItem = useCallback(
    (itemId: string) => {
      const res = dropInventoryItem(inventoryRef.current, itemId, 1);
      if (!res.ok) return;
      inventoryRef.current = res.items;
      setInventory(res.items);
      setSaveToast(`Đã bỏ 1 món (${res.totalCount}/200)`);
      persistCurrentSlot(undefined, activeSlotIndex, false, undefined, res.items);
    },
    [activeSlotIndex, persistCurrentSlot],
  );

  useEffect(() => {
    document.body.dataset.state = phase;
    document.body.dataset.map = isAdminRoomMap ? 'admin-room' : 'nui-ba-den';
  }, [isAdminRoomMap, phase]);

  useEffect(() => {
    if (phase !== 'playing' || !graphicsSettings.mobileControls || settingsOpen) {
      virtualTouchRef.current = {
        moveX: 0,
        moveY: 0,
        sprint: false,
        crouch: false,
        jumpHeld: false,
        zoomHeld: false,
      };
    }
  }, [phase, graphicsSettings.mobileControls, settingsOpen]);

  const cycleCameraMode = useCallback(() => {
    setGraphicsSettings((prev) => {
      const next: CameraViewMode =
        prev.cameraMode === 'fps'
          ? 'tps-near'
          : prev.cameraMode === 'tps-near'
            ? 'tps-wide'
            : 'fps';
      return { ...prev, cameraMode: next };
    });
  }, []);

  const startExploration = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setChatOpen(false);
    setPhase('playing');
    focusViewportCanvas();
  }, [focusViewportCanvas]);

  const handleStartFromWelcome = useCallback(
    (opts: { name: string; color: string; roomId: string; authToken?: string | null }) => {
      multiplayer.joinRoom({
        ...opts,
        authToken: opts.authToken !== undefined ? opts.authToken : (authSession?.token ?? null),
      });
      setTrailerActive(false);
      if (!hasSeenOpeningTrailerRef.current && opts.roomId !== ROOM_ADMIN_PC) {
        hasSeenOpeningTrailerRef.current = true;
        setStoryIntroOpen(true);
      }
      startExploration();
    },
    [authSession, multiplayer, startExploration],
  );

  const handleStartTrailerFromWelcome = useCallback(
    (opts: { name: string; color: string; roomId: string; authToken?: string | null }) => {
      multiplayer.joinRoom({
        ...opts,
        authToken: opts.authToken !== undefined ? opts.authToken : (authSession?.token ?? null),
      });
      setTrailerActive(opts.roomId !== ROOM_ADMIN_PC);
      startExploration();
    },
    [authSession, multiplayer, startExploration],
  );

  const enterAdminRoom3D = useCallback(
    (sessionOverride?: AuthSessionState) => {
      const targetAuth = sessionOverride ?? authSession;
      if (!targetAuth || !hasAdminAccess(targetAuth.user.role)) return;
      setSpectatingPeerId(null);
      setTrailerActive(false);
      setAdminOpen(false);
      setSettingsOpen(false);
      multiplayer.joinRoom({
        roomId: ROOM_ADMIN_PC,
        name: targetAuth.user.displayName,
        color: targetAuth.user.color,
        authToken: targetAuth.token,
      });
      setPhase('playing');
      requestAnimationFrame(() => adminRoomControlsRef.current?.focusCanvas());
    },
    [authSession, multiplayer],
  );

  const enterMountainMap = useCallback(() => {
    setSpectatingPeerId(null);
    setTrailerActive(false);
    setAdminOpen(false);
    setSettingsOpen(false);
    multiplayer.joinRoom({
      roomId: ROOM_NUI_BA_DEN,
      authToken: authSession?.token ?? null,
    });
    setPhase('playing');
    requestAnimationFrame(() => controlsRef.current?.focusCanvas());
  }, [authSession, multiplayer]);

  const handleSpectatePeer = useCallback(
    (pc: AdminComputerInfo) => {
      if (!authSession || !hasAdminAccess(authSession.user.role)) return;
      if (pc.roomId !== multiplayer.identity.roomId || phase !== 'playing') {
        multiplayer.joinRoom({
          roomId: pc.roomId,
          name: authSession.user.displayName,
          color: authSession.user.color,
          authToken: authSession.token,
        });
      }
      setSpectatingPeerId(pc.peerId);
      setAdminOpen(false);
      setTrailerActive(false);
      setSettingsOpen(false);
      setPhase('playing');
      focusViewportCanvas();
    },
    [authSession, focusViewportCanvas, multiplayer, phase],
  );

  const stopTrailerAndExplore = useCallback(() => {
    setTrailerActive(false);
    setTrailerInfo(null);
    focusViewportCanvas();
  }, [focusViewportCanvas]);

  const restartExploration = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setResetSignal((n) => n + 1);
    setSettingsOpen(false);
    setChatOpen(false);
    setTrailerActive(false);
    setTrailerInfo(null);
    setCableRideInfo(null);
    setPhase('playing');
    focusViewportCanvas();
  }, [focusViewportCanvas]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (isTextInputActive(e.target) || isTextInputActive(document.activeElement)) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setChatOpen(false);
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          focusViewportCanvas();
        }
        return;
      }

      if (phase === 'title' || multiplayer.playerWarning) {
        return;
      }

      if (e.code === 'KeyG' && !e.repeat) {
        e.preventDefault();
        setSettingsSection('all');
        setSettingsOpen((open) => !open);
        return;
      }

      if (
        (e.code === 'Enter' || e.code === 'KeyT') &&
        phase === 'playing' &&
        !settingsOpen &&
        !e.repeat
      ) {
        e.preventDefault();
        if (document.pointerLockElement) {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore
          }
        }
        setChatOpen(true);
        requestAnimationFrame(() => {
          chatInputRef.current?.focus();
        });
        return;
      }

      if (e.code === 'KeyK' && phase === 'playing' && !settingsOpen && !e.repeat) {
        e.preventDefault();
        setTrailerActive((prev) => {
          if (prev) setTrailerInfo(null);
          return !prev;
        });
        return;
      }

      if (trailerActive && (e.code === 'Space' || e.code === 'Escape') && !settingsOpen && !e.repeat) {
        e.preventDefault();
        stopTrailerAndExplore();
        return;
      }

      if (cableRideInfo?.active && (e.code === 'Space' || e.code === 'Escape' || e.code === 'KeyX') && !settingsOpen && !e.repeat) {
        e.preventDefault();
        controlsRef.current?.skipCableCarRide();
        return;
      }

      if ((e.code === 'Tab' || e.code === 'F5') && phase === 'playing' && !settingsOpen && !e.repeat) {
        e.preventDefault();
        cycleCameraMode();
        return;
      }

      if (
        (e.code === 'KeyB' || e.code === 'KeyI') &&
        phase === 'playing' &&
        !isAdminRoomMap &&
        !settingsOpen &&
        !storyIntroOpen &&
        !activeRestTrailer &&
        !e.repeat
      ) {
        e.preventDefault();
        if (document.pointerLockElement) document.exitPointerLock?.();
        setInventoryOpen((prev) => !prev);
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (activeRestTrailer) {
          e.preventDefault();
          setActiveRestTrailer(null);
          focusViewportCanvas();
          return;
        }
        if (inventoryOpen) {
          e.preventDefault();
          setInventoryOpen(false);
          focusViewportCanvas();
          return;
        }
        if (activeServiceStation) {
          e.preventDefault();
          setActiveServiceStation(null);
          focusViewportCanvas();
          return;
        }
        if (saveModalMode) {
          e.preventDefault();
          setSaveModalMode(null);
          return;
        }
        if (storyIntroOpen) {
          e.preventDefault();
          setStoryIntroOpen(false);
          focusViewportCanvas();
          return;
        }
        if (settingsOpen) {
          e.preventDefault();
          setSettingsOpen(false);
          return;
        }
        if (chatOpen) {
          e.preventDefault();
          setChatOpen(false);
          return;
        }
        if (document.pointerLockElement && e.code === 'Escape') {
          return;
        }
        e.preventDefault();
        setPhase((prev) => (prev === 'playing' ? 'paused' : 'playing'));
      } else if (e.code === 'KeyM') {
        setMuted((m) => !m);
      } else if (e.code === 'KeyH') {
        setGuideCollapsed((c) => !c);
      } else if (e.code === 'KeyR' && phase === 'playing' && !settingsOpen) {
        restartExploration();
      }
    };

    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [
    phase,
    isAdminRoomMap,
    settingsOpen,
    chatOpen,
    inventoryOpen,
    activeRestTrailer,
    activeServiceStation,
    saveModalMode,
    storyIntroOpen,
    trailerActive,
    cableRideInfo?.active,
    multiplayer.playerWarning,
    stopTrailerAndExplore,
    restartExploration,
    cycleCameraMode,
    focusViewportCanvas,
  ]);

  const effectivePhase: GamePhase = settingsOpen && phase === 'playing' ? 'paused' : phase;
  const showCrosshair =
    phase === 'playing' &&
    !settingsOpen &&
    !trailerActive &&
    !cableRideInfo?.active &&
    !isAdminRoomMap &&
    !multiplayer.playerWarning &&
    (graphicsSettings.cameraMode !== 'tps-wide' || hud.zooming || hud.pointerLocked);
  const crosshairGapPx = Math.round(5 + hud.crosshairSpread * 12);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#d7e7db]">
      {useLite2D ? (
        <Lite2DViewport
          mode={isAdminRoomMap ? 'admin-room' : 'mountain'}
          phase={effectivePhase}
          muted={muted}
          resetSignal={resetSignal}
          trailerActive={trailerActive}
          graphicsSettings={graphicsSettings}
          playerColor={multiplayer.identity.color}
          playerName={multiplayer.identity.name}
          selfId={multiplayer.selfId}
          spectatingTargetId={spectatingPeerId}
          adminSnapshot={multiplayer.adminSnapshot}
          virtualTouchRef={virtualTouchRef}
          remoteTargetsRef={multiplayer.remoteTargetsRef}
          inputBlockedRef={inputBlockedRef}
          onLocalPose={(pose) => {
            lastPoseSnapshotRef.current = {
              x: pose.x,
              y: pose.y,
              z: pose.z,
              yaw: pose.yaw,
            };
            multiplayer.sendLocalPose(pose);
          }}
          onThrowRock={multiplayer.sendThrowRock}
          onRockHit={multiplayer.sendRockHit}
          setRockCallbacks={multiplayer.setRockCallbacks}
          onCanvasInteract={() => {
            setChatOpen(false);
            setZoneMenuOpen(false);
          }}
          onActiveKeysChange={setActiveKeys}
          onHudUpdate={setHud}
          onAdminHudUpdate={setAdminHud}
          onTrailerUpdate={setTrailerInfo}
          onTrailerEnd={stopTrailerAndExplore}
          onCableRideUpdate={setCableRideInfo}
          onPerfUpdate={setPerf}
          onControlsReady={(ctrl) => {
            controlsRef.current = ctrl;
            ctrl.setTimeOfDay(survivalRef.current.timeOfDayMinutes);
            if (pendingLoadPoseRef.current) {
              const p = pendingLoadPoseRef.current;
              pendingLoadPoseRef.current = null;
              ctrl.teleportToExactPose(p.x, p.y, p.z, p.yaw);
            }
          }}
          onOpenServiceStation={(station) => setActiveServiceStation(station)}
          onAdminControlsReady={(ctrl) => {
            adminRoomControlsRef.current = ctrl;
          }}
          onSpectateComputer={handleSpectatePeer}
          onOpenControlDashboard={() => setAdminOpen(true)}
          onSwitchToMountain={enterMountainMap}
        />
      ) : isAdminRoomMap ? (
        <AdminRoomViewport
          phase={effectivePhase}
          resetSignal={resetSignal}
          graphicsSettings={graphicsSettings}
          playerColor={multiplayer.identity.color}
          adminSnapshot={multiplayer.adminSnapshot}
          virtualTouchRef={virtualTouchRef}
          remoteTargetsRef={multiplayer.remoteTargetsRef}
          inputBlockedRef={inputBlockedRef}
          onLocalPose={multiplayer.sendLocalPose}
          onCanvasInteract={() => {
            setChatOpen(false);
            setZoneMenuOpen(false);
          }}
          onActiveKeysChange={setActiveKeys}
          onAdminHudUpdate={setAdminHud}
          onPerfUpdate={setPerf}
          onControlsReady={(ctrl) => {
            adminRoomControlsRef.current = ctrl;
          }}
          onSpectateComputer={handleSpectatePeer}
          onOpenControlDashboard={() => setAdminOpen(true)}
          onSwitchToMountain={enterMountainMap}
          onContextError={setContextError}
          onFallbackTo2D={handleFallbackTo2D}
        />
      ) : (
        <ForestViewport
          phase={effectivePhase}
          muted={muted}
          resetSignal={resetSignal}
          trailerActive={trailerActive}
          graphicsSettings={graphicsSettings}
          playerColor={multiplayer.identity.color}
          playerName={multiplayer.identity.name}
          selfId={multiplayer.selfId}
          spectatingTargetId={spectatingPeerId}
          virtualTouchRef={virtualTouchRef}
          remoteTargetsRef={multiplayer.remoteTargetsRef}
          inputBlockedRef={inputBlockedRef}
          onLocalPose={(pose) => {
            lastPoseSnapshotRef.current = {
              x: pose.x,
              y: pose.y,
              z: pose.z,
              yaw: pose.yaw,
            };
            multiplayer.sendLocalPose(pose);
          }}
          onThrowRock={multiplayer.sendThrowRock}
          onRockHit={multiplayer.sendRockHit}
          setRockCallbacks={multiplayer.setRockCallbacks}
          onCanvasInteract={() => {
            setChatOpen(false);
            setZoneMenuOpen(false);
          }}
          onActiveKeysChange={setActiveKeys}
          onHudUpdate={setHud}
          onTrailerUpdate={setTrailerInfo}
          onTrailerEnd={stopTrailerAndExplore}
          onCableRideUpdate={setCableRideInfo}
          onPerfUpdate={setPerf}
          onControlsReady={(ctrl) => {
            controlsRef.current = ctrl;
            ctrl.setTimeOfDay(survivalRef.current.timeOfDayMinutes);
            if (pendingLoadPoseRef.current) {
              const p = pendingLoadPoseRef.current;
              pendingLoadPoseRef.current = null;
              ctrl.teleportToExactPose(p.x, p.y, p.z, p.yaw);
            }
          }}
          onOpenServiceStation={(station) => setActiveServiceStation(station)}
          onContextError={setContextError}
          onFallbackTo2D={handleFallbackTo2D}
          onAutoDowngradePreset={(preset, nextScale, reason) => {
            setGraphicsSettings((prev) => ({
              ...applyQualityPreset(prev, preset),
              renderScale: nextScale,
            }));
            setPerfNotice(reason);
          }}
          onSuggest2D={() => setSuggest2D(true)}
        />
      )}

      {contextError && !useLite2D && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#182419]/90 p-6 text-stone-100">
          <div className="max-w-md rounded-xl border border-amber-100/20 bg-[#203022] p-6">
            <h2 className="font-display text-xl font-semibold">Không thể khởi tạo 3D</h2>
            <p className="mt-2 text-sm text-stone-300">{contextError}</p>
            <button
              type="button"
              onClick={() => handleFallbackTo2D('Đã chuyển sang chế độ 2D không cần WebGL.')}
              className="mt-4 rounded-lg bg-[#eed796] px-4 py-2 text-xs font-semibold text-[#182419] hover:bg-[#f7e5b2]"
            >
              Vào ngay bằng Chế độ 2D siêu mượt
            </button>
          </div>
        </div>
      )}

      {/* Subtle Performance Rescue Notice & 1-Tap 2D Switch */}
      {(perfNotice || (suggest2D && !useLite2D)) && phase === 'playing' && !settingsOpen && (
        <div
          data-testid="perf-rescue-banner"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#9adcf0]/45 bg-[#112024]/92 px-3.5 py-2 text-xs text-[#e8f8fd] shadow-lg max-w-[92vw]"
        >
          <span>
            {perfNotice ?? 'Máy đang khá lag (<10 FPS). Bạn nên chuyển sang chế độ 2D siêu mượt!'}
          </span>
          {!useLite2D && (
            <button
              type="button"
              data-testid="switch-2d-btn"
              onClick={() =>
                handleFallbackTo2D('Đã chuyển sang Bản đồ 2D siêu mượt (không cần WebGL).')
              }
              className="rounded-md bg-[#9adcf0] px-2.5 py-1 text-[11px] font-bold text-[#102024] hover:bg-[#b8ebfb]"
            >
              Chuyển sang 2D ngay
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPerfNotice(null);
              setSuggest2D(false);
            }}
            className="rounded-md border border-white/20 px-2 py-1 text-[11px] text-[#cfe3e8] hover:bg-white/10"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Dynamic FPS Reticle + ADS Zoom Scope Ring */}
      {showCrosshair && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center"
        >
          {hud.zooming && (
            <div className="absolute h-44 w-44 rounded-full border border-[#9adcf0]/45 shadow-[0_0_0_9999px_rgba(12,18,14,0.22)]" />
          )}
          <div className="relative flex items-center justify-center">
            <span className="h-1.5 w-1.5 rounded-full bg-[#fbf7ec]/90 ring-1 ring-[#182419]/60" />
            <span
              style={{ transform: `translateY(-${crosshairGapPx}px)` }}
              className="absolute h-2 w-0.5 rounded-full bg-[#fbf7ec]/85"
            />
            <span
              style={{ transform: `translateY(${crosshairGapPx}px)` }}
              className="absolute h-2 w-0.5 rounded-full bg-[#fbf7ec]/85"
            />
            <span
              style={{ transform: `translateX(-${crosshairGapPx}px)` }}
              className="absolute h-0.5 w-2 rounded-full bg-[#fbf7ec]/85"
            />
            <span
              style={{ transform: `translateX(${crosshairGapPx}px)` }}
              className="absolute h-0.5 w-2 rounded-full bg-[#fbf7ec]/85"
            />
          </div>
        </div>
      )}

      {/* Welcome & Staged Loading Modal */}
      {phase === 'title' && !saveModalMode && (
        <WelcomeLoadingModal
          defaultNickname={multiplayer.identity.name}
          initialColor={multiplayer.identity.color}
          initialRoomId={multiplayer.identity.roomId}
          connectionStatus={multiplayer.status}
          presetLabel={PRESET_LABEL[graphicsSettings.preset]}
          saveSlotCount={savedSlotCount}
          authSession={authSession}
          onAuthChange={(nextAuth) => {
            setAuthSession(nextAuth);
            multiplayer.setAuthToken(nextAuth?.token ?? null);
          }}
          onStartWorld={handleStartFromWelcome}
          onStartTrailer={handleStartTrailerFromWelcome}
          onNewGameClick={() => setSaveModalMode('new')}
          onContinueGameClick={() => setSaveModalMode('continue')}
          onOpenSettings={() => {
            setSettingsSection('all');
            setSettingsOpen(true);
          }}
          onOpenWhatsNew={() => setWhatsNewOpen(true)}
          onOpenAdmin={() => setAdminOpen(true)}
        />
      )}

      {/* Playing HUD */}
      {phase === 'playing' && !storyIntroOpen && (
        <div className="pointer-events-none fixed inset-0 z-20">
          <div className="fixed inset-x-2.5 top-2.5 sm:inset-x-4 sm:top-3.5 flex items-center justify-between gap-2">
            {/* Top-Left: Current Zone Quick-Travel Menu (Mountain) or Admin Computer Room Status */}
            <div className="pointer-events-auto relative min-w-0 flex items-center gap-1.5">
              {isAdminRoomMap ? (
                <>
                  <div className="flex min-w-0 items-center gap-2 rounded-xl border border-[#86efac]/35 bg-[#122116]/92 px-3 py-1.5 text-xs text-[#f7f3e8] shadow-md">
                    <Monitor className="h-4 w-4 text-[#86efac] shrink-0" />
                    <span className="truncate font-semibold text-[#fbf7ec]">
                      {adminHud?.zoneName ?? 'Phòng Máy Tính Admin (16 Máy)'}
                    </span>
                    <span className="hidden sm:inline text-white/35">·</span>
                    <span className="hidden sm:inline text-[#ded6c4]">
                      Hướng {adminHud?.cardinal ?? 'Bắc'}
                    </span>
                    <span className="hidden md:inline text-white/30">·</span>
                    <span className="hidden md:inline font-mono-key text-[11px] text-[#a8cf8c] tabular-nums">
                      {perf.fps} FPS
                    </span>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-switch-mountain-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      enterMountainMap();
                    }}
                    className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-xl border border-[#eed796]/45 bg-[#233524] px-2.5 text-[11px] font-semibold text-[#eed796] hover:bg-[#2e4530] transition-colors whitespace-nowrap"
                  >
                    <Mountain className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Sang Núi Bà Đen</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="zone-menu-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setZoneMenuOpen((open) => !open);
                    }}
                    className="flex min-w-0 items-center gap-2 rounded-xl border border-[#f5eedc]/20 bg-[#182419]/84 px-2.5 py-1.5 text-[#f7f3e8] shadow-md hover:bg-[#223223] transition-colors"
                    title="Chọn nhanh điểm tham quan"
                  >
                    {hud.inWater ? (
                      <Waves className="h-4 w-4 text-[#9adcf0] shrink-0" aria-hidden="true" />
                    ) : hud.ridingVehicle ? (
                      <Car className="h-4 w-4 text-[#eed796] shrink-0" aria-hidden="true" />
                    ) : (
                      <Compass className="h-4 w-4 text-[#eed796] shrink-0" aria-hidden="true" />
                    )}
                    <div className="flex min-w-0 items-center gap-1.5 text-xs">
                      <span className="truncate font-semibold text-[#fbf7ec]">
                        {hud.zoneName}
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 text-[#eed796] shrink-0" />
                      <span aria-hidden="true" className="hidden sm:inline text-white/40 shrink-0">·</span>
                      <span className="hidden sm:inline tabular-nums text-[#ded6c4] whitespace-nowrap shrink-0">
                        {hud.ridingVehicle
                          ? `Xe ${hud.vehicleSpeedKmh} km/h`
                          : hud.swimming
                            ? 'Đang bơi'
                            : hud.inWater
                              ? 'Lội nước'
                              : `Hướng ${hud.cardinal}`}
                      </span>
                      {hud.altitudeMeters >= 55 && (
                        <>
                          <span aria-hidden="true" className="hidden sm:inline text-white/30 shrink-0">·</span>
                          <span className="hidden sm:inline font-mono-key text-[11px] text-[#eed796] tabular-nums whitespace-nowrap shrink-0">
                            {hud.altitudeMeters}m
                          </span>
                        </>
                      )}
                      <span aria-hidden="true" className="hidden md:inline text-white/30 shrink-0">·</span>
                      <span className="hidden md:inline font-mono-key text-[11px] text-[#a8cf8c] tabular-nums whitespace-nowrap shrink-0">
                        {perf.fps} FPS
                      </span>
                    </div>
                  </button>

                  {isAdminUser && (
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="hud-enter-admin-room-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        enterAdminRoom3D();
                      }}
                      className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-xl border border-[#86efac]/45 bg-[#152d1c]/90 px-2.5 text-[11px] font-semibold text-[#86efac] hover:bg-[#1e3d27] transition-colors whitespace-nowrap"
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Phòng Máy 3D</span>
                    </button>
                  )}
                </>
              )}

              {zoneMenuOpen && !isAdminRoomMap && (
                <div className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border border-[#f5eedc]/20 bg-[#182419]/95 p-1.5 shadow-xl">
                  <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#b6c2b0]">
                    Điểm tham quan
                  </div>
                  {QUICK_SPOTS.map((spot) => (
                    <button
                      key={spot.id}
                      type="button"
                      tabIndex={-1}
                      data-spot={spot.id}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setZoneMenuOpen(false);
                        controlsRef.current?.teleportToSpot(spot.x, spot.z, spot.yaw, spot.label);
                        focusViewportCanvas();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#f7f3e8] hover:bg-white/10 transition-colors"
                    >
                      <MapPin className="h-3.5 w-3.5 text-[#eed796] shrink-0" />
                      <span className="truncate">{spot.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Top-Right: Trailer, Camera View, Mobile Mode & Performance Buttons */}
            <div className="pointer-events-auto flex max-w-[64%] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:max-w-none sm:overflow-visible shrink-0 items-center gap-1 sm:gap-1.5">
              {!isAdminRoomMap && (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="quick-graphics-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      toggleQuickGraphics();
                    }}
                    title="Chuyển nhanh Đồ họa: Cao / Nhẹ để tối ưu FPS"
                    className={`inline-flex h-8 sm:h-9 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      isQuickHighGraphics
                        ? 'border-[#eed796]/40 bg-[#182419]/84 text-[#eed796] hover:bg-[#243626]'
                        : 'border-[#9adcf0]/45 bg-[#12262b]/88 text-[#9adcf0] hover:bg-[#19353c]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{isQuickHighGraphics ? 'Đồ họa: Cao' : 'Đồ họa: Nhẹ'}</span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-trailer-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (trailerActive) {
                        stopTrailerAndExplore();
                      } else {
                        setTrailerActive(true);
                        setZoneMenuOpen(false);
                      }
                    }}
                    aria-label="Tự động tham quan Núi Bà Đen [K]"
                    title="Tự động tham quan Núi Bà Đen (K)"
                    className={`inline-flex h-8 sm:h-9 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      trailerActive
                        ? 'border-[#eed796] bg-[#eed796] text-[#182419]'
                        : 'border-[#f5eedc]/20 bg-[#182419]/82 text-[#eed796] hover:bg-[#243626]'
                    }`}
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Tự động tham quan</span>
                  </button>
                </>
              )}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  cycleCameraMode();
                }}
                aria-label="Đổi góc nhìn [F5 / Tab]"
                title="Đổi góc nhìn (F5 / Tab)"
                className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-lg border border-[#f5eedc]/20 bg-[#182419]/82 px-2 text-[11px] font-semibold text-[#9adcf0] hover:bg-[#243626] transition-colors whitespace-nowrap"
              >
                <Camera className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{CAMERA_LABEL[graphicsSettings.cameraMode]}</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setGraphicsSettings((prev) => ({ ...prev, mobileControls: !prev.mobileControls }));
                }}
                aria-label="Bật/tắt chế độ điện thoại"
                title="Chế độ cảm ứng Điện thoại"
                className={`inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border transition-colors ${
                  graphicsSettings.mobileControls
                    ? 'border-[#a8cf8c] bg-[#a8cf8c] text-[#142215]'
                    : 'border-[#f5eedc]/20 bg-[#182419]/82 text-[#f5f0e2] hover:bg-[#243626]'
                }`}
              >
                <Smartphone className="h-4 w-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (isAdminRoomMap) adminRoomControlsRef.current?.togglePointerLock();
                  else controlsRef.current?.togglePointerLock();
                }}
                aria-label={
                  (isAdminRoomMap ? adminHud?.pointerLocked : hud.pointerLocked)
                    ? 'Mở khóa chuột [L]'
                    : 'Khóa chuột FPS [L]'
                }
                title={
                  (isAdminRoomMap ? adminHud?.pointerLocked : hud.pointerLocked)
                    ? 'Mở khóa chuột (Esc / L)'
                    : 'Khóa chuột FPS (L)'
                }
                className={`hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                  (isAdminRoomMap ? adminHud?.pointerLocked : hud.pointerLocked)
                    ? 'border-[#9adcf0] bg-[#9adcf0] text-[#132227]'
                    : 'border-[#f5eedc]/20 bg-[#182419]/82 text-[#f5f0e2] hover:bg-[#243626]'
                }`}
              >
                {(isAdminRoomMap ? adminHud?.pointerLocked : hud.pointerLocked) ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <Unlock className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSettingsSection('all');
                  setSettingsOpen(true);
                }}
                aria-label="Bảng chỉnh hiệu năng và đồ họa [G]"
                title="Hiệu năng & Đồ họa (G)"
                className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-[#f5eedc]/20 bg-[#182419]/82 text-[#eed796] hover:bg-[#243626] transition-colors"
              >
                <Sliders className="h-4 w-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-sound-settings-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSettingsSection('sound');
                  setSettingsOpen(true);
                }}
                aria-label="Cài đặt âm thanh và gió núi"
                title="Cài đặt Âm thanh & Gió núi"
                className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-[#f5eedc]/20 bg-[#182419]/82 text-[#9adcf0] hover:bg-[#243626] transition-colors"
              >
                <Wind className="h-4 w-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setMuted((m) => !m);
                }}
                aria-label={muted ? 'Bật âm thanh rừng [M]' : 'Tắt âm thanh rừng [M]'}
                title={muted ? 'Bật âm thanh (M)' : 'Tắt âm thanh (M)'}
                className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-[#f5eedc]/20 bg-[#182419]/82 text-[#f5f0e2] hover:bg-[#243626] transition-colors"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  restartExploration();
                }}
                aria-label="Về vị trí ban đầu [R]"
                title="Về vị trí ban đầu (R)"
                className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-[#f5eedc]/20 bg-[#182419]/82 text-[#f5f0e2] hover:bg-[#243626] transition-colors"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-whats-new-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setWhatsNewOpen(true);
                }}
                aria-label="Có gì mới"
                title="Bảng Có gì mới"
                className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-[#f5eedc]/20 bg-[#182419]/82 text-[#eed796] hover:bg-[#243626] transition-colors"
              >
                <Sparkles className="h-4 w-4" />
              </button>
              {isAdminUser && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-admin-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setAdminOpen(true);
                  }}
                  aria-label="Cổng Admin"
                  title="Cổng Admin · Phòng quản lý nhiều máy"
                  className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-lg border border-[#86efac]/55 bg-[#1b3622]/90 px-2 text-[11px] font-semibold text-[#86efac] transition-colors whitespace-nowrap"
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{isOwnerUser ? 'Owner' : 'Admin'}</span>
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setPhase('paused');
                }}
                aria-label="Tạm dừng [Esc]"
                title="Tạm dừng (Esc)"
                className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-[#f5eedc]/20 bg-[#182419]/82 text-[#f5f0e2] hover:bg-[#243626] transition-colors"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Admin 3D Live Spectator Control Banner */}
          {spectatingPeerId && hasAdminAccess(authSession?.user.role) && authSession && (
            <div
              data-testid="spectator-banner"
              className="pointer-events-auto fixed top-14 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center gap-2 rounded-xl border border-[#eed796]/50 bg-[#132016]/94 px-3.5 py-2 text-xs text-[#fbf7ec] shadow-2xl max-w-[94vw]"
            >
              <span className="font-semibold text-[#eed796]">
                Đang quan sát:{' '}
                {multiplayer.onlinePlayers.find((p) => p.id === spectatingPeerId)?.name ??
                  'Người chơi'}
              </span>
              <button
                type="button"
                onClick={() => {
                  multiplayer.sendAdminWarn(
                    authSession.token,
                    spectatingPeerId,
                    'Cảnh báo từ Quản trị viên khi đang quan sát trực tiếp',
                  );
                }}
                className="rounded-md bg-sky-500/25 border border-sky-300/40 px-2 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/40"
              >
                Cảnh báo
              </button>
              <button
                type="button"
                onClick={() => {
                  multiplayer.sendAdminKick(
                    authSession.token,
                    spectatingPeerId,
                    'Bị Admin kick khi đang quan sát',
                  );
                  enterAdminRoom3D();
                }}
                className="rounded-md bg-amber-500/25 border border-amber-300/40 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/40"
              >
                Kick
              </button>
              <button
                type="button"
                onClick={() => {
                  multiplayer.sendAdminBan(
                    authSession.token,
                    spectatingPeerId,
                    'Bị Admin ban khi đang quan sát',
                  );
                  enterAdminRoom3D();
                }}
                className="rounded-md bg-rose-600/30 border border-rose-400/45 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-600/45"
              >
                Ban
              </button>
              <button
                type="button"
                onClick={() => enterAdminRoom3D()}
                className="rounded-md bg-[#eed796] px-2.5 py-1 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2]"
              >
                Về Phòng Máy 3D
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpectatingPeerId(null);
                  setAdminOpen(true);
                }}
                className="rounded-md border border-white/20 bg-white/10 px-2 py-1 text-[11px] text-[#e9e3d2] hover:bg-white/20"
              >
                Bảng Điều Khiển
              </button>
            </div>
          )}

          {/* Sprint Stamina Bar */}
          {(hud.sprinting || hud.stamina < 98) &&
            !settingsOpen &&
            !trailerActive &&
            !cableRideInfo?.active && (
              <div
                aria-label="Thể lực chạy nhanh"
                className="fixed bottom-36 sm:bottom-40 left-1/2 -translate-x-1/2 z-10 w-36 rounded-full border border-white/15 bg-[#182419]/80 p-1 shadow"
              >
                <div
                  style={{ width: `${hud.stamina}%` }}
                  className={`h-1.5 rounded-full transition-all duration-100 ${
                    hud.stamina < 25 ? 'bg-[#e88a68]' : 'bg-[#eed796]'
                  }`}
                />
              </div>
            )}

          {/* Contextual Prompt inside 3D Admin Computer Room */}
          {isAdminRoomMap && adminHud?.nearestTarget && !settingsOpen && authSession && (
            <div
              data-testid="admin-room-prompt"
              className={`pointer-events-auto fixed ${
                graphicsSettings.mobileControls ? 'top-14' : 'bottom-12 sm:bottom-7'
              } left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#86efac]/45 bg-[#101e14]/94 px-3.5 py-2 text-xs text-[#f7f3e8] shadow-xl max-w-[92vw]`}
            >
              {adminHud.nearestTarget.kind === 'pc' ? (
                adminHud.nearestTarget.computer ? (
                  <>
                    <Monitor className="h-4 w-4 text-[#86efac] shrink-0" />
                    <span className="font-semibold text-[#fbf7ec]">
                      {adminHud.nearestTarget.slot.code} · {adminHud.nearestTarget.computer.name}
                    </span>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        if (adminHud.nearestTarget?.kind === 'pc' && adminHud.nearestTarget.computer) {
                          handleSpectatePeer(adminHud.nearestTarget.computer);
                        }
                      }}
                      className="rounded-md bg-[#eed796] px-2.5 py-1 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2]"
                    >
                      [E] Quan sát 3D
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        if (adminHud.nearestTarget?.kind === 'pc' && adminHud.nearestTarget.computer) {
                          multiplayer.sendAdminWarn(
                            authSession.token,
                            adminHud.nearestTarget.computer.peerId,
                            'Cảnh báo từ Quản trị viên tại phòng máy 3D',
                          );
                        }
                      }}
                      className="rounded-md border border-sky-300/40 bg-sky-500/20 px-2 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/35"
                    >
                      Cảnh báo
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        if (adminHud.nearestTarget?.kind === 'pc' && adminHud.nearestTarget.computer) {
                          multiplayer.sendAdminKick(
                            authSession.token,
                            adminHud.nearestTarget.computer.peerId,
                            'Bị Admin kick từ phòng máy 3D',
                          );
                        }
                      }}
                      className="rounded-md border border-amber-300/40 bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/35"
                    >
                      Kick
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        if (adminHud.nearestTarget?.kind === 'pc' && adminHud.nearestTarget.computer) {
                          multiplayer.sendAdminBan(
                            authSession.token,
                            adminHud.nearestTarget.computer.peerId,
                            'Bị Admin ban từ phòng máy 3D',
                          );
                        }
                      }}
                      className="rounded-md border border-rose-400/45 bg-rose-600/25 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-600/40"
                    >
                      Ban
                    </button>
                  </>
                ) : (
                  <>
                    <Monitor className="h-4 w-4 text-[#7dd3fc] shrink-0" />
                    <span className="text-[#d6e4dc]">
                      {adminHud.nearestTarget.slot.code} · Máy trống (Sẵn sàng)
                    </span>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setAdminOpen(true)}
                      className="rounded-md bg-[#eed796] px-2.5 py-1 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2]"
                    >
                      [E] Mở Bảng Điều Khiển
                    </button>
                  </>
                )
              ) : adminHud.nearestTarget.kind === 'portal-mountain' ? (
                <>
                  <Mountain className="h-4 w-4 text-[#eed796] shrink-0" />
                  <span className="font-semibold text-[#fbf7ec]">Cổng Dịch Chuyển Núi Bà Đen</span>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={enterMountainMap}
                    className="rounded-md bg-[#eed796] px-2.5 py-1 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2]"
                  >
                    [E] Sang Map Núi Bà Đen
                  </button>
                </>
              ) : (
                <>
                  <Monitor className="h-4 w-4 text-[#eed796] shrink-0" />
                  <span className="font-semibold text-[#fbf7ec]">Bàn Chỉ Huy Trung Tâm</span>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setAdminOpen(true)}
                    className="rounded-md bg-[#eed796] px-2.5 py-1 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2]"
                  >
                    [E] Mở Bảng Quản Lý · Ban · Loa
                  </button>
                </>
              )}
            </div>
          )}

          {/* Top-Left Survival & Currency HUD (HP / Hunger / Thirst / VND / Clock / Bag) */}
          {!isAdminRoomMap && !trailerActive && !storyIntroOpen && !activeRestTrailer && !settingsOpen && (
            <div className="pointer-events-none fixed left-2.5 top-[50px] z-20 sm:left-4 sm:top-[58px]">
              <SurvivalHud
                survival={survival}
                activeSaveName={activeSaveRecord?.saveName ?? null}
                inventoryCount={getTotalInventoryCount(inventory)}
                onOpenInventory={() => {
                  if (document.pointerLockElement) document.exitPointerLock?.();
                  setInventoryOpen(true);
                }}
              />
            </div>
          )}

          {/* Save / Service Toast Notice */}
          {saveToast && (
            <div
              data-testid="save-toast"
              className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-40 rounded-xl border border-[#eed796]/45 bg-[#122215]/92 px-4 py-1.5 text-xs font-medium text-[#fff4d1] shadow-lg"
            >
              {saveToast}
            </div>
          )}

          {/* Bottom-Center Minimap */}
          {!isAdminRoomMap && !trailerActive && !storyIntroOpen && !activeRestTrailer && !cableRideInfo?.active && !settingsOpen && (
            <div className="pointer-events-none fixed bottom-2.5 left-1/2 -translate-x-1/2 z-20 sm:bottom-3.5">
              <Minimap
                playerX={hud.x}
                playerZ={hud.z}
                playerYaw={hud.yaw}
                isMobile={graphicsSettings.mobileControls}
              />
            </div>
          )}

          {/* Contextual Wildlife + Cable Car + Service Station + Autonomous Buggy Prompts (Mountain Map) */}
          {!isAdminRoomMap &&
            (hud.nearestAnimal ||
              hud.nearStation ||
              hud.nearServiceStation ||
              hud.nearVehicle ||
              hud.ridingVehicle ||
              hud.interactionFeedback) &&
            !settingsOpen &&
            !trailerActive &&
            !storyIntroOpen &&
            !cableRideInfo?.active && (
              <div
                className={`pointer-events-auto fixed ${
                  graphicsSettings.mobileControls ? 'top-14' : 'bottom-40 sm:bottom-44'
                } left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[92vw]`}
              >
                {hud.nearServiceStation && !hud.ridingVehicle && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#eed796]/50 bg-[#132215]/94 px-3.5 py-2 text-xs text-[#f7f3e8] shadow-lg">
                    <Store className="h-4 w-4 text-[#eed796] shrink-0" />
                    <span className="whitespace-nowrap font-medium text-[#fbf7ec]">
                      {hud.nearServiceStation.name}
                    </span>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="open-service-station-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        if (document.pointerLockElement) document.exitPointerLock?.();
                        setActiveServiceStation(hud.nearServiceStation);
                      }}
                      className="rounded-md bg-[#eed796] px-2.5 py-1 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2] transition-colors whitespace-nowrap"
                    >
                      [E] Mở quán / Nghỉ ngơi
                    </button>
                  </div>
                )}
                {hud.interactionFeedback && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-[#f4a2b8]/35 bg-[#1e2d20]/92 px-3 py-1.5 text-xs font-medium text-[#fde3ea] shadow-md">
                    <Heart className="h-3.5 w-3.5 fill-[#ff7895] text-[#ff7895] shrink-0" />
                    <span>{hud.interactionFeedback}</span>
                  </div>
                )}

                {hud.nearStation && !hud.ridingVehicle && !cableRideInfo?.active && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#eed796]/40 bg-[#182419]/92 px-3.5 py-2 text-xs text-[#f7f3e8] shadow-lg">
                    <Mountain className="h-4 w-4 text-[#eed796] shrink-0" />
                    <span className="whitespace-nowrap font-medium text-[#fbf7ec]">
                      {hud.nearStation.name}
                    </span>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="board-cable-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        controlsRef.current?.boardCableCar();
                      }}
                      className="rounded-md bg-[#eed796] px-2.5 py-1 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2] transition-colors whitespace-nowrap"
                    >
                      [E] {hud.nearStation.nextLabel}
                    </button>
                  </div>
                )}

                {(hud.rockHitsLanded > 0 || hud.rockHitsTaken > 0) && (
                  <div className="rounded-lg border border-[#eed796]/30 bg-[#182419]/88 px-2.5 py-1 text-[11px] font-medium text-[#eed796] shadow">
                    🪨 Đánh giỡn: Trúng {hud.rockHitsLanded} · Bị trúng {hud.rockHitsTaken}
                  </div>
                )}

                {(hud.nearVehicle || hud.ridingVehicle) && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#a8cf8c]/35 bg-[#182419]/90 px-3.5 py-2 text-xs text-[#f7f3e8] shadow-lg">
                    <Car className="h-4 w-4 text-[#eed796] shrink-0" />
                    <span className="whitespace-nowrap font-medium text-[#e9f2e1]">
                      {hud.ridingVehicle
                        ? 'Xe tham quan tự lái · [W] nhanh, [S] chậm'
                        : 'Xe điện tham quan vòng quanh khu du lịch'}
                    </span>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        controlsRef.current?.toggleRideVehicle();
                      }}
                      className="rounded-md bg-[#eed796] px-2.5 py-1 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2] transition-colors whitespace-nowrap"
                    >
                      {hud.ridingVehicle ? '[X] Xuống xe' : '[X] Lên xe'}
                    </button>
                  </div>
                )}

                {hud.nearestAnimal && !hud.ridingVehicle && (
                  <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#f5eedc]/25 bg-[#182419]/88 px-3.5 py-2 text-xs text-[#f7f3e8] shadow-lg">
                    <span className="font-semibold text-[#eed796] whitespace-nowrap">
                      {hud.nearestAnimal.name}
                    </span>
                    <span className="text-[#c5d0be] whitespace-nowrap">
                      · Thân thiện {hud.nearestAnimal.affection}%
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          controlsRef.current?.interactNearestAnimal('pet');
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-[#eed796] px-2.5 py-1 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2] transition-colors whitespace-nowrap"
                      >
                        <Hand className="h-3 w-3" />
                        [E] Xoa đầu
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          controlsRef.current?.interactNearestAnimal('feed');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#9adcf0]/45 bg-[#20353a] px-2.5 py-1 text-[11px] font-semibold text-[#d5f4fd] hover:bg-[#2a464d] transition-colors whitespace-nowrap"
                      >
                        <Utensils className="h-3 w-3" />
                        [F] Cho ăn
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

          {!settingsOpen && !trailerActive && (
            <>
              <MultiplayerHud
                status={multiplayer.status}
                identity={multiplayer.identity}
                isAdmin={isAdminUser}
                onlinePlayers={multiplayer.onlinePlayers}
                onSwitchRoom={(nextRoom) => {
                  if (nextRoom === ROOM_ADMIN_PC) {
                    enterAdminRoom3D();
                  } else {
                    enterMountainMap();
                  }
                }}
                onRequireAdmin={() => setAdminOpen(true)}
                onReturnFocus={focusViewportCanvas}
              />

              <QuickChatBox
                messages={multiplayer.chatMessages}
                lastActivityAt={multiplayer.lastChatActivityAt}
                isOpen={chatOpen}
                mobileControls={graphicsSettings.mobileControls}
                inputRef={chatInputRef}
                onOpenChange={setChatOpen}
                onSendChat={multiplayer.sendChat}
                onReturnFocus={focusViewportCanvas}
              />
            </>
          )}

          {cableRideInfo?.active && !trailerActive && !settingsOpen && (
            <div
              data-testid="cable-ride-overlay"
              className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,640px)] rounded-2xl border border-[#eed796]/35 bg-[#111c13]/92 px-4 py-3 text-[#f7f3e8] shadow-2xl"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#eed796]">
                    <Mountain className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {cableRideInfo.fromStationName} ➔ {cableRideInfo.toStationName}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#dfd8c7]">
                    <span className="font-mono-key text-[#a8cf8c] tabular-nums">
                      Độ cao {cableRideInfo.altitudeMeters}m / 986m
                    </span>
                    <span className="font-mono-key text-[#9adcf0] tabular-nums">
                      {cableRideInfo.speedKmh} km/h
                    </span>
                    <span className="text-[#c5d0be]">Chuột: Xoay 360° ngắm cảnh</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                    <div
                      style={{ width: `${Math.round(cableRideInfo.progress01 * 100)}%` }}
                      className="h-full rounded-full bg-[#eed796] transition-[width] duration-100"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="skip-cable-btn"
                  onClick={() => controlsRef.current?.skipCableCarRide()}
                  className="shrink-0 rounded-lg bg-[#eed796] px-3.5 py-2 text-xs font-semibold text-[#182419] hover:bg-[#f7e5b2] transition-colors whitespace-nowrap"
                >
                  Xuống ga ngay [Space / X]
                </button>
              </div>
            </div>
          )}

          {trailerActive ? (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-x-0 top-0 h-11 bg-gradient-to-b from-[#0b120c]/85 to-transparent"
              />
              <div
                data-testid="trailer-overlay"
                className="pointer-events-auto fixed inset-x-0 bottom-0 z-30 border-t border-[#eed796]/25 bg-[#0c140d]/95 px-4 py-3.5 sm:px-8 sm:py-4 text-[#f7f3e8]"
              >
                <div className="mx-auto flex max-w-4xl flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#eed796]">
                      <Film className="h-3.5 w-3.5 shrink-0" />
                      <span>Trailer Leo Bộ Núi Bà Đen</span>
                      <span className="text-white/35">·</span>
                      <span className="font-mono-key tabular-nums text-[#a8cf8c]">
                        {trailerInfo?.altitudeMeters ?? hud.altitudeMeters}m / 986m
                      </span>
                    </div>
                    <h2 className="mt-0.5 truncate font-display text-base sm:text-lg font-semibold text-[#fbf7ec]">
                      {trailerInfo?.stageTitle ?? 'Chặng 1/4 · Khởi hành Chân Núi Bà Đen'}
                    </h2>
                    <p className="truncate text-xs text-[#d6cebc]">
                      {trailerInfo?.stageSubtitle ?? 'Bước qua Cổng Khu Du Lịch & Quảng Trường Nhà Ga Bà Đen'}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                      <div
                        style={{ width: `${Math.round((trailerInfo?.progress01 ?? 0) * 100)}%` }}
                        className="h-full rounded-full bg-[#eed796] transition-[width] duration-100"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="stop-trailer-btn"
                    onClick={stopTrailerAndExplore}
                    className="shrink-0 rounded-lg bg-[#eed796] px-4 py-2 text-xs sm:text-sm font-semibold text-[#182419] shadow hover:bg-[#f7e5b2] transition-colors whitespace-nowrap"
                  >
                    Tự leo tiếp từ đây [Space / Esc]
                  </button>
                </div>
              </div>
            </>
          ) : cableRideInfo?.active ? null : graphicsSettings.mobileControls ? (
            <MobileTouchControls
              visible={!settingsOpen}
              crouching={hud.crouching}
              zooming={hud.zooming}
              sprinting={hud.sprinting}
              inWater={hud.inWater}
              ridingVehicle={hud.ridingVehicle}
              nearVehicle={hud.nearVehicle}
              onInputChange={(next) => {
                virtualTouchRef.current = next;
              }}
              onJumpPress={() => controlsRef.current?.triggerJump()}
              onThrow={() => controlsRef.current?.throwOrb()}
              onCycleCamera={cycleCameraMode}
              onToggleVehicle={() => controlsRef.current?.toggleRideVehicle()}
            />
          ) : (
            <KeyGuideCorner
              activeKeys={activeKeys}
              inWater={hud.inWater}
              pointerLocked={hud.pointerLocked}
              collapsed={guideCollapsed}
              dock="right"
              onToggleCollapse={() => setGuideCollapsed((c) => !c)}
            />
          )}
        </div>
      )}

      {/* Pause Modal */}
      {phase === 'paused' && !settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tạm dừng khám phá"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#121c13]/65 p-6"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#f5eedc]/20 bg-[#1c2a1e] p-6 text-[#f7f3e8] shadow-2xl">
            <h2 className="font-display text-2xl font-semibold text-[#fbf7ec]">
              Tạm nghỉ hành trình
            </h2>
            <p className="mt-1.5 text-sm text-[#d6cebc]">
              Khu vực hiện tại: {hud.zoneName} · Hướng {hud.cardinal}
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={startExploration}
                className="w-full rounded-lg bg-[#eed796] px-4 py-2.5 text-sm font-semibold text-[#19261a] hover:bg-[#f7e5b2] transition-colors"
              >
                Tiếp tục khám phá
              </button>
              <button
                type="button"
                data-testid="pause-save-game-btn"
                onClick={() => persistCurrentSlot(undefined, undefined, true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#a8cf8c]/45 bg-[#203824] px-4 py-2.5 text-sm font-semibold text-[#d9f5c6] hover:bg-[#2a4a2f] transition-colors"
              >
                <Save className="h-4 w-4" />
                <span>
                  {activeSaveRecord ? `Lưu game (${activeSaveRecord.saveName})` : 'Lưu game'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSaveModalMode('continue')}
                className="w-full rounded-lg border border-white/15 bg-white/8 px-4 py-2 text-xs font-medium text-[#eed796] hover:bg-white/15 transition-colors"
              >
                Đổi phiên lưu (5 ô lưu)
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsSection('all');
                  setSettingsOpen(true);
                }}
                className="w-full rounded-lg border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-medium text-[#eed796] hover:bg-white/15 transition-colors"
              >
                Bảng Hiệu Năng & Thế Giới
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsSection('sound');
                  setSettingsOpen(true);
                }}
                className="w-full rounded-lg border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-medium text-[#9adcf0] hover:bg-white/15 transition-colors"
              >
                Âm Thanh & Gió Núi
              </button>
              <button
                type="button"
                onClick={restartExploration}
                className="w-full rounded-lg border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-medium text-[#f5f0e2] hover:bg-white/15 transition-colors"
              >
                Về cổng Núi Bà Đen
              </button>
              <button
                type="button"
                onClick={() => setWhatsNewOpen(true)}
                className="w-full rounded-lg border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-medium text-[#eed796] hover:bg-white/15 transition-colors"
              >
                Có gì mới?
              </button>
              <button
                type="button"
                onClick={() => setAdminOpen(true)}
                className="w-full rounded-lg border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-medium text-[#a8cf8c] hover:bg-white/15 transition-colors"
              >
                {isOwnerUser
                  ? 'Cổng Owner · Duyệt Admin'
                  : isAdminUser
                    ? 'Cổng Admin · Phòng Đa Máy'
                    : 'Đăng nhập Owner / Xin làm Admin'}
              </button>
              <button
                type="button"
                onClick={() => setPhase('title')}
                className="w-full rounded-lg border border-white/10 px-4 py-2.5 text-sm font-medium text-[#d6cebc] hover:bg-white/10 transition-colors"
              >
                Màn hình chính
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Performance, Sound & Graphics Settings Modal */}
      <GraphicsSettingsModal
        open={settingsOpen}
        settings={graphicsSettings}
        perf={perf}
        muted={muted}
        initialSection={settingsSection}
        onToggleMuted={() => setMuted((m) => !m)}
        onChange={handleSettingsChange}
        onClose={() => {
          setSettingsOpen(false);
          if (phase === 'playing') focusViewportCanvas();
        }}
      />

      {/* What's New Modal */}
      <WhatsNewModal open={whatsNewOpen} onClose={() => setWhatsNewOpen(false)} />

      {/* Animated Bus & Ticket Booth Opening Story Trailer */}
      {storyIntroOpen && (
        <StoryIntroOverlay
          saveName={activeSaveRecord?.saveName ?? 'Hành trình mới'}
          playerName={activeSaveRecord?.playerName ?? multiplayer.identity.name}
          playerColor={activeSaveRecord?.playerColor ?? multiplayer.identity.color}
          onComplete={() => {
            setStoryIntroOpen(false);
            focusViewportCanvas();
          }}
          onSkip={() => {
            setStoryIntroOpen(false);
            focusViewportCanvas();
          }}
        />
      )}

      {/* 5-Slot Save Manager Modal (Chơi mới / Chơi tiếp) */}
      {saveModalMode && (
        <SaveSlotsModal
          mode={saveModalMode}
          slots={saveSlots}
          onClose={() => setSaveModalMode(null)}
          onCreateNew={handleCreateNewSave}
          onContinueSlot={handleContinueSave}
          onDeleteSlot={handleDeleteSave}
        />
      )}

      {/* Service Station Modal (Food / Drink / Hammock Cafe / Campsite) */}
      {activeServiceStation && (
        <ServiceStationModal
          station={activeServiceStation}
          survival={survival}
          inventoryCount={getTotalInventoryCount(inventory)}
          onOpenInventory={() => {
            setActiveServiceStation(null);
            setInventoryOpen(true);
          }}
          onSelect={handlePurchaseService}
          onClose={() => {
            setActiveServiceStation(null);
            focusViewportCanvas();
          }}
        />
      )}

      {/* 200-Item Backpack Inventory Modal */}
      <InventoryModal
        open={inventoryOpen}
        items={inventory}
        onConsume={handleConsumeInventoryItem}
        onDropOne={handleDropInventoryItem}
        onClose={() => {
          setInventoryOpen(false);
          focusViewportCanvas();
        }}
      />

      {/* Eat / Drink Visual Feedback Overlay */}
      <ConsumeEffectOverlay
        effect={consumeEffect}
        lowSpec={
          graphicsSettings.preset === 'ultralow' ||
          graphicsSettings.preset === 'canvas2d'
        }
      />

      {/* Hammock Nap & Dynamic Campfire Gathering Animated Trailers */}
      {activeRestTrailer && (
        <RestTrailerOverlay
          kind={activeRestTrailer.kind}
          startTimeMinutes={activeRestTrailer.startTimeMinutes}
          targetTimeMinutes={activeRestTrailer.targetTimeMinutes}
          participants={activeRestTrailer.participants}
          onComplete={() => {
            setActiveRestTrailer(null);
            focusViewportCanvas();
          }}
        />
      )}

      {/* Admin Control Room Modal */}
      <AdminControlRoomModal
        open={adminOpen}
        session={authSession}
        selfPeerId={multiplayer.selfId}
        snapshot={multiplayer.adminSnapshot}
        adminError={multiplayer.adminError}
        spectatingPeerId={spectatingPeerId}
        currentRoomId={multiplayer.identity.roomId}
        onAdminAuthenticated={(nextAuth) => {
          setAuthSession(nextAuth);
          multiplayer.setAuthToken(nextAuth.token);
          if (hasAdminAccess(nextAuth.user.role)) {
            multiplayer.subscribeAdmin(nextAuth.token);
          } else {
            multiplayer.unsubscribeAdmin();
          }
        }}
        onAdminLogout={() => {
          multiplayer.unsubscribeAdmin();
          multiplayer.setAuthToken(null);
          setSpectatingPeerId(null);
          setAuthSession(null);
          if (multiplayer.identity.roomId === ROOM_ADMIN_PC) {
            multiplayer.joinRoom({ roomId: ROOM_NUI_BA_DEN, authToken: null });
          }
        }}
        onEnterAdminRoom3D={(auth) => enterAdminRoom3D(auth)}
        onEnterMountainRoom={enterMountainMap}
        onSpectatePeer={handleSpectatePeer}
        onWarnPeer={(peerId, reason) => {
          if (authSession?.token) {
            multiplayer.sendAdminWarn(authSession.token, peerId, reason);
          }
        }}
        onKickPeer={(peerId, reason) => {
          if (authSession?.token) {
            multiplayer.sendAdminKick(authSession.token, peerId, reason);
          }
        }}
        onBanPeer={(peerId, reason) => {
          if (authSession?.token) {
            multiplayer.sendAdminBan(authSession.token, peerId, reason);
          }
        }}
        onUnbanKey={(key) => {
          if (authSession?.token) {
            multiplayer.sendAdminUnban(authSession.token, key);
          }
        }}
        onBroadcastNotice={(text) => {
          if (authSession?.token) {
            multiplayer.sendAdminNotice(authSession.token, text);
          }
        }}
        onRefreshSnapshot={() => {
          if (authSession?.token) {
            multiplayer.subscribeAdmin(authSession.token);
          }
        }}
        onClose={() => setAdminOpen(false)}
      />

      {/* Centered 4-Second Admin Broadcast Notice */}
      {multiplayer.centerNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="center-admin-notice"
          className="pointer-events-none fixed inset-0 z-[55] flex items-center justify-center px-4"
        >
          <div className="max-w-lg rounded-2xl border border-[#eed796]/65 bg-[#101c13]/92 px-6 py-4 text-center text-[#fbf7ec] shadow-[0_18px_50px_rgba(0,0,0,0.75)]">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#eed796]">
              Thông báo từ {multiplayer.centerNotice.by}
            </div>
            <p className="mt-1.5 text-base sm:text-lg font-semibold leading-snug text-[#fbf7ec]">
              {multiplayer.centerNotice.text}
            </p>
          </div>
        </div>
      )}

      {/* Private Player Warning Modal (stays centered until player clicks OK) */}
      {multiplayer.playerWarning && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Cảnh báo riêng từ Quản trị viên"
          data-testid="player-warning-modal"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b100c]/82 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-300/60 bg-[#211b13] p-6 text-[#fbf7ec] shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
            <div className="flex items-center gap-2.5 text-amber-300">
              <ShieldAlert className="h-6 w-6 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-[#fff4d6]">
                Cảnh báo từ Quản trị viên
              </h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#f6ead0]">
              {multiplayer.playerWarning.reason}
            </p>
            <p className="mt-1.5 text-xs text-[#cbb898]">
              Người gửi: <b>{multiplayer.playerWarning.by}</b>
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                data-testid="player-warning-ok-btn"
                onClick={() => {
                  multiplayer.dismissPlayerWarning();
                  if (phase === 'playing') focusViewportCanvas();
                }}
                className="rounded-lg bg-amber-300 px-5 py-2 text-xs sm:text-sm font-bold text-[#1f170d] hover:bg-amber-200 transition-colors"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Server-enforced Kick / Ban Notice Modal */}
      {multiplayer.moderationNotice && (
        <div
          role="alertdialog"
          aria-modal="true"
          data-testid="moderation-notice-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c100d]/85 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-400/40 bg-[#1e1517] p-6 text-[#fbf7ec] shadow-2xl">
            <div className="flex items-center gap-2.5 text-rose-300">
              <ShieldAlert className="h-6 w-6 shrink-0" />
              <h2 className="font-display text-lg font-semibold">
                {multiplayer.moderationNotice.kind === 'banned'
                  ? 'Tài khoản đã bị Admin khóa (Ban)'
                  : 'Bạn đã bị Admin mời khỏi phòng (Kick)'}
              </h2>
            </div>
            <p className="mt-3 text-sm text-[#e8d9dc]">
              Lý do: <b>{multiplayer.moderationNotice.reason}</b>
            </p>
            <p className="mt-1 text-xs text-[#bdaab0]">
              Xử lý bởi: {multiplayer.moderationNotice.by}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => multiplayer.clearModerationNotice()}
                className="rounded-lg bg-[#eed796] px-4 py-2 text-xs font-semibold text-[#182419] hover:bg-[#f7e5b2]"
              >
                Đóng thông báo
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
