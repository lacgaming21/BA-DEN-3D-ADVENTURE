import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAuthStore,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './authStore';

test('hashPassword and verifyPassword use salted scrypt and reject wrong passphrases', async () => {
  const hash1 = await hashPassword('secret123');
  const hash2 = await hashPassword('secret123');
  assert.notEqual(hash1, hash2, 'per-user salt should make identical passwords produce unique hashes');
  assert.equal(await verifyPassword('secret123', hash1), true);
  assert.equal(await verifyPassword('wrongpass', hash1), false);
});

test('signSessionToken and verifySessionToken detect tampering and enforce player/admin/owner roles', () => {
  const playerToken = signSessionToken({
    id: 'usr_1',
    username: 'LanAnh',
    displayName: 'LanAnh',
    color: '#4f8f5b',
    role: 'player',
  });
  const verified = verifySessionToken(playerToken);
  assert.ok(verified !== null);
  assert.equal(verified.username, 'LanAnh');
  assert.equal(verified.role, 'player');

  const ownerToken = signSessionToken({
    id: 'owner-root',
    username: 'ChuSoHuu',
    displayName: 'ChuSoHuu',
    color: '#e3b549',
    role: 'owner',
  });
  const verifiedOwner = verifySessionToken(ownerToken);
  assert.ok(verifiedOwner !== null);
  assert.equal(verifiedOwner.role, 'owner');

  const tampered = `${playerToken.slice(0, -4)}AAAA`;
  assert.equal(verifySessionToken(tampered), null);
});

test('registerPlayer, loginPlayer, banKey, and unbanKey enforce account rules and bans', async () => {
  const store = createAuthStore(undefined, false);

  const reservedOwner = await store.registerPlayer({
    username: 'owner',
    password: 'password123',
  });
  assert.equal(reservedOwner.ok, false);

  const reservedAdmin = await store.registerPlayer({
    username: 'admin',
    password: 'password123',
  });
  assert.equal(reservedAdmin.ok, false);

  const reg = await store.registerPlayer({
    username: 'MinhKhoa_99',
    password: 'password123',
    color: '#4fb3d9',
  });
  assert.equal(reg.ok, true);

  const dup = await store.registerPlayer({
    username: 'minhkhoa_99',
    password: 'password123',
  });
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.equal(dup.status, 409);

  const badLogin = await store.loginPlayer({
    username: 'MinhKhoa_99',
    password: 'wrongpassword',
  });
  assert.equal(badLogin.ok, false);

  const okLogin = await store.loginPlayer({
    username: 'MinhKhoa_99',
    password: 'password123',
  });
  assert.equal(okLogin.ok, true);

  store.banKey('MinhKhoa_99', 'MinhKhoa_99', 'Phá rối phòng chơi', 'Owner_BaDen');
  const bannedLogin = await store.loginPlayer({
    username: 'MinhKhoa_99',
    password: 'password123',
  });
  assert.equal(bannedLogin.ok, false);
  if (!bannedLogin.ok) assert.equal(bannedLogin.status, 403);

  assert.equal(store.unbanKey('minhkhoa_99'), true);
  const unbannedLogin = await store.loginPlayer({
    username: 'MinhKhoa_99',
    password: 'password123',
  });
  assert.equal(unbannedLogin.ok, true);
});

test('owner bootstrap claims once and locks thereafter; OWNER_PASSCODE and ADMIN_PASSCODE override cleanly', async () => {
  const prevOwnerEnv = process.env.OWNER_PASSCODE;
  const prevAdminEnv = process.env.ADMIN_PASSCODE;
  delete process.env.OWNER_PASSCODE;
  delete process.env.ADMIN_PASSCODE;
  try {
    const store = createAuthStore(undefined, false);
    assert.equal(store.isOwnerBootstrapRequired(), true);

    const claim = await store.bootstrapOwner({
      ownerName: 'RootOwner',
      passcode: 'baDenOwner!986',
    });
    assert.equal(claim.ok, true);
    if (claim.ok) {
      assert.equal(claim.user.role, 'owner');
    }
    assert.equal(store.isOwnerBootstrapRequired(), false);

    // Second bootstrap attempt is blocked (409)
    const secondClaim = await store.bootstrapOwner({
      passcode: 'anotherpass',
    });
    assert.equal(secondClaim.ok, false);
    if (!secondClaim.ok) assert.equal(secondClaim.status, 409);

    const badLogin = await store.loginOwner({ passcode: 'wrong' });
    assert.equal(badLogin.ok, false);

    const okLogin = await store.loginOwner({ passcode: 'baDenOwner!986' });
    assert.equal(okLogin.ok, true);
    if (okLogin.ok) {
      assert.equal(okLogin.user.role, 'owner');
    }

    // Legacy ADMIN_PASSCODE env override
    process.env.ADMIN_PASSCODE = 'legacyEnvSecret';
    assert.equal((await store.loginOwner({ passcode: 'legacyEnvSecret' })).ok, true);
    assert.equal((await store.loginOwner({ passcode: 'baDenOwner!986' })).ok, false);

    // OWNER_PASSCODE takes precedence over ADMIN_PASSCODE
    process.env.OWNER_PASSCODE = 'ownerPrioritySecret';
    assert.equal((await store.loginOwner({ passcode: 'ownerPrioritySecret' })).ok, true);
    assert.equal((await store.loginOwner({ passcode: 'legacyEnvSecret' })).ok, false);
  } finally {
    if (prevOwnerEnv === undefined) delete process.env.OWNER_PASSCODE;
    else process.env.OWNER_PASSCODE = prevOwnerEnv;
    if (prevAdminEnv === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = prevAdminEnv;
  }
});

test('admin request workflow: player requests -> owner approves/rejects/revokes with live role sync', async () => {
  const store = createAuthStore(undefined, false);

  const playerReg = await store.registerPlayer({
    username: 'ThanhVien1',
    password: 'password123',
  });
  assert.equal(playerReg.ok, true);
  if (!playerReg.ok) return;

  const player2Reg = await store.registerPlayer({
    username: 'ThanhVien2',
    password: 'password123',
  });
  assert.equal(player2Reg.ok, true);
  if (!player2Reg.ok) return;

  // Player 1 submits admin request
  const req1 = store.submitAdminRequest(playerReg.user.id, 'Hỗ trợ giữ trật tự');
  assert.equal(req1.ok, true);
  if (!req1.ok) return;
  assert.equal(req1.request.status, 'pending');
  assert.equal(store.countPendingAdminRequests(), 1);

  // Duplicate pending submission reuses existing pending record
  const dupReq = store.submitAdminRequest(playerReg.user.id, 'Gửi lại');
  assert.equal(dupReq.ok, true);
  if (dupReq.ok) assert.equal(dupReq.request.id, req1.request.id);
  assert.equal(store.countPendingAdminRequests(), 1);

  // Old player token still resolves to live 'player' role before approval
  const player1Claims = verifySessionToken(playerReg.token);
  assert.equal(store.resolveLiveAccount(player1Claims)?.role, 'player');

  // Owner approves player 1
  const approved = store.reviewAdminRequest(req1.request.id, 'approve', 'RootOwner');
  assert.equal(approved.ok, true);
  assert.equal(store.countPendingAdminRequests(), 0);

  // Even with old player token, live account resolves to 'admin' immediately!
  assert.equal(store.resolveLiveAccount(player1Claims)?.role, 'admin');

  // Already-reviewed request cannot be reviewed twice
  const doubleApprove = store.reviewAdminRequest(req1.request.id, 'reject', 'RootOwner');
  assert.equal(doubleApprove.ok, false);
  if (!doubleApprove.ok) assert.equal(doubleApprove.status, 409);

  // Owner revokes admin role -> even an admin token immediately downgrades to 'player'!
  const adminToken = signSessionToken({
    ...playerReg.user,
    role: 'admin',
  });
  const revoked = store.setUserRole(playerReg.user.id, 'player');
  assert.equal(revoked.ok, true);
  assert.equal(store.resolveLiveAccount(verifySessionToken(adminToken))?.role, 'player');

  // Player 2 request rejected -> stays player
  const req2 = store.submitAdminRequest(player2Reg.user.id, 'Thử xin quyền');
  assert.equal(req2.ok, true);
  if (!req2.ok) return;
  const rejected = store.reviewAdminRequest(req2.request.id, 'reject', 'RootOwner');
  assert.equal(rejected.ok, true);
  assert.equal(store.resolveLiveAccount(verifySessionToken(player2Reg.token))?.role, 'player');

  // Rejected player can re-apply later
  const reapply = store.submitAdminRequest(player2Reg.user.id, 'Xin lại lần 2');
  assert.equal(reapply.ok, true);
  if (reapply.ok) {
    assert.equal(reapply.request.status, 'pending');
    assert.notEqual(reapply.request.id, req2.request.id);
  }
});
