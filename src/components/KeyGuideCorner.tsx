import { ChevronDown, ChevronUp, Lock, Mouse } from 'lucide-react';
import type { ActiveKeysSnapshot } from './ForestViewport';

interface KeyGuideCornerProps {
  activeKeys: ActiveKeysSnapshot;
  inWater?: boolean;
  pointerLocked?: boolean;
  collapsed: boolean;
  dock?: 'left' | 'right';
  onToggleCollapse: () => void;
}

function KeyCap({
  label,
  active,
  wide = false,
}: {
  label: string;
  active: boolean;
  wide?: boolean;
}) {
  return (
    <span
      className={`font-mono-key inline-flex items-center justify-center rounded border text-[11px] font-semibold leading-none transition-colors duration-100 ${
        wide ? 'h-6 px-2' : 'h-6 w-6'
      } ${
        active
          ? 'border-[#f4df9e] bg-[#f4df9e] text-[#1a261b]'
          : 'border-white/25 bg-white/10 text-[#f5f1e6]'
      }`}
    >
      {label}
    </span>
  );
}

export function KeyGuideCorner({
  activeKeys,
  inWater = false,
  pointerLocked = false,
  collapsed,
  dock = 'right',
  onToggleCollapse,
}: KeyGuideCornerProps) {
  return (
    <aside
      aria-label="Hướng dẫn phím điều khiển"
      className={`pointer-events-auto hidden sm:block fixed bottom-4 ${
        dock === 'left' ? 'left-4' : 'right-4'
      } z-20 rounded-xl border border-[#f5eedc]/20 bg-[#182419]/85 text-[#f6f2e8] shadow-lg max-w-[300px]`}
    >
      <div className="flex items-center justify-between gap-4 px-3 py-1.5">
        <span className="text-xs font-semibold tracking-wide text-[#e8dfcb]">
          Điều khiển
        </span>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleCollapse();
          }}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Mở hướng dẫn phím' : 'Thu gọn hướng dẫn phím'}
          className="inline-flex items-center justify-center rounded p-1 text-[#dcd3bf] hover:bg-white/10 hover:text-white transition-colors"
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="border-t border-white/10 px-3 pb-2.5 pt-2 text-[11px]">
          <div className="flex items-center gap-2.5">
            <div className="flex flex-col items-center gap-1" aria-hidden="true">
              <KeyCap label="W" active={activeKeys.w} />
              <div className="flex items-center gap-1">
                <KeyCap label="A" active={activeKeys.a} />
                <KeyCap label="S" active={activeKeys.s} />
                <KeyCap label="D" active={activeKeys.d} />
              </div>
            </div>
            <div className="space-y-1 leading-snug text-[#ded7c7]">
              <div className="flex items-center gap-1.5">
                <KeyCap label="Shift" active={activeKeys.shift} wide />
                <span>Chạy nhanh</span>
              </div>
              <div className="flex items-center gap-1.5">
                <KeyCap label="C" active={activeKeys.crouch} />
                <span>Ngồi thấp</span>
              </div>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-1.5">
            <div className="flex items-center gap-1.5">
              <KeyCap label="Space" active={activeKeys.space} wide />
              <span className="text-[#ded7c7] whitespace-nowrap">
                {inWater ? 'Bơi lên' : 'Nhảy'}
              </span>
            </div>
            <div className="flex items-center gap-1 text-[#ded7c7] whitespace-nowrap">
              {pointerLocked ? (
                <Lock className="h-3 w-3 text-[#9adcf0]" />
              ) : (
                <Mouse
                  className={`h-3 w-3 ${
                    activeKeys.dragging ? 'text-[#f4df9e]' : 'text-[#cfc6b2]'
                  }`}
                />
              )}
              <span>{pointerLocked ? 'Đã khóa (Esc)' : 'Kéo / [L] Khóa'}</span>
            </div>
          </div>

          <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1 border-t border-white/10 pt-1.5 text-[#ded7c7]">
            <span><b className="text-[#f8f3e6]">[V/Chuột P]</b> Ngắm</span>
            <span><b className="text-[#f8f3e6]">[Q/Click]</b> Ném đá</span>
            <span><b className="text-[#f8f3e6]">[E]/[F]</b> Thú rừng</span>
            <span><b className="text-[#f8f3e6]">[X]</b> Xe tham quan</span>
            <span><b className="text-[#f8f3e6]">[Tab/F5]</b> Góc nhìn</span>
            <span><b className="text-[#f8f3e6]">[Enter/T]</b> Chat nhanh</span>
            <span><b className="text-[#f8f3e6]">[G]</b> Đồ họa</span>
          </div>
        </div>
      )}
    </aside>
  );
}
