import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type AccountRole = 'player' | 'admin' | 'owner';
export type AdminRequestStatus = 'pending' | 'approved' | 'rejected';

export interface StoredUserRecord {
  id: string;
  username: string;
  usernameKey: string;
  displayName: string;
  color: string;
  role: AccountRole;
  passwordHash: string; // "<hexSalt>:<hexDerivedKey>" via scrypt
  createdAt: number;
}

export interface BanRecord {
  key: string; // normalized usernameKey or guestKey
  username: string;
  reason: string;
  bannedBy: string;
  bannedAt: number;
}

export interface AdminRequestRecord {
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

export interface ManagedUserSummary {
  id: string;
  username: string;
  displayName: string;
  color: string;
  role: AccountRole;
  createdAt: number;
}

interface PersistedAuthState {
  users: StoredUserRecord[];
  ownerPasscodeHash: string | null;
  ownerName: string;
  // Legacy fields retained only for backwards-compatible migration reads
  adminPasscodeHash?: string | null;
  adminName?: string;
  bans: BanRecord[];
  adminRequests: AdminRequestRecord[];
}

export interface PublicUserAccount {
  id: string;
  username: string;
  displayName: string;
  color: string;
  role: AccountRole;
}

export interface AuthTokenClaims {
  sub: string;
  username: string;
  displayName: string;
  color: string;
  role: AccountRole;
  iat: number;
  exp: number;
}

export const OWNER_ROOT_ID = 'owner-root';
export const LEGACY_ADMIN_ROOT_ID = 'admin-root';

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return RUNTIME_FALLBACK_SECRET;
}

export function isAdminOrOwnerRole(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'owner';
}

export function isOwnerRole(role: string | null | undefined): boolean {
  return role === 'owner';
}

export function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_.-]/g, '')
    .slice(0, 24);
}

export function normalizeAccountKey(raw: string): string {
  return raw.trim().toLowerCase();
}

export function sanitizeRequestReason(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\t<>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

export function validateCredentials(
  usernameRaw: unknown,
  passwordRaw: unknown,
): { ok: true; username: string; password: string } | { ok: false; error: string } {
  const username = sanitizeUsername(usernameRaw);
  if (username.length < 3) {
    return {
      ok: false,
      error: 'Tên đăng nhập cần từ 3 đến 24 ký tự (chữ, số, _ . -).',
    };
  }
  if (typeof passwordRaw !== 'string' || passwordRaw.length < 6 || passwordRaw.length > 100) {
    return {
      ok: false,
      error: 'Mật khẩu cần từ 6 đến 100 ký tự.',
    };
  }
  return { ok: true, username, password: passwordRaw };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt.toString('hex')}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [saltHex, keyHex] = parts;
  if (!saltHex || !keyHex) return false;
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(keyHex, 'hex');
  if (salt.length < 8 || expected.length !== 64) return false;

  const actual = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function signSessionToken(
  account: PublicUserAccount,
  ttlMs = 1000 * 60 * 60 * 24 * 7,
): string {
  const now = Date.now();
  const payload: AuthTokenClaims = {
    sub: account.id,
    username: account.username,
    displayName: account.displayName,
    color: account.color,
    role: account.role,
    iat: now,
    exp: now + ttlMs,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): AuthTokenClaims | null {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  const dot = trimmed.indexOf('.');
  if (dot <= 0) return null;
  const body = trimmed.slice(0, dot);
  const sig = trimmed.slice(dot + 1);
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthTokenClaims;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (parsed.role !== 'player' && parsed.role !== 'admin' && parsed.role !== 'owner') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function createAuthStore(dataDirInput?: string, persistToDisk = true) {
  const baseDataDir = path.resolve(dataDirInput ?? path.resolve(process.cwd(), 'data'));
  const storeFilePath = path.resolve(baseDataDir, 'auth-store.json');
  if (!storeFilePath.startsWith(baseDataDir + path.sep)) {
    throw new Error('Invalid auth store path boundary');
  }

  let state: PersistedAuthState = {
    users: [],
    ownerPasscodeHash: null,
    ownerName: 'Owner_BaDen',
    bans: [],
    adminRequests: [],
  };

  if (persistToDisk) {
    try {
      if (fs.existsSync(storeFilePath)) {
        const raw = JSON.parse(fs.readFileSync(storeFilePath, 'utf8')) as Partial<PersistedAuthState>;
        const migratedHash =
          typeof raw.ownerPasscodeHash === 'string'
            ? raw.ownerPasscodeHash
            : typeof raw.adminPasscodeHash === 'string'
              ? raw.adminPasscodeHash
              : null;
        const migratedName =
          typeof raw.ownerName === 'string' && raw.ownerName.trim()
            ? raw.ownerName.trim()
            : typeof raw.adminName === 'string' && raw.adminName.trim()
              ? raw.adminName.trim()
              : 'Owner_BaDen';
        state = {
          users: Array.isArray(raw.users)
            ? raw.users.map((u) => ({
                ...u,
                role: u.role === 'owner' || u.role === 'admin' ? u.role : 'player',
              }))
            : [],
          ownerPasscodeHash: migratedHash,
          ownerName: migratedName,
          bans: Array.isArray(raw.bans) ? raw.bans : [],
          adminRequests: Array.isArray(raw.adminRequests) ? raw.adminRequests : [],
        };
      }
    } catch {
      // Recover cleanly with empty state if file cannot be read
    }
  }

  const flush = () => {
    if (!persistToDisk) return;
    fs.mkdirSync(baseDataDir, { recursive: true });
    const tmpPath = path.resolve(baseDataDir, `auth-store.${process.pid}.tmp`);
    if (!tmpPath.startsWith(baseDataDir + path.sep)) return;
    const toWrite: PersistedAuthState = {
      users: state.users,
      ownerPasscodeHash: state.ownerPasscodeHash,
      ownerName: state.ownerName,
      bans: state.bans,
      adminRequests: state.adminRequests,
    };
    fs.writeFileSync(tmpPath, JSON.stringify(toWrite, null, 2), 'utf8');
    fs.renameSync(tmpPath, storeFilePath);
  };

  const getEnvOwnerPasscode = (): string => {
    return process.env.OWNER_PASSCODE?.trim() || process.env.ADMIN_PASSCODE?.trim() || '';
  };

  const isOwnerBootstrapRequired = (): boolean => {
    return !getEnvOwnerPasscode() && !state.ownerPasscodeHash;
  };

  const findBanForKey = (rawKey: string | null | undefined): BanRecord | null => {
    if (!rawKey) return null;
    const key = normalizeAccountKey(rawKey);
    if (!key) return null;
    return state.bans.find((b) => b.key === key) ?? null;
  };

  const getUserById = (userId: string): StoredUserRecord | null => {
    return state.users.find((u) => u.id === userId) ?? null;
  };

  const resolveLiveAccount = (claims: AuthTokenClaims | null): PublicUserAccount | null => {
    if (!claims) return null;
    if (claims.sub === OWNER_ROOT_ID || claims.sub === LEGACY_ADMIN_ROOT_ID) {
      return {
        id: OWNER_ROOT_ID,
        username: state.ownerName || claims.username,
        displayName: state.ownerName || claims.displayName,
        color: claims.color || '#e3b549',
        role: 'owner',
      };
    }
    const user = getUserById(claims.sub);
    if (!user) return null;
    if (findBanForKey(user.usernameKey)) return null;
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      color: user.color,
      role: user.role,
    };
  };

  const registerPlayer = async (opts: {
    username: unknown;
    password: unknown;
    color?: string;
  }): Promise<{ ok: true; token: string; user: PublicUserAccount } | { ok: false; status: number; error: string }> => {
    const check = validateCredentials(opts.username, opts.password);
    if (!check.ok) return { ok: false, status: 400, error: check.error };

    const usernameKey = normalizeAccountKey(check.username);
    if (usernameKey === 'admin' || usernameKey === 'owner') {
      return {
        ok: false,
        status: 400,
        error: 'Tên "admin" và "owner" được dành riêng cho hệ thống quản trị.',
      };
    }

    const activeBan = findBanForKey(usernameKey);
    if (activeBan) {
      return {
        ok: false,
        status: 403,
        error: `Tài khoản này đang bị khóa: ${activeBan.reason}`,
      };
    }

    if (state.users.some((u) => u.usernameKey === usernameKey)) {
      return {
        ok: false,
        status: 409,
        error: 'Tên đăng nhập này đã có người đăng ký.',
      };
    }

    const colorHex =
      typeof opts.color === 'string' && /^#[0-9a-f]{6}$/i.test(opts.color.trim())
        ? opts.color.trim().toLowerCase()
        : '#4f8f5b';

    const record: StoredUserRecord = {
      id: `usr_${crypto.randomUUID().slice(0, 12)}`,
      username: check.username,
      usernameKey,
      displayName: check.username,
      color: colorHex,
      role: 'player',
      passwordHash: await hashPassword(check.password),
      createdAt: Date.now(),
    };
    state.users.push(record);
    flush();

    const publicUser: PublicUserAccount = {
      id: record.id,
      username: record.username,
      displayName: record.displayName,
      color: record.color,
      role: 'player',
    };
    return {
      ok: true,
      token: signSessionToken(publicUser),
      user: publicUser,
    };
  };

  const loginPlayer = async (opts: {
    username: unknown;
    password: unknown;
  }): Promise<{ ok: true; token: string; user: PublicUserAccount } | { ok: false; status: number; error: string }> => {
    const username = sanitizeUsername(opts.username);
    const password = typeof opts.password === 'string' ? opts.password : '';
    if (!username || !password) {
      return { ok: false, status: 400, error: 'Vui lòng nhập đầy đủ tên và mật khẩu.' };
    }

    const usernameKey = normalizeAccountKey(username);
    const ban = findBanForKey(usernameKey);
    if (ban) {
      return {
        ok: false,
        status: 403,
        error: `Tài khoản đã bị quản trị viên khóa: ${ban.reason}`,
      };
    }

    const user = state.users.find((u) => u.usernameKey === usernameKey);
    if (!user) {
      return { ok: false, status: 401, error: 'Sai tên đăng nhập hoặc mật khẩu.' };
    }

    const match = await verifyPassword(password, user.passwordHash);
    if (!match) {
      return { ok: false, status: 401, error: 'Sai tên đăng nhập hoặc mật khẩu.' };
    }

    const publicUser: PublicUserAccount = {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      color: user.color,
      role: user.role,
    };
    return {
      ok: true,
      token: signSessionToken(publicUser),
      user: publicUser,
    };
  };

  const bootstrapOwner = async (opts: {
    ownerName?: unknown;
    adminName?: unknown;
    passcode: unknown;
  }): Promise<{ ok: true; token: string; user: PublicUserAccount } | { ok: false; status: number; error: string }> => {
    if (!isOwnerBootstrapRequired()) {
      return {
        ok: false,
        status: 409,
        error: 'Mật khẩu Owner đã được thiết lập từ trước. Vui lòng đăng nhập.',
      };
    }
    if (typeof opts.passcode !== 'string' || opts.passcode.length < 6 || opts.passcode.length > 100) {
      return {
        ok: false,
        status: 400,
        error: 'Mật khẩu Owner cần tối thiểu 6 ký tự.',
      };
    }

    const cleanOwnerName =
      sanitizeUsername(opts.ownerName ?? opts.adminName) || 'Owner_BaDen';
    state.ownerPasscodeHash = await hashPassword(opts.passcode);
    state.ownerName = cleanOwnerName;
    flush();

    const ownerUser: PublicUserAccount = {
      id: OWNER_ROOT_ID,
      username: cleanOwnerName,
      displayName: cleanOwnerName,
      color: '#e3b549',
      role: 'owner',
    };
    return {
      ok: true,
      token: signSessionToken(ownerUser),
      user: ownerUser,
    };
  };

  const loginOwner = async (opts: {
    passcode: unknown;
  }): Promise<{ ok: true; token: string; user: PublicUserAccount } | { ok: false; status: number; error: string }> => {
    if (typeof opts.passcode !== 'string' || !opts.passcode) {
      return { ok: false, status: 400, error: 'Vui lòng nhập mật khẩu Owner.' };
    }

    const envPasscode = getEnvOwnerPasscode();
    let authorized = false;

    if (envPasscode) {
      const a = Buffer.from(opts.passcode, 'utf8');
      const b = Buffer.from(envPasscode, 'utf8');
      authorized = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (state.ownerPasscodeHash) {
      authorized = await verifyPassword(opts.passcode, state.ownerPasscodeHash);
    } else {
      return {
        ok: false,
        status: 409,
        error: 'Chưa thiết lập mật khẩu Owner lần đầu.',
      };
    }

    if (!authorized) {
      return { ok: false, status: 401, error: 'Mật khẩu Owner không đúng.' };
    }

    const ownerUser: PublicUserAccount = {
      id: OWNER_ROOT_ID,
      username: state.ownerName || 'Owner_BaDen',
      displayName: state.ownerName || 'Owner_BaDen',
      color: '#e3b549',
      role: 'owner',
    };
    return {
      ok: true,
      token: signSessionToken(ownerUser),
      user: ownerUser,
    };
  };

  const getLatestAdminRequestForUser = (userId: string): AdminRequestRecord | null => {
    const matches = state.adminRequests
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.createdAt - a.createdAt);
    return matches[0] ?? null;
  };

  const submitAdminRequest = (
    userId: string,
    reasonRaw: unknown,
  ): { ok: true; request: AdminRequestRecord } | { ok: false; status: number; error: string } => {
    const user = getUserById(userId);
    if (!user) {
      return {
        ok: false,
        status: 404,
        error: 'Chỉ tài khoản thành viên đã đăng ký mới có thể gửi yêu cầu làm Admin.',
      };
    }
    if (findBanForKey(user.usernameKey)) {
      return { ok: false, status: 403, error: 'Tài khoản đang bị khóa.' };
    }
    if (user.role === 'owner' || user.role === 'admin') {
      return {
        ok: false,
        status: 409,
        error: 'Tài khoản của bạn đã có quyền quản trị rồi.',
      };
    }

    const existingPending = state.adminRequests.find(
      (r) => r.userId === user.id && r.status === 'pending',
    );
    if (existingPending) {
      return { ok: true, request: existingPending };
    }

    const reason = sanitizeRequestReason(reasonRaw) || 'Xin hỗ trợ quản lý phòng chơi';
    const record: AdminRequestRecord = {
      id: `req_${crypto.randomUUID().slice(0, 12)}`,
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      reason,
      status: 'pending',
      createdAt: Date.now(),
    };
    state.adminRequests.push(record);
    flush();
    return { ok: true, request: record };
  };

  const listAdminRequests = (): AdminRequestRecord[] => {
    return [...state.adminRequests].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return b.createdAt - a.createdAt;
    });
  };

  const countPendingAdminRequests = (): number => {
    return state.adminRequests.filter((r) => r.status === 'pending').length;
  };

  const reviewAdminRequest = (
    requestId: string,
    action: 'approve' | 'reject',
    ownerDisplayName: string,
    noteRaw?: unknown,
  ):
    | { ok: true; request: AdminRequestRecord; user: ManagedUserSummary | null }
    | { ok: false; status: number; error: string } => {
    const reqRecord = state.adminRequests.find((r) => r.id === requestId);
    if (!reqRecord) {
      return { ok: false, status: 404, error: 'Không tìm thấy yêu cầu này.' };
    }
    if (reqRecord.status !== 'pending') {
      return { ok: false, status: 409, error: 'Yêu cầu này đã được xử lý trước đó.' };
    }

    const note = sanitizeRequestReason(noteRaw);
    const now = Date.now();
    reqRecord.reviewedBy = ownerDisplayName.slice(0, 24);
    reqRecord.reviewedAt = now;
    if (note) reqRecord.reviewNote = note;

    const user = getUserById(reqRecord.userId);
    if (action === 'approve') {
      if (!user) {
        return { ok: false, status: 404, error: 'Không tìm thấy tài khoản người gửi yêu cầu.' };
      }
      if (user.role !== 'owner') {
        user.role = 'admin';
      }
      reqRecord.status = 'approved';
    } else {
      reqRecord.status = 'rejected';
    }

    flush();
    return {
      ok: true,
      request: reqRecord,
      user: user
        ? {
            id: user.id,
            username: user.username,
            displayName: user.displayName,
            color: user.color,
            role: user.role,
            createdAt: user.createdAt,
          }
        : null,
    };
  };

  const listUsers = (): ManagedUserSummary[] => {
    return [...state.users]
      .sort((a, b) => {
        const weight = (r: AccountRole) => (r === 'owner' ? 0 : r === 'admin' ? 1 : 2);
        const diff = weight(a.role) - weight(b.role);
        return diff !== 0 ? diff : b.createdAt - a.createdAt;
      })
      .map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        color: u.color,
        role: u.role,
        createdAt: u.createdAt,
      }));
  };

  const setUserRole = (
    targetUserId: string,
    nextRole: 'player' | 'admin',
  ): { ok: true; user: ManagedUserSummary } | { ok: false; status: number; error: string } => {
    const user = getUserById(targetUserId);
    if (!user) {
      return { ok: false, status: 404, error: 'Không tìm thấy tài khoản.' };
    }
    if (user.role === 'owner') {
      return { ok: false, status: 403, error: 'Không thể hạ quyền của Owner.' };
    }
    user.role = nextRole;
    if (nextRole === 'player') {
      // Mark any pending requests unaffected; approved ones remain historical records
    }
    flush();
    return {
      ok: true,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        color: user.color,
        role: user.role,
        createdAt: user.createdAt,
      },
    };
  };

  const banKey = (rawKey: string, displayName: string, reason: string, bannedBy: string): BanRecord => {
    const key = normalizeAccountKey(rawKey);
    const record: BanRecord = {
      key,
      username: displayName.slice(0, 24),
      reason: (reason || 'Vi phạm quy định phòng chơi').trim().slice(0, 140),
      bannedBy: bannedBy.slice(0, 24),
      bannedAt: Date.now(),
    };
    const idx = state.bans.findIndex((b) => b.key === key);
    if (idx === -1) state.bans.push(record);
    else state.bans[idx] = record;
    flush();
    return record;
  };

  const unbanKey = (rawKey: string): boolean => {
    const key = normalizeAccountKey(rawKey);
    const before = state.bans.length;
    state.bans = state.bans.filter((b) => b.key !== key);
    if (state.bans.length !== before) {
      flush();
      return true;
    }
    return false;
  };

  const listBans = (): BanRecord[] => [...state.bans].sort((a, b) => b.bannedAt - a.bannedAt);

  return {
    isAdminBootstrapRequired: isOwnerBootstrapRequired,
    isOwnerBootstrapRequired,
    hasEnvAdminPasscode: () => Boolean(getEnvOwnerPasscode()),
    hasEnvOwnerPasscode: () => Boolean(getEnvOwnerPasscode()),
    findBanForKey,
    getUserById,
    resolveLiveAccount,
    registerPlayer,
    loginPlayer,
    bootstrapAdmin: bootstrapOwner,
    bootstrapOwner,
    loginAdmin: loginOwner,
    loginOwner,
    getLatestAdminRequestForUser,
    submitAdminRequest,
    listAdminRequests,
    countPendingAdminRequests,
    reviewAdminRequest,
    listUsers,
    setUserRole,
    banKey,
    unbanKey,
    listBans,
    getUserCount: () => state.users.length,
  };
}
