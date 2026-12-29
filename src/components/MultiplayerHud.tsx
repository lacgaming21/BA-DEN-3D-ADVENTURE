import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Lock, Monitor, Mountain, Users } from 'lucide-react';
import { GAME_ROOMS, ROOM_ADMIN_PC, type RemotePlayerInfo } from '../multiplayer/protocol';
import type { LocalIdentity, MultiplayerStatus } from '../multiplayer/useMultiplayerClient';

interface MultiplayerHudProps {
  status: MultiplayerStatus;
  identity: LocalIdentity;
  isAdmin?: boolean;
  onlinePlayers: readonly RemotePlayerInfo[];
  onSwitchRoom: (nextRoomId: string) => void;
  onRequireAdmin?: () => void;
  onReturnFocus?: () => void;
}

export function MultiplayerHud({
  status,
  identity,
  isAdmin = false,
  onlinePlayers,
  onSwitchRoom,
  onRequireAdmin,
  onReturnFocus,
}: MultiplayerHudProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const totalOnline = onlinePlayers.length + 1;
  const statusDotClass =
    status === 'connected'
      ? 'bg-[#6de38e]'
      : status === 'local'
        ? 'bg-[#7dc9e8]'
        : 'bg-[#e6b35a]';

  const handleCopyInvite = async () => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', identity.roomId);
    const inviteText = url.toString();
    try {
      await navigator.clipboard.writeText(inviteText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const activeRoomLabel =
    identity.roomId === ROOM_ADMIN_PC ? 'Phòng 2 · Admin PC' : 'Phòng 1 · Núi Bà Đen';

  return (
    <aside
      aria-label="Phòng chơi trực tuyến"
      className="pointer-events-auto fixed top-14 right-3 sm:top-16 sm:right-4 z-20 w-[264px] sm:w-[280px] rounded-xl border border-[#f5eedc]/20 bg-[#182419]/90 text-[#f6f2e8] shadow-lg"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setExpanded((v) => !v);
          }}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass}`} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#cfd6c8]">
              <span
                data-testid="hud-room-id"
                className="font-mono-key truncate font-semibold text-[#eed796]"
              >
                {activeRoomLabel}
              </span>
            </div>
          </div>
          <span
            data-testid="online-count"
            className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#a8cf8c] tabular-nums"
          >
            <Users className="h-3 w-3" />
            {totalOnline}
          </span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-[#cfc7b5]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[#cfc7b5]" />
          )}
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            void handleCopyInvite();
          }}
          title="Sao chép link mời phòng"
          aria-label="Sao chép link mời phòng"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/8 px-2 text-[11px] font-medium text-[#f5f0e2] hover:bg-white/16 transition-colors shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#8ce09b]" />
              <span className="text-[#8ce09b]">Đã chép</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3 text-[#eed796]" />
              <span>Mời</span>
            </>
          )}
        </button>
      </div>

      {/* Compact online summary bar even when collapsed */}
      {!expanded && (
        <div className="border-t border-white/10 px-3 py-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#e5decb]">
          <span className="inline-flex items-center gap-1 rounded bg-white/8 px-1.5 py-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#6de38e]" />
            <span
              style={{ backgroundColor: identity.color }}
              className="h-2 w-2 rounded-full"
            />
            <span className="max-w-[90px] truncate">{identity.name}</span>
          </span>
          {onlinePlayers.slice(0, 3).map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1 rounded bg-white/8 px-1.5 py-0.5"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#6de38e]" />
              <span style={{ backgroundColor: p.color }} className="h-2 w-2 rounded-full" />
              <span className="max-w-[82px] truncate">{p.name}</span>
            </span>
          ))}
          {onlinePlayers.length > 3 && (
            <span className="text-[#b6c2b0]">+{onlinePlayers.length - 3}</span>
          )}
        </div>
      )}

      {/* Expanded Roster + 2-Room Switcher */}
      {expanded && (
        <div className="border-t border-white/10 px-3 pb-2.5 pt-2 space-y-2 text-xs">
          <div className="text-[11px] font-semibold text-[#d9d1bf]">
            Đang ở phòng này ({totalOnline})
          </div>
          <ul
            data-testid="online-players-list"
            className="max-h-32 overflow-y-auto space-y-1 pr-0.5"
          >
            <li className="flex items-center justify-between gap-2 rounded-lg bg-white/8 px-2 py-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#6de38e]" />
                <span
                  style={{ backgroundColor: identity.color }}
                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/40"
                />
                <span className="truncate font-medium text-[#fbf7ec]">{identity.name}</span>
              </div>
              <span className="shrink-0 text-[10px] text-[#eed796]">Bạn</span>
            </li>
            {onlinePlayers.map((player) => (
              <li
                key={player.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2 py-1"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#6de38e]" />
                  <span
                    style={{ backgroundColor: player.color }}
                    className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/30"
                  />
                  <span className="truncate text-[#ebe4d3]">{player.name}</span>
                </div>
                <span className="shrink-0 text-[10px] text-[#8ce09b]">Online</span>
              </li>
            ))}
          </ul>

          <div className="space-y-1 border-t border-white/10 pt-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#b6c2b0]">
              Chuyển bản đồ (2 phòng)
            </div>
            {GAME_ROOMS.map((room) => {
              const current = identity.roomId === room.id;
              const locked = room.adminOnly && !isAdmin;
              return (
                <button
                  key={room.id}
                  type="button"
                  tabIndex={-1}
                  data-testid={`switch-room-${room.id}`}
                  disabled={current}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (locked) {
                      onRequireAdmin?.();
                      return;
                    }
                    onSwitchRoom(room.id);
                    onReturnFocus?.();
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                    current
                      ? 'bg-[#eed796] text-[#182419] font-semibold'
                      : 'border border-white/12 bg-white/6 text-[#f5f0e2] hover:bg-white/14'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    {room.id === ROOM_ADMIN_PC ? (
                      <Monitor className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Mountain className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{room.name}</span>
                  </span>
                  {locked && <Lock className="h-3 w-3 shrink-0 text-[#eed796]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
