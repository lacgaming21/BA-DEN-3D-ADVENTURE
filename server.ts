import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import {
  createAuthStore,
  isAdminOrOwnerRole,
  isOwnerRole,
  signSessionToken,
  verifySessionToken,
  type AuthTokenClaims,
  type PublicUserAccount,
} from './src/server/authStore.ts';
import {
  createCompressionMiddleware,
  createPrecompressedStaticMiddleware,
  encodeAssetBuffers,
  getCacheControlForStaticPath,
  securityHeadersMiddleware,
  sendEncodedAsset,
} from './src/server/httpPerfAndSecurity.ts';
import {
  GAME_ROOMS,
  ROOM_ADMIN_PC,
  ROOM_NUI_BA_DEN,
  resolveGameRoomId,
  sanitizeChatText,
  sanitizeNickname,
  sanitizePlayerColor,
  sanitizePoseSnapshot,
  sanitizeRockHitInput,
  sanitizeThrowInput,
  sanitizeWarningText,
  type AdminComputerInfo,
  type AdminSnapshotPayload,
  type ChatMessage,
  type ClientToServerMessage,
  type RemotePlayerInfo,
  type RockHitPayload,
  type ServerToClientMessage,
  type ThrowEventPayload,
  type UserRole,
} from './src/multiplayer/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

interface ServerPeer {
  id: string;
  ws: WebSocket;
  roomId: string;
  username: string;
  role: UserRole;
  userId: string | null;
  isGuest: boolean;
  rockHitsLanded: number;
  rockHitsTaken: number;
  connectedAt: number;
  info: RemotePlayerInfo;
  isAlive: boolean;
  adminSubscribed: boolean;
}

function createServerAi(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function sendJson(ws: WebSocket, payload: ServerToClientMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function extractBearerClaims(req: Request): AuthTokenClaims | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return verifySessionToken(auth.slice(7));
}

function requireAdminHttp(
  req: Request,
  res: Response,
  authStore: ReturnType<typeof createAuthStore>,
): PublicUserAccount | null {
  const claims = extractBearerClaims(req);
  const live = authStore.resolveLiveAccount(claims);
  if (!live) {
    res.status(401).json({ error: 'Vui lòng đăng nhập phiên Admin hoặc Owner.' });
    return null;
  }
  if (!isAdminOrOwnerRole(live.role)) {
    res.status(403).json({ error: 'Chỉ Admin hoặc Owner mới có quyền thực hiện thao tác này.' });
    return null;
  }
  return live;
}

function requireOwnerHttp(
  req: Request,
  res: Response,
  authStore: ReturnType<typeof createAuthStore>,
): PublicUserAccount | null {
  const claims = extractBearerClaims(req);
  const live = authStore.resolveLiveAccount(claims);
  if (!live) {
    res.status(401).json({ error: 'Vui lòng đăng nhập phiên Owner.' });
    return null;
  }
  if (!isOwnerRole(live.role)) {
    res.status(403).json({ error: 'Chỉ Owner mới có quyền duyệt hoặc quản lý Admin.' });
    return null;
  }
  return live;
}

async function startServer() {
  const app = express();
  app.use(securityHeadersMiddleware);
  app.use(createCompressionMiddleware());
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json());
  const authStore = createAuthStore(path.resolve(__dirname, 'data'), true);

  app.post('/api/genie/session', async (_req, res) => {
    const serverAi = createServerAi();
    if (!serverAi) {
      res.status(400).json({
        error:
          'Chưa có GEMINI_API_KEY trả phí được cấu hình trên máy chủ để khởi tạo Genie 4 Live World.',
      });
      return;
    }

    try {
      const interaction = await serverAi.interactions.create({
        model: 'models/genie-4',
        api_version: 'v1beta',
      });
      const tokenResp = await serverAi.interactions.authTokens.create(
        interaction.id,
        { api_version: 'v1beta' },
      );

      res.json({
        interactionId: interaction.id,
        authToken: tokenResp.auth_token,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể tạo phiên Genie 4.';
      const status =
        /PERMISSION_DENIED|API_KEY_INVALID|403|400/i.test(message) ? 403 : 500;
      res.status(status).json({ error: message });
    }
  });

  // Account Auth & Owner/Admin Portal Endpoints
  app.get('/api/auth/status', (_req, res) => {
    const bootstrapRequired = authStore.isOwnerBootstrapRequired();
    res.json({
      ownerBootstrapRequired: bootstrapRequired,
      adminBootstrapRequired: bootstrapRequired,
      hasEnvOwnerPasscode: authStore.hasEnvOwnerPasscode(),
      hasEnvAdminPasscode: authStore.hasEnvAdminPasscode(),
      registeredUsers: authStore.getUserCount(),
    });
  });

  app.post('/api/auth/register', async (req, res) => {
    const { username, password, color } = (req.body ?? {}) as {
      username?: unknown;
      password?: unknown;
      color?: string;
    };
    const result = await authStore.registerPlayer({ username, password, color });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ token: result.token, user: result.user });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { username, password } = (req.body ?? {}) as {
      username?: unknown;
      password?: unknown;
    };
    const result = await authStore.loginPlayer({ username, password });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ token: result.token, user: result.user });
  });

  app.get('/api/auth/me', (req, res) => {
    const claims = extractBearerClaims(req);
    const live = authStore.resolveLiveAccount(claims);
    if (!live || !claims) {
      res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
      return;
    }
    const adminRequest =
      live.role === 'owner' ? null : authStore.getLatestAdminRequestForUser(live.id);
    const refreshedToken = live.role !== claims.role ? signSessionToken(live) : undefined;
    res.json({
      user: live,
      adminRequest,
      ...(refreshedToken ? { token: refreshedToken } : {}),
    });
  });

  const handleOwnerBootstrap = async (req: Request, res: Response) => {
    const { ownerName, adminName, passcode } = (req.body ?? {}) as {
      ownerName?: unknown;
      adminName?: unknown;
      passcode?: unknown;
    };
    const result = await authStore.bootstrapOwner({ ownerName, adminName, passcode });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ token: result.token, user: result.user });
  };

  const handleOwnerLogin = async (req: Request, res: Response) => {
    const { passcode } = (req.body ?? {}) as { passcode?: unknown };
    const result = await authStore.loginOwner({ passcode });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ token: result.token, user: result.user });
  };

  app.post('/api/owner/bootstrap', handleOwnerBootstrap);
  app.post('/api/admin/bootstrap', handleOwnerBootstrap);
  app.post('/api/owner/login', handleOwnerLogin);
  app.post('/api/admin/login', handleOwnerLogin);

  // Admin request workflow: players request -> Owner approves/rejects
  app.get('/api/admin-requests/me', (req, res) => {
    const claims = extractBearerClaims(req);
    const live = authStore.resolveLiveAccount(claims);
    if (!live || !claims) {
      res.status(401).json({ error: 'Vui lòng đăng nhập tài khoản thành viên trước.' });
      return;
    }
    res.json({
      user: live,
      request: authStore.getLatestAdminRequestForUser(live.id),
      ...(live.role !== claims.role ? { token: signSessionToken(live) } : {}),
    });
  });

  app.post('/api/admin-requests', (req, res) => {
    const claims = extractBearerClaims(req);
    const live = authStore.resolveLiveAccount(claims);
    if (!live) {
      res.status(401).json({ error: 'Vui lòng đăng nhập tài khoản thành viên để xin làm Admin.' });
      return;
    }
    const { reason } = (req.body ?? {}) as { reason?: unknown };
    const result = authStore.submitAdminRequest(live.id, reason);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    pushAdminSnapshot();
    res.status(201).json({ request: result.request });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map<string, Map<string, ServerPeer>>();
  const peersBySocket = new Map<WebSocket, ServerPeer>();
  const peersById = new Map<string, ServerPeer>();

  const buildAdminSnapshot = (includeOwnerMeta = false): AdminSnapshotPayload => {
    const computers: AdminComputerInfo[] = [];
    for (const peer of peersById.values()) {
      if (!peer.roomId) continue;
      computers.push({
        peerId: peer.id,
        roomId: peer.roomId,
        name: peer.info.name,
        username: peer.username,
        color: peer.info.color,
        role: peer.role,
        isGuest: peer.isGuest,
        pose: peer.info.pose,
        rockHitsLanded: peer.rockHitsLanded,
        rockHitsTaken: peer.rockHitsTaken,
        connectedAt: peer.connectedAt,
        updatedAt: peer.info.updatedAt,
      });
    }
    computers.sort((a, b) => a.connectedAt - b.connectedAt);
    return {
      computers,
      bans: authStore.listBans(),
      roomCount: GAME_ROOMS.length,
      registeredUsers: authStore.getUserCount(),
      ...(includeOwnerMeta
        ? { pendingAdminRequests: authStore.countPendingAdminRequests() }
        : {}),
      generatedAt: Date.now(),
    };
  };

  const syncPeerLiveRole = (peer: ServerPeer) => {
    if (!peer.userId || peer.isGuest) return;
    if (peer.role === 'owner') return;
    const record = authStore.getUserById(peer.userId);
    if (!record) return;
    peer.role = record.role;
    if (!isAdminOrOwnerRole(peer.role) && peer.adminSubscribed) {
      peer.adminSubscribed = false;
      sendJson(peer.ws, {
        type: 'admin:error',
        error: 'Quyền Admin của bạn đã bị Owner thu hồi.',
      });
    }
  };

  const pushAdminSnapshot = () => {
    let adminSerialized: string | null = null;
    let ownerSerialized: string | null = null;
    for (const peer of peersById.values()) {
      syncPeerLiveRole(peer);
      if (!peer.adminSubscribed || !isAdminOrOwnerRole(peer.role) || peer.ws.readyState !== WebSocket.OPEN) {
        continue;
      }
      if (isOwnerRole(peer.role)) {
        if (!ownerSerialized) {
          ownerSerialized = JSON.stringify({
            type: 'admin:snapshot',
            snapshot: buildAdminSnapshot(true),
          } satisfies ServerToClientMessage);
        }
        peer.ws.send(ownerSerialized);
      } else {
        if (!adminSerialized) {
          adminSerialized = JSON.stringify({
            type: 'admin:snapshot',
            snapshot: buildAdminSnapshot(false),
          } satisfies ServerToClientMessage);
        }
        peer.ws.send(adminSerialized);
      }
    }
  };

  // Owner-only approval & role management endpoints
  app.get('/api/owner/requests', (req, res) => {
    const owner = requireOwnerHttp(req, res, authStore);
    if (!owner) return;
    res.json({
      requests: authStore.listAdminRequests(),
      users: authStore.listUsers(),
    });
  });

  app.post('/api/owner/requests/:id/approve', (req, res) => {
    const owner = requireOwnerHttp(req, res, authStore);
    if (!owner) return;
    const { note } = (req.body ?? {}) as { note?: unknown };
    const result = authStore.reviewAdminRequest(req.params.id, 'approve', owner.displayName, note);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    pushAdminSnapshot();
    res.json({
      ok: true,
      request: result.request,
      user: result.user,
      requests: authStore.listAdminRequests(),
      users: authStore.listUsers(),
    });
  });

  app.post('/api/owner/requests/:id/reject', (req, res) => {
    const owner = requireOwnerHttp(req, res, authStore);
    if (!owner) return;
    const { note } = (req.body ?? {}) as { note?: unknown };
    const result = authStore.reviewAdminRequest(req.params.id, 'reject', owner.displayName, note);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    pushAdminSnapshot();
    res.json({
      ok: true,
      request: result.request,
      requests: authStore.listAdminRequests(),
      users: authStore.listUsers(),
    });
  });

  app.post('/api/owner/users/:userId/role', (req, res) => {
    const owner = requireOwnerHttp(req, res, authStore);
    if (!owner) return;
    const { role } = (req.body ?? {}) as { role?: unknown };
    if (role !== 'player' && role !== 'admin') {
      res.status(400).json({ error: 'Vai trò chỉ có thể là "player" hoặc "admin".' });
      return;
    }
    const result = authStore.setUserRole(req.params.userId, role);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    // Kick active admin room presence immediately if revoked
    if (role === 'player') {
      for (const peer of peersById.values()) {
        if (peer.userId === result.user.id) {
          peer.role = 'player';
          peer.adminSubscribed = false;
          if (peer.roomId === ROOM_ADMIN_PC) {
            detachPeerFromRoom(peer, true);
          }
          sendJson(peer.ws, {
            type: 'admin:error',
            error: 'Quyền Admin của bạn đã bị Owner thu hồi.',
          });
        }
      }
    }
    pushAdminSnapshot();
    res.json({
      ok: true,
      user: result.user,
      users: authStore.listUsers(),
    });
  });

  const broadcastToRoom = (
    roomId: string,
    payload: ServerToClientMessage,
    excludeId?: string,
  ) => {
    const room = rooms.get(roomId);
    if (!room) return;
    const serialized = JSON.stringify(payload);
    for (const peer of room.values()) {
      if (excludeId && peer.id === excludeId) continue;
      if (peer.ws.readyState === WebSocket.OPEN) {
        peer.ws.send(serialized);
      }
    }
  };

  const detachPeerFromRoom = (peer: ServerPeer, notifyPeers: boolean) => {
    const prevRoomId = peer.roomId;
    if (!prevRoomId) return;
    const room = rooms.get(prevRoomId);
    if (!room) {
      peer.roomId = '';
      return;
    }
    const existed = room.delete(peer.id);
    if (room.size === 0) {
      rooms.delete(prevRoomId);
    }
    if (existed && notifyPeers) {
      broadcastToRoom(prevRoomId, {
        type: 'player:left',
        id: peer.id,
        name: peer.info.name,
      });
      const leftNotice: ChatMessage = {
        id: crypto.randomUUID(),
        kind: 'system',
        text: `${peer.info.name} đã rời phòng`,
        timestamp: Date.now(),
      };
      broadcastToRoom(prevRoomId, { type: 'chat:msg', message: leftNotice });
    }
    peer.roomId = '';
  };

  const canModerateTarget = (actor: PublicUserAccount, target: ServerPeer): string | null => {
    if (target.role === 'owner') {
      return 'Không thể kick hoặc khóa (Ban) Owner.';
    }
    if (target.role === 'admin' && actor.role !== 'owner') {
      return 'Chỉ Owner mới có quyền kick hoặc khóa Admin.';
    }
    return null;
  };

  const executeKickPeer = (
    targetId: string,
    reasonRaw: string,
    actor: PublicUserAccount,
  ): { ok: true } | { ok: false; status: number; error: string } => {
    const target = peersById.get(targetId);
    if (!target) return { ok: false, status: 404, error: 'Người chơi này đã thoát khỏi phòng.' };
    if (target.userId && target.userId === actor.id) {
      return { ok: false, status: 400, error: 'Không thể tự kick chính mình.' };
    }
    const denied = canModerateTarget(actor, target);
    if (denied) return { ok: false, status: 403, error: denied };
    const adminName = actor.displayName;
    const reason = (reasonRaw || 'Bị Quản trị viên mời khỏi phòng').trim().slice(0, 140);
    const roomId = target.roomId;
    sendJson(target.ws, {
      type: 'admin:kicked',
      reason,
      by: adminName,
    });
    detachPeerFromRoom(target, true);
    if (roomId) {
      broadcastToRoom(roomId, {
        type: 'chat:msg',
        message: {
          id: crypto.randomUUID(),
          kind: 'system',
          text: `${target.info.name} đã bị quản trị viên (${adminName}) kick: ${reason}`,
          timestamp: Date.now(),
        },
      });
    }
    peersBySocket.delete(target.ws);
    peersById.delete(target.id);
    try {
      target.ws.close(4001, 'kicked_by_admin');
    } catch {
      // Ignore
    }
    pushAdminSnapshot();
    return { ok: true };
  };

  const executeBanPeer = (
    targetId: string,
    reasonRaw: string,
    actor: PublicUserAccount,
  ): { ok: true } | { ok: false; status: number; error: string } => {
    const target = peersById.get(targetId);
    if (!target) return { ok: false, status: 404, error: 'Người chơi này hiện không còn kết nối.' };
    if (target.userId && target.userId === actor.id) {
      return { ok: false, status: 400, error: 'Không thể tự khóa chính mình.' };
    }
    const denied = canModerateTarget(actor, target);
    if (denied) return { ok: false, status: 403, error: denied };
    const adminName = actor.displayName;
    const reason = (reasonRaw || 'Vi phạm nội quy khu du lịch').trim().slice(0, 140);
    const banKeyTarget = target.username || target.info.name;
    authStore.banKey(banKeyTarget, target.info.name, reason, adminName);
    if (target.info.name && target.info.name.toLowerCase() !== banKeyTarget.toLowerCase()) {
      authStore.banKey(target.info.name, target.info.name, reason, adminName);
    }

    const roomId = target.roomId;
    sendJson(target.ws, {
      type: 'admin:banned',
      reason,
      by: adminName,
    });
    detachPeerFromRoom(target, true);
    if (roomId) {
      broadcastToRoom(roomId, {
        type: 'chat:msg',
        message: {
          id: crypto.randomUUID(),
          kind: 'system',
          text: `${target.info.name} đã bị quản trị viên (${adminName}) khóa tài khoản (Ban): ${reason}`,
          timestamp: Date.now(),
        },
      });
    }
    peersBySocket.delete(target.ws);
    peersById.delete(target.id);
    try {
      target.ws.close(4003, 'banned_by_admin');
    } catch {
      // Ignore
    }
    pushAdminSnapshot();
    return { ok: true };
  };

  const executeWarnPeer = (targetId: string, reasonRaw: string, adminName: string): boolean => {
    const target = peersById.get(targetId);
    if (!target || target.ws.readyState !== WebSocket.OPEN) return false;
    const reason = sanitizeWarningText(reasonRaw);
    sendJson(target.ws, {
      type: 'admin:warned',
      id: crypto.randomUUID(),
      reason,
      by: adminName,
      timestamp: Date.now(),
    });
    return true;
  };

  // HTTP Admin Actions (always server-verified live Bearer token)
  app.get('/api/admin/overview', (req, res) => {
    const admin = requireAdminHttp(req, res, authStore);
    if (!admin) return;
    res.json(buildAdminSnapshot(isOwnerRole(admin.role)));
  });

  app.post('/api/admin/warn', (req, res) => {
    const admin = requireAdminHttp(req, res, authStore);
    if (!admin) return;
    const { targetId, reason } = (req.body ?? {}) as { targetId?: unknown; reason?: unknown };
    if (typeof targetId !== 'string' || !targetId.trim()) {
      res.status(400).json({ error: 'Thiếu mã máy người chơi cần cảnh báo.' });
      return;
    }
    const ok = executeWarnPeer(
      targetId.trim(),
      typeof reason === 'string' ? reason : '',
      admin.displayName,
    );
    if (!ok) {
      res.status(404).json({ error: 'Người chơi này hiện không còn kết nối.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/kick', (req, res) => {
    const admin = requireAdminHttp(req, res, authStore);
    if (!admin) return;
    const { targetId, reason } = (req.body ?? {}) as { targetId?: unknown; reason?: unknown };
    if (typeof targetId !== 'string' || !targetId.trim()) {
      res.status(400).json({ error: 'Thiếu mã máy người chơi cần kick.' });
      return;
    }
    const result = executeKickPeer(
      targetId.trim(),
      typeof reason === 'string' ? reason : '',
      admin,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, snapshot: buildAdminSnapshot(isOwnerRole(admin.role)) });
  });

  app.post('/api/admin/ban', (req, res) => {
    const admin = requireAdminHttp(req, res, authStore);
    if (!admin) return;
    const { targetId, reason } = (req.body ?? {}) as { targetId?: unknown; reason?: unknown };
    if (typeof targetId !== 'string' || !targetId.trim()) {
      res.status(400).json({ error: 'Thiếu mã máy người chơi cần ban.' });
      return;
    }
    const result = executeBanPeer(
      targetId.trim(),
      typeof reason === 'string' ? reason : '',
      admin,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, snapshot: buildAdminSnapshot(isOwnerRole(admin.role)) });
  });

  app.post('/api/admin/unban', (req, res) => {
    const admin = requireAdminHttp(req, res, authStore);
    if (!admin) return;
    const { key } = (req.body ?? {}) as { key?: unknown };
    if (typeof key !== 'string' || !key.trim()) {
      res.status(400).json({ error: 'Thiếu tên tài khoản cần gỡ khóa.' });
      return;
    }
    authStore.unbanKey(key);
    pushAdminSnapshot();
    res.json({ ok: true, snapshot: buildAdminSnapshot(isOwnerRole(admin.role)) });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distDir, 'index.html');
    const indexHtmlAsset = fs.existsSync(indexPath)
      ? encodeAssetBuffers(
          fs.readFileSync(indexPath),
          'text/html; charset=utf-8',
          getCacheControlForStaticPath('/'),
        )
      : null;

    app.use(createPrecompressedStaticMiddleware(distDir));
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const relPath = `/${path.relative(distDir, filePath).split(path.sep).join('/')}`;
          res.setHeader('Cache-Control', getCacheControlForStaticPath(relPath));
        },
      }),
    );
    app.get('*', (req, res) => {
      if (indexHtmlAsset) {
        sendEncodedAsset(req, res, indexHtmlAsset);
        return;
      }
      res.setHeader('Cache-Control', getCacheControlForStaticPath('/'));
      res.sendFile(indexPath);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath !== '/ws') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    const peerId = crypto.randomUUID().slice(0, 12);
    const now = Date.now();
    const initialPeer: ServerPeer = {
      id: peerId,
      ws,
      roomId: '',
      username: '',
      role: 'player',
      userId: null,
      isGuest: true,
      rockHitsLanded: 0,
      rockHitsTaken: 0,
      connectedAt: now,
      isAlive: true,
      adminSubscribed: false,
      info: {
        id: peerId,
        name: 'Explorer',
        color: '#4f8f5b',
        pose: sanitizePoseSnapshot(null),
        updatedAt: now,
      },
    };
    peersBySocket.set(ws, initialPeer);
    peersById.set(peerId, initialPeer);

    ws.on('pong', () => {
      initialPeer.isAlive = true;
    });

    ws.on('message', (rawData) => {
      let msg: ClientToServerMessage | null = null;
      try {
        msg = JSON.parse(String(rawData)) as ClientToServerMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (msg.type === 'admin:subscribe') {
        const live = authStore.resolveLiveAccount(verifySessionToken(msg.authToken));
        if (!live || !isAdminOrOwnerRole(live.role)) {
          sendJson(ws, { type: 'admin:error', error: 'Phiên Admin hoặc Owner không hợp lệ.' });
          return;
        }
        initialPeer.role = live.role;
        initialPeer.userId = live.id;
        initialPeer.username = live.username;
        initialPeer.isGuest = false;
        initialPeer.adminSubscribed = true;
        sendJson(ws, {
          type: 'admin:snapshot',
          snapshot: buildAdminSnapshot(isOwnerRole(live.role)),
        });
        return;
      }

      if (msg.type === 'admin:unsubscribe') {
        initialPeer.adminSubscribed = false;
        return;
      }

      if (msg.type === 'admin:kick') {
        const live = authStore.resolveLiveAccount(verifySessionToken(msg.authToken));
        if (!live || !isAdminOrOwnerRole(live.role)) {
          sendJson(ws, { type: 'admin:error', error: 'Không có quyền Admin.' });
          return;
        }
        const result = executeKickPeer(msg.targetId, msg.reason ?? '', live);
        if (!result.ok) {
          sendJson(ws, { type: 'admin:error', error: result.error });
        }
        return;
      }

      if (msg.type === 'admin:ban') {
        const live = authStore.resolveLiveAccount(verifySessionToken(msg.authToken));
        if (!live || !isAdminOrOwnerRole(live.role)) {
          sendJson(ws, { type: 'admin:error', error: 'Không có quyền Admin.' });
          return;
        }
        const result = executeBanPeer(msg.targetId, msg.reason ?? '', live);
        if (!result.ok) {
          sendJson(ws, { type: 'admin:error', error: result.error });
        }
        return;
      }

      if (msg.type === 'admin:unban') {
        const live = authStore.resolveLiveAccount(verifySessionToken(msg.authToken));
        if (!live || !isAdminOrOwnerRole(live.role)) {
          sendJson(ws, { type: 'admin:error', error: 'Không có quyền Admin.' });
          return;
        }
        authStore.unbanKey(msg.key);
        pushAdminSnapshot();
        return;
      }

      if (msg.type === 'admin:notice') {
        const live = authStore.resolveLiveAccount(verifySessionToken(msg.authToken));
        if (!live || !isAdminOrOwnerRole(live.role)) {
          sendJson(ws, { type: 'admin:error', error: 'Không có quyền Admin.' });
          return;
        }
        const cleanNotice = sanitizeChatText(msg.text);
        if (!cleanNotice) return;
        const nowNotice = Date.now();
        const noticeId = crypto.randomUUID();
        const label = isOwnerRole(live.role) ? 'OWNER' : 'ADMIN';
        const noticePayload: ChatMessage = {
          id: noticeId,
          kind: 'system',
          text: `[THÔNG BÁO ${label} · ${live.displayName}]: ${cleanNotice}`,
          timestamp: nowNotice,
        };
        for (const rId of rooms.keys()) {
          broadcastToRoom(rId, {
            type: 'admin:notice_broadcast',
            id: noticeId,
            text: cleanNotice,
            by: live.displayName,
            timestamp: nowNotice,
          });
          broadcastToRoom(rId, { type: 'chat:msg', message: noticePayload });
        }
        return;
      }

      if (msg.type === 'admin:warn') {
        const live = authStore.resolveLiveAccount(verifySessionToken(msg.authToken));
        if (!live || !isAdminOrOwnerRole(live.role)) {
          sendJson(ws, { type: 'admin:error', error: 'Không có quyền Admin.' });
          return;
        }
        const ok = executeWarnPeer(msg.targetId, msg.reason ?? '', live.displayName);
        if (!ok) {
          sendJson(ws, {
            type: 'admin:error',
            error: 'Người chơi này hiện không còn trực tuyến.',
          });
        }
        return;
      }

      if (msg.type === 'join') {
        const live = authStore.resolveLiveAccount(verifySessionToken(msg.authToken));
        let nextRoomId = resolveGameRoomId(msg.roomId);
        if (nextRoomId === ROOM_ADMIN_PC && !isAdminOrOwnerRole(live?.role)) {
          sendJson(ws, {
            type: 'admin:error',
            error: 'Phòng Máy Tính Admin chỉ dành cho Admin hoặc Owner.',
          });
          nextRoomId = ROOM_NUI_BA_DEN;
        }
        const nextName = live
          ? sanitizeNickname(live.displayName)
          : sanitizeNickname(msg.name);
        const nextUsername = live ? live.username : nextName;
        const nextColor = sanitizePlayerColor(msg.color);
        const nextPose = sanitizePoseSnapshot(msg.pose);

        const activeBan =
          authStore.findBanForKey(nextUsername) ?? authStore.findBanForKey(nextName);
        if (activeBan) {
          sendJson(ws, {
            type: 'admin:banned',
            reason: activeBan.reason,
            by: activeBan.bannedBy,
          });
          try {
            ws.close(4003, 'banned_by_admin');
          } catch {
            // Ignore
          }
          return;
        }

        const sameRoom = initialPeer.roomId === nextRoomId;
        if (initialPeer.roomId && !sameRoom) {
          detachPeerFromRoom(initialPeer, true);
        }

        initialPeer.roomId = nextRoomId;
        initialPeer.username = nextUsername;
        initialPeer.userId = live?.id ?? null;
        initialPeer.role = live?.role ?? 'player';
        initialPeer.isGuest = !live;
        initialPeer.info = {
          id: peerId,
          name: nextName,
          color: nextColor,
          pose: nextPose,
          updatedAt: Date.now(),
        };

        let room = rooms.get(nextRoomId);
        if (!room) {
          room = new Map();
          rooms.set(nextRoomId, room);
        }
        room.set(peerId, initialPeer);

        const existingPlayers: RemotePlayerInfo[] = [];
        for (const other of room.values()) {
          if (other.id !== peerId) {
            existingPlayers.push(other.info);
          }
        }

        sendJson(ws, {
          type: 'init',
          selfId: peerId,
          roomId: nextRoomId,
          players: existingPlayers,
        });

        broadcastToRoom(
          nextRoomId,
          { type: 'player:joined', player: initialPeer.info },
          peerId,
        );

        if (!sameRoom) {
          const joinNotice: ChatMessage = {
            id: crypto.randomUUID(),
            kind: 'system',
            text: `${nextName} đã tham gia phòng ${nextRoomId}`,
            timestamp: Date.now(),
          };
          broadcastToRoom(nextRoomId, { type: 'chat:msg', message: joinNotice });
        }
        pushAdminSnapshot();
        return;
      }

      if (!initialPeer.roomId) return;

      if (msg.type === 'state') {
        const cleanPose = sanitizePoseSnapshot(msg.pose);
        const nowState = Date.now();
        initialPeer.info.pose = cleanPose;
        initialPeer.info.updatedAt = nowState;
        broadcastToRoom(
          initialPeer.roomId,
          {
            type: 'player:state',
            id: peerId,
            pose: cleanPose,
            updatedAt: nowState,
          },
          peerId,
        );
        return;
      }

      if (msg.type === 'throw') {
        const cleanThrow = sanitizeThrowInput(msg);
        if (!cleanThrow) return;
        const throwEvent: ThrowEventPayload = {
          id: peerId,
          name: initialPeer.info.name,
          color: initialPeer.info.color,
          ...cleanThrow,
          thrownAt: Date.now(),
        };
        broadcastToRoom(
          initialPeer.roomId,
          { type: 'player:throw', throwEvent },
          peerId,
        );
        return;
      }

      if (msg.type === 'rock_hit') {
        const cleanHit = sanitizeRockHitInput(msg);
        if (!cleanHit) return;
        const room = rooms.get(initialPeer.roomId);
        const targetPeer = room?.get(cleanHit.targetId);
        initialPeer.rockHitsLanded += 1;
        if (targetPeer) {
          targetPeer.rockHitsTaken += 1;
        }
        const hitEvent: RockHitPayload = {
          attackerId: peerId,
          attackerName: initialPeer.info.name,
          targetId: cleanHit.targetId,
          targetName: targetPeer?.info.name ?? cleanHit.targetName,
          x: cleanHit.x,
          y: cleanHit.y,
          z: cleanHit.z,
          hitAt: Date.now(),
        };
        broadcastToRoom(
          initialPeer.roomId,
          { type: 'player:rock_hit', hitEvent },
          peerId,
        );
        return;
      }

      if (msg.type === 'chat') {
        const text = sanitizeChatText(msg.text);
        if (!text) return;
        const chatMsg: ChatMessage = {
          id: crypto.randomUUID(),
          kind: 'chat',
          senderId: peerId,
          senderName: initialPeer.info.name,
          senderColor: initialPeer.info.color,
          text,
          timestamp: Date.now(),
        };
        broadcastToRoom(initialPeer.roomId, { type: 'chat:msg', message: chatMsg });
      }
    });

    const cleanup = () => {
      const peer = peersBySocket.get(ws);
      if (peer) {
        detachPeerFromRoom(peer, true);
        peersBySocket.delete(ws);
        peersById.delete(peer.id);
        pushAdminSnapshot();
      }
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  });

  // Push live monitor updates to subscribed Admin Control Room consoles
  const adminSyncInterval = setInterval(() => {
    pushAdminSnapshot();
  }, 550);

  // Periodic heartbeat check to purge abruptly severed tabs/connections
  const heartbeatInterval = setInterval(() => {
    for (const [ws, peer] of peersBySocket.entries()) {
      if (!peer.isAlive) {
        detachPeerFromRoom(peer, true);
        peersBySocket.delete(ws);
        peersById.delete(peer.id);
        ws.terminate();
        pushAdminSnapshot();
        continue;
      }
      peer.isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 15000);

  server.on('close', () => {
    clearInterval(adminSyncInterval);
    clearInterval(heartbeatInterval);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
