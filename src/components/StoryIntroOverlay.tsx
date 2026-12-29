import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bus,
  CheckCircle2,
  FastForward,
  Pause,
  Play,
  Ticket,
} from 'lucide-react';
import {
  advanceTrailerState,
  computeTrailerFrame,
  createInitialTrailerState,
  skipToNextAct,
  submitPlayerTicket,
  toggleTrailerPause,
  type StoryTrailerFrame,
  type StoryTrailerState,
} from '../world/storyTrailerTimeline';
import {
  createTrailerLeafPool,
  renderStoryTrailerCanvas,
  stepTrailerLeaves,
} from './storyTrailerRenderer';

interface StoryIntroOverlayProps {
  saveName: string;
  playerName?: string;
  playerColor?: string;
  onComplete: () => void;
  onSkip: () => void;
}

const ACT_STEPS = [
  { id: 'boarding', label: '01. Lên xe buýt' },
  { id: 'driving', label: '02. Chờ xe tới' },
  { id: 'ticket_booth', label: '03. Phòng soát vé' },
  { id: 'entering', label: '04. Vào Núi Bà Đen' },
] as const;

export function StoryIntroOverlay({
  saveName,
  playerName = 'Du Khách',
  playerColor = '#4f8f5b',
  onComplete,
  onSkip,
}: StoryIntroOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<StoryTrailerState>(createInitialTrailerState(playerName, playerColor));
  const leavesRef = useRef(createTrailerLeafPool(26));
  const completedSentRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [frame, setFrame] = useState<StoryTrailerFrame>(() =>
    computeTrailerFrame(stateRef.current),
  );
  const [paused, setPaused] = useState(false);

  const handleHandTicket = useCallback(() => {
    stateRef.current = submitPlayerTicket(stateRef.current);
    setPaused(false);
    setFrame(computeTrailerFrame(stateRef.current));
  }, []);

  const handleNextAct = useCallback(() => {
    const next = skipToNextAct(stateRef.current);
    stateRef.current = next;
    setPaused(next.paused);
    const computed = computeTrailerFrame(next);
    setFrame(computed);
    if (next.completed && !completedSentRef.current) {
      completedSentRef.current = true;
      onCompleteRef.current();
    }
  }, []);

  const handleTogglePause = useCallback(() => {
    const next = toggleTrailerPause(stateRef.current);
    stateRef.current = next;
    setPaused(next.paused);
  }, []);

  // Expose active trailer act for verification/accessibility clarity
  useEffect(() => {
    document.body.dataset.storyAct = frame.act;
    return () => {
      delete document.body.dataset.storyAct;
    };
  }, [frame.act]);

  // Keyboard shortcuts: E / Enter / Space hand over ticket when prompted
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const cur = computeTrailerFrame(stateRef.current);
      if (cur.awaitingPlayerTicket && (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleHandTicket();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleHandTicket]);

  // Smooth Canvas 2D loop decoupled from React reconciles
  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();
    let lastReactSync = 0;

    const resize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const prevAct = stateRef.current.act;
      const nextState = advanceTrailerState(stateRef.current, reducedMotion ? dt * 1.6 : dt);
      stateRef.current = nextState;
      stepTrailerLeaves(leavesRef.current, dt, nextState.paused);

      const currentFrame = computeTrailerFrame(nextState);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const w = canvas.width / dpr;
          const h = canvas.height / dpr;
          ctx.save();
          ctx.scale(dpr, dpr);
          renderStoryTrailerCanvas(ctx, w, h, currentFrame, leavesRef.current, nextState.totalTime);
          ctx.restore();
        }
      }

      if (
        prevAct !== nextState.act ||
        now - lastReactSync > 120 ||
        currentFrame.awaitingPlayerTicket ||
        nextState.completed
      ) {
        lastReactSync = now;
        setFrame(currentFrame);
      }

      if (nextState.completed) {
        if (!completedSentRef.current) {
          completedSentRef.current = true;
          onCompleteRef.current();
        }
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div
      data-testid="story-intro-overlay"
      data-act={frame.act}
      role="dialog"
      aria-modal="true"
      aria-label="Cốt truyện mở đầu: Xe buýt đến Núi Bà Đen & Phòng Soát Vé"
      className="pointer-events-auto fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#101c13] text-[#f7f2e3]"
    >
      {/* Full-Bleed Animated Story Trailer Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="story-trailer-canvas"
        className="absolute inset-0 h-full w-full"
      />

      {/* Subtle top & bottom gradient scrims for crisp text readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{
          background:
            'linear-gradient(180deg, rgba(11, 20, 13, 0.78) 0%, rgba(11, 20, 13, 0) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-52"
        style={{
          background:
            'linear-gradient(0deg, rgba(10, 18, 12, 0.9) 0%, rgba(10, 18, 12, 0.56) 55%, rgba(10, 18, 12, 0) 100%)',
        }}
      />

      {/* Top Controls Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-7 sm:pt-5">
        <div className="flex items-center gap-2.5 text-xs font-medium text-[#f5eed8]">
          <Bus className="h-4 w-4 text-[#eed796]" />
          <span>{saveName}</span>
          <span aria-hidden="true" className="text-[#eed796]/60">·</span>
          <span className="text-[#e2d8bd]">Tuyến Bến xe Tây Ninh → Núi Bà Đen</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="story-pause-btn"
            onClick={handleTogglePause}
            aria-label={paused ? 'Tiếp tục phát trailer' : 'Tạm dừng trailer'}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/20 bg-[#101c13]/82 px-3 text-xs font-medium text-[#f5eed8] transition hover:bg-[#1d3121] whitespace-nowrap shrink-0"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{paused ? 'Phát tiếp' : 'Tạm dừng'}</span>
          </button>

          {!frame.awaitingPlayerTicket && (
            <button
              type="button"
              data-testid="story-next-btn"
              onClick={handleNextAct}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#eed796]/40 bg-[#162719]/85 px-3 text-xs font-medium text-[#eed796] transition hover:bg-[#233b27] whitespace-nowrap shrink-0"
            >
              <span>Cảnh tiếp</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            data-testid="story-skip-btn"
            onClick={onSkip}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#eed796]/45 bg-[#122014]/88 px-3.5 text-xs font-semibold text-[#eed796] transition hover:bg-[#1f3422] whitespace-nowrap shrink-0"
          >
            <FastForward className="h-3.5 w-3.5" />
            <span>Bỏ qua</span>
          </button>
        </div>
      </header>

      {/* Center Interactive Ticket Handoff Card (only when player reaches Phòng Soát Vé) */}
      {frame.awaitingPlayerTicket && (
        <div className="relative z-20 mx-auto my-auto w-[92vw] max-w-md rounded-2xl border border-[#eed796]/60 bg-[#142317]/95 p-5 text-[#f7f2e3] shadow-[0_24px_64px_rgba(0,0,0,0.68)]">
          <div className="flex items-start justify-between gap-3 border-b border-[#eed796]/25 pb-3">
            <div>
              <div className="text-xs font-semibold text-[#eed796]">
                Phòng soát vé · Cổng Khu Du Lịch
              </div>
              <h3 className="mt-0.5 font-display text-xl font-bold text-[#fff8e4]">
                Vé Tham Quan Núi Bà Đen
              </h3>
            </div>
            <Ticket className="h-7 w-7 shrink-0 text-[#eed796]" />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-[#ddd5c0] tabular-nums">
            <span>Hành khách: <b className="text-[#fff8e4]">{playerName}</b></span>
            <span>Ghế 05 · Cổng chính</span>
          </div>

          <button
            type="button"
            data-testid="trailer-hand-ticket-btn"
            onClick={handleHandTicket}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#eed796] px-5 py-3 text-sm font-bold text-[#142317] shadow transition hover:bg-[#f7e5b2]"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Đưa vé qua cửa [E]</span>
          </button>
        </div>
      )}

      {/* Bottom Narrative Subtitle Bar & Act Progress */}
      <footer className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-5 sm:px-7 sm:pb-7">
        <div className="flex flex-col gap-3 rounded-2xl border border-[#eed796]/25 bg-[#101c13]/82 px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <div>
              <span className="text-xs font-semibold text-[#eed796]">
                {frame.actLabel}
              </span>
              <h2 className="font-display text-lg font-bold tracking-tight text-[#fff8e4] sm:text-2xl">
                {frame.chapterTitle}
              </h2>
            </div>

            <div
              data-testid="trailer-status-counter"
              className="text-xs font-medium text-[#e4dcc6] tabular-nums"
            >
              {frame.act === 'boarding'
                ? `Đã lên xe: ${frame.boardedCount}/${frame.totalPassengers}`
                : frame.act === 'driving'
                  ? `Đang tới cổng: ${Math.round(frame.actProgress * 100)}%`
                  : `Đã soát vé: ${frame.ticketCheckedCount}/${frame.totalPassengers}`}
            </div>
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-[#ece5d3] sm:text-[15px]">
            {frame.narrative}
          </p>

          {/* 4-Act Progress Rail */}
          <div className="mt-1 grid grid-cols-4 gap-2">
            {ACT_STEPS.map((step, idx) => {
              const fill =
                idx < frame.actIndex
                  ? 100
                  : idx === frame.actIndex
                    ? Math.round(frame.actProgress * 100)
                    : 0;
              return (
                <div key={step.id} className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      style={{ width: `${fill}%` }}
                      className="h-full rounded-full bg-[#eed796] transition-[width] duration-150"
                    />
                  </div>
                  <div
                    className={`truncate text-[11px] ${
                      idx === frame.actIndex
                        ? 'font-semibold text-[#f7e5b2]'
                        : 'text-[#d4ccb5]/65'
                    }`}
                  >
                    {step.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </footer>
    </div>
  );
}
