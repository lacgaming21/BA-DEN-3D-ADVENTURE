import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_MASTER_DESK_POS,
  ADMIN_PORTAL_POS,
  ADMIN_ROOM_HALF_D,
  ADMIN_ROOM_HALF_W,
  ADMIN_ROOM_HEIGHT,
  ADMIN_WORKSTATIONS,
  createInitialAdminPlayerState,
  findNearestAdminStation,
  resolveAdminRoomCamera,
  resolveAdminRoomCollision,
  stepAdminPlayerPhysics,
} from './adminRoomMath';
import { createDefaultPoseSnapshot, type AdminComputerInfo } from '../multiplayer/protocol';

test('Admin computer room builds 16 physical workstations with clear spawn and aisles', () => {
  assert.equal(ADMIN_WORKSTATIONS.length, 16);
  const spawn = createInitialAdminPlayerState();
  const resolvedSpawn = resolveAdminRoomCollision(spawn.x, spawn.z);
  assert.equal(resolvedSpawn.x, spawn.x);
  assert.equal(resolvedSpawn.z, spawn.z);

  // Walking straight down central aisle toward master desk stays unblocked
  let state = createInitialAdminPlayerState();
  for (let i = 0; i < 40; i++) {
    state = stepAdminPlayerPhysics(
      state,
      { forward: true, backward: false, left: false, right: false, sprint: true, crouch: false, jump: false },
      0.05,
    );
  }
  assert.ok(state.z < 0, `Expected forward progress down central aisle, got z=${state.z}`);
});

test('Admin room collision keeps player inside walls and out of computer desks', () => {
  const outside = resolveAdminRoomCollision(99, -99);
  assert.ok(outside.x < ADMIN_ROOM_HALF_W);
  assert.ok(outside.z > -ADMIN_ROOM_HALF_D);

  const pc1 = ADMIN_WORKSTATIONS[0];
  const insideDesk = resolveAdminRoomCollision(pc1.x, pc1.z);
  assert.ok(
    Math.abs(insideDesk.x - pc1.x) >= 0.5 || Math.abs(insideDesk.z - pc1.z) >= 0.9,
    'Player must be pushed out of computer desk collider',
  );
});

test('Indoor camera containment pulls camera inside walls and ceiling', () => {
  const clamped = resolveAdminRoomCamera(0, 1.6, 10, 0, 8.5, 16);
  assert.ok(clamped.z < ADMIN_ROOM_HALF_D);
  assert.ok(clamped.y < ADMIN_ROOM_HEIGHT);
});

test('findNearestAdminStation resolves occupied PCs, master desk, and mountain portal', () => {
  const dummyPc: AdminComputerInfo = {
    peerId: 'peer-1',
    roomId: 'NUI-BA-DEN',
    name: 'Binh_Tester',
    username: 'binh',
    color: '#4f8f5b',
    role: 'player',
    isGuest: false,
    pose: createDefaultPoseSnapshot(),
    rockHitsLanded: 2,
    rockHitsTaken: 1,
    connectedAt: 1000,
    updatedAt: 2000,
  };

  const pcTarget = findNearestAdminStation(
    ADMIN_WORKSTATIONS[0].screenWorldX + 0.5,
    ADMIN_WORKSTATIONS[0].screenWorldZ,
    [dummyPc],
  );
  assert.ok(pcTarget && pcTarget.kind === 'pc');
  assert.equal(pcTarget.slot.code, 'PC-01');
  assert.equal(pcTarget.computer?.name, 'Binh_Tester');

  const masterTarget = findNearestAdminStation(
    ADMIN_MASTER_DESK_POS.x,
    ADMIN_MASTER_DESK_POS.z + 1.4,
    [dummyPc],
  );
  assert.ok(masterTarget && masterTarget.kind === 'master-desk');

  const portalTarget = findNearestAdminStation(
    ADMIN_PORTAL_POS.x,
    ADMIN_PORTAL_POS.z + 1.2,
    [dummyPc],
  );
  assert.ok(portalTarget && portalTarget.kind === 'portal-mountain');
});
