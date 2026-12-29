import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CENTER_NOTICE_DURATION_MS,
  DEFAULT_ROOM_ID,
  GAME_ROOMS,
  PLAYER_COLORS,
  ROOM_ADMIN_PC,
  ROOM_NUI_BA_DEN,
  applyRosterEvent,
  createDefaultPoseSnapshot,
  generateDefaultNickname,
  interpolatePlayerPose,
  lerpAngle,
  resolveGameRoomId,
  sanitizeChatText,
  sanitizeNickname,
  sanitizePlayerColor,
  sanitizePoseSnapshot,
  sanitizeRockHitInput,
  sanitizeRoomId,
  sanitizeThrowInput,
  sanitizeWarningText,
  type RemotePlayerInfo,
} from './protocol';

test('generateDefaultNickname produces Explorer_XXX with 3 digits', () => {
  assert.equal(generateDefaultNickname(() => 0), 'Explorer_100');
  assert.equal(generateDefaultNickname(() => 0.5), 'Explorer_550');
  assert.match(generateDefaultNickname(), /^Explorer_\d{3}$/);
});

test('sanitizeNickname cleans whitespace, strips unsafe chars, and uses fallback when blank', () => {
  assert.equal(sanitizeNickname('  Lan   Anh\n<script>  '), 'Lan Anh script');
  assert.equal(sanitizeNickname('   ', 'Explorer_102'), 'Explorer_102');
  assert.equal(sanitizeNickname('').startsWith('Explorer_'), true);
});

test('sanitizeRoomId normalizes codes and resolveGameRoomId enforces strictly 2 game rooms', () => {
  assert.equal(sanitizeRoomId(' rung-01 '), 'RUNG-01');
  assert.equal(sanitizeRoomId('room@#$99'), 'ROOM99');
  assert.equal(sanitizeRoomId('   '), DEFAULT_ROOM_ID);

  assert.equal(GAME_ROOMS.length, 2);
  assert.equal(resolveGameRoomId(''), ROOM_NUI_BA_DEN);
  assert.equal(resolveGameRoomId('RUNG-CHUNG'), ROOM_NUI_BA_DEN);
  assert.equal(resolveGameRoomId('random-123'), ROOM_NUI_BA_DEN);
  assert.equal(resolveGameRoomId('phong-may-admin'), ROOM_ADMIN_PC);
  assert.equal(resolveGameRoomId('admin'), ROOM_ADMIN_PC);
});

test('sanitizePlayerColor validates palette and hex strings', () => {
  assert.equal(sanitizePlayerColor(PLAYER_COLORS[2].hex), PLAYER_COLORS[2].hex);
  assert.equal(sanitizePlayerColor('#AABBCC'), '#aabbcc');
  assert.equal(sanitizePlayerColor('invalid'), PLAYER_COLORS[0].hex);
});

test('lerpAngle interpolates across the -PI / PI wrap seam cleanly', () => {
  const current = Math.PI - 0.1;
  const target = -Math.PI + 0.1;
  const mid = lerpAngle(current, target, 0.5);
  // Halfway between +3.0416 and -3.0416 across PI seam should be ~Math.PI (not 0)
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 0.05, `expected near PI, got ${mid}`);
});

test('interpolatePlayerPose smoothly converges and snaps on large teleports', () => {
  const start = createDefaultPoseSnapshot();
  const nearTarget = { ...start, x: start.x + 2, y: start.y + 1, z: start.z - 2, yaw: 0.5 };
  const stepped = interpolatePlayerPose(start, nearTarget, 0.05);
  assert.ok(stepped.x > start.x && stepped.x < nearTarget.x);
  assert.ok(stepped.y > start.y && stepped.y < nearTarget.y);
  assert.ok(stepped.z < start.z && stepped.z > nearTarget.z);

  const farTarget = { ...start, x: start.x + 40 };
  const snapped = interpolatePlayerPose(start, farTarget, 0.016);
  assert.equal(snapped.x, farTarget.x);
});

test('applyRosterEvent handles init, idempotent join, state update, and disconnect cleanup', () => {
  const p2: RemotePlayerInfo = {
    id: 'peer-2',
    name: 'Minh',
    color: PLAYER_COLORS[1].hex,
    pose: createDefaultPoseSnapshot(),
    updatedAt: 100,
  };
  const p3: RemotePlayerInfo = {
    id: 'peer-3',
    name: 'An',
    color: PLAYER_COLORS[2].hex,
    pose: createDefaultPoseSnapshot(),
    updatedAt: 100,
  };

  let roster = applyRosterEvent(
    [],
    { type: 'init', selfId: 'peer-1', roomId: 'TEST', players: [p2, p2] },
    'peer-1',
  );
  assert.equal(roster.length, 1);
  assert.equal(roster[0].id, 'peer-2');

  roster = applyRosterEvent(roster, { type: 'player:joined', player: p3 }, 'peer-1');
  assert.equal(roster.length, 2);

  // Duplicate join updates rather than duplicating
  roster = applyRosterEvent(
    roster,
    { type: 'player:joined', player: { ...p3, name: 'An_Moi' } },
    'peer-1',
  );
  assert.equal(roster.length, 2);
  assert.equal(roster[1].name, 'An_Moi');

  // Leave cleanly removes peer
  roster = applyRosterEvent(roster, { type: 'player:left', id: 'peer-2', name: 'Minh' }, 'peer-1');
  assert.equal(roster.length, 1);
  assert.equal(roster[0].id, 'peer-3');
});

test('sanitizeChatText, sanitizeWarningText, and sanitizePoseSnapshot clamp invalid or huge values', () => {
  assert.equal(sanitizeChatText('  Xin   chao \n moi nguoi  '), 'Xin chao moi nguoi');
  assert.equal(sanitizeChatText('a'.repeat(300)).length, 160);
  assert.equal(CENTER_NOTICE_DURATION_MS, 4000);
  assert.equal(
    sanitizeWarningText('   \n\t '),
    'Vui lòng tuân thủ nội quy khu du lịch!',
  );
  assert.equal(sanitizeWarningText('  Khong   nem da  '), 'Khong nem da');
  const clamped = sanitizePoseSnapshot({ x: 9999, y: -999, yaw: Number.NaN });
  assert.equal(clamped.x, 200);
  assert.equal(clamped.y, -20);
  assert.equal(clamped.yaw, 0);
});

test('sanitizeThrowInput and sanitizeRockHitInput clamp bounds and reject malformed inputs', () => {
  assert.equal(sanitizeThrowInput(null), null);
  const parsedThrow = sanitizeThrowInput({
    seq: 4.8,
    x: 500,
    y: Number.NaN,
    z: -320,
    vx: 99,
    vy: -99,
    vz: 12.5,
    yaw: 1.2,
  });
  assert.ok(parsedThrow !== null);
  assert.equal(parsedThrow.seq, 4);
  assert.equal(parsedThrow.x, 200);
  assert.equal(parsedThrow.y, 1.5);
  assert.equal(parsedThrow.z, -200);
  assert.equal(parsedThrow.vx, 45);
  assert.equal(parsedThrow.vy, -45);
  assert.equal(parsedThrow.vz, 12.5);

  assert.equal(sanitizeRockHitInput(null), null);
  assert.equal(sanitizeRockHitInput({ targetId: '   ' }), null);
  const parsedHit = sanitizeRockHitInput({
    targetId: ' peer-7 ',
    targetName: '<b>Bình</b>',
    x: 350,
    y: 4.2,
    z: -12,
  });
  assert.ok(parsedHit !== null);
  assert.equal(parsedHit.targetId, 'peer-7');
  assert.equal(parsedHit.targetName, 'b Bình /b');
  assert.equal(parsedHit.x, 200);
  assert.equal(parsedHit.y, 4.2);
  assert.equal(parsedHit.z, -12);
});
