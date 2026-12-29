import type { AdminComputerInfo } from '../multiplayer/protocol';

export const ADMIN_ROOM_HALF_W = 14.5;
export const ADMIN_ROOM_HALF_D = 12.0;
export const ADMIN_ROOM_HEIGHT = 6.2;
export const ADMIN_PLAYER_RADIUS = 0.42;
export const ADMIN_WALK_SPEED = 5.4;
export const ADMIN_SPRINT_SPEED = 8.4;

export interface AdminAabbCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface AdminWorkstationSlot {
  index: number;
  code: string;
  x: number;
  z: number;
  /** Direction the monitor front faces (+X for left wing, -X for right wing) */
  facingRight: boolean;
  /** Y rotation so local -Z faces toward the center/aisle */
  rotationY: number;
  screenWorldX: number;
  screenWorldZ: number;
}

export type AdminInteractableTarget =
  | {
      kind: 'pc';
      slot: AdminWorkstationSlot;
      computer: AdminComputerInfo | null;
      distance: number;
    }
  | {
      kind: 'master-desk';
      label: string;
      distance: number;
    }
  | {
      kind: 'portal-mountain';
      label: string;
      distance: number;
    };

export interface AdminPlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  crouching: boolean;
  sprinting: boolean;
  stamina: number;
  eyeHeight: number;
  bobPhase: number;
}

export interface AdminRoomInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
  moveAnalogX?: number;
  moveAnalogY?: number;
}

const Z_ROWS = [-5.0, -1.8, 1.4, 4.6] as const;

export const ADMIN_WORKSTATIONS: readonly AdminWorkstationSlot[] = (() => {
  const slots: AdminWorkstationSlot[] = [];
  const columns: Array<{ x: number; facingRight: boolean }> = [
    { x: -5.5, facingRight: true },
    { x: -10.8, facingRight: true },
    { x: 5.5, facingRight: false },
    { x: 10.8, facingRight: false },
  ];

  let idx = 0;
  for (const col of columns) {
    for (const z of Z_ROWS) {
      idx += 1;
      const rotationY = col.facingRight ? -Math.PI / 2 : Math.PI / 2;
      const offsetX = col.facingRight ? 1.15 : -1.15;
      slots.push({
        index: idx - 1,
        code: `PC-${String(idx).padStart(2, '0')}`,
        x: col.x,
        z,
        facingRight: col.facingRight,
        rotationY,
        screenWorldX: col.x + offsetX,
        screenWorldZ: z,
      });
    }
  }
  return slots;
})();

export const ADMIN_MASTER_DESK_POS = { x: 0, z: -8.5 } as const;
export const ADMIN_PORTAL_POS = { x: -10.6, z: -10.7 } as const;
export const ADMIN_SERVER_RACK_POSITIONS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -11.5, z: 11.0 },
  { x: -9.3, z: 11.0 },
  { x: -7.1, z: 11.0 },
  { x: 7.1, z: 11.0 },
  { x: 9.3, z: 11.0 },
  { x: 11.5, z: 11.0 },
];

export const ADMIN_ROOM_COLLIDERS: readonly AdminAabbCollider[] = (() => {
  const boxes: AdminAabbCollider[] = [];

  for (const slot of ADMIN_WORKSTATIONS) {
    boxes.push({
      id: `desk-${slot.code}`,
      minX: slot.x - (slot.facingRight ? 0.52 : 0.78),
      maxX: slot.x + (slot.facingRight ? 0.78 : 0.52),
      minZ: slot.z - 0.94,
      maxZ: slot.z + 0.94,
      height: 1.35,
    });
  }

  // Master Admin Command Desk
  boxes.push({
    id: 'master-desk',
    minX: -1.9,
    maxX: 1.9,
    minZ: -9.15,
    maxZ: -7.85,
    height: 1.45,
  });

  // Back wall server racks
  for (let i = 0; i < ADMIN_SERVER_RACK_POSITIONS.length; i++) {
    const r = ADMIN_SERVER_RACK_POSITIONS[i];
    boxes.push({
      id: `rack-${i}`,
      minX: r.x - 0.58,
      maxX: r.x + 0.58,
      minZ: r.z - 0.55,
      maxZ: r.z + 0.55,
      height: 2.6,
    });
  }

  // Portal side pillars (archway itself is passable up to z = -10.8)
  boxes.push(
    {
      id: 'portal-pillar-left',
      minX: ADMIN_PORTAL_POS.x - 1.75,
      maxX: ADMIN_PORTAL_POS.x - 1.15,
      minZ: ADMIN_PORTAL_POS.z - 0.45,
      maxZ: ADMIN_PORTAL_POS.z + 0.45,
      height: 3.4,
    },
    {
      id: 'portal-pillar-right',
      minX: ADMIN_PORTAL_POS.x + 1.15,
      maxX: ADMIN_PORTAL_POS.x + 1.75,
      minZ: ADMIN_PORTAL_POS.z - 0.45,
      maxZ: ADMIN_PORTAL_POS.z + 0.45,
      height: 3.4,
    },
  );

  // Ban/Security Kiosk on front-right
  boxes.push({
    id: 'security-kiosk',
    minX: 9.6,
    maxX: 11.8,
    minZ: -11.2,
    maxZ: -9.8,
    height: 1.7,
  });

  return boxes;
})();

export function adminFloorHeightAt(x: number, z: number): number {
  if (x >= -3.3 && x <= 3.3 && z >= -11.6 && z <= -6.9) {
    return 0.16;
  }
  return 0;
}

export function createInitialAdminPlayerState(): AdminPlayerState {
  return {
    x: 0,
    y: 0,
    z: 8.4,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: -0.05,
    grounded: true,
    crouching: false,
    sprinting: false,
    stamina: 100,
    eyeHeight: 1.66,
    bobPhase: 0,
  };
}

export function resolveAdminRoomCollision(
  x: number,
  z: number,
  radius: number = ADMIN_PLAYER_RADIUS,
): { x: number; z: number } {
  let rx = Math.max(
    -ADMIN_ROOM_HALF_W + radius + 0.2,
    Math.min(ADMIN_ROOM_HALF_W - radius - 0.2, x),
  );
  let rz = Math.max(
    -ADMIN_ROOM_HALF_D + radius + 0.2,
    Math.min(ADMIN_ROOM_HALF_D - radius - 0.2, z),
  );

  for (let pass = 0; pass < 2; pass++) {
    for (const box of ADMIN_ROOM_COLLIDERS) {
      const closestX = Math.max(box.minX, Math.min(box.maxX, rx));
      const closestZ = Math.max(box.minZ, Math.min(box.maxZ, rz));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const dLeft = Math.abs(rx - box.minX);
          const dRight = Math.abs(box.maxX - rx);
          const dTop = Math.abs(rz - box.minZ);
          const dBottom = Math.abs(box.maxZ - rz);
          const minSide = Math.min(dLeft, dRight, dTop, dBottom);
          if (minSide === dLeft) rx = box.minX - radius;
          else if (minSide === dRight) rx = box.maxX + radius;
          else if (minSide === dTop) rz = box.minZ - radius;
          else rz = box.maxZ + radius;
        }
      }
    }
    rx = Math.max(
      -ADMIN_ROOM_HALF_W + radius + 0.2,
      Math.min(ADMIN_ROOM_HALF_W - radius - 0.2, rx),
    );
    rz = Math.max(
      -ADMIN_ROOM_HALF_D + radius + 0.2,
      Math.min(ADMIN_ROOM_HALF_D - radius - 0.2, rz),
    );
  }

  return { x: rx, z: rz };
}

export function stepAdminPlayerPhysics(
  state: AdminPlayerState,
  input: AdminRoomInput,
  dt: number,
): AdminPlayerState {
  const clampedDt = Math.max(0.001, Math.min(0.05, dt));
  let moveForward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  let moveRight = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (typeof input.moveAnalogX === 'number' && Math.abs(input.moveAnalogX) > 0.05) {
    moveRight = Math.max(-1, Math.min(1, moveRight + input.moveAnalogX));
  }
  if (typeof input.moveAnalogY === 'number' && Math.abs(input.moveAnalogY) > 0.05) {
    moveForward = Math.max(-1, Math.min(1, moveForward + input.moveAnalogY));
  }
  const len = Math.hypot(moveForward, moveRight);
  if (len > 1) {
    moveForward /= len;
    moveRight /= len;
  }

  const moving = len > 0.08;
  const crouching = Boolean(input.crouch);
  const canSprint = input.sprint && !crouching && moving && state.stamina > 2;
  const sprinting = canSprint;

  let nextStamina = state.stamina;
  if (sprinting) {
    nextStamina = Math.max(0, nextStamina - 22 * clampedDt);
  } else {
    nextStamina = Math.min(100, nextStamina + 18 * clampedDt);
  }

  const targetSpeed = crouching ? 3.0 : sprinting ? ADMIN_SPRINT_SPEED : ADMIN_WALK_SPEED;
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const wishX = -sinY * moveForward + cosY * moveRight;
  const wishZ = -cosY * moveForward - sinY * moveRight;

  const accel = 1 - Math.exp(-14 * clampedDt);
  const vx = state.vx + (wishX * targetSpeed - state.vx) * accel;
  const vz = state.vz + (wishZ * targetSpeed - state.vz) * accel;

  let vy = state.vy;
  let grounded = state.grounded;
  if (grounded && input.jump && !crouching) {
    vy = 5.6;
    grounded = false;
  }
  vy -= 18.0 * clampedDt;

  const rawX = state.x + vx * clampedDt;
  const rawZ = state.z + vz * clampedDt;
  const resolved = resolveAdminRoomCollision(rawX, rawZ, ADMIN_PLAYER_RADIUS);
  const floorY = adminFloorHeightAt(resolved.x, resolved.z);

  let nextY = state.y + vy * clampedDt;
  if (nextY <= floorY) {
    nextY = floorY;
    vy = 0;
    grounded = true;
  } else if (nextY > floorY + 0.05) {
    grounded = false;
  }

  const targetEye = crouching ? 1.15 : 1.66;
  const eyeHeight = state.eyeHeight + (targetEye - state.eyeHeight) * (1 - Math.exp(-12 * clampedDt));
  const horizSpeed = Math.hypot(vx, vz);
  const bobPhase = grounded && horizSpeed > 0.35
    ? state.bobPhase + horizSpeed * clampedDt * 2.1
    : state.bobPhase;

  return {
    x: resolved.x,
    y: nextY,
    z: resolved.z,
    vx,
    vy,
    vz,
    yaw: state.yaw,
    pitch: state.pitch,
    grounded,
    crouching,
    sprinting,
    stamina: nextStamina,
    eyeHeight,
    bobPhase,
  };
}

export function resolveAdminRoomCamera(
  anchorX: number,
  anchorY: number,
  anchorZ: number,
  desiredX: number,
  desiredY: number,
  desiredZ: number,
): { x: number; y: number; z: number } {
  const margin = 0.32;
  const minX = -ADMIN_ROOM_HALF_W + margin;
  const maxX = ADMIN_ROOM_HALF_W - margin;
  const minZ = -ADMIN_ROOM_HALF_D + margin;
  const maxZ = ADMIN_ROOM_HALF_D - margin;
  const minY = 0.45;
  const maxY = ADMIN_ROOM_HEIGHT - 0.35;

  let t = 1;
  const dx = desiredX - anchorX;
  const dy = desiredY - anchorY;
  const dz = desiredZ - anchorZ;

  if (dx < -1e-4 && desiredX < minX) t = Math.min(t, (minX - anchorX) / dx);
  if (dx > 1e-4 && desiredX > maxX) t = Math.min(t, (maxX - anchorX) / dx);
  if (dz < -1e-4 && desiredZ < minZ) t = Math.min(t, (minZ - anchorZ) / dz);
  if (dz > 1e-4 && desiredZ > maxZ) t = Math.min(t, (maxZ - anchorZ) / dz);
  if (dy < -1e-4 && desiredY < minY) t = Math.min(t, (minY - anchorY) / dy);
  if (dy > 1e-4 && desiredY > maxY) t = Math.min(t, (maxY - anchorY) / dy);

  t = Math.max(0.15, Math.min(1, t));
  return {
    x: anchorX + dx * t,
    y: anchorY + dy * t,
    z: anchorZ + dz * t,
  };
}

export function findNearestAdminStation(
  x: number,
  z: number,
  computers: readonly AdminComputerInfo[],
  maxDist = 2.6,
): AdminInteractableTarget | null {
  let best: AdminInteractableTarget | null = null;
  let bestDist = maxDist;

  // Check 16 PC workstations (prioritize occupied PCs slightly on exact ties)
  for (let i = 0; i < ADMIN_WORKSTATIONS.length; i++) {
    const slot = ADMIN_WORKSTATIONS[i];
    const dist = Math.hypot(x - slot.screenWorldX, z - slot.screenWorldZ);
    if (dist <= bestDist) {
      bestDist = dist;
      best = {
        kind: 'pc',
        slot,
        computer: computers[i] ?? null,
        distance: dist,
      };
    }
  }

  // Check Master Command Desk
  const masterDist = Math.hypot(x - ADMIN_MASTER_DESK_POS.x, z - (ADMIN_MASTER_DESK_POS.z + 1.4));
  if (masterDist <= bestDist) {
    bestDist = masterDist;
    best = {
      kind: 'master-desk',
      label: 'Bàn Chỉ Huy Trung Tâm · Bảng Điều Khiển',
      distance: masterDist,
    };
  }

  // Check Portal to Núi Bà Đen
  const portalDist = Math.hypot(x - ADMIN_PORTAL_POS.x, z - (ADMIN_PORTAL_POS.z + 1.2));
  if (portalDist <= bestDist) {
    best = {
      kind: 'portal-mountain',
      label: 'Cổng Dịch Chuyển · Núi Bà Đen',
      distance: portalDist,
    };
  }

  return best;
}
