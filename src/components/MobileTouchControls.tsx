import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Car, Crosshair, Eye, Zap } from 'lucide-react';

export interface VirtualTouchInput {
  moveX: number; // -1 left .. +1 right
  moveY: number; // -1 back .. +1 forward
  sprint: boolean;
  crouch: boolean;
  jumpHeld: boolean;
  zoomHeld: boolean;
}

interface MobileTouchControlsProps {
  visible: boolean;
  crouching: boolean;
  zooming: boolean;
  sprinting: boolean;
  inWater: boolean;
  ridingVehicle: boolean;
  nearVehicle: boolean;
  onInputChange: (next: VirtualTouchInput) => void;
  onJumpPress: () => void;
  onThrow: () => void;
  onCycleCamera: () => void;
  onToggleVehicle: () => void;
}

export function MobileTouchControls({
  visible,
  crouching,
  zooming,
  sprinting,
  inWater,
  ridingVehicle,
  nearVehicle,
  onInputChange,
  onJumpPress,
  onThrow,
  onCycleCamera,
  onToggleVehicle,
}: MobileTouchControlsProps) {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const stickSprintRef = useRef(false);
  const buttonSprintRef = useRef(false);
  const stateRef = useRef<VirtualTouchInput>({
    moveX: 0,
    moveY: 0,
    sprint: false,
    crouch: false,
    jumpHeld: false,
    zoomHeld: false,
  });

  if (!visible) return null;

  const pushState = (partial: Partial<VirtualTouchInput>) => {
    stateRef.current = { ...stateRef.current, ...partial };
    onInputChange(stateRef.current);
  };

  const updateStickFromClient = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    const normX = Math.abs(dx / maxR) < 0.14 ? 0 : dx / maxR;
    const normY = Math.abs(dy / maxR) < 0.14 ? 0 : -dy / maxR;
    stickSprintRef.current = normY > 0.78;
    pushState({
      moveX: normX,
      moveY: normY,
      sprint: stickSprintRef.current || buttonSprintRef.current,
    });
  };

  const resetStick = () => {
    stickPointerId.current = null;
    stickSprintRef.current = false;
    setKnobOffset({ x: 0, y: 0 });
    pushState({ moveX: 0, moveY: 0, sprint: buttonSprintRef.current });
  };

  return (
    <div
      data-testid="mobile-touch-controls"
      className="pointer-events-none fixed inset-0 z-20 select-none"
    >
      {/* Left Virtual Thumbstick */}
      <div
        ref={stickRef}
        aria-label="Cần di chuyển cảm ứng"
        onPointerDown={(e) => {
          e.stopPropagation();
          stickPointerId.current = e.pointerId;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore
          }
          updateStickFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          updateStickFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto fixed bottom-6 left-5 flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#f5eedc]/30 bg-[#182419]/65 shadow-xl touch-none"
      >
        <div className="h-14 w-14 rounded-full border border-white/15 bg-white/5" />
        <div
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
          className="absolute h-11 w-11 rounded-full border border-[#eed796]/80 bg-[#eed796]/85 shadow-md"
        />
      </div>

      {/* Right Action Cluster (FPS + Exploration Controls) */}
      <div className="pointer-events-auto fixed bottom-5 right-4 flex flex-col items-end gap-2 touch-none">
        <div className="flex items-center gap-2">
          {(nearVehicle || ridingVehicle) && (
            <button
              type="button"
              onClick={onToggleVehicle}
              aria-label={ridingVehicle ? 'Xuống xe tham quan' : 'Lên xe tham quan'}
              className={`flex h-11 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold shadow-lg ${
                ridingVehicle
                  ? 'border-[#eed796] bg-[#eed796] text-[#182419]'
                  : 'border-[#a8cf8c]/60 bg-[#1c2d1f]/88 text-[#e4f5da]'
              }`}
            >
              <Car className="h-4 w-4" />
              {ridingVehicle ? 'Xuống xe' : 'Lên xe'}
            </button>
          )}
          <button
            type="button"
            onClick={onCycleCamera}
            aria-label="Đổi góc nhìn"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#f5eedc]/25 bg-[#182419]/78 text-[#f7f3e8] shadow-md active:scale-95"
          >
            <Eye className="h-4 w-4 text-[#9adcf0]" />
          </button>
          <button
            type="button"
            onClick={() => pushState({ zoomHeld: !stateRef.current.zoomHeld })}
            aria-label="Ngắm Zoom"
            className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-md active:scale-95 ${
              zooming
                ? 'border-[#9adcf0] bg-[#9adcf0] text-[#132227]'
                : 'border-[#f5eedc]/25 bg-[#182419]/78 text-[#f7f3e8]'
            }`}
          >
            <Crosshair className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => pushState({ crouch: !stateRef.current.crouch })}
            aria-label="Ngồi / Đứng"
            className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-md active:scale-95 ${
              crouching
                ? 'border-[#eed796] bg-[#eed796] text-[#182419]'
                : 'border-[#f5eedc]/25 bg-[#182419]/78 text-[#f7f3e8]'
            }`}
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onPointerDown={() => {
              buttonSprintRef.current = true;
              pushState({ sprint: true });
            }}
            onPointerUp={() => {
              buttonSprintRef.current = false;
              pushState({ sprint: stickSprintRef.current });
            }}
            onPointerCancel={() => {
              buttonSprintRef.current = false;
              pushState({ sprint: stickSprintRef.current });
            }}
            aria-label="Chạy nhanh"
            className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-md active:scale-95 ${
              sprinting
                ? 'border-[#eed796] bg-[#eed796] text-[#182419]'
                : 'border-[#f5eedc]/25 bg-[#182419]/78 text-[#f7f3e8]'
            }`}
          >
            <Zap className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onThrow}
            aria-label="Ném đá chơi giỡn"
            className="flex h-12 px-3 items-center justify-center rounded-full border border-[#f5eedc]/30 bg-[#7a5434]/88 text-xs font-semibold text-[#fbf3e4] shadow-md active:scale-95"
          >
            Ném đá
          </button>
          <button
            type="button"
            onPointerDown={() => {
              onJumpPress();
              pushState({ jumpHeld: true });
            }}
            onPointerUp={() => pushState({ jumpHeld: false })}
            onPointerCancel={() => pushState({ jumpHeld: false })}
            aria-label={inWater ? 'Bơi lên' : 'Nhảy'}
            className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-[#eed796]/80 bg-[#eed796]/88 text-[#182419] font-semibold text-[11px] shadow-lg active:scale-95"
          >
            <ArrowUp className="h-4 w-4" />
            <span>{inWater ? 'Bơi' : 'Nhảy'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
