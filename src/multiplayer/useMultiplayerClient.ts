import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import {
  CENTER_NOTICE_DURATION_MS,
  DEFAULT_ROOM_ID,
  MAX_CHAT_HISTORY,
  PLAYER_COLORS,
  applyRosterEvent,
  createDefaultPoseSnapshot,
  generateDefaultNickname,
  resolveGameRoomId,
  sanitizeChatText,
  sanitizeNickname,
  sanitizePlayerColor,
  sanitizeRockHitInput,
  sanitizeThrowInput,
  type AdminSnapshotPayload,
  type ChatMessage,
  type ClientToServerMessage,
  type PlayerPoseSnapshot,
  type RemotePlayerInfo,
  type RockHitPayload,
  type ServerToClientMessage,
  type ThrowEventPayload,
} from './protocol';

export type MultiplayerStatus = 'connecting' | 'connected' | 'local' | 'disconnected';

export interface RemoteTargetEntry {
  info: RemotePlayerInfo;
  target: PlayerPoseSnapshot;
}

export interface LocalIdentity {
  name: string;
  color: string;
  roomId: string;
}

export interface ModerationNotice {
  kind: 'kicked' | 'banned';
  reason: string;
  by: string;
}

export interface CenterBroadcastNotice {
  id: string;
  text: string;
  by: string;
  timestamp: number;
}

export interface PlayerWarningNotice {
  id: string;
  reason: string;
  by: string;
  timestamp: number;
}

export interface UseMultiplayerClientResult {
  status: MultiplayerStatus;
  selfId: string | null;
  identity: LocalIdentity;
  onlinePlayers: RemotePlayerInfo[];
  chatMessages: ChatMessage[];
  lastChatActivityAt: number;
  adminSnapshot: AdminSnapshotPayload | null;
  adminError: string | null;
  moderationNotice: ModerationNotice | null;
  centerNotice: CenterBroadcastNotice | null;
  playerWarning: PlayerWarningNotice | null;
  remoteTargetsRef: MutableRefObject<Map<string, RemoteTargetEntry>>;
  joinRoom: (next: Partial<LocalIdentity> & { authToken?: string | null }) => void;
  setAuthToken: (token: string | null) => void;
  clearModerationNotice: () => void;
  dismissPlayerWarning: () => void;
  subscribeAdmin: (authToken: string) => void;
  unsubscribeAdmin: () => void;
  sendAdminKick: (authToken: string, targetId: string, reason?: string) => void;
  sendAdminBan: (authToken: string, targetId: string, reason?: string) => void;
  sendAdminWarn: (authToken: string, targetId: string, reason?: string) => void;
  sendAdminUnban: (authToken: string, key: string) => void;
  sendAdminNotice: (authToken: string, text: string) => void;
  sendLocalPose: (pose: PlayerPoseSnapshot) => void;
  sendThrowRock: (input: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
  }) => void;
  sendRockHit: (input: {
    targetId: string;
    targetName: string;
    x: number;
    y: number;
    z: number;
  }) => void;
  setRockCallbacks: (callbacks: {
    onRemoteThrow?: (ev: ThrowEventPayload) => void;
    onRemoteRockHit?: (ev: RockHitPayload) => void;
  }) => void;
  sendChat: (rawText: string) => void;
}

function getInitialRoomFromUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_ROOM_ID;
  const params = new URLSearchParams(window.location.search);
  return resolveGameRoomId(params.get('room'));
}

export function useMultiplayerClient(
  autoJoinOnConnect = false,
  onRoomHasPeers?: (peerCount: number) => void,
): UseMultiplayerClientResult {
  const [identity, setIdentity] = useState<LocalIdentity>(() => ({
    name: generateDefaultNickname(),
    color: PLAYER_COLORS[0].hex,
    roomId: getInitialRoomFromUrl(),
  }));
  const [status, setStatus] = useState<MultiplayerStatus>('connecting');
  const [selfId, setSelfId] = useState<string | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<RemotePlayerInfo[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [lastChatActivityAt, setLastChatActivityAt] = useState<number>(() => Date.now());
  const [adminSnapshot, setAdminSnapshot] = useState<AdminSnapshotPayload | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [moderationNotice, setModerationNotice] = useState<ModerationNotice | null>(null);
  const [centerNotice, setCenterNotice] = useState<CenterBroadcastNotice | null>(null);
  const [playerWarning, setPlayerWarning] = useState<PlayerWarningNotice | null>(null);

  const remoteTargetsRef = useRef<Map<string, RemoteTargetEntry>>(new Map());
  const identityRef = useRef<LocalIdentity>(identity);
  const authTokenRef = useRef<string | null>(null);
  const adminSubscribedTokenRef = useRef<string | null>(null);
  const selfIdRef = useRef<string | null>(null);
  const centerNoticeTimerRef = useRef<number | null>(null);
  const hasEnteredRef = useRef<boolean>(autoJoinOnConnect);
  const onRoomHasPeersRef = useRef(onRoomHasPeers);
  onRoomHasPeersRef.current = onRoomHasPeers;
  const wsRef = useRef<WebSocket | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const bcRoomRef = useRef<string | null>(null);
  const localFallbackIdRef = useRef<string>(
    `local-${Math.random().toString(36).slice(2, 10)}`,
  );
  const lastPoseRef = useRef<PlayerPoseSnapshot>(createDefaultPoseSnapshot());
  const lastPoseSentAtRef = useRef<number>(0);
  const usingFallbackRef = useRef<boolean>(false);
  const throwSeqRef = useRef<number>(0);
  const onRemoteThrowRef = useRef<((ev: ThrowEventPayload) => void) | undefined>(undefined);
  const onRemoteRockHitRef = useRef<((ev: RockHitPayload) => void) | undefined>(undefined);

  identityRef.current = identity;

  const appendChat = useCallback((msg: ChatMessage) => {
    setChatMessages((prev) => {
      if (prev.some((item) => item.id === msg.id)) return prev;
      const next = [...prev, msg];
      return next.length > MAX_CHAT_HISTORY ? next.slice(next.length - MAX_CHAT_HISTORY) : next;
    });
    setLastChatActivityAt(Date.now());
  }, []);

  const syncTargetsFromRoster = useCallback((roster: readonly RemotePlayerInfo[]) => {
    const activeIds = new Set<string>();
    for (const player of roster) {
      activeIds.add(player.id);
      const existing = remoteTargetsRef.current.get(player.id);
      if (existing) {
        existing.info = player;
        existing.target = player.pose;
      } else {
        remoteTargetsRef.current.set(player.id, {
          info: player,
          target: { ...player.pose },
        });
      }
    }
    for (const id of remoteTargetsRef.current.keys()) {
      if (!activeIds.has(id)) {
        remoteTargetsRef.current.delete(id);
      }
    }
  }, []);

  const handleServerEvent = useCallback(
    (msg: ServerToClientMessage) => {
      if (msg.type === 'pong') return;

      if (msg.type === 'init') {
        selfIdRef.current = msg.selfId;
        setSelfId(msg.selfId);
        const serverRoom = resolveGameRoomId(msg.roomId);
        if (identityRef.current.roomId !== serverRoom) {
          const synced = { ...identityRef.current, roomId: serverRoom };
          identityRef.current = synced;
          setIdentity(synced);
        }
        const nextRoster = applyRosterEvent([], msg, msg.selfId);
        setOnlinePlayers(nextRoster);
        syncTargetsFromRoster(nextRoster);
        if (nextRoster.length > 0) {
          onRoomHasPeersRef.current?.(nextRoster.length);
        }
        return;
      }

      if (msg.type === 'player:joined') {
        setOnlinePlayers((prev) => {
          const next = applyRosterEvent(prev, msg, selfIdRef.current);
          syncTargetsFromRoster(next);
          return next;
        });
        return;
      }

      if (msg.type === 'player:left') {
        remoteTargetsRef.current.delete(msg.id);
        setOnlinePlayers((prev) => applyRosterEvent(prev, msg, selfIdRef.current));
        return;
      }

      if (msg.type === 'player:state') {
        if (msg.id === selfIdRef.current) return;
        const entry = remoteTargetsRef.current.get(msg.id);
        if (entry) {
          entry.target = msg.pose;
          entry.info = {
            ...entry.info,
            pose: msg.pose,
            updatedAt: msg.updatedAt,
          };
        }
        return;
      }

      if (msg.type === 'player:throw') {
        if (msg.throwEvent.id === selfIdRef.current) return;
        onRemoteThrowRef.current?.(msg.throwEvent);
        return;
      }

      if (msg.type === 'player:rock_hit') {
        if (msg.hitEvent.attackerId === selfIdRef.current) return;
        onRemoteRockHitRef.current?.(msg.hitEvent);
        return;
      }

      if (msg.type === 'chat:msg') {
        appendChat(msg.message);
        return;
      }

      if (msg.type === 'admin:snapshot') {
        setAdminError(null);
        setAdminSnapshot(msg.snapshot);
        return;
      }

      if (msg.type === 'admin:error') {
        setAdminError(msg.error);
        return;
      }

      if (msg.type === 'admin:notice_broadcast') {
        if (centerNoticeTimerRef.current !== null) {
          window.clearTimeout(centerNoticeTimerRef.current);
        }
        setCenterNotice({
          id: msg.id,
          text: msg.text,
          by: msg.by,
          timestamp: msg.timestamp,
        });
        centerNoticeTimerRef.current = window.setTimeout(() => {
          setCenterNotice(null);
          centerNoticeTimerRef.current = null;
        }, CENTER_NOTICE_DURATION_MS);
        return;
      }

      if (msg.type === 'admin:warned') {
        setPlayerWarning({
          id: msg.id,
          reason: msg.reason,
          by: msg.by,
          timestamp: msg.timestamp,
        });
        return;
      }

      if (msg.type === 'admin:kicked' || msg.type === 'admin:banned') {
        hasEnteredRef.current = false;
        remoteTargetsRef.current.clear();
        setOnlinePlayers([]);
        setModerationNotice({
          kind: msg.type === 'admin:banned' ? 'banned' : 'kicked',
          reason: msg.reason,
          by: msg.by,
        });
      }
    },
    [appendChat, syncTargetsFromRoster],
  );

  // Primary WebSocket transport with BroadcastChannel fallback when WS unavailable
  useEffect(() => {
    let disposed = false;
    let reconnectTimer = 0;
    let retryMs = 900;

    const sendJoinOverWs = (ws: WebSocket) => {
      const id = identityRef.current;
      const payload: ClientToServerMessage = {
        type: 'join',
        roomId: id.roomId,
        name: id.name,
        color: id.color,
        pose: lastPoseRef.current,
        authToken: authTokenRef.current ?? undefined,
      };
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };

    const openLocalChannel = (roomId: string) => {
      if (typeof BroadcastChannel === 'undefined') return;
      if (bcRef.current && bcRoomRef.current === roomId && usingFallbackRef.current) {
        return;
      }
      if (bcRef.current && bcRoomRef.current && bcRoomRef.current !== roomId) {
        bcRef.current.postMessage({
          kind: 'bye',
          id: localFallbackIdRef.current,
          name: identityRef.current.name,
        });
      }
      bcRef.current?.close();
      const ch = new BroadcastChannel(`rung-ban-mai-room-${roomId}`);
      bcRef.current = ch;
      bcRoomRef.current = roomId;
      usingFallbackRef.current = true;
      selfIdRef.current = localFallbackIdRef.current;
      setSelfId(localFallbackIdRef.current);
      setStatus('local');

      ch.onmessage = (ev) => {
        if (!usingFallbackRef.current) return;
        const data = ev.data as
          | { kind: 'hello'; player: RemotePlayerInfo }
          | { kind: 'state'; id: string; pose: PlayerPoseSnapshot }
          | { kind: 'throw'; throwEvent: ThrowEventPayload }
          | { kind: 'rock_hit'; hitEvent: RockHitPayload }
          | { kind: 'chat'; message: ChatMessage }
          | { kind: 'bye'; id: string; name: string };
        if (!data || data.kind === undefined) return;
        if (data.kind === 'hello' && data.player.id !== localFallbackIdRef.current) {
          handleServerEvent({ type: 'player:joined', player: data.player });
        } else if (data.kind === 'state' && data.id !== localFallbackIdRef.current) {
          handleServerEvent({
            type: 'player:state',
            id: data.id,
            pose: data.pose,
            updatedAt: Date.now(),
          });
        } else if (data.kind === 'throw' && data.throwEvent.id !== localFallbackIdRef.current) {
          handleServerEvent({ type: 'player:throw', throwEvent: data.throwEvent });
        } else if (data.kind === 'rock_hit' && data.hitEvent.attackerId !== localFallbackIdRef.current) {
          handleServerEvent({ type: 'player:rock_hit', hitEvent: data.hitEvent });
        } else if (data.kind === 'chat') {
          appendChat(data.message);
        } else if (data.kind === 'bye') {
          handleServerEvent({ type: 'player:left', id: data.id, name: data.name });
        }
      };

      ch.postMessage({
        kind: 'hello',
        player: {
          id: localFallbackIdRef.current,
          name: identityRef.current.name,
          color: identityRef.current.color,
          pose: lastPoseRef.current,
          updatedAt: Date.now(),
        },
      });
    };

    const connectWs = () => {
      if (disposed || typeof window === 'undefined') return;
      setStatus((prev) => (prev === 'local' ? 'local' : 'connecting'));
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws`;

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        openLocalChannel(identityRef.current.roomId);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        usingFallbackRef.current = false;
        bcRef.current?.close();
        bcRef.current = null;
        bcRoomRef.current = null;
        retryMs = 900;
        setStatus('connected');
        if (hasEnteredRef.current) {
          sendJoinOverWs(ws);
        }
        if (adminSubscribedTokenRef.current) {
          ws.send(
            JSON.stringify({
              type: 'admin:subscribe',
              authToken: adminSubscribedTokenRef.current,
            } satisfies ClientToServerMessage),
          );
        }
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as ServerToClientMessage;
          handleServerEvent(parsed);
        } catch {
          // Ignore malformed server packet
        }
      };

      ws.onclose = (ev) => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (disposed) return;
        setStatus('disconnected');
        if (ev.code === 4001 || ev.code === 4003) {
          // Kicked or banned by Admin: do not auto-rejoin silently
          return;
        }
        openLocalChannel(identityRef.current.roomId);
        reconnectTimer = window.setTimeout(() => {
          retryMs = Math.min(8000, Math.round(retryMs * 1.5));
          connectWs();
        }, retryMs);
      };

      ws.onerror = () => {
        // Error handler delegates cleanup to onclose
      };
    };

    connectWs();

    const handleBeforeUnload = () => {
      if (usingFallbackRef.current && bcRef.current) {
        bcRef.current.postMessage({
          kind: 'bye',
          id: localFallbackIdRef.current,
          name: identityRef.current.name,
        });
      }
      const activeWs = wsRef.current;
      if (activeWs && activeWs.readyState === WebSocket.OPEN) {
        activeWs.close(1000, 'tab_closed');
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      if (centerNoticeTimerRef.current !== null) {
        window.clearTimeout(centerNoticeTimerRef.current);
        centerNoticeTimerRef.current = null;
      }
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      handleBeforeUnload();
      bcRef.current?.close();
      bcRef.current = null;
      bcRoomRef.current = null;
      if (wsRef.current) {
        wsRef.current.close(1000, 'unmount');
        wsRef.current = null;
      }
    };
  }, [appendChat, handleServerEvent]);

  const setAuthToken = useCallback((token: string | null) => {
    authTokenRef.current = token;
  }, []);

  const clearModerationNotice = useCallback(() => {
    setModerationNotice(null);
  }, []);

  const dismissPlayerWarning = useCallback(() => {
    setPlayerWarning(null);
  }, []);

  const joinRoom = useCallback(
    (next: Partial<LocalIdentity> & { authToken?: string | null }) => {
      hasEnteredRef.current = true;
      if (next.authToken !== undefined) {
        authTokenRef.current = next.authToken;
      }
      const prev = identityRef.current;
      const resolved: LocalIdentity = {
        name: sanitizeNickname(next.name ?? prev.name, prev.name),
        color: sanitizePlayerColor(next.color ?? prev.color),
        roomId: resolveGameRoomId(next.roomId ?? prev.roomId),
      };
      const roomChanged = resolved.roomId !== prev.roomId;
      identityRef.current = resolved;
      setIdentity(resolved);

      if (roomChanged) {
        remoteTargetsRef.current.clear();
        setOnlinePlayers([]);
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.set('room', resolved.roomId);
          window.history.replaceState(null, '', url.toString());
        }
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        const msg: ClientToServerMessage = {
          type: 'join',
          roomId: resolved.roomId,
          name: resolved.name,
          color: resolved.color,
          pose: lastPoseRef.current,
          authToken: authTokenRef.current ?? undefined,
        };
        ws.send(JSON.stringify(msg));
      } else {
        // Re-open WS if previously kicked/closed
        if (!wsRef.current && typeof window !== 'undefined' && !usingFallbackRef.current) {
          const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          try {
            const freshWs = new WebSocket(`${proto}//${window.location.host}/ws`);
            wsRef.current = freshWs;
            freshWs.onopen = () => {
              setStatus('connected');
              freshWs.send(
                JSON.stringify({
                  type: 'join',
                  roomId: resolved.roomId,
                  name: resolved.name,
                  color: resolved.color,
                  pose: lastPoseRef.current,
                  authToken: authTokenRef.current ?? undefined,
                } satisfies ClientToServerMessage),
              );
            };
            freshWs.onmessage = (ev) => {
              try {
                handleServerEvent(JSON.parse(String(ev.data)) as ServerToClientMessage);
              } catch {
                // Ignore
              }
            };
            freshWs.onclose = () => {
              if (wsRef.current === freshWs) wsRef.current = null;
            };
          } catch {
            // Fall through to BroadcastChannel
          }
        }
        if (usingFallbackRef.current && typeof BroadcastChannel !== 'undefined') {
          if (roomChanged || bcRoomRef.current !== resolved.roomId) {
            if (bcRef.current) {
              bcRef.current.postMessage({
                kind: 'bye',
                id: localFallbackIdRef.current,
                name: prev.name,
              });
              bcRef.current.close();
            }
            const prevOnMessage = bcRef.current?.onmessage ?? null;
            const ch = new BroadcastChannel(`rung-ban-mai-room-${resolved.roomId}`);
            ch.onmessage = prevOnMessage;
            bcRef.current = ch;
            bcRoomRef.current = resolved.roomId;
          }
          bcRef.current?.postMessage({
            kind: 'hello',
            player: {
              id: localFallbackIdRef.current,
              name: resolved.name,
              color: resolved.color,
              pose: lastPoseRef.current,
              updatedAt: Date.now(),
            },
          });
        }
      }
    },
    [handleServerEvent],
  );

  const subscribeAdmin = useCallback((authToken: string) => {
    adminSubscribedTokenRef.current = authToken;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'admin:subscribe', authToken } satisfies ClientToServerMessage));
    }
  }, []);

  const unsubscribeAdmin = useCallback(() => {
    adminSubscribedTokenRef.current = null;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'admin:unsubscribe' } satisfies ClientToServerMessage));
    }
  }, []);

  const sendAdminKick = useCallback((authToken: string, targetId: string, reason?: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'admin:kick',
          authToken,
          targetId,
          reason,
        } satisfies ClientToServerMessage),
      );
    }
  }, []);

  const sendAdminBan = useCallback((authToken: string, targetId: string, reason?: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'admin:ban',
          authToken,
          targetId,
          reason,
        } satisfies ClientToServerMessage),
      );
    }
  }, []);

  const sendAdminWarn = useCallback((authToken: string, targetId: string, reason?: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'admin:warn',
          authToken,
          targetId,
          reason,
        } satisfies ClientToServerMessage),
      );
    }
  }, []);

  const sendAdminUnban = useCallback((authToken: string, key: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'admin:unban',
          authToken,
          key,
        } satisfies ClientToServerMessage),
      );
    }
  }, []);

  const sendAdminNotice = useCallback((authToken: string, text: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'admin:notice',
          authToken,
          text,
        } satisfies ClientToServerMessage),
      );
    }
  }, []);

  const sendLocalPose = useCallback((pose: PlayerPoseSnapshot) => {
    const prev = lastPoseRef.current;
    const now = performance.now();
    const stateFlagChanged =
      pose.grounded !== prev.grounded ||
      pose.inWater !== prev.inWater ||
      pose.crouching !== prev.crouching ||
      pose.ridingVehicle !== prev.ridingVehicle;

    const movedDistSq =
      (pose.x - prev.x) ** 2 + (pose.y - prev.y) ** 2 + (pose.z - prev.z) ** 2;
    const yawDiff = Math.abs(pose.yaw - prev.yaw);
    const pitchDiff = Math.abs(pose.pitch - prev.pitch);
    const changedEnough = movedDistSq > 0.0004 || yawDiff > 0.015 || pitchDiff > 0.02;

    if (
      !stateFlagChanged &&
      movedDistSq <= 1.0 &&
      (!changedEnough || now - lastPoseSentAtRef.current < 50)
    ) {
      return;
    }

    lastPoseRef.current = pose;
    lastPoseSentAtRef.current = now;

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      const payload: ClientToServerMessage = { type: 'state', pose };
      ws.send(JSON.stringify(payload));
    } else if (usingFallbackRef.current && bcRef.current) {
      bcRef.current.postMessage({
        kind: 'state',
        id: localFallbackIdRef.current,
        pose,
      });
    }
  }, []);

  const sendThrowRock = useCallback(
    (input: {
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      yaw: number;
    }) => {
      throwSeqRef.current += 1;
      const clean = sanitizeThrowInput({ ...input, seq: throwSeqRef.current });
      if (!clean) return;

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        const payload: ClientToServerMessage = { type: 'throw', ...clean };
        ws.send(JSON.stringify(payload));
      } else if (usingFallbackRef.current && bcRef.current) {
        const throwEvent: ThrowEventPayload = {
          id: localFallbackIdRef.current,
          name: identityRef.current.name,
          color: identityRef.current.color,
          ...clean,
          thrownAt: Date.now(),
        };
        bcRef.current.postMessage({ kind: 'throw', throwEvent });
      }
    },
    [],
  );

  const sendRockHit = useCallback(
    (input: { targetId: string; targetName: string; x: number; y: number; z: number }) => {
      const clean = sanitizeRockHitInput(input);
      if (!clean) return;

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        const payload: ClientToServerMessage = { type: 'rock_hit', ...clean };
        ws.send(JSON.stringify(payload));
      } else if (usingFallbackRef.current && bcRef.current) {
        const hitEvent: RockHitPayload = {
          attackerId: localFallbackIdRef.current,
          attackerName: identityRef.current.name,
          targetId: clean.targetId,
          targetName: clean.targetName,
          x: clean.x,
          y: clean.y,
          z: clean.z,
          hitAt: Date.now(),
        };
        bcRef.current.postMessage({ kind: 'rock_hit', hitEvent });
      }
    },
    [],
  );

  const setRockCallbacks = useCallback(
    (callbacks: {
      onRemoteThrow?: (ev: ThrowEventPayload) => void;
      onRemoteRockHit?: (ev: RockHitPayload) => void;
    }) => {
      onRemoteThrowRef.current = callbacks.onRemoteThrow;
      onRemoteRockHitRef.current = callbacks.onRemoteRockHit;
    },
    [],
  );

  const sendChat = useCallback(
    (rawText: string) => {
      const text = sanitizeChatText(rawText);
      if (!text) return;

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        const payload: ClientToServerMessage = { type: 'chat', text };
        ws.send(JSON.stringify(payload));
      } else {
        const msg: ChatMessage = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind: 'chat',
          senderId: localFallbackIdRef.current,
          senderName: identityRef.current.name,
          senderColor: identityRef.current.color,
          text,
          timestamp: Date.now(),
        };
        appendChat(msg);
        bcRef.current?.postMessage({ kind: 'chat', message: msg });
      }
    },
    [appendChat],
  );

  return {
    status,
    selfId,
    identity,
    onlinePlayers,
    chatMessages,
    lastChatActivityAt,
    adminSnapshot,
    adminError,
    moderationNotice,
    centerNotice,
    playerWarning,
    remoteTargetsRef,
    joinRoom,
    setAuthToken,
    clearModerationNotice,
    dismissPlayerWarning,
    subscribeAdmin,
    unsubscribeAdmin,
    sendAdminKick,
    sendAdminBan,
    sendAdminWarn,
    sendAdminUnban,
    sendAdminNotice,
    sendLocalPose,
    sendThrowRock,
    sendRockHit,
    setRockCallbacks,
    sendChat,
  };
}
