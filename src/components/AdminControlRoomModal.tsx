import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  KeyRound,
  LogOut,
  Megaphone,
  Monitor,
  Mountain,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import {
  ROOM_ADMIN_PC,
  hasAdminAccess,
  isOwnerRole,
  type AdminComputerInfo,
  type AdminRequestEntry,
  type AdminSnapshotPayload,
  type ManagedUserEntry,
  type UserRole,
} from '../multiplayer/protocol';
import { elevationToAltitudeMeters, groundHeightAt } from '../world/forestMath';

export interface AuthSessionUser {
  id: string;
  username: string;
  displayName: string;
  color: string;
  role: UserRole;
}

export interface AuthSessionState {
  token: string;
  user: AuthSessionUser;
}

interface AdminControlRoomModalProps {
  open: boolean;
  session: AuthSessionState | null;
  selfPeerId: string | null;
  snapshot: AdminSnapshotPayload | null;
  adminError: string | null;
  spectatingPeerId: string | null;
  currentRoomId?: string;
  onAdminAuthenticated: (auth: AuthSessionState) => void;
  onAdminLogout: () => void;
  onEnterAdminRoom3D?: (auth?: AuthSessionState) => void;
  onEnterMountainRoom?: () => void;
  onSpectatePeer: (peer: AdminComputerInfo) => void;
  onWarnPeer: (peerId: string, reason: string) => void;
  onKickPeer: (peerId: string, reason: string) => void;
  onBanPeer: (peerId: string, reason: string) => void;
  onUnbanKey: (key: string) => void;
  onBroadcastNotice: (text: string) => void;
  onRefreshSnapshot: () => void;
  onClose: () => void;
}

function MiniMonitorScreen({
  computer,
  allComputers,
}: {
  computer: AdminComputerInfo;
  allComputers: readonly AdminComputerInfo[];
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#07110b';
    ctx.fillRect(0, 0, w, h);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(130, 195, 145, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 20; y < h; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Map world [-90..90] x [-90..90] to radar box
    const toPx = (wx: number, wz: number): [number, number] => [
      ((wx + 90) / 180) * w,
      ((wz + 90) / 180) * h,
    ];

    // Draw Núi Bà Đen Landmarks silhouettes
    const [lakeX, lakeY] = toPx(36, 24);
    ctx.fillStyle = 'rgba(79, 179, 217, 0.28)';
    ctx.beginPath();
    ctx.ellipse(lakeX, lakeY, 15, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    const [summitX, summitY] = toPx(-6, -58);
    ctx.strokeStyle = 'rgba(238, 215, 150, 0.45)';
    ctx.beginPath();
    ctx.arc(summitX, summitY, 16, 0, Math.PI * 2);
    ctx.stroke();

    const [pagodaX, pagodaY] = toPx(30, -10);
    ctx.strokeStyle = 'rgba(217, 107, 82, 0.4)';
    ctx.beginPath();
    ctx.arc(pagodaX, pagodaY, 9, 0, Math.PI * 2);
    ctx.stroke();

    const [heritageX, heritageY] = toPx(-34, 38);
    ctx.strokeStyle = 'rgba(168, 207, 140, 0.35)';
    ctx.strokeRect(heritageX - 16, heritageY - 12, 32, 24);

    // Other peers as faint dots
    for (const other of allComputers) {
      if (other.peerId === computer.peerId) continue;
      const [ox, oy] = toPx(other.pose.x, other.pose.z);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(ox, oy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Target computer player beacon & heading vector
    const [px, py] = toPx(computer.pose.x, computer.pose.z);
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.7)';
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.stroke();

    const dirX = -Math.sin(computer.pose.yaw);
    const dirZ = -Math.cos(computer.pose.yaw);
    ctx.strokeStyle = '#eed796';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + dirX * 11, py + dirZ * 11);
    ctx.stroke();

    ctx.fillStyle = computer.color || '#6ee7b7';
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }, [allComputers, computer]);

  return (
    <canvas
      ref={canvasRef}
      width={216}
      height={118}
      className="h-[118px] w-full rounded-md border border-[#72d69b]/25 bg-[#07110b]"
    />
  );
}

function formatShortTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AdminControlRoomModal({
  open,
  session,
  selfPeerId,
  snapshot,
  adminError,
  spectatingPeerId,
  currentRoomId,
  onAdminAuthenticated,
  onAdminLogout,
  onEnterAdminRoom3D,
  onEnterMountainRoom,
  onSpectatePeer,
  onWarnPeer,
  onKickPeer,
  onBanPeer,
  onUnbanKey,
  onBroadcastNotice,
  onRefreshSnapshot,
  onClose,
}: AdminControlRoomModalProps) {
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [loginMode, setLoginMode] = useState<'owner' | 'account'>('owner');
  const [ownerName, setOwnerName] = useState('Owner_BaDen');
  const [passcode, setPasscode] = useState('');
  const [accountUsername, setAccountUsername] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Regular player "Xin làm Admin" state
  const [myRequest, setMyRequest] = useState<AdminRequestEntry | null>(null);
  const [requestReason, setRequestReason] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestNotice, setRequestNotice] = useState<string | null>(null);

  // Owner approval panel state
  const [ownerRequests, setOwnerRequests] = useState<AdminRequestEntry[]>([]);
  const [ownerUsers, setOwnerUsers] = useState<ManagedUserEntry[]>([]);
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [ownerLoading, setOwnerLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<'monitors' | 'bans' | 'approvals'>('monitors');
  const [roomFilter, setRoomFilter] = useState<string>('ALL');
  const [actionReason, setActionReason] = useState('Nhắc nhở: Vui lòng giữ lịch sự trong phòng');
  const [warnTargetId, setWarnTargetId] = useState<string>('');
  const [warnMessage, setWarnMessage] = useState('Vui lòng giữ trật tự và tuân thủ nội quy!');
  const [broadcastText, setBroadcastText] = useState('');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const isAdmin = hasAdminAccess(session?.user.role);
  const isOwner = isOwnerRole(session?.user.role);
  const isRegularPlayerSession = Boolean(session && !isAdmin);

  useEffect(() => {
    const computers = snapshot?.computers ?? [];
    if (computers.length === 0) {
      if (warnTargetId) setWarnTargetId('');
      return;
    }
    if (!computers.some((c) => c.peerId === warnTargetId)) {
      const preferred = computers.find((c) => c.peerId !== selfPeerId) ?? computers[0];
      setWarnTargetId(preferred.peerId);
    }
  }, [selfPeerId, snapshot?.computers, warnTargetId]);

  useEffect(() => {
    if (!actionFeedback) return undefined;
    const timer = window.setTimeout(() => setActionFeedback(null), 3500);
    return () => window.clearTimeout(timer);
  }, [actionFeedback]);

  useEffect(() => {
    if (!open || isAdmin) return;
    let cancelled = false;
    setCheckingStatus(true);
    setAuthError(null);
    fetch('/api/auth/status')
      .then((res) => res.json())
      .then((data: { ownerBootstrapRequired?: boolean; adminBootstrapRequired?: boolean }) => {
        if (!cancelled) {
          setBootstrapRequired(Boolean(data.ownerBootstrapRequired ?? data.adminBootstrapRequired));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthError('Không thể kiểm tra trạng thái cổng quản trị.');
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, isAdmin]);

  const fetchMyAdminRequest = useCallback(async () => {
    if (!session || isAdmin) return;
    try {
      const res = await fetch('/api/admin-requests/me', {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        user?: AuthSessionUser;
        token?: string;
        request?: AdminRequestEntry | null;
      };
      setMyRequest(data.request ?? null);
      if (data.user && hasAdminAccess(data.user.role) && data.token) {
        onAdminAuthenticated({ token: data.token, user: data.user });
      }
    } catch {
      // Ignore transient network errors
    }
  }, [isAdmin, onAdminAuthenticated, session]);

  useEffect(() => {
    if (open && isRegularPlayerSession) {
      void fetchMyAdminRequest();
    }
  }, [open, isRegularPlayerSession, fetchMyAdminRequest]);

  const fetchOwnerApprovals = useCallback(async () => {
    if (!session || !isOwner) return;
    setOwnerLoading(true);
    try {
      const res = await fetch('/api/owner/requests', {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        requests?: AdminRequestEntry[];
        users?: ManagedUserEntry[];
      };
      setOwnerRequests(Array.isArray(data.requests) ? data.requests : []);
      setOwnerUsers(Array.isArray(data.users) ? data.users : []);
    } catch {
      // Ignore transient errors
    } finally {
      setOwnerLoading(false);
    }
  }, [isOwner, session]);

  useEffect(() => {
    if (open && isOwner) {
      void fetchOwnerApprovals();
    }
  }, [open, isOwner, activeTab, snapshot?.pendingAdminRequests, fetchOwnerApprovals]);

  // If owner revokes admin while tab is open, switch away from approvals tab
  useEffect(() => {
    if (!isOwner && activeTab === 'approvals') {
      setActiveTab('monitors');
    }
  }, [isOwner, activeTab]);

  const roomsList = useMemo(() => {
    const set = new Set<string>();
    for (const c of snapshot?.computers ?? []) {
      set.add(c.roomId);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [snapshot?.computers]);

  const filteredComputers = useMemo(() => {
    const list = snapshot?.computers ?? [];
    if (roomFilter === 'ALL') return list;
    return list.filter((c) => c.roomId === roomFilter);
  }, [snapshot?.computers, roomFilter]);

  const pendingRequestCount = useMemo(() => {
    if (ownerRequests.length > 0) {
      return ownerRequests.filter((r) => r.status === 'pending').length;
    }
    return snapshot?.pendingAdminRequests ?? 0;
  }, [ownerRequests, snapshot?.pendingAdminRequests]);

  if (!open) return null;

  const handleOwnerAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const endpoint = bootstrapRequired ? '/api/owner/bootstrap' : '/api/owner/login';
      const body = bootstrapRequired ? { ownerName, passcode } : { passcode };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: AuthSessionUser;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setAuthError(data.error || 'Đăng nhập Owner thất bại.');
        return;
      }
      setPasscode('');
      onAdminAuthenticated({ token: data.token, user: data.user });
    } catch {
      setAuthError('Lỗi kết nối tới máy chủ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccountLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: accountUsername, password: accountPassword }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: AuthSessionUser;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setAuthError(data.error || 'Đăng nhập tài khoản thất bại.');
        return;
      }
      setAccountPassword('');
      onAdminAuthenticated({ token: data.token, user: data.user });
      if (!hasAdminAccess(data.user.role)) {
        setRequestNotice(
          'Bạn đã đăng nhập tài khoản thành viên. Hãy gửi yêu cầu bên dưới và đợi Owner duyệt quyền Admin.',
        );
      }
    } catch {
      setAuthError('Lỗi kết nối tới máy chủ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAdminRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setRequestBusy(true);
    setRequestNotice(null);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ reason: requestReason.trim() }),
      });
      const data = (await res.json()) as { request?: AdminRequestEntry; error?: string };
      if (!res.ok || !data.request) {
        setAuthError(data.error || 'Không thể gửi yêu cầu làm Admin.');
        return;
      }
      setMyRequest(data.request);
      setRequestReason('');
      setRequestNotice('Đã gửi yêu cầu làm Admin! Vui lòng đợi Owner xem xét và duyệt.');
    } catch {
      setAuthError('Không thể kết nối máy chủ.');
    } finally {
      setRequestBusy(false);
    }
  };

  const handleReviewRequest = async (requestId: string, action: 'approve' | 'reject') => {
    if (!session || !isOwner) return;
    setOwnerBusy(true);
    try {
      const res = await fetch(`/api/owner/requests/${encodeURIComponent(requestId)}/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as {
        requests?: AdminRequestEntry[];
        users?: ManagedUserEntry[];
        error?: string;
      };
      if (!res.ok) {
        setActionFeedback(data.error || 'Không thể xử lý yêu cầu.');
        return;
      }
      if (Array.isArray(data.requests)) setOwnerRequests(data.requests);
      if (Array.isArray(data.users)) setOwnerUsers(data.users);
      setActionFeedback(
        action === 'approve'
          ? 'Đã duyệt yêu cầu và cấp quyền Admin cho thành viên.'
          : 'Đã từ chối yêu cầu làm Admin.',
      );
    } catch {
      setActionFeedback('Lỗi kết nối khi xử lý yêu cầu.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleSetUserRole = async (userId: string, nextRole: 'player' | 'admin', displayName: string) => {
    if (!session || !isOwner) return;
    setOwnerBusy(true);
    try {
      const res = await fetch(`/api/owner/users/${encodeURIComponent(userId)}/role`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = (await res.json()) as {
        users?: ManagedUserEntry[];
        error?: string;
      };
      if (!res.ok) {
        setActionFeedback(data.error || 'Không thể cập nhật vai trò.');
        return;
      }
      if (Array.isArray(data.users)) setOwnerUsers(data.users);
      setActionFeedback(
        nextRole === 'admin'
          ? `Đã cấp quyền Admin cho ${displayName}.`
          : `Đã thu hồi quyền Admin của ${displayName}.`,
      );
    } catch {
      setActionFeedback('Lỗi kết nối khi cập nhật vai trò.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleSendNotice = (e: FormEvent) => {
    e.preventDefault();
    const clean = broadcastText.trim();
    if (!clean) return;
    onBroadcastNotice(clean);
    setBroadcastText('');
    setActionFeedback('Đã phát thông báo giữa màn hình (4 giây) tới tất cả phòng.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cổng Owner & Admin · Phòng Quản Lý Đa Máy Tính"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09100b]/85 p-3 sm:p-5"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#eed796]/30 bg-[#101a12] text-[#f5f1e6] shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Top Control Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-[#162319] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#eed796]/40 bg-[#eed796]/15 text-[#eed796]">
              {isOwner ? <Crown className="h-5 w-5" /> : <Monitor className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-[#fbf7ec]">
                  {isOwner
                    ? 'Cổng Owner · Quản Trị & Duyệt Admin'
                    : isAdmin
                      ? 'Cổng Admin · Phòng Quản Lý Đa Máy Tính'
                      : 'Cổng Owner / Admin · Đăng Nhập & Xin Quyền'}
                </h2>
                {isOwner ? (
                  <span
                    data-testid="header-role-badge"
                    className="inline-flex items-center gap-1 rounded-md border border-[#eed796]/50 bg-[#eed796]/20 px-2 py-0.5 text-[11px] font-semibold text-[#f7e5b2]"
                  >
                    <Crown className="h-3.5 w-3.5" />
                    Owner · {session?.user.displayName}
                  </span>
                ) : isAdmin ? (
                  <span
                    data-testid="header-role-badge"
                    className="inline-flex items-center gap-1 rounded-md bg-[#6de38e]/20 px-2 py-0.5 text-[11px] font-semibold text-[#86efac]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Admin · {session?.user.displayName}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-[#b8c4b2]">
                {isOwner
                  ? 'Toàn quyền Owner · Duyệt/Thu hồi Admin · Giám sát 3D · Kick & Ban'
                  : 'Thành viên muốn làm Admin cần gửi yêu cầu và chờ Owner duyệt'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && session && (
              <>
                {currentRoomId === ROOM_ADMIN_PC ? (
                  onEnterMountainRoom && (
                    <button
                      type="button"
                      data-testid="admin-enter-mountain-btn"
                      onClick={onEnterMountainRoom}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#eed796]/50 bg-[#2a3b2c] px-3 py-1.5 text-xs font-semibold text-[#eed796] hover:bg-[#354c38] transition-colors"
                    >
                      <Mountain className="h-3.5 w-3.5" />
                      Sang Map Núi Bà Đen
                    </button>
                  )
                ) : (
                  onEnterAdminRoom3D && (
                    <button
                      type="button"
                      data-testid="admin-enter-room3d-btn"
                      onClick={() => onEnterAdminRoom3D(session)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#eed796] px-3 py-1.5 text-xs font-semibold text-[#182419] hover:bg-[#f7e5b2] transition-colors"
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      Vào Map Phòng Máy 3D
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => {
                    onRefreshSnapshot();
                    if (isOwner) void fetchOwnerApprovals();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-[#e9e3d2] hover:bg-white/15 transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-[#eed796]" />
                  Làm mới
                </button>
                <button
                  type="button"
                  onClick={onAdminLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Đăng xuất
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng Cổng Quản Trị"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-[#ebe4d3] hover:bg-white/16 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        {!isAdmin ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            <div className="mx-auto max-w-lg space-y-4">
              {/* Regular Player Admin Request Card */}
              {isRegularPlayerSession && session && (
                <section
                  data-testid="request-admin-card"
                  className="rounded-2xl border border-[#86efac]/30 bg-[#142519] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-2 text-base font-semibold text-[#fbf7ec]">
                        <UserPlus className="h-4 w-4 text-[#86efac]" />
                        Xin quyền làm Admin
                      </h3>
                      <p className="mt-1 text-xs text-[#c2d0be]">
                        Đang đăng nhập: <b className="text-[#fbf7ec]">{session.user.displayName}</b> (Thành viên). Gửi yêu cầu để Owner xét duyệt.
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="refresh-request-status-btn"
                      onClick={() => void fetchMyAdminRequest()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-medium text-[#e9e3d2] hover:bg-white/15"
                    >
                      <RefreshCw className="h-3 w-3 text-[#eed796]" />
                      Kiểm tra
                    </button>
                  </div>

                  {myRequest?.status === 'pending' ? (
                    <div
                      data-testid="request-status-pending"
                      className="rounded-xl border border-[#eed796]/35 bg-[#2a2716] px-3.5 py-3 text-xs text-[#f7e5b2]"
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        <Clock className="h-4 w-4 text-[#eed796]" />
                        Đang chờ Owner duyệt yêu cầu làm Admin
                      </div>
                      <p className="mt-1 text-[#dfd7be]">
                        Lý do đã gửi: {myRequest.reason} · {formatShortTime(myRequest.createdAt)}
                      </p>
                    </div>
                  ) : myRequest?.status === 'approved' ? (
                    <div
                      data-testid="request-status-approved"
                      className="rounded-xl border border-[#86efac]/40 bg-[#173320] px-3.5 py-3 text-xs text-[#bbf7d0]"
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="h-4 w-4" />
                        Yêu cầu của bạn đã được Owner duyệt!
                      </div>
                      <p className="mt-1">Nhấn &ldquo;Kiểm tra&rdquo; để kích hoạt quyền Admin ngay.</p>
                    </div>
                  ) : (
                    <>
                      {myRequest?.status === 'rejected' && (
                        <div
                          data-testid="request-status-rejected"
                          className="rounded-xl border border-rose-400/35 bg-rose-950/45 px-3.5 py-2.5 text-xs text-rose-200"
                        >
                          <div className="flex items-center gap-2 font-semibold">
                            <XCircle className="h-4 w-4" />
                            Yêu cầu trước đó chưa được duyệt ({formatShortTime(myRequest.reviewedAt ?? myRequest.createdAt)}). Bạn có thể gửi lại.
                          </div>
                        </div>
                      )}
                      <form onSubmit={handleSubmitAdminRequest} className="space-y-2.5">
                        <div>
                          <label
                            htmlFor="admin-request-reason"
                            className="block text-xs font-medium text-[#dfd7c5] mb-1"
                          >
                            Lý do xin làm Admin (ngắn gọn)
                          </label>
                          <textarea
                            id="admin-request-reason"
                            data-testid="admin-request-reason-input"
                            rows={2}
                            maxLength={160}
                            value={requestReason}
                            onChange={(e) => setRequestReason(e.target.value)}
                            placeholder="Ví dụ: Hỗ trợ giữ trật tự và hướng dẫn khách tham quan..."
                            className="w-full rounded-lg border border-white/18 bg-[#0c140d] px-3 py-2 text-xs text-[#fbf7ec] placeholder-[#7d8d7a] focus:border-[#86efac] focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={requestBusy}
                          data-testid="submit-admin-request-btn"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#86efac] px-4 py-2 text-xs sm:text-sm font-semibold text-[#102415] hover:bg-[#a7f3c0] disabled:opacity-60 transition-colors"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {requestBusy ? 'Đang gửi...' : 'Gửi yêu cầu chờ Owner duyệt'}
                        </button>
                      </form>
                    </>
                  )}

                  {requestNotice && (
                    <div className="rounded-lg border border-[#86efac]/30 bg-[#173120] px-3 py-2 text-xs text-[#bbf7d0]">
                      {requestNotice}
                    </div>
                  )}
                </section>
              )}

              {/* Owner / Approved Admin Login Panel */}
              <div className="rounded-2xl border border-[#eed796]/25 bg-[#152217] p-5 space-y-4">
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/12 bg-[#0e1710] p-1 text-xs">
                  <button
                    type="button"
                    data-testid="login-mode-owner"
                    onClick={() => {
                      setLoginMode('owner');
                      setAuthError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 font-semibold transition-colors ${
                      loginMode === 'owner'
                        ? 'bg-[#eed796] text-[#182419]'
                        : 'text-[#d8d0be] hover:bg-white/8'
                    }`}
                  >
                    <Crown className="h-3.5 w-3.5" />
                    Owner
                  </button>
                  <button
                    type="button"
                    data-testid="login-mode-account"
                    onClick={() => {
                      setLoginMode('account');
                      setAuthError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 font-semibold transition-colors ${
                      loginMode === 'account'
                        ? 'bg-[#86efac] text-[#102415]'
                        : 'text-[#d8d0be] hover:bg-white/8'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Admin đã duyệt / TK
                  </button>
                </div>

                {loginMode === 'owner' ? (
                  <form onSubmit={handleOwnerAuthSubmit} className="space-y-3.5">
                    <div className="flex items-center gap-2 text-[#eed796]">
                      <KeyRound className="h-4 w-4 shrink-0" />
                      <h3 className="text-sm sm:text-base font-semibold text-[#fbf7ec]">
                        {checkingStatus
                          ? 'Đang kiểm tra trạng thái Owner...'
                          : bootstrapRequired
                            ? 'Thiết lập mật khẩu Owner lần đầu'
                            : 'Đăng nhập Owner'}
                      </h3>
                    </div>

                    <p className="text-xs leading-relaxed text-[#c9d2c2]">
                      {bootstrapRequired
                        ? 'Chưa có Owner trên máy chủ. Hãy tạo mật khẩu Owner đầu tiên (chỉ thực hiện được 1 lần duy nhất).'
                        : 'Nhập mật khẩu Owner để quản lý phòng máy, duyệt hoặc thu hồi quyền Admin của người khác.'}
                    </p>

                    {bootstrapRequired && (
                      <div>
                        <label htmlFor="owner-claim-name" className="block text-xs font-medium text-[#dfd7c5] mb-1">
                          Tên hiển thị Owner
                        </label>
                        <input
                          id="owner-claim-name"
                          data-testid="owner-claim-name-input"
                          type="text"
                          maxLength={24}
                          value={ownerName}
                          onChange={(e) => setOwnerName(e.target.value)}
                          className="w-full rounded-lg border border-white/18 bg-[#0c140d] px-3 py-2 text-sm text-[#fbf7ec] focus:border-[#eed796] focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label htmlFor="admin-passcode-input" className="block text-xs font-medium text-[#dfd7c5] mb-1">
                        {bootstrapRequired ? 'Mật khẩu Owner mới (tối thiểu 6 ký tự)' : 'Mật khẩu Owner'}
                      </label>
                      <input
                        id="admin-passcode-input"
                        data-testid="admin-passcode-input"
                        type="password"
                        required
                        minLength={bootstrapRequired ? 6 : 1}
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-lg border border-white/18 bg-[#0c140d] px-3 py-2 text-sm text-[#fbf7ec] focus:border-[#eed796] focus:outline-none"
                      />
                    </div>

                    {authError && (
                      <div className="rounded-lg border border-rose-400/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                        {authError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || checkingStatus}
                      data-testid="admin-submit-btn"
                      className="w-full rounded-lg bg-[#eed796] px-4 py-2.5 text-sm font-semibold text-[#182419] hover:bg-[#f7e5b2] disabled:opacity-60 transition-colors"
                    >
                      {submitting
                        ? 'Đang xác thực...'
                        : bootstrapRequired
                          ? 'Kích hoạt Owner & Vào Phòng'
                          : 'Đăng nhập Owner'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleAccountLoginSubmit} className="space-y-3.5">
                    <p className="text-xs leading-relaxed text-[#c9d2c2]">
                      Đăng nhập bằng tài khoản thành viên đã đăng ký. Nếu đã được Owner duyệt, bạn sẽ vào thẳng Cổng Admin; nếu chưa, bạn có thể gửi yêu cầu xin làm Admin.
                    </p>
                    <div>
                      <label htmlFor="admin-acc-user" className="block text-xs font-medium text-[#dfd7c5] mb-1">
                        Tên tài khoản
                      </label>
                      <input
                        id="admin-acc-user"
                        data-testid="admin-account-username-input"
                        type="text"
                        required
                        minLength={3}
                        maxLength={24}
                        value={accountUsername}
                        onChange={(e) => setAccountUsername(e.target.value)}
                        placeholder="vd: minhkhoa_986"
                        className="w-full rounded-lg border border-white/18 bg-[#0c140d] px-3 py-2 text-sm text-[#fbf7ec] focus:border-[#86efac] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-acc-pass" className="block text-xs font-medium text-[#dfd7c5] mb-1">
                        Mật khẩu
                      </label>
                      <input
                        id="admin-acc-pass"
                        data-testid="admin-account-password-input"
                        type="password"
                        required
                        minLength={6}
                        value={accountPassword}
                        onChange={(e) => setAccountPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-lg border border-white/18 bg-[#0c140d] px-3 py-2 text-sm text-[#fbf7ec] focus:border-[#86efac] focus:outline-none"
                      />
                    </div>
                    {authError && (
                      <div className="rounded-lg border border-rose-400/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                        {authError}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      data-testid="admin-account-submit-btn"
                      className="w-full rounded-lg bg-[#86efac] px-4 py-2.5 text-sm font-semibold text-[#102415] hover:bg-[#a7f3c0] disabled:opacity-60 transition-colors"
                    >
                      {submitting ? 'Đang đăng nhập...' : 'Đăng nhập tài khoản'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* Control Room Telemetry & Broadcast Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 bg-[#121e14] px-4 py-2.5 sm:px-6 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('monitors')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    activeTab === 'monitors'
                      ? 'bg-[#eed796] text-[#182419]'
                      : 'border border-white/15 bg-white/6 text-[#dfd7c5] hover:bg-white/12'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  Tường Máy Trạm ({snapshot?.computers.length ?? 0})
                </button>
                <button
                  type="button"
                  data-testid="admin-bans-tab"
                  onClick={() => setActiveTab('bans')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    activeTab === 'bans'
                      ? 'bg-rose-400 text-[#1d0e11]'
                      : 'border border-white/15 bg-white/6 text-[#dfd7c5] hover:bg-white/12'
                  }`}
                >
                  <Ban className="h-3.5 w-3.5" />
                  Danh sách Ban ({snapshot?.bans.length ?? 0})
                </button>
                {isOwner && (
                  <button
                    type="button"
                    data-testid="owner-approvals-tab"
                    onClick={() => setActiveTab('approvals')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                      activeTab === 'approvals'
                        ? 'bg-[#f7e5b2] text-[#182419]'
                        : 'border border-[#eed796]/35 bg-[#2a2716] text-[#f7e5b2] hover:bg-[#36321b]'
                    }`}
                  >
                    <Crown className="h-3.5 w-3.5" />
                    Duyệt Admin
                    {pendingRequestCount > 0 && (
                      <span
                        data-testid="owner-pending-count"
                        className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white"
                      >
                        {pendingRequestCount}
                      </span>
                    )}
                  </button>
                )}
                <span className="hidden lg:inline rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[#b8c4b2]">
                  Phòng mở: <b className="text-[#eed796]">{snapshot?.roomCount ?? 0}</b> · Tài khoản đã ĐK:{' '}
                  <b className="text-[#a8cf8c]">{snapshot?.registeredUsers ?? 0}</b>
                </span>
              </div>

              <form onSubmit={handleSendNotice} className="flex min-w-[260px] flex-1 max-w-md items-center gap-1.5">
                <Megaphone className="h-4 w-4 shrink-0 text-[#eed796]" />
                <input
                  type="text"
                  maxLength={140}
                  value={broadcastText}
                  onChange={(e) => setBroadcastText(e.target.value)}
                  placeholder="Gửi thông báo toàn bộ phòng..."
                  className="min-w-0 flex-1 rounded-lg border border-white/16 bg-[#0b130d] px-2.5 py-1.5 text-xs text-[#fbf7ec] focus:border-[#eed796] focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-[#28432d] border border-[#a8cf8c]/40 px-2.5 py-1.5 font-semibold text-[#c7eba9] hover:bg-[#33543a]"
                >
                  Phát loa
                </button>
              </form>
            </div>

            {adminError && (
              <div className="mx-4 mt-3 rounded-lg border border-rose-400/35 bg-rose-950/45 px-3 py-2 text-xs text-rose-200">
                {adminError}
              </div>
            )}

            {actionFeedback && (
              <div
                data-testid="admin-action-feedback"
                className="mx-4 mt-3 rounded-lg border border-[#86efac]/35 bg-[#16311f] px-3 py-2 text-xs text-[#bbf7d0]"
              >
                {actionFeedback}
              </div>
            )}

            {/* Main Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {activeTab === 'approvals' && isOwner ? (
                <div className="space-y-5">
                  {/* Pending & Historical Admin Requests */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-[#f7e5b2]">
                        <Clock className="h-4 w-4 text-[#eed796]" />
                        Yêu cầu xin làm Admin ({ownerRequests.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => void fetchOwnerApprovals()}
                        disabled={ownerLoading}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-xs text-[#e9e3d2] hover:bg-white/15 disabled:opacity-60"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Tải lại
                      </button>
                    </div>

                    {ownerRequests.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/18 bg-[#131f15] p-6 text-center text-xs text-[#b9c4b3]">
                        Chưa có thành viên nào gửi yêu cầu xin làm Admin.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {ownerRequests.map((reqItem) => (
                          <div
                            key={reqItem.id}
                            data-testid={`owner-request-row-${reqItem.id}`}
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                              reqItem.status === 'pending'
                                ? 'border-[#eed796]/40 bg-[#212014]'
                                : 'border-white/12 bg-[#141f16]'
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-[#fbf7ec]">
                                  {reqItem.displayName}
                                </span>
                                <span className="font-mono-key text-[11px] text-[#aebba8]">
                                  @{reqItem.username}
                                </span>
                                {reqItem.status === 'pending' ? (
                                  <span className="rounded bg-[#eed796]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#f7e5b2]">
                                    Chờ duyệt
                                  </span>
                                ) : reqItem.status === 'approved' ? (
                                  <span className="rounded bg-[#86efac]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#86efac]">
                                    Đã duyệt
                                  </span>
                                ) : (
                                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                                    Từ chối
                                  </span>
                                )}
                              </div>
                              <p className="text-[#d7d0be]">Lý do: {reqItem.reason}</p>
                              <p className="text-[11px] text-[#9fb09a]">
                                Gửi lúc: {formatShortTime(reqItem.createdAt)}
                                {reqItem.reviewedBy ? ` · Xử lý bởi ${reqItem.reviewedBy}` : ''}
                              </p>
                            </div>

                            {reqItem.status === 'pending' && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={ownerBusy}
                                  data-testid={`approve-req-${reqItem.id}`}
                                  onClick={() => void handleReviewRequest(reqItem.id, 'approve')}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#86efac] px-3 py-1.5 text-xs font-semibold text-[#102415] hover:bg-[#a7f3c0] disabled:opacity-50 transition-colors"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Duyệt cho làm Admin
                                </button>
                                <button
                                  type="button"
                                  disabled={ownerBusy}
                                  data-testid={`reject-req-${reqItem.id}`}
                                  onClick={() => void handleReviewRequest(reqItem.id, 'reject')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/35 disabled:opacity-50 transition-colors"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Từ chối
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Registered Users & Admin Role Management */}
                  <section className="space-y-2.5">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-[#a8cf8c]">
                      <ShieldCheck className="h-4 w-4" />
                      Danh sách tài khoản &amp; phân quyền ({ownerUsers.length})
                    </h3>

                    {ownerUsers.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/18 bg-[#131f15] p-6 text-center text-xs text-[#b9c4b3]">
                        Chưa có tài khoản thành viên nào đăng ký.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {ownerUsers.map((u) => (
                          <div
                            key={u.id}
                            data-testid={`owner-user-row-${u.id}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#132016] px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                style={{ backgroundColor: u.color }}
                                className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/40"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 truncate font-semibold text-[#fbf7ec]">
                                  <span className="truncate">{u.displayName}</span>
                                  {u.role === 'owner' ? (
                                    <span className="rounded bg-[#eed796]/20 px-1.5 py-0.5 text-[10px] text-[#f7e5b2]">
                                      Owner
                                    </span>
                                  ) : u.role === 'admin' ? (
                                    <span className="rounded bg-[#86efac]/20 px-1.5 py-0.5 text-[10px] text-[#86efac]">
                                      Admin
                                    </span>
                                  ) : (
                                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#cbd5c7]">
                                      Thành viên
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#9fb09a] truncate">@{u.username}</div>
                              </div>
                            </div>

                            {u.role !== 'owner' && (
                              <button
                                type="button"
                                disabled={ownerBusy}
                                data-testid={`toggle-role-${u.id}`}
                                onClick={() =>
                                  void handleSetUserRole(
                                    u.id,
                                    u.role === 'admin' ? 'player' : 'admin',
                                    u.displayName,
                                  )
                                }
                                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                                  u.role === 'admin'
                                    ? 'border border-amber-300/40 bg-amber-500/20 text-amber-200 hover:bg-amber-500/35'
                                    : 'border border-[#86efac]/40 bg-[#1a3322] text-[#86efac] hover:bg-[#23452e]'
                                }`}
                              >
                                {u.role === 'admin' ? (
                                  <>
                                    <UserMinus className="h-3.5 w-3.5" />
                                    Thu hồi Admin
                                  </>
                                ) : (
                                  <>
                                    <UserPlus className="h-3.5 w-3.5" />
                                    Cấp Admin
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              ) : activeTab === 'monitors' ? (
                <div className="space-y-4">
                  {/* Dedicated Private Player Warning Bar (OK-only dismiss) */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const computers = snapshot?.computers ?? [];
                      const target =
                        computers.find((c) => c.peerId === warnTargetId) ??
                        computers.find((c) => c.peerId !== selfPeerId) ??
                        computers[0];
                      if (!target) return;
                      const cleanMsg = warnMessage.trim() || actionReason;
                      onWarnPeer(target.peerId, cleanMsg);
                      setActionFeedback(
                        `Đã gửi cảnh báo riêng tới ${target.name} (chỉ tắt khi bấm OK).`,
                      );
                    }}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-400/30 bg-[#101f24]/90 p-3 text-xs"
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-sky-200 shrink-0">
                      <AlertTriangle className="h-4 w-4 text-sky-300" />
                      <span>Cảnh báo riêng (bấm OK mới tắt):</span>
                    </div>
                    <select
                      data-testid="admin-warn-target-select"
                      aria-label="Chọn người chơi để gửi cảnh báo riêng"
                      value={warnTargetId}
                      onChange={(e) => setWarnTargetId(e.target.value)}
                      disabled={(snapshot?.computers.length ?? 0) === 0}
                      className="rounded-lg border border-white/16 bg-[#0b130d] px-2.5 py-1.5 text-xs text-[#fbf7ec] focus:border-sky-300 focus:outline-none max-w-[230px]"
                    >
                      {(snapshot?.computers ?? []).length === 0 ? (
                        <option value="">Chưa có người chơi online</option>
                      ) : (
                        (snapshot?.computers ?? []).map((c) => (
                          <option key={c.peerId} value={c.peerId}>
                            {c.name} ({c.roomId})
                            {c.peerId === selfPeerId ? ' · Bạn' : ''}
                          </option>
                        ))
                      )}
                    </select>
                    <input
                      type="text"
                      maxLength={140}
                      data-testid="admin-warn-message-input"
                      value={warnMessage}
                      onChange={(e) => setWarnMessage(e.target.value)}
                      placeholder="Nhập nội dung cảnh báo riêng tới người chơi..."
                      className="min-w-[200px] flex-1 rounded-lg border border-white/16 bg-[#0b130d] px-2.5 py-1.5 text-xs text-[#fbf7ec] focus:border-sky-300 focus:outline-none"
                    />
                    <button
                      type="submit"
                      data-testid="admin-warn-send-btn"
                      disabled={(snapshot?.computers.length ?? 0) === 0}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-300/50 bg-sky-500/25 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/40 disabled:opacity-45 transition-colors"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Gửi cảnh báo
                    </button>
                  </form>

                  {/* Reason + Room Filter Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#152217] p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[#b8c4b2] font-medium">Lọc phòng:</span>
                      {roomsList.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRoomFilter(r)}
                          className={`rounded-md px-2.5 py-1 font-mono-key text-[11px] font-semibold transition-colors ${
                            roomFilter === r
                              ? 'bg-[#eed796] text-[#182419]'
                              : 'bg-white/8 text-[#e5decb] hover:bg-white/15'
                          }`}
                        >
                          {r === 'ALL' ? 'Tất cả phòng' : r}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 min-w-[240px]">
                      <ShieldAlert className="h-3.5 w-3.5 text-[#f2a97e] shrink-0" />
                      <input
                        type="text"
                        maxLength={100}
                        data-testid="admin-action-reason-input"
                        value={actionReason}
                        onChange={(e) => setActionReason(e.target.value)}
                        aria-label="Nội dung Cảnh báo hoặc Lý do Kick/Ban"
                        placeholder="Nội dung Cảnh báo / Lý do Kick / Ban..."
                        className="w-full rounded-md border border-white/16 bg-[#0b130d] px-2.5 py-1 text-xs text-[#fbf7ec] focus:border-[#eed796] focus:outline-none"
                      />
                    </div>
                  </div>

                  {filteredComputers.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/18 bg-[#131f15] p-10 text-center text-sm text-[#b9c4b3]">
                      Hiện chưa có máy trạm người chơi nào đang kết nối trong phòng.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {filteredComputers.map((pc, idx) => {
                        const isSelf = pc.peerId === selfPeerId;
                        const isSpectatingThis = spectatingPeerId === pc.peerId;
                        const cannotModerate =
                          pc.role === 'owner' || (pc.role === 'admin' && !isOwner);
                        const terrainAlt = elevationToAltitudeMeters(
                          Math.max(pc.pose.y, groundHeightAt(pc.pose.x, pc.pose.z)),
                        );
                        const statusText = pc.pose.ridingVehicle
                          ? 'Đang đi xe điện'
                          : pc.pose.inWater
                            ? 'Đang bơi'
                            : pc.pose.crouching
                              ? 'Ngồi thấp'
                              : Math.hypot(pc.pose.vx, pc.pose.vz) > 0.6
                                ? 'Đang chạy/đi bộ'
                                : 'Đứng yên';

                        return (
                          <article
                            key={pc.peerId}
                            data-testid={`admin-pc-${pc.peerId}`}
                            className={`flex flex-col rounded-xl border p-3 transition-colors ${
                              isSpectatingThis
                                ? 'border-[#eed796] bg-[#1e2f20] shadow-[0_0_24px_rgba(238,215,150,0.18)]'
                                : 'border-[#72d69b]/25 bg-[#132016]'
                            }`}
                          >
                            {/* Monitor Bezel Header */}
                            <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="h-2 w-2 shrink-0 rounded-full bg-[#6de38e]" />
                                <span className="font-mono-key text-[11px] font-semibold text-[#86efac]">
                                  PC-{String(idx + 1).padStart(2, '0')}
                                </span>
                                <span
                                  style={{ backgroundColor: pc.color }}
                                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/40"
                                />
                                <span className="truncate font-semibold text-[#fbf7ec]">
                                  {pc.name}
                                </span>
                                {pc.role === 'owner' && (
                                  <span className="shrink-0 rounded bg-[#eed796]/25 px-1 py-0.5 text-[9px] font-bold text-[#f7e5b2]">
                                    OWNER
                                  </span>
                                )}
                                {pc.role === 'admin' && (
                                  <span className="shrink-0 rounded bg-[#86efac]/25 px-1 py-0.5 text-[9px] font-bold text-[#86efac]">
                                    ADMIN
                                  </span>
                                )}
                              </div>
                              <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono-key text-[10px] text-[#eed796]">
                                {pc.roomId}
                              </span>
                            </div>

                            {/* Live Radar Screen */}
                            <MiniMonitorScreen computer={pc} allComputers={filteredComputers} />

                            {/* Telemetry Grid */}
                            <div className="mt-2.5 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-[#cad4c4]">
                              <span className="truncate">
                                TK:{' '}
                                <b className="text-[#fbf7ec]">
                                  {pc.isGuest ? 'Khách' : pc.username}
                                </b>
                              </span>
                              <span className="text-right font-mono-key tabular-nums">
                                ({pc.pose.x.toFixed(1)}, {pc.pose.z.toFixed(1)}) · {terrainAlt}m
                              </span>
                              <span className="truncate text-[#a8cf8c]">{statusText}</span>
                              <span className="text-right text-[#eed796] tabular-nums">
                                🪨 {pc.rockHitsLanded} / 💥 {pc.rockHitsTaken}
                              </span>
                            </div>

                            {/* Action Controls */}
                            <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                              <button
                                type="button"
                                data-testid={`spectate-pc-${pc.peerId}`}
                                disabled={isSelf}
                                onClick={() => onSpectatePeer(pc)}
                                title={
                                  isSelf
                                    ? 'Đây là máy của bạn'
                                    : 'Chuyển camera 3D quan sát trực tiếp người chơi này'
                                }
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#eed796] px-2.5 py-1.5 text-[11px] font-semibold text-[#182419] hover:bg-[#f7e5b2] disabled:opacity-45 transition-colors"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                {isSelf ? 'Máy của bạn' : 'Quan sát 3D'}
                              </button>

                              {isSelf ? (
                                <button
                                  type="button"
                                  data-testid={`warn-pc-${pc.peerId}`}
                                  onClick={() => {
                                    onWarnPeer(pc.peerId, warnMessage.trim() || actionReason);
                                    setActionFeedback('Đã gửi cảnh báo thử tới màn hình của bạn.');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-sky-300/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/35 transition-colors"
                                >
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Thử cảnh báo
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`warn-pc-${pc.peerId}`}
                                    onClick={() => {
                                      onWarnPeer(pc.peerId, actionReason);
                                      setActionFeedback(`Đã gửi cảnh báo riêng tới ${pc.name}.`);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300/40 bg-sky-500/20 px-2 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/35 transition-colors"
                                  >
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    Cảnh báo
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`kick-pc-${pc.peerId}`}
                                    disabled={cannotModerate}
                                    title={cannotModerate ? 'Không thể kick Owner/Admin ngang cấp' : 'Kick khỏi phòng'}
                                    onClick={() => onKickPeer(pc.peerId, actionReason)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-500/20 px-2 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/35 disabled:opacity-35 transition-colors"
                                  >
                                    <UserX className="h-3.5 w-3.5" />
                                    Kick
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`ban-pc-${pc.peerId}`}
                                    disabled={cannotModerate}
                                    title={cannotModerate ? 'Không thể ban Owner/Admin ngang cấp' : 'Khóa tài khoản'}
                                    onClick={() => onBanPeer(pc.peerId, actionReason)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-600/25 px-2 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-600/40 disabled:opacity-35 transition-colors"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                    Ban
                                  </button>
                                </>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {!snapshot || snapshot.bans.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/18 bg-[#131f15] p-10 text-center text-sm text-[#b9c4b3]">
                      Chưa có tài khoản hay người chơi nào bị Ban.
                    </div>
                  ) : (
                    snapshot.bans.map((b) => (
                      <div
                        key={b.key}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/25 bg-[#1b1416] px-4 py-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[#fbf7ec]">
                            {b.username}{' '}
                            <span className="font-mono-key text-[11px] text-rose-300">
                              ({b.key})
                            </span>
                          </div>
                          <div className="mt-0.5 text-[#d7c6c8]">
                            Lý do: {b.reason} · Bởi <b>{b.bannedBy}</b>
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid={`unban-${b.key}`}
                          onClick={() => onUnbanKey(b.key)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#a8cf8c] px-3 py-1.5 text-xs font-semibold text-[#142215] hover:bg-[#bee0a5] transition-colors"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Gỡ Ban
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
