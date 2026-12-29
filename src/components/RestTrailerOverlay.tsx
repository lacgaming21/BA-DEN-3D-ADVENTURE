import { useEffect, useRef, useState } from 'react';
import { Clock, Coffee, Pause, Play, SkipForward, Tent, Users } from 'lucide-react';
import {
  advanceRestTrailerState,
  computeRestTrailerFrame,
  createRestTrailerState,
  toggleRestTrailerPause,
  type RestTrailerKind,
  type RestTrailerParticipant,
  type RestTrailerState,
} from '../world/restTrailerTimeline';
import { formatTimePeriodVi } from '../world/survivalAndEconomy';
import {
  createSparkPool,
  renderCampfireTrailerCanvas,
  renderHammockTrailerCanvas,
  stepSparkPool,
} from './restTrailerRenderer';

interface RestTrailerOverlayProps {
  kind: RestTrailerKind;
  startTimeMinutes: number;
  targetTimeMinutes: number;
  participants: readonly RestTrailerParticipant[];
  onComplete: () => void;
}

export function RestTrailerOverlay({
  kind,
  startTimeMinutes,
  targetTimeMinutes,
  participants,
  onComplete,
}: RestTrailerOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<RestTrailerState>(
    createRestTrailerState({ kind, startTimeMinutes, targetTimeMinutes, participants }),
  );
  const sparksRef = useRef(createSparkPool(22));
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [paused, setPaused] = useState(false);
  const [snapshot, setSnapshot] = useState(() => computeRestTrailerFrame(stateRef.current));

  useEffect(() => {
    document.body.dataset.restTrailer = kind;
    return () => {
      delete document.body.dataset.restTrailer;
    };
  }, [kind]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (e.code === 'Escape') {
          onCompleteRef.current();
        } else {
          stateRef.current = toggleRestTrailerPause(stateRef.current);
          setPaused(stateRef.current.paused);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    let lastMs = performance.now();
    let uiTick = 0;

    const tick = (nowMs: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      stateRef.current = advanceRestTrailerState(stateRef.current, dt);
      stepSparkPool(sparksRef.current, dt, stateRef.current.paused);
      const frame = computeRestTrailerFrame(stateRef.current);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(1.5, window.devicePixelRatio || 1);
        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 720;
        const tw = Math.floor(w * dpr);
        const th = Math.floor(h * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
          canvas.width = tw;
          canvas.height = th;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          if (frame.kind === 'hammock') {
            renderHammockTrailerCanvas(ctx, w, h, frame, sparksRef.current, nowMs / 1000);
          } else {
            renderCampfireTrailerCanvas(ctx, w, h, frame, sparksRef.current, nowMs / 1000);
          }
        }
      }

      uiTick += 1;
      if (uiTick >= 4 || frame.completed) {
        uiTick = 0;
        setSnapshot(frame);
      }

      if (stateRef.current.completed) {
        onCompleteRef.current();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, []);

  const Icon = kind === 'hammock' ? Coffee : Tent;
  const paxCount = stateRef.current.participants.length;

  return (
    <div
      role="dialog"
      aria-label={kind === 'hammock' ? 'Trailer ngủ võng nghỉ trưa' : 'Trailer tụ họp lửa trại'}
      data-testid={`rest-trailer-${kind}`}
      className="pointer-events-auto fixed inset-0 z-[70] overflow-hidden bg-[#0e1912]"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Top Controls (no heavy backdrop-blur for low-end mobile performance) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 flex items-center justify-between gap-3 bg-gradient-to-b from-black/65 via-black/30 to-transparent px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#f6eed7]">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#eed796]/35 bg-[#122015]/88 px-2.5 py-1 font-semibold text-[#eed796]">
            <Icon className="h-3.5 w-3.5" />
            {kind === 'hammock' ? 'Nghỉ trưa Cafe Võng' : 'Cắm Trại Đêm Núi Bà'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/55 px-2.5 py-1 font-medium tabular-nums">
            <Clock className="h-3.5 w-3.5 text-[#eed796]" />
            {formatTimePeriodVi(snapshot.clockMinutes)}
          </span>
          {kind === 'camp_gathering' && (
            <span
              data-testid="camp-participant-badge"
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300/35 bg-[#2a1d11]/88 px-2.5 py-1 font-semibold text-amber-200"
            >
              <Users className="h-3.5 w-3.5" />
              {paxCount <= 1 ? '1 mình yên bình' : `${paxCount} người tụ họp`}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            data-testid="rest-trailer-pause-btn"
            onClick={() => {
              stateRef.current = toggleRestTrailerPause(stateRef.current);
              setPaused(stateRef.current.paused);
            }}
            aria-label={paused ? 'Phát tiếp trailer' : 'Tạm dừng trailer'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/65 px-3 py-1.5 text-xs font-medium text-[#f5eed8] hover:bg-black/80"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{paused ? 'Phát tiếp' : 'Tạm dừng'}</span>
          </button>
          <button
            type="button"
            data-testid="rest-trailer-skip-btn"
            onClick={() => onCompleteRef.current()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#eed796]/50 bg-[#152518]/90 px-3 py-1.5 text-xs font-semibold text-[#eed796] hover:bg-[#1f3422]"
          >
            <SkipForward className="h-3.5 w-3.5" />
            Bỏ qua
          </button>
        </div>
      </div>

      {/* Bottom Narrative & Progress Rail */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 pb-5 pt-10">
        <div className="w-full max-w-2xl rounded-2xl border border-[#eed796]/28 bg-[#0f1b12]/90 px-5 py-4 text-[#f5efe0] shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#eed796]">
                {snapshot.actLabel}
              </div>
              <h2 className="font-display text-lg font-bold text-[#fff8e6] sm:text-xl">
                {snapshot.chapterTitle}
              </h2>
            </div>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-[#c9d7c6]">
              {Math.round(snapshot.progress * 100)}%
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#d9e2d4] sm:text-sm">
            {snapshot.narrative}
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#eed796] to-[#a8cf8c]"
              style={{ width: `${Math.round(snapshot.progress * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
