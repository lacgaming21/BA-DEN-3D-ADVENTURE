import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import {
  adminFloorHeightAt,
  createInitialAdminPlayerState,
  findNearestAdminStation,
  resolveAdminRoomCamera,
  stepAdminPlayerPhysics,
  type AdminInteractableTarget,
} from '../world/adminRoomMath';
import { buildAdminRoomScene } from '../world/adminRoomBuilder';
import {
  buildPlayerAvatar,
  buildRemotePlayerAvatar,
  type RemotePlayerAvatarHandle,
} from '../world/forestVehiclesAndAvatar';
import type { AdminComputerInfo, AdminSnapshotPayload, PlayerPoseSnapshot } from '../multiplayer/protocol';
import type { RemoteTargetEntry } from '../multiplayer/useMultiplayerClient';
import type { ActiveKeysSnapshot, GamePhase } from './ForestViewport';
import type { GraphicsSettings, PerformanceTelemetry } from './GraphicsSettingsModal';
import type { VirtualTouchInput } from './MobileTouchControls';
import { yawToCardinalVi } from '../world/forestMath';
import { detectLegacyOrOldMobileSpec, isSoftwareGlRenderer } from '../world/deviceCompat';

export interface AdminRoomHudTelemetry {
  zoneName: string;
  cardinal: string;
  x: number;
  z: number;
  sprinting: boolean;
  crouching: boolean;
  stamina: number;
  pointerLocked: boolean;
  nearestTarget: AdminInteractableTarget | null;
}

export interface AdminRoomControlHandle {
  togglePointerLock: () => void;
  triggerJump: () => void;
  interactNearest: () => void;
  focusCanvas: () => void;
}

interface AdminRoomViewportProps {
  phase: GamePhase;
  resetSignal: number;
  graphicsSettings: GraphicsSettings;
  playerColor: string;
  adminSnapshot: AdminSnapshotPayload | null;
  virtualTouchRef: MutableRefObject<VirtualTouchInput>;
  remoteTargetsRef: MutableRefObject<Map<string, RemoteTargetEntry>>;
  inputBlockedRef: MutableRefObject<boolean>;
  onLocalPose?: (pose: PlayerPoseSnapshot) => void;
  onCanvasInteract?: () => void;
  onActiveKeysChange: (keys: ActiveKeysSnapshot) => void;
  onAdminHudUpdate: (hud: AdminRoomHudTelemetry) => void;
  onPerfUpdate: (perf: PerformanceTelemetry) => void;
  onControlsReady?: (controls: AdminRoomControlHandle) => void;
  onSpectateComputer: (computer: AdminComputerInfo) => void;
  onOpenControlDashboard: () => void;
  onSwitchToMountain: () => void;
  onContextError?: (msg: string) => void;
  onFallbackTo2D?: (reason: string) => void;
}

function detectGpuInfo(): { isSoftwareGl: boolean; gpuName: string } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return { isSoftwareGl: true, gpuName: 'WebGL Fallback' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuName = String(gl.getParameter(param) ?? 'WebGL2 GPU');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = isSoftwareGlRenderer(gpuName);
    return { isSoftwareGl, gpuName };
  } catch {
    return { isSoftwareGl: false, gpuName: 'WebGL2 GPU' };
  }
}

export function AdminRoomViewport({
  phase,
  resetSignal,
  graphicsSettings,
  playerColor,
  adminSnapshot,
  virtualTouchRef,
  remoteTargetsRef,
  inputBlockedRef,
  onLocalPose,
  onCanvasInteract,
  onActiveKeysChange,
  onAdminHudUpdate,
  onPerfUpdate,
  onControlsReady,
  onSpectateComputer,
  onOpenControlDashboard,
  onSwitchToMountain,
  onContextError,
  onFallbackTo2D,
}: AdminRoomViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef(phase);
  const settingsRef = useRef(graphicsSettings);
  const snapshotRef = useRef(adminSnapshot);
  const playerColorRef = useRef(playerColor);
  const callbacksRef = useRef({
    onLocalPose,
    onCanvasInteract,
    onActiveKeysChange,
    onAdminHudUpdate,
    onPerfUpdate,
    onControlsReady,
    onSpectateComputer,
    onOpenControlDashboard,
    onSwitchToMountain,
    onContextError,
    onFallbackTo2D,
  });

  phaseRef.current = phase;
  settingsRef.current = graphicsSettings;
  snapshotRef.current = adminSnapshot;
  playerColorRef.current = playerColor;
  callbacksRef.current = {
    onLocalPose,
    onCanvasInteract,
    onActiveKeysChange,
    onAdminHudUpdate,
    onPerfUpdate,
    onControlsReady,
    onSpectateComputer,
    onOpenControlDashboard,
    onSwitchToMountain,
    onContextError,
    onFallbackTo2D,
  };

  const resetReqRef = useRef(resetSignal);
  const lastAppliedResetRef = useRef(resetSignal);
  resetReqRef.current = resetSignal;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const { isSoftwareGl, gpuName } = detectGpuInfo();
    const spec = detectLegacyOrOldMobileSpec({
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      hardwareConcurrency:
        typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined,
      deviceMemory:
        typeof navigator !== 'undefined'
          ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
          : undefined,
      gpuName,
    });
    const initS = settingsRef.current;
    const isLowSpec =
      isSoftwareGl ||
      spec.tier !== 'normal' ||
      initS.preset === 'ultralow' ||
      initS.preset === 'win7' ||
      initS.preset === 'performance';

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isLowSpec,
        powerPreference: 'high-performance',
        precision: initS.preset === 'ultralow' ? 'mediump' : 'highp',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Thiết bị không hỗ trợ WebGL, đã chuyển sang chế độ 2D.';
      if (callbacksRef.current.onFallbackTo2D) callbacksRef.current.onFallbackTo2D(msg);
      else callbacksRef.current.onContextError?.(msg);
      return;
    }

    const resolvePr = (s: GraphicsSettings) =>
      isLowSpec || isSoftwareGl
        ? Math.min(1, s.renderScale)
        : Math.min(window.devicePixelRatio || 1, Math.min(1.75, s.renderScale));

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(resolvePr(initS));
    renderer.shadowMap.enabled = !isLowSpec && initS.shadowResolution > 0;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const initW = Math.max(1, container.clientWidth || window.innerWidth);
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    renderer.setSize(initW, initH);
    renderer.domElement.className = 'block h-full w-full outline-none';
    renderer.domElement.tabIndex = 0;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      callbacksRef.current.onFallbackTo2D?.(
        'WebGL bị gián đoạn trên thiết bị này, đã tự chuyển sang Phòng Máy 2D.',
      );
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const camera = new THREE.PerspectiveCamera(72, initW / initH, 0.1, 80);
    const roomScene = buildAdminRoomScene(renderer, isSoftwareGl);

    // Contact shadow material reused for local + remote Admin avatars
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050a07,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const localAvatar = buildPlayerAvatar(roomScene.scene, isSoftwareGl, shadowMat);
    localAvatar.setColor(playerColorRef.current);
    const remoteAvatars = new Map<string, RemotePlayerAvatarHandle>();

    let player = createInitialAdminPlayerState();
    let camPos = new THREE.Vector3(player.x, player.y + player.eyeHeight, player.z);
    let camLook = new THREE.Vector3(player.x, player.y + player.eyeHeight, player.z - 5);
    let lastPlayerColor = playerColorRef.current;

    const keys = {
      w: false,
      a: false,
      s: false,
      d: false,
      space: false,
      shift: false,
      crouch: false,
    };
    let dragging = false;
    let pointerDownClient = { x: 0, y: 0 };
    let prevPointerClient = { x: 0, y: 0 };
    let jumpBuffered = false;
    let pointerLocked = false;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const syncKeys = () => {
      callbacksRef.current.onActiveKeysChange({
        ...keys,
        dragging,
      });
    };

    const handleInteractAction = (explicitTarget?: AdminInteractableTarget | null) => {
      const target =
        explicitTarget ??
        findNearestAdminStation(player.x, player.z, snapshotRef.current?.computers ?? []);
      if (!target) return;

      if (target.kind === 'portal-mountain') {
        if (document.pointerLockElement === renderer.domElement) {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore
          }
        }
        callbacksRef.current.onSwitchToMountain();
        return;
      }

      if (target.kind === 'master-desk') {
        if (document.pointerLockElement === renderer.domElement) {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore
          }
        }
        callbacksRef.current.onOpenControlDashboard();
        return;
      }

      if (target.kind === 'pc') {
        if (document.pointerLockElement === renderer.domElement) {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore
          }
        }
        if (target.computer) {
          callbacksRef.current.onSpectateComputer(target.computer);
        } else {
          callbacksRef.current.onOpenControlDashboard();
        }
      }
    };

    callbacksRef.current.onControlsReady?.({
      togglePointerLock: () => {
        if (document.pointerLockElement === renderer.domElement) {
          document.exitPointerLock();
        } else {
          try {
            void renderer.domElement.requestPointerLock();
          } catch {
            // Ignore
          }
        }
      },
      triggerJump: () => {
        jumpBuffered = true;
      },
      interactNearest: () => {
        handleInteractAction(null);
      },
      focusCanvas: () => {
        renderer.domElement.focus();
      },
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (inputBlockedRef.current || phaseRef.current !== 'playing') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.w = true;
      else if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.s = true;
      else if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.a = true;
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.d = true;
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = true;
      else if (e.code === 'KeyC' || e.code === 'ControlLeft') keys.crouch = true;
      else if (e.code === 'Space') {
        keys.space = true;
        jumpBuffered = true;
      } else if (e.code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        handleInteractAction(null);
      }
      syncKeys();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.w = false;
      else if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.s = false;
      else if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.a = false;
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.d = false;
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = false;
      else if (e.code === 'KeyC' || e.code === 'ControlLeft') keys.crouch = false;
      else if (e.code === 'Space') keys.space = false;
      syncKeys();
    };

    const onBlur = () => {
      keys.w = false;
      keys.a = false;
      keys.s = false;
      keys.d = false;
      keys.space = false;
      keys.shift = false;
      keys.crouch = false;
      dragging = false;
      syncKeys();
    };

    const onPointerDown = (e: PointerEvent) => {
      callbacksRef.current.onCanvasInteract?.();
      if (phaseRef.current !== 'playing' || inputBlockedRef.current) return;
      renderer.domElement.focus();
      dragging = true;
      pointerDownClient = { x: e.clientX, y: e.clientY };
      prevPointerClient = { x: e.clientX, y: e.clientY };
      syncKeys();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing' || inputBlockedRef.current) return;
      if (document.pointerLockElement === renderer.domElement) {
        const sens = 0.0022 * (settingsRef.current.mouseSensitivity ?? 1);
        player.yaw -= e.movementX * sens;
        player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch - e.movementY * sens));
      } else if (dragging) {
        const dx = e.clientX - prevPointerClient.x;
        const dy = e.clientY - prevPointerClient.y;
        prevPointerClient = { x: e.clientX, y: e.clientY };
        const sens = 0.004 * (settingsRef.current.mouseSensitivity ?? 1);
        player.yaw -= dx * sens;
        player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch - dy * sens));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownClient.x, e.clientY - pointerDownClient.y);
      dragging = false;
      syncKeys();

      // Quick click on a 3D monitor or portal triggers interaction directly
      if (
        moved < 6 &&
        phaseRef.current === 'playing' &&
        !inputBlockedRef.current &&
        document.pointerLockElement !== renderer.domElement
      ) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(roomScene.interactables, false);
        if (hits.length > 0 && hits[0].distance <= 9.5) {
          const data = hits[0].object.userData as {
            interactKind?: string;
            stationIndex?: number;
          };
          if (data.interactKind === 'portal-mountain') {
            handleInteractAction({
              kind: 'portal-mountain',
              label: 'Cổng Dịch Chuyển · Núi Bà Đen',
              distance: hits[0].distance,
            });
          } else if (data.interactKind === 'master-desk') {
            handleInteractAction({
              kind: 'master-desk',
              label: 'Bàn Chỉ Huy Trung Tâm',
              distance: hits[0].distance,
            });
          } else if (data.interactKind === 'pc' && typeof data.stationIndex === 'number') {
            const comps = snapshotRef.current?.computers ?? [];
            const comp = comps[data.stationIndex] ?? null;
            if (comp) {
              callbacksRef.current.onSpectateComputer(comp);
            } else {
              callbacksRef.current.onOpenControlDashboard();
            }
          }
        }
      }
    };

    const onPointerLockChange = () => {
      pointerLocked = document.pointerLockElement === renderer.domElement;
    };

    const onResize = () => {
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    if (!isSoftwareGl) {
      renderer.compile(roomScene.scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    let lastTimeMs = performance.now();
    let startMs = lastTimeMs;
    let hudTimer = 0;
    let perfFrames = 0;
    let perfAccMs = 0;
    const desiredCamPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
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

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;
      const elapsedSec = (nowMs - startMs) / 1000;

      if (resetReqRef.current !== lastAppliedResetRef.current) {
        lastAppliedResetRef.current = resetReqRef.current;
        player = createInitialAdminPlayerState();
      }

      if (playerColorRef.current !== lastPlayerColor) {
        lastPlayerColor = playerColorRef.current;
        localAvatar.setColor(lastPlayerColor);
      }

      if (phaseRef.current === 'playing' && !inputBlockedRef.current) {
        const vt = virtualTouchRef.current;
        player = stepAdminPlayerPhysics(
          player,
          {
            forward: keys.w,
            backward: keys.s,
            left: keys.a,
            right: keys.d,
            sprint: keys.shift || vt.sprint,
            crouch: keys.crouch || vt.crouch,
            jump: jumpBuffered || vt.jumpHeld,
            moveAnalogX: vt.moveX,
            moveAnalogY: vt.moveY,
          },
          dt,
        );
        jumpBuffered = false;
      }

      // Send local Admin pose for multi-admin presence in Phòng Máy Admin
      callbacksRef.current.onLocalPose?.({
        x: player.x,
        y: player.y,
        z: player.z,
        yaw: player.yaw,
        pitch: player.pitch,
        vx: player.vx,
        vz: player.vz,
        grounded: player.grounded,
        inWater: false,
        crouching: player.crouching,
        ridingVehicle: false,
      });

      // Update remote peers in Room 2 (if multiple admins enter Phòng Máy Admin)
      const activeRemoteIds = new Set<string>();
      for (const [id, entry] of remoteTargetsRef.current.entries()) {
        activeRemoteIds.add(id);
        let handle = remoteAvatars.get(id);
        if (!handle) {
          handle = buildRemotePlayerAvatar(
            roomScene.scene,
            isSoftwareGl,
            shadowMat,
            entry.info,
          );
          remoteAvatars.set(id, handle);
        }
        handle.setAppearance(entry.info.name, entry.info.color);
        handle.updateRemote(entry.target, dt, elapsedSec);
      }
      for (const [id, handle] of remoteAvatars.entries()) {
        if (!activeRemoteIds.has(id)) {
          handle.dispose();
          remoteAvatars.delete(id);
        }
      }

      // Camera positioning (FPS / TPS-Near / TPS-Wide) with indoor wall/ceiling containment
      const camMode = settingsRef.current.cameraMode;
      const anchorY = player.y + player.eyeHeight;
      const forwardX = -Math.sin(player.yaw) * Math.cos(player.pitch);
      const forwardY = Math.sin(player.pitch);
      const forwardZ = -Math.cos(player.yaw) * Math.cos(player.pitch);

      const showBody = camMode !== 'fps';
      localAvatar.update(
        {
          x: player.x,
          y: player.y,
          z: player.z,
          vx: player.vx,
          vy: player.vy,
          vz: player.vz,
          yaw: player.yaw,
          pitch: player.pitch,
          grounded: player.grounded,
          inWater: false,
          waterDepth: 0,
          surface: 'stone',
          coyoteTimer: 0,
          jumpBufferTimer: 0,
          stepDistance: player.bobPhase * 0.4,
          justJumped: false,
          justLanded: false,
          justEnteredWater: false,
          landingSpeed: 0,
          stamina: player.stamina,
          sprinting: player.sprinting,
          crouching: player.crouching,
          eyeHeight: player.eyeHeight,
        },
        showBody,
        false,
        elapsedSec,
        dt,
      );

      if (camMode === 'fps') {
        const bob = Math.sin(player.bobPhase) * 0.03 * Math.min(1, Math.hypot(player.vx, player.vz) / 4);
        desiredCamPos.set(player.x, anchorY + bob, player.z);
        desiredLook.set(
          player.x + forwardX * 6,
          anchorY + bob + forwardY * 6,
          player.z + forwardZ * 6,
        );
        camPos.copy(desiredCamPos);
        camLook.copy(desiredLook);
      } else {
        const dist = camMode === 'tps-wide' ? 4.2 : 2.6;
        const heightOffset = camMode === 'tps-wide' ? 1.15 : 0.65;
        const clamped = resolveAdminRoomCamera(
          player.x,
          anchorY,
          player.z,
          player.x - forwardX * dist,
          anchorY + heightOffset - forwardY * dist * 0.65,
          player.z - forwardZ * dist,
        );
        desiredCamPos.set(clamped.x, clamped.y, clamped.z);
        desiredLook.set(player.x + forwardX * 4, anchorY + forwardY * 2, player.z + forwardZ * 4);
        const camAlpha = 1 - Math.exp(-16 * dt);
        camPos.lerp(desiredCamPos, camAlpha);
        camLook.lerp(desiredLook, camAlpha);
      }

      camera.position.copy(camPos);
      camera.lookAt(camLook);

      const nearest = findNearestAdminStation(
        player.x,
        player.z,
        snapshotRef.current?.computers ?? [],
      );
      const highlightedIndex = nearest?.kind === 'pc' ? nearest.slot.index : null;
      roomScene.updateVisuals(elapsedSec, snapshotRef.current, highlightedIndex);

      renderer.render(roomScene.scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.12) {
        hudTimer = 0;
        const zoneLabel =
          nearest?.kind === 'pc'
            ? `Phòng Máy Admin · ${nearest.slot.code}`
            : nearest?.kind === 'portal-mountain'
              ? 'Cổng Dịch Chuyển Núi Bà Đen'
              : adminFloorHeightAt(player.x, player.z) > 0.05
                ? 'Bục Chỉ Huy Trung Tâm'
                : 'Phòng Máy Tính Admin (16 Máy)';
        callbacksRef.current.onAdminHudUpdate({
          zoneName: zoneLabel,
          cardinal: yawToCardinalVi(player.yaw),
          x: player.x,
          z: player.z,
          sprinting: player.sprinting,
          crouching: player.crouching,
          stamina: player.stamina,
          pointerLocked,
          nearestTarget: nearest,
        });
      }

      perfFrames += 1;
      perfAccMs += dt * 1000;
      if (perfAccMs >= 500) {
        const avgFrame = perfAccMs / perfFrames;
        const fps = Math.max(1, Math.round(1000 / avgFrame));
        callbacksRef.current.onPerfUpdate({
          fps,
          frameTimeMs: Math.round(avgFrame * 10) / 10,
          renderWidth: renderer.domElement.width,
          renderHeight: renderer.domElement.height,
          drawCalls: renderer.info.render.calls,
          gpuName,
          textureResolutionPx: 512,
          isSoftwareGl,
        });
        perfFrames = 0;
        perfAccMs = 0;
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) frameId = window.setTimeout(tick, 16);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      for (const handle of remoteAvatars.values()) handle.dispose();
      remoteAvatars.clear();
      localAvatar.dispose();
      shadowMat.dispose();
      roomScene.dispose();
      renderer.dispose();
    };
  }, [inputBlockedRef, remoteTargetsRef, virtualTouchRef]);

  return (
    <div
      ref={containerRef}
      data-testid="admin-room-viewport"
      className="h-full w-full select-none"
    />
  );
}
