import { useEffect, useRef, useState } from 'react';
import {
  FOREST_GENIE_WORLD_PROMPT,
  startGenieForestWorld,
  type GenieMoveInput,
  type GenieWorldController,
} from '../genie/genieClient';

interface GenieViewportProps {
  onExitToThree: () => void;
}

export function GenieViewport({ onExitToThree }: GenieViewportProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controllerRef = useRef<GenieWorldController | null>(null);
  const [status, setStatus] = useState<'connecting' | 'ready' | 'error' | 'ended'>('connecting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const res = await fetch('/api/genie/session', { method: 'POST' });
        const data = (await res.json().catch(() => ({}))) as {
          interactionId?: string;
          authToken?: string;
          error?: string;
        };

        if (!res.ok || !data.interactionId || !data.authToken) {
          throw new Error(
            data.error ||
              'Không thể khởi tạo phiên Genie 4 (yêu cầu GEMINI_API_KEY trả phí).',
          );
        }

        if (!active || !videoRef.current) return;

        const ctrl = await startGenieForestWorld(
          videoRef.current,
          data.interactionId,
          data.authToken,
          FOREST_GENIE_WORLD_PROMPT,
          (errMsg) => {
            if (!active) return;
            setStatus('error');
            setErrorMessage(errMsg);
          },
          () => {
            if (!active) return;
            setStatus('ended');
          },
        );

        if (!active) {
          await ctrl.stop();
          return;
        }
        controllerRef.current = ctrl;
        setStatus('ready');
      } catch (err) {
        if (!active) return;
        setStatus('error');
        setErrorMessage(err instanceof Error ? err.message : String(err));
      }
    }

    void init();

    return () => {
      active = false;
      const ctrl = controllerRef.current;
      controllerRef.current = null;
      if (ctrl) {
        void ctrl.stop();
      }
    };
  }, []);

  useEffect(() => {
    if (status !== 'ready') return;

    const codeMap: Record<string, GenieMoveInput> = {
      KeyW: 'key_w',
      KeyA: 'key_a',
      KeyS: 'key_s',
      KeyD: 'key_d',
      ArrowUp: 'arrow_up',
      ArrowLeft: 'arrow_left',
      ArrowDown: 'arrow_down',
      ArrowRight: 'arrow_right',
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const mapped = codeMap[e.code];
      if (mapped) {
        void controllerRef.current?.sendKey('key_down', mapped);
      } else if (e.code === 'Space') {
        e.preventDefault();
        void controllerRef.current?.steerWorld(
          'Jump upward softly over the sunlit forest trail and land back on the dirt path',
        );
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = codeMap[e.code];
      if (mapped) {
        void controllerRef.current?.sendKey('key_up', mapped);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [status]);

  return (
    <div className="relative w-full h-full bg-[#172118] flex items-center justify-center">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="w-full h-full object-cover"
      />

      {status === 'connecting' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#182419]/85 p-6">
          <div className="max-w-md rounded-xl border border-amber-100/20 bg-[#202f22] px-6 py-5 text-center text-stone-100 shadow-xl">
            <h2 className="font-display text-xl font-semibold">
              Đang kết nối Genie 4 Live World
            </h2>
            <p className="mt-2 text-sm text-stone-300">
              Đang cấp token phiên ngắn hạn và thiết lập luồng WebRTC 720p...
            </p>
          </div>
        </div>
      )}

      {(status === 'error' || status === 'ended') && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#182419]/90 p-6">
          <div className="max-w-md rounded-xl border border-amber-100/20 bg-[#223224] px-6 py-6 text-stone-100 shadow-2xl">
            <h2 className="font-display text-xl font-semibold text-amber-100">
              {status === 'ended'
                ? 'Phiên Genie 4 đã kết thúc (giới hạn 120 giây)'
                : 'Không thể khởi chạy Genie 4 Live World'}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-stone-300">
              {errorMessage ||
                'Chế độ này yêu cầu khóa API trả phí cho mô hình models/genie-4.'}
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={onExitToThree}
                className="rounded-lg bg-amber-200 px-4 py-2 text-sm font-semibold text-[#1a261b] hover:bg-amber-100 transition-colors"
              >
                Quay lại khu rừng 3D
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
