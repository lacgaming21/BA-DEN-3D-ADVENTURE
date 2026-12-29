export interface PlayerColorOption {
  hex: string;
  label: string;
}

export const PLAYER_COLORS: readonly PlayerColorOption[] = [
  { hex: '#4f8f5b', label: 'Xanh Rừng' },
  { hex: '#e3b549', label: 'Vàng Nắng' },
  { hex: '#4fb3d9', label: 'Xanh Biển' },
  { hex: '#d96b52', label: 'Đỏ Cam' },
  { hex: '#a876d9', label: 'Tím Hoa' },
  { hex: '#e686a9', label: 'Hồng Mai' },
] as const;

export const ROOM_NUI_BA_DEN = 'NUI-BA-DEN';
export const ROOM_ADMIN_PC = 'PHONG-MAY-ADMIN';
export const DEFAULT_ROOM_ID = ROOM_NUI_BA_DEN;
export const MAX_CHAT_HISTORY = 40;
export const MAX_CHAT_LENGTH = 160;
export const CENTER_NOTICE_DURATION_MS = 4000;

export interface GameRoomDefinition {
  id: typeof ROOM_NUI_BA_DEN | typeof ROOM_ADMIN_PC;
  index: 1 | 2;
  name: string;
  subtitle: string;
  adminOnly: boolean;
}

export const GAME_ROOMS: readonly GameRoomDefinition[] = [
  {
    id: ROOM_NUI_BA_DEN,
    index: 1,
    name: 'Phòng 1 · Núi Bà Đen & Di Tích',
    subtitle: 'Bản đồ ngoài trời 986m, Cáp Treo & Khu Di Tích',
    adminOnly: false,
  },
  {
    id: ROOM_ADMIN_PC,
    index: 2,
    name: 'Phòng 2 · Phòng Máy Tính Admin',
    subtitle: 'Bản đồ 3D trung tâm điều hành 16 máy trạm dành riêng Admin',
    adminOnly: true,
  },
] as const;

export interface PlayerPoseSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  grounded: boolean;
  inWater: boolean;
  crouching: boolean;
  ridingVehicle: boolean;
}

export interface RemotePlayerInfo {
  id: string;
  name: string;
  color: string;
  pose: PlayerPoseSnapshot;
  updatedAt: number;
}

export interface ThrowEventPayload {
  id: string;
  name: string;
  color: string;
  seq: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  thrownAt: number;
}

export interface RockHitPayload {
  attackerId: string;
  attackerName: string;
  targetId: string;
  targetName: string;
  x: number;
  y: number;
  z: number;
  hitAt: number;
}

export interface BanEntry {
  key: string;
  username: string;
  reason: string;
  bannedBy: string;
  bannedAt: number;
}

export type UserRole = 'player' | 'admin' | 'owner';

export function hasAdminAccess(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'owner';
}

export function isOwnerRole(role: string | null | undefined): boolean {
  return role === 'owner';
}

export type AdminRequestStatus = 'pending' | 'approved' | 'rejected';

export interface AdminRequestEntry {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  reason: string;
  status: AdminRequestStatus;
  createdAt: number;
  reviewedBy?: string;
  reviewedAt?: number;
  reviewNote?: string;
}

export interface ManagedUserEntry {
  id: string;
  username: string;
  displayName: string;
  color: string;
  role: UserRole;
  createdAt: number;
}

export interface AdminComputerInfo {
  peerId: string;
  roomId: string;
  name: string;
  username: string;
  color: string;
  role: UserRole;
  isGuest: boolean;
  pose: PlayerPoseSnapshot;
  rockHitsLanded: number;
  rockHitsTaken: number;
  connectedAt: number;
  updatedAt: number;
}

export interface AdminSnapshotPayload {
  computers: AdminComputerInfo[];
  bans: BanEntry[];
  roomCount: number;
  registeredUsers: number;
  pendingAdminRequests?: number;
  generatedAt: number;
}

export interface ChatMessage {
  id: string;
  kind: 'chat' | 'system';
  senderId?: string;
  senderName?: string;
  senderColor?: string;
  text: string;
  timestamp: number;
}

export type ClientToServerMessage =
  | {
      type: 'join';
      roomId: string;
      name: string;
      color: string;
      pose: PlayerPoseSnapshot;
      authToken?: string;
    }
  | {
      type: 'state';
      pose: PlayerPoseSnapshot;
    }
  | {
      type: 'throw';
      seq: number;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      yaw: number;
    }
  | {
      type: 'rock_hit';
      targetId: string;
      targetName: string;
      x: number;
      y: number;
      z: number;
    }
  | {
      type: 'chat';
      text: string;
    }
  | {
      type: 'admin:subscribe';
      authToken: string;
    }
  | {
      type: 'admin:unsubscribe';
    }
  | {
      type: 'admin:kick';
      authToken: string;
      targetId: string;
      reason?: string;
    }
  | {
      type: 'admin:ban';
      authToken: string;
      targetId: string;
      reason?: string;
    }
  | {
      type: 'admin:unban';
      authToken: string;
      key: string;
    }
  | {
      type: 'admin:notice';
      authToken: string;
      text: string;
    }
  | {
      type: 'admin:warn';
      authToken: string;
      targetId: string;
      reason?: string;
    }
  | {
      type: 'ping';
    };

export type ServerToClientMessage =
  | {
      type: 'init';
      selfId: string;
      roomId: string;
      players: RemotePlayerInfo[];
    }
  | {
      type: 'player:joined';
      player: RemotePlayerInfo;
    }
  | {
      type: 'player:state';
      id: string;
      pose: PlayerPoseSnapshot;
      updatedAt: number;
    }
  | {
      type: 'player:throw';
      throwEvent: ThrowEventPayload;
    }
  | {
      type: 'player:rock_hit';
      hitEvent: RockHitPayload;
    }
  | {
      type: 'player:left';
      id: string;
      name: string;
    }
  | {
      type: 'chat:msg';
      message: ChatMessage;
    }
  | {
      type: 'admin:snapshot';
      snapshot: AdminSnapshotPayload;
    }
  | {
      type: 'admin:kicked';
      reason: string;
      by: string;
    }
  | {
      type: 'admin:banned';
      reason: string;
      by: string;
    }
  | {
      type: 'admin:notice_broadcast';
      id: string;
      text: string;
      by: string;
      timestamp: number;
    }
  | {
      type: 'admin:warned';
      id: string;
      reason: string;
      by: string;
      timestamp: number;
    }
  | {
      type: 'admin:error';
      error: string;
    }
  | {
      type: 'pong';
    };

export function createDefaultPoseSnapshot(): PlayerPoseSnapshot {
  return {
    x: 0,
    y: 0.4,
    z: 75,
    yaw: 0,
    pitch: -0.06,
    vx: 0,
    vz: 0,
    grounded: true,
    inWater: false,
    crouching: false,
    ridingVehicle: false,
  };
}

export function generateDefaultNickname(randomFn: () => number = Math.random): string {
  const num = 100 + Math.floor(Math.max(0, Math.min(0.9999, randomFn())) * 900);
  return `Explorer_${num}`;
}

export function sanitizeNickname(
  raw: string | null | undefined,
  fallback?: string,
): string {
  const cleaned = (raw ?? '')
    .replace(/[\r\n\t<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  if (cleaned.length > 0) return cleaned;
  return fallback && fallback.trim().length > 0 ? fallback.trim().slice(0, 20) : generateDefaultNickname();
}

export function sanitizeRoomId(raw: string | null | undefined): string {
  const cleaned = (raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 18);
  return cleaned.length > 0 ? cleaned : DEFAULT_ROOM_ID;
}

export function resolveGameRoomId(raw: string | null | undefined): typeof ROOM_NUI_BA_DEN | typeof ROOM_ADMIN_PC {
  const cleaned = sanitizeRoomId(raw);
  if (cleaned === ROOM_ADMIN_PC || cleaned === 'ADMIN' || cleaned === 'ADMIN-ROOM' || cleaned === 'PHONG-ADMIN') {
    return ROOM_ADMIN_PC;
  }
  return ROOM_NUI_BA_DEN;
}

export function sanitizePlayerColor(raw: string | null | undefined): string {
  if (!raw) return PLAYER_COLORS[0].hex;
  const normalized = raw.trim().toLowerCase();
  const matched = PLAYER_COLORS.find((c) => c.hex.toLowerCase() === normalized);
  if (matched) return matched.hex;
  if (/^#[0-9a-f]{6}$/.test(normalized)) return normalized;
  return PLAYER_COLORS[0].hex;
}

export function sanitizeChatText(raw: string | null | undefined): string {
  return (raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CHAT_LENGTH);
}

export function sanitizeWarningText(
  raw: string | null | undefined,
  fallback = 'Vui lòng tuân thủ nội quy khu du lịch!',
): string {
  const cleaned = sanitizeChatText(raw);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function sanitizePoseSnapshot(raw: Partial<PlayerPoseSnapshot> | null | undefined): PlayerPoseSnapshot {
  const def = createDefaultPoseSnapshot();
  if (!raw || typeof raw !== 'object') return def;
  const finite = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(min, Math.min(max, val))
      : fallback;

  return {
    x: finite(raw.x, def.x, -200, 200),
    y: finite(raw.y, def.y, -20, 80),
    z: finite(raw.z, def.z, -200, 200),
    yaw: finite(raw.yaw, def.yaw, -100, 100),
    pitch: finite(raw.pitch, def.pitch, -1.6, 1.6),
    vx: finite(raw.vx, 0, -40, 40),
    vz: finite(raw.vz, 0, -40, 40),
    grounded: Boolean(raw.grounded),
    inWater: Boolean(raw.inWater),
    crouching: Boolean(raw.crouching),
    ridingVehicle: Boolean(raw.ridingVehicle),
  };
}

export function sanitizeThrowInput(raw: {
  seq?: unknown;
  x?: unknown;
  y?: unknown;
  z?: unknown;
  vx?: unknown;
  vy?: unknown;
  vz?: unknown;
  yaw?: unknown;
} | null | undefined): {
  seq: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const finite = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(min, Math.min(max, val))
      : fallback;
  return {
    seq: Math.max(0, Math.floor(finite(raw.seq, 0, 0, 1_000_000_000))),
    x: finite(raw.x, 0, -200, 200),
    y: finite(raw.y, 1.5, -20, 80),
    z: finite(raw.z, 0, -200, 200),
    vx: finite(raw.vx, 0, -45, 45),
    vy: finite(raw.vy, 2, -45, 45),
    vz: finite(raw.vz, 0, -45, 45),
    yaw: finite(raw.yaw, 0, -100, 100),
  };
}

export function sanitizeRockHitInput(raw: {
  targetId?: unknown;
  targetName?: unknown;
  x?: unknown;
  y?: unknown;
  z?: unknown;
} | null | undefined): {
  targetId: string;
  targetName: string;
  x: number;
  y: number;
  z: number;
} | null {
  if (!raw || typeof raw !== 'object' || typeof raw.targetId !== 'string') return null;
  const targetId = raw.targetId.trim().slice(0, 32);
  if (!targetId) return null;
  const finite = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(min, Math.min(max, val))
      : fallback;
  return {
    targetId,
    targetName: sanitizeNickname(typeof raw.targetName === 'string' ? raw.targetName : '', 'Explorer'),
    x: finite(raw.x, 0, -200, 200),
    y: finite(raw.y, 1.2, -20, 80),
    z: finite(raw.z, 0, -200, 200),
  };
}

export function normalizeAngleDiff(diff: number): number {
  let d = diff % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function lerpAngle(current: number, target: number, alpha: number): number {
  const t = Math.max(0, Math.min(1, alpha));
  return current + normalizeAngleDiff(target - current) * t;
}

export function interpolatePlayerPose(
  current: PlayerPoseSnapshot,
  target: PlayerPoseSnapshot,
  dt: number,
): PlayerPoseSnapshot {
  const clampedDt = Math.max(0.001, Math.min(0.1, dt));
  const distSq =
    (target.x - current.x) ** 2 +
    (target.y - current.y) ** 2 +
    (target.z - current.z) ** 2;

  // Snap on large teleports (> 16m) so respawns or vehicle exits don't streak across map
  if (distSq > 256) {
    return { ...target };
  }

  const posAlpha = 1 - Math.exp(-15 * clampedDt);
  const rotAlpha = 1 - Math.exp(-18 * clampedDt);

  return {
    x: current.x + (target.x - current.x) * posAlpha,
    y: current.y + (target.y - current.y) * posAlpha,
    z: current.z + (target.z - current.z) * posAlpha,
    yaw: lerpAngle(current.yaw, target.yaw, rotAlpha),
    pitch: current.pitch + (target.pitch - current.pitch) * rotAlpha,
    vx: current.vx + (target.vx - current.vx) * posAlpha,
    vz: current.vz + (target.vz - current.vz) * posAlpha,
    grounded: target.grounded,
    inWater: target.inWater,
    crouching: target.crouching,
    ridingVehicle: target.ridingVehicle,
  };
}

export function applyRosterEvent(
  roster: readonly RemotePlayerInfo[],
  msg: ServerToClientMessage,
  selfId: string | null,
): RemotePlayerInfo[] {
  if (msg.type === 'init') {
    const seen = new Set<string>();
    const next: RemotePlayerInfo[] = [];
    for (const p of msg.players) {
      if (p.id === msg.selfId || seen.has(p.id)) continue;
      seen.add(p.id);
      next.push(p);
    }
    return next;
  }

  if (msg.type === 'player:joined') {
    if (msg.player.id === selfId) return [...roster];
    const idx = roster.findIndex((p) => p.id === msg.player.id);
    if (idx === -1) return [...roster, msg.player];
    const next = [...roster];
    next[idx] = msg.player;
    return next;
  }

  if (msg.type === 'player:left') {
    return roster.filter((p) => p.id !== msg.id);
  }

  if (msg.type === 'player:state') {
    const idx = roster.findIndex((p) => p.id === msg.id);
    if (idx === -1) return [...roster];
    const next = [...roster];
    next[idx] = { ...next[idx], pose: msg.pose, updatedAt: msg.updatedAt };
    return next;
  }

  return [...roster];
}
