import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Compass,
  Film,
  Loader2,
  LogIn,
  LogOut,
  Monitor,
  Play,
  Sliders,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  GAME_ROOMS,
  PLAYER_COLORS,
  ROOM_ADMIN_PC,
  ROOM_NUI_BA_DEN,
  hasAdminAccess,
  isOwnerRole,
  resolveGameRoomId,
  sanitizeNickname,
} from '../multiplayer/protocol';
import type { MultiplayerStatus } from '../multiplayer/useMultiplayerClient';
import type { AuthSessionState, AuthSessionUser } from './AdminControlRoomModal';

type EntryAuthMode = 'guest' | 'login' | 'register';

interface WelcomeLoadingModalProps {
  defaultNickname: string;
  initialColor: string;
  initialRoomId: string;
  connectionStatus: MultiplayerStatus;
  presetLabel?: string;
  saveSlotCount: number;
  authSession: AuthSessionState | null;
  onAuthChange: (session: AuthSessionState | null) => void;
  onStartWorld: (opts: { name: string; color: string; roomId: string; authToken?: string | null }) => void;
  onStartTrailer: (opts: { name: string; color: string; roomId: string; authToken?: string | null }) => void;
  onNewGameClick: () => void;
  onContinueGameClick: () => void;
  onOpenSettings: () => void;
  onOpenWhatsNew: () => void;
  onOpenAdmin: () => void;
}

function getLoadingStageLabel(progress: number, connectionStatus: MultiplayerStatus): string {
  if (progress < 30) return 'Đang khởi tạo địa hình Núi Bà Đen...';
  if (progress < 62) return 'Đang tải chùa, di tích lịch sử & ánh sáng...';
  if (progress < 96) {
    return connectionStatus === 'connected'
      ? 'Đã tìm thấy phòng chơi, đang đồng bộ...'
      : 'Đang kết nối máy chủ phòng chơi...';
  }
  return 'Hoàn tất!';
}

export function WelcomeLoadingModal({
  defaultNickname,
  initialColor,
  initialRoomId,
  connectionStatus,
  presetLabel,
  saveSlotCount,
  authSession,
  onAuthChange,
  onStartWorld,
  onStartTrailer,
  onNewGameClick,
  onContinueGameClick,
  onOpenSettings,
  onOpenWhatsNew,
  onOpenAdmin,
}: WelcomeLoadingModalProps) {
  const [progress, setProgress] = useState(0);
  const [authMode, setAuthMode] = useState<EntryAuthMode>('guest');
  const [nickname, setNickname] = useState(defaultNickname);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [roomId, setRoomId] = useState<string>(() => resolveGameRoomId(initialRoomId));
  const [selectedColor, setSelectedColor] = useState(initialColor);
  const isOwnerSession = isOwnerRole(authSession?.user.role);
  const isAdminSession = hasAdminAccess(authSession?.user.role);

  useEffect(() => {
    const startMs = Date.now();
    const durationMs = 1150;

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startMs;
      const ratio = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      const next = Math.min(100, Math.round(eased * 100));
      setProgress(next);
      if (ratio >= 1) {
        window.clearInterval(timer);
      }
    }, 50);

    return () => window.clearInterval(timer);
  }, []);

  const isReady = progress >= 100;
  const stageText = getLoadingStageLabel(progress, connectionStatus);

  const performAccountSubmit = async (): Promise<AuthSessionState | null> => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body =
        authMode === 'register'
          ? { username, password, color: selectedColor }
          : { username, password };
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
        setAuthError(data.error || 'Không thể xác thực tài khoản.');
        return null;
      }
      const nextSession: AuthSessionState = { token: data.token, user: data.user };
      onAuthChange(nextSession);
      setPassword('');
      return nextSession;
    } catch {
      setAuthError('Không thể kết nối máy chủ xác thực.');
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const launchWorld = async (asTrailer: boolean) => {
    if (!isReady || authBusy) return;

    let resolvedName = sanitizeNickname(nickname, defaultNickname);
    let resolvedColor = selectedColor;
    let resolvedAuthToken: string | null = authSession?.token ?? null;

    if (authSession) {
      resolvedName = authSession.user.displayName;
      resolvedColor = authSession.user.color || selectedColor;
      resolvedAuthToken = authSession.token;
    } else if (authMode === 'login' || authMode === 'register') {
      const loggedIn = await performAccountSubmit();
      if (!loggedIn) return;
      resolvedName = loggedIn.user.displayName;
      resolvedColor = loggedIn.user.color || selectedColor;
      resolvedAuthToken = loggedIn.token;
    }

    const resolvedRoom =
      roomId === ROOM_ADMIN_PC && hasAdminAccess(authSession?.user.role)
        ? ROOM_ADMIN_PC
        : ROOM_NUI_BA_DEN;

    const opts = {
      name: resolvedName,
      color: resolvedColor,
      roomId: resolvedRoom,
      authToken: resolvedAuthToken,
    };
    if (asTrailer && resolvedRoom === ROOM_NUI_BA_DEN) onStartTrailer(opts);
    else onStartWorld(opts);
  };

  const handleSubmit = (e?: FormEvent) => {
    if (e) e.preventDefault();
    void launchWorld(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chào mừng đến Núi Bà Đen & Di Tích Lịch Sử Việt Nam"
      className="fixed inset-0 z-20 flex items-center justify-center bg-[#0d170e]/78 p-3 sm:p-5"
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#f5eedc]/22 bg-[#162317]/95 p-4 sm:p-6 text-[#f7f3e8] shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
        {/* Header Emblem + World Title + Quick Portal Buttons */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0" aria-hidden="true">
              <circle cx="20" cy="20" r="19" fill="#233a27" stroke="#e9d8a6" strokeWidth="1.5" />
              <path d="M5 30L15 14l6 8 5-7 9 15H5z" fill="#5e9657" />
              <path d="M17 17h6l-1.5-4h-3L17 17z" fill="#eed796" />
              <circle cx="20" cy="10.5" r="2.2" fill="#f7e5b2" />
            </svg>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#fbf7ec]">
                Núi Bà Đen &amp; Di Tích Lịch Sử
              </h1>
              <p className="mt-0.5 text-xs sm:text-[13px] text-[#d6cebc]">
                Khám phá Núi Bà Đen 986m, Chùa Bà, Cáp Treo &amp; Khu Di Tích 3D nhiều người chơi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="welcome-whats-new-btn"
              onClick={onOpenWhatsNew}
              className="inline-flex items-center gap-1 rounded-lg border border-[#eed796]/40 bg-[#223524] px-2.5 py-1.5 text-xs font-semibold text-[#eed796] hover:bg-[#2d4530] transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Có gì mới
            </button>
            {isAdminSession && (
              <button
                type="button"
                data-testid="welcome-admin-btn"
                onClick={onOpenAdmin}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  isOwnerSession
                    ? 'border-[#eed796]/55 bg-[#2a2716] text-[#f7e5b2] hover:bg-[#38341d]'
                    : 'border-[#86efac]/40 bg-[#1c3322] text-[#86efac] hover:bg-[#25422d]'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                {isOwnerSession ? 'Cổng Owner' : 'Cổng Admin'}
              </button>
            )}
          </div>
        </div>

        {/* Concise Controls Summary */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1 rounded-xl border border-white/10 bg-[#101a11]/85 px-3 py-2 text-xs text-[#dfd8c7]">
          <span className="inline-flex items-center gap-1.5">
            <Compass className="h-3.5 w-3.5 text-[#eed796]" />
            <b className="font-mono-key text-[#fbf7ec]">WASD</b> Di chuyển
          </span>
          <span>
            <b className="font-mono-key text-[#fbf7ec]">Q / Click</b> Ném đá
          </span>
          <span>
            <b className="font-mono-key text-[#fbf7ec]">Space</b> Nhảy / Bơi
          </span>
          <span>
            <b className="font-mono-key text-[#fbf7ec]">Enter / T</b> Chat nhanh
          </span>
        </div>

        {/* Staged Loading Progress Bar */}
        <div className="mt-3 rounded-xl border border-white/10 bg-[#101a11]/80 p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-[#e9e1cf]">
              {isReady ? (
                <Check className="h-3.5 w-3.5 text-[#a8cf8c]" />
              ) : (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#eed796]" />
              )}
              <span data-testid="loading-status">{stageText}</span>
            </span>
            <span
              data-testid="loading-percent"
              className="font-mono-key font-semibold text-[#eed796] tabular-nums"
            >
              {progress}%
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              style={{ width: `${progress}%` }}
              className="h-full rounded-full bg-[#a8cf8c] transition-[width] duration-75"
            />
          </div>
        </div>

        {/* Customization & Login/Register Form */}
        {isReady && (
          <form onSubmit={handleSubmit} className="mt-3 space-y-3">
            {authSession ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#a8cf8c]/35 bg-[#1b2d1d] px-3.5 py-2.5 text-xs">
                <div>
                  <div className="text-[#c5d0be]">
                    Đang đăng nhập với tài khoản:
                  </div>
                  <div className="mt-0.5 font-semibold text-[#fbf7ec]">
                    {authSession.user.displayName}{' '}
                    <span className="font-mono-key text-[11px] text-[#eed796]">
                      ({isOwnerSession ? 'Owner' : isAdminSession ? 'Admin' : 'Thành viên'})
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAuthChange(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-[#f5f0e2] hover:bg-white/15"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Đăng xuất
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/12 bg-[#101a11] p-1 text-xs">
                  <button
                    type="button"
                    data-testid="tab-guest"
                    onClick={() => {
                      setAuthMode('guest');
                      setAuthError(null);
                    }}
                    className={`rounded-lg px-2 py-1.5 font-semibold transition-colors ${
                      authMode === 'guest'
                        ? 'bg-[#eed796] text-[#182419]'
                        : 'text-[#d8d0be] hover:bg-white/8'
                    }`}
                  >
                    Khách nhanh
                  </button>
                  <button
                    type="button"
                    data-testid="tab-login"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 font-semibold transition-colors ${
                      authMode === 'login'
                        ? 'bg-[#eed796] text-[#182419]'
                        : 'text-[#d8d0be] hover:bg-white/8'
                    }`}
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    data-testid="tab-register"
                    onClick={() => {
                      setAuthMode('register');
                      setAuthError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 font-semibold transition-colors ${
                      authMode === 'register'
                        ? 'bg-[#eed796] text-[#182419]'
                        : 'text-[#d8d0be] hover:bg-white/8'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Đăng ký
                  </button>
                </div>

                {authMode === 'guest' ? (
                  <div>
                    <label
                      htmlFor="explorer-nickname"
                      className="block text-xs font-medium text-[#dfd7c5] mb-1"
                    >
                      Tên nhân vật (Chơi nhanh)
                    </label>
                    <input
                      id="explorer-nickname"
                      data-testid="nickname-input"
                      type="text"
                      maxLength={20}
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder={defaultNickname}
                      className="w-full rounded-lg border border-white/18 bg-[#0f1810] px-3 py-1.5 text-sm text-[#fbf7ec] placeholder-[#8f9b8c] focus:border-[#eed796] focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="account-username"
                        className="block text-xs font-medium text-[#dfd7c5] mb-1"
                      >
                        Tên tài khoản
                      </label>
                      <input
                        id="account-username"
                        data-testid="auth-username-input"
                        type="text"
                        required
                        minLength={3}
                        maxLength={24}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="vd: minhkhoa_986"
                        className="w-full rounded-lg border border-white/18 bg-[#0f1810] px-3 py-1.5 text-sm text-[#fbf7ec] placeholder-[#8f9b8c] focus:border-[#eed796] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="account-password"
                        className="block text-xs font-medium text-[#dfd7c5] mb-1"
                      >
                        Mật khẩu
                      </label>
                      <input
                        id="account-password"
                        data-testid="auth-password-input"
                        type="password"
                        required
                        minLength={6}
                        maxLength={100}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Ít nhất 6 ký tự"
                        className="w-full rounded-lg border border-white/18 bg-[#0f1810] px-3 py-1.5 text-sm text-[#fbf7ec] placeholder-[#8f9b8c] focus:border-[#eed796] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Exact 2-Room Game Selector */}
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-[#dfd7c5] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[#a8cf8c]" />
                  Chọn bản đồ / phòng chơi (Tổng 2 phòng)
                </span>
                <span className="font-mono-key text-[11px] text-[#eed796]">
                  {roomId === ROOM_ADMIN_PC && isAdminSession ? 'Phòng 2' : 'Phòng 1'} / 2
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {GAME_ROOMS.map((room) => {
                  const locked = room.adminOnly && !isAdminSession;
                  const active =
                    (room.id === ROOM_NUI_BA_DEN && (roomId !== ROOM_ADMIN_PC || !isAdminSession)) ||
                    (room.id === ROOM_ADMIN_PC && roomId === ROOM_ADMIN_PC && isAdminSession);
                  return (
                    <button
                      key={room.id}
                      type="button"
                      data-testid={
                        room.id === ROOM_ADMIN_PC ? 'room-select-admin' : 'room-select-nui'
                      }
                      onClick={() => {
                        if (locked) {
                          setRoomId(ROOM_ADMIN_PC);
                          onOpenAdmin();
                          return;
                        }
                        setRoomId(room.id);
                      }}
                      className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#eed796] bg-[#243726] text-[#fbf7ec]'
                          : 'border-white/14 bg-[#0f1810]/85 text-[#d7d0be] hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                        <span className="truncate">{room.name}</span>
                        {locked && (
                          <span className="shrink-0 rounded bg-[#eed796]/20 px-1.5 py-0.5 text-[10px] text-[#eed796]">
                            Admin
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#aebba8] line-clamp-1">
                        {locked ? 'Đăng nhập Cổng Admin để vào Map Phòng Máy 3D' : room.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {authError && (
              <div
                data-testid="welcome-auth-error"
                className="rounded-lg border border-rose-400/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200"
              >
                {authError}
              </div>
            )}

            {/* Avatar Color Swatches */}
            {(!authSession || authMode === 'register') && (
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-[#dfd7c5] mb-1.5">
                  <span>Màu sắc nhân vật</span>
                  <span className="text-[11px] text-[#b4beae]">
                    {PLAYER_COLORS.find((c) => c.hex === selectedColor)?.label ?? 'Tùy chỉnh'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {PLAYER_COLORS.map((c) => {
                    const active = selectedColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        aria-label={`Chọn màu ${c.label}`}
                        title={c.label}
                        onClick={() => setSelectedColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform ${
                          active
                            ? 'scale-110 border-[#fbf7ec] ring-2 ring-[#eed796]/60'
                            : 'border-white/30 hover:scale-105'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5 text-[#142015] stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Primary Save Session Actions: Chơi mới / Chơi tiếp / Tự động tham quan */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                disabled={authBusy}
                data-testid="welcome-new-game-btn"
                onClick={onNewGameClick}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#eed796] px-4 py-2.5 text-sm font-semibold text-[#182419] shadow hover:bg-[#f7e5b2] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                Chơi mới
              </button>
              <button
                type="button"
                disabled={authBusy}
                data-testid="welcome-continue-game-btn"
                onClick={onContinueGameClick}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#eed796]/55 bg-[#243927] px-4 py-2.5 text-sm font-semibold text-[#f7e5b2] hover:bg-[#2f4933] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <span>Chơi tiếp</span>
                {saveSlotCount > 0 && (
                  <span className="rounded bg-[#eed796]/22 px-1.5 py-0.5 text-[10px] font-bold text-[#eed796]">
                    {saveSlotCount}/5
                  </span>
                )}
              </button>
              <button
                type="button"
                disabled={authBusy}
                data-testid="start-trailer-btn"
                onClick={() => void launchWorld(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#a8cf8c]/45 bg-[#1b2f1f] px-3.5 py-2.5 text-sm font-semibold text-[#d7f0c4] hover:bg-[#26412b] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Film className="h-4 w-4 text-[#a8cf8c]" />
                Tự động tham quan
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={authBusy}
                  data-start="true"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/18 bg-white/8 px-3 py-1.5 text-xs font-medium text-[#f5f0e2] hover:bg-white/15 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {authBusy
                    ? 'Đang xử lý...'
                    : !authSession && authMode === 'login'
                      ? 'Đăng nhập & Vào'
                      : !authSession && authMode === 'register'
                        ? 'Đăng ký & Vào'
                        : 'Vào nhanh (Khách)'}
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-3 py-1.5 text-xs font-medium text-[#e4dec9] hover:bg-white/12 transition-colors whitespace-nowrap"
                >
                  <Sliders className="h-3.5 w-3.5 text-[#eed796]" />
                  <span>{presetLabel ?? 'Hiệu năng'}</span>
                </button>
              </div>
              {!isAdminSession && (
                <button
                  type="button"
                  data-testid="welcome-admin-subtle-btn"
                  onClick={onOpenAdmin}
                  className="text-[11px] text-[#a7b8a3]/75 underline-offset-2 hover:text-[#eed796] hover:underline transition-colors"
                >
                  {authSession ? 'Xin làm Admin' : 'Đăng nhập Owner / Admin'}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
