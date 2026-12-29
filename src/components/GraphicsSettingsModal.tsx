import { useEffect, useState } from 'react';
import {
  Camera,
  Cpu,
  Gauge,
  Lock,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import type { TextureQuality } from '../world/forestTextures';
import type { WorldAtmosphere } from '../world/forestBuilder';
import { DEFAULT_SOUND_PREFERENCES, type WindProfile } from '../world/forestAudio';
import {
  getBrowserDeviceSpec,
  probeWebGLSupport,
  type SupportedRenderScale,
} from '../world/deviceCompat';

export type QualityPreset =
  | 'canvas2d'
  | 'ultralow'
  | 'win7'
  | 'performance'
  | 'balanced'
  | 'ue5'
  | 'ultra64x';
export type DlssStyleMode = 'off' | 'balanced' | 'quality' | 'dlss5';
export type MotionBlurMode = 'off' | 'light' | 'strong';
export type CameraViewMode = 'fps' | 'tps-near' | 'tps-wide';

export interface GraphicsSettings {
  preset: QualityPreset;
  lightingEngine: 'standard' | 'ue5';
  dlssMode: DlssStyleMode;
  renderScale: SupportedRenderScale;
  textureQuality: TextureQuality;
  shadowResolution: 0 | 1024 | 2048;
  bloomEnabled: boolean;
  motionBlur: MotionBlurMode;
  autoQuality: boolean;
  atmosphere: WorldAtmosphere;
  cameraMode: CameraViewMode;
  mobileControls: boolean;
  pointerLockPreferred: boolean;
  mouseSensitivity: number;
  windEnabled: boolean;
  windVolume: number;
  windGustsEnabled: boolean;
  windProfile: WindProfile;
  sfxEnabled: boolean;
}

export interface PerformanceTelemetry {
  fps: number;
  frameTimeMs: number;
  renderWidth: number;
  renderHeight: number;
  drawCalls: number;
  gpuName: string;
  textureResolutionPx: number;
  isSoftwareGl: boolean;
  mode?: '3d' | '2d';
}

export const INITIAL_WEBGL_PROBE = probeWebGLSupport();
export const INITIAL_DEVICE_SPEC = getBrowserDeviceSpec();

export function isWin7OrLowSpecDevice(): boolean {
  return INITIAL_DEVICE_SPEC.tier !== 'normal';
}

export function isUltraLowMobileDevice(): boolean {
  return INITIAL_DEVICE_SPEC.tier === 'ultra-low';
}

export function applyQualityPreset(
  current: GraphicsSettings,
  preset: QualityPreset,
): GraphicsSettings {
  if (preset === 'canvas2d') {
    return {
      ...current,
      preset,
      lightingEngine: 'standard',
      dlssMode: 'off',
      renderScale: 1,
      textureQuality: 'lite',
      shadowResolution: 0,
      bloomEnabled: false,
      motionBlur: 'off',
    };
  }
  if (preset === 'ultralow') {
    return {
      ...current,
      preset,
      lightingEngine: 'standard',
      dlssMode: 'off',
      renderScale: INITIAL_DEVICE_SPEC.isLegacyMali ? 0.4 : 0.45 as SupportedRenderScale,
      textureQuality: 'lite',
      shadowResolution: 0,
      bloomEnabled: false,
      motionBlur: 'off',
    };
  }
  if (preset === 'win7') {
    return {
      ...current,
      preset,
      lightingEngine: 'standard',
      dlssMode: 'off',
      renderScale: 0.65,
      textureQuality: 'standard',
      shadowResolution: 0,
      bloomEnabled: false,
      motionBlur: 'off',
    };
  }
  if (preset === 'performance') {
    return {
      ...current,
      preset,
      lightingEngine: 'standard',
      dlssMode: 'balanced',
      renderScale: 0.75,
      textureQuality: 'standard',
      shadowResolution: 0,
      bloomEnabled: false,
      motionBlur: 'off',
    };
  }
  if (preset === 'balanced') {
    return {
      ...current,
      preset,
      lightingEngine: 'standard',
      dlssMode: 'quality',
      renderScale: 1,
      textureQuality: 'standard',
      shadowResolution: 1024,
      bloomEnabled: false,
      motionBlur: 'light',
    };
  }
  if (preset === 'ue5') {
    return {
      ...current,
      preset,
      lightingEngine: 'ue5',
      dlssMode: 'quality',
      renderScale: 1,
      textureQuality: 'high',
      shadowResolution: 2048,
      bloomEnabled: true,
      motionBlur: 'light',
    };
  }
  return {
    ...current,
    preset: 'ultra64x',
    lightingEngine: 'ue5',
    dlssMode: 'dlss5',
    renderScale: 1.5,
    textureQuality: 'ultra64x',
    shadowResolution: 2048,
    bloomEnabled: true,
    motionBlur: 'strong',
  };
}

const BASE_DEFAULT_SETTINGS: GraphicsSettings = {
  preset: 'balanced',
  lightingEngine: 'standard',
  dlssMode: 'quality',
  renderScale: 1,
  textureQuality: 'standard',
  shadowResolution: 1024,
  bloomEnabled: false,
  motionBlur: 'light',
  autoQuality: true,
  atmosphere: 'morning',
  cameraMode: 'fps',
  mobileControls:
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)')?.matches === true,
  pointerLockPreferred: false,
  mouseSensitivity: 1.0,
  windEnabled: DEFAULT_SOUND_PREFERENCES.windEnabled,
  windVolume: DEFAULT_SOUND_PREFERENCES.windVolume,
  windGustsEnabled: DEFAULT_SOUND_PREFERENCES.windGustsEnabled,
  windProfile: DEFAULT_SOUND_PREFERENCES.windProfile,
  sfxEnabled: DEFAULT_SOUND_PREFERENCES.sfxEnabled,
};

export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = !INITIAL_WEBGL_PROBE.available
  ? applyQualityPreset(BASE_DEFAULT_SETTINGS, 'canvas2d')
  : INITIAL_DEVICE_SPEC.tier === 'ultra-low'
    ? applyQualityPreset(BASE_DEFAULT_SETTINGS, 'ultralow')
    : INITIAL_DEVICE_SPEC.tier === 'low'
      ? applyQualityPreset(BASE_DEFAULT_SETTINGS, 'win7')
      : BASE_DEFAULT_SETTINGS;

interface GraphicsSettingsModalProps {
  open: boolean;
  settings: GraphicsSettings;
  perf: PerformanceTelemetry;
  muted?: boolean;
  initialSection?: 'all' | 'sound' | 'graphics';
  onToggleMuted?: () => void;
  onChange: (next: GraphicsSettings) => void;
  onClose: () => void;
}

export function GraphicsSettingsModal({
  open,
  settings,
  perf,
  muted = false,
  initialSection = 'all',
  onToggleMuted,
  onChange,
  onClose,
}: GraphicsSettingsModalProps) {
  const [sectionTab, setSectionTab] = useState<'all' | 'sound' | 'graphics'>(initialSection);

  useEffect(() => {
    if (open) {
      setSectionTab(initialSection);
    }
  }, [initialSection, open]);

  if (!open) return null;

  const updateField = <K extends keyof GraphicsSettings>(key: K, value: GraphicsSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const showSound = sectionTab === 'all' || sectionTab === 'sound';
  const showGraphics = sectionTab === 'all' || sectionTab === 'graphics';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bảng chỉnh hiệu năng, âm thanh và đồ họa"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f1710]/72 p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#f5eedc]/20 bg-[#182419] p-5 text-[#f7f3e8] shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-5 w-5 text-[#eed796] shrink-0" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#fbf7ec]">
                Bảng Hiệu Năng, Âm Thanh &amp; Thế Giới
              </h2>
              <p className="text-xs text-[#cfc7b5]">
                Âm thanh gió núi, Hiệu ứng, Không gian 4 thời điểm &amp; Đồ họa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng cài đặt"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-[#e8e0cf] hover:bg-white/15 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section Filter Tabs */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#111a12] p-1 text-xs">
          {(
            [
              ['all', 'Tất cả'],
              ['sound', 'Âm thanh & Gió'],
              ['graphics', 'Đồ họa & Điều khiển'],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              data-testid={`settings-tab-${tabKey}`}
              onClick={() => setSectionTab(tabKey)}
              className={`rounded-lg px-2 py-1.5 font-semibold transition-colors ${
                sectionTab === tabKey
                  ? 'bg-[#eed796] text-[#182419]'
                  : 'text-[#d8d0be] hover:bg-white/8'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Sound & Ambient Wind Controls */}
        {showSound && (
          <section
            data-testid="sound-settings-panel"
            aria-label="Cài đặt âm thanh và gió núi"
            className="mt-4 rounded-xl border border-[#9adcf0]/25 bg-[#121f18] p-3.5 text-xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-[#fbf7ec]">
                <Volume2 className="h-4 w-4 text-[#9adcf0]" />
                <span>Cài Đặt Âm Thanh &amp; Gió Núi</span>
              </div>
              {onToggleMuted && (
                <button
                  type="button"
                  data-testid="sound-master-toggle"
                  onClick={onToggleMuted}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    !muted
                      ? 'bg-[#a8cf8c] text-[#142215]'
                      : 'bg-rose-500/25 border border-rose-400/40 text-rose-200'
                  }`}
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  {muted ? 'Đang TẮT tiếng' : 'Âm thanh: BẬT'}
                </button>
              )}
            </div>

            {/* Ambient Wind Toggle */}
            <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5">
              <div>
                <div className="font-semibold text-[#f7f2e4] flex items-center gap-1.5">
                  <Wind className="h-3.5 w-3.5 text-[#9adcf0]" />
                  Âm thanh gió núi xung quanh
                </div>
                <div className="text-[11px] text-[#bfb8a5]">
                  Tiếng gió thổi qua rừng thông &amp; đỉnh Núi Bà Đen
                </div>
              </div>
              <button
                type="button"
                data-testid="wind-enabled-toggle"
                onClick={() => updateField('windEnabled', !settings.windEnabled)}
                className={`shrink-0 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  settings.windEnabled
                    ? 'bg-[#9adcf0] text-[#132227]'
                    : 'bg-white/10 text-[#ebe4d3] hover:bg-white/16'
                }`}
              >
                {settings.windEnabled ? 'Đang BẬT' : 'Đang TẮT'}
              </button>
            </div>

            {/* Wind Volume Slider */}
            <div className={!settings.windEnabled || muted ? 'opacity-55' : ''}>
              <div className="flex items-center justify-between text-[11px] text-[#cfc7b5]">
                <label htmlFor="wind-volume-range">Âm lượng gió xung quanh</label>
                <span data-testid="wind-volume-label" className="font-mono-key text-[#9adcf0] tabular-nums">
                  {Math.round(settings.windVolume * 100)}%
                </span>
              </div>
              <input
                id="wind-volume-range"
                data-testid="wind-volume-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(settings.windVolume * 100)}
                onChange={(e) =>
                  updateField('windVolume', Number.parseInt(e.target.value, 10) / 100)
                }
                className="mt-1 w-full accent-[#9adcf0]"
              />
            </div>

            {/* Wind Profile Selector */}
            <div className={!settings.windEnabled || muted ? 'opacity-55' : ''}>
              <div className="text-[11px] font-medium text-[#d8d0be] mb-1.5">
                Cường độ &amp; chất âm gió núi
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['breeze', 'Gió thoảng'],
                    ['mountain', 'Gió núi'],
                    ['gale', 'Gió đỉnh 986m'],
                  ] as const
                ).map(([profile, label]) => (
                  <button
                    key={profile}
                    type="button"
                    data-testid={`wind-profile-${profile}`}
                    onClick={() => updateField('windProfile', profile)}
                    className={`rounded-md border py-1.5 px-2 font-medium transition-colors ${
                      settings.windProfile === profile
                        ? 'border-[#9adcf0] bg-[#9adcf0] text-[#132227]'
                        : 'border-white/15 bg-white/6 text-[#e4decb] hover:bg-white/12'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Wind Gusts & Altitude Effect Toggle */}
            <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5">
              <div>
                <div className="font-semibold text-[#f7f2e4]">
                  Hiệu ứng gió rít &amp; thay đổi theo độ cao
                </div>
                <div className="text-[11px] text-[#bfb8a5]">
                  Gió mạnh dần khi lên đỉnh 986m với từng cơn thoảng tự nhiên
                </div>
              </div>
              <button
                type="button"
                data-testid="wind-gusts-toggle"
                onClick={() => updateField('windGustsEnabled', !settings.windGustsEnabled)}
                className={`shrink-0 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  settings.windGustsEnabled
                    ? 'bg-[#eed796] text-[#182419]'
                    : 'bg-white/10 text-[#ebe4d3] hover:bg-white/16'
                }`}
              >
                {settings.windGustsEnabled ? 'Đang BẬT' : 'Đang TẮT'}
              </button>
            </div>

            {/* Nature & Interaction Sound Effects Toggle */}
            <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5">
              <div>
                <div className="font-semibold text-[#f7f2e4]">
                  Hiệu ứng âm thanh tự nhiên &amp; tương tác
                </div>
                <div className="text-[11px] text-[#bfb8a5]">
                  Tiếng bước chân, chim hót, thú rừng, nước hồ &amp; ném đá
                </div>
              </div>
              <button
                type="button"
                data-testid="sfx-enabled-toggle"
                onClick={() => updateField('sfxEnabled', !settings.sfxEnabled)}
                className={`shrink-0 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  settings.sfxEnabled
                    ? 'bg-[#a8cf8c] text-[#142215]'
                    : 'bg-white/10 text-[#ebe4d3] hover:bg-white/16'
                }`}
              >
                {settings.sfxEnabled ? 'Đang BẬT' : 'Đang TẮT'}
              </button>
            </div>
          </section>
        )}

        {showGraphics && (
          <>

        {/* Live Telemetry Bar */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-white/10 bg-[#121c13] p-3 text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#a9b3a3]">FPS / Frame</div>
            <div className="mt-0.5 font-mono-key font-semibold text-[#eed796] tabular-nums">
              {perf.fps} FPS · {perf.frameTimeMs}ms
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#a9b3a3]">Độ phân giải</div>
            <div className="mt-0.5 font-mono-key font-semibold text-[#f3efe2] tabular-nums">
              {perf.renderWidth}×{perf.renderHeight}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#a9b3a3]">Texture</div>
            <div className="mt-0.5 font-mono-key font-semibold text-[#9adcf0] tabular-nums">
              {perf.textureResolutionPx}px
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#a9b3a3]">Draw Calls</div>
            <div className="mt-0.5 font-mono-key font-semibold text-[#f3efe2] tabular-nums">
              {perf.drawCalls}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-4 border-t border-white/10 pt-2 flex items-center gap-1.5 text-[11px] text-[#bfc6b8] truncate">
            <Cpu className="h-3.5 w-3.5 text-[#a8cf8c] shrink-0" />
            <span className="truncate">{perf.gpuName}</span>
          </div>
        </div>

        {/* Presets */}
        <div className="mt-4">
          <div className="text-xs font-semibold text-[#e6decb] mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 text-[#eed796]" />
              Cấu hình nhanh (hỗ trợ ĐT cũ, Win 7 &amp; Ko WebGL)
            </span>
            <span className="text-[10px] font-normal text-[#9adcf0]">
              {!INITIAL_WEBGL_PROBE.available
                ? 'Không thấy WebGL'
                : INITIAL_DEVICE_SPEC.tier === 'ultra-low'
                  ? 'Máy yếu / ĐT cũ'
                  : INITIAL_DEVICE_SPEC.tier === 'low'
                    ? 'Cấu hình nhẹ'
                    : 'Đủ chuẩn 3D'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {(
              [
                ['canvas2d', '2D · Ko WebGL'],
                ['ultralow', 'Mali ≤T830'],
                ['win7', 'Win 7 · FPS Cao'],
                ['performance', 'Mượt (FPS)'],
                ['balanced', 'Cân bằng'],
                ['ue5', 'UE5 / Lumen'],
                ['ultra64x', '64x + DLSS 5'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-preset={key}
                data-testid={`preset-btn-${key}`}
                onClick={() => onChange(applyQualityPreset(settings, key))}
                className={`rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
                  settings.preset === key
                    ? 'border-[#eed796] bg-[#eed796] text-[#182419]'
                    : key === 'canvas2d'
                      ? 'border-[#9adcf0]/35 bg-[#122429] text-[#bdeeff] hover:bg-[#19333a]'
                      : 'border-white/15 bg-white/6 text-[#ebe4d3] hover:bg-white/12'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {settings.preset === 'canvas2d' && (
            <p className="mt-1.5 text-[11px] text-[#9adcf0]">
              Chế độ Bản đồ 2D siêu mượt: chạy bằng Canvas 2D, <b>không cần WebGL</b>, chơi chung phòng đầy đủ trên điện thoại cũ, Win 7, máy không driver GPU.
            </p>
          )}
          {settings.preset === 'ultralow' && (
            <p className="mt-1.5 text-[11px] text-[#a8cf8c]">
              Tối ưu cực mạnh cho <b>Mali-T830 trở xuống / ĐT cũ</b>: render 0.4×–0.45×, tắt tone mapping/bóng đổ/blur/hạt/cỏ phụ, thu gọn tầm nhìn sương mù, texture 128px và khóa nhịp ~30 FPS để máy mát và mượt.
            </p>
          )}
          {settings.preset === 'win7' && (
            <p className="mt-1.5 text-[11px] text-[#a8cf8c]">
              Chế độ phòng Tin học Win 7: tắt bóng đổ &amp; hậu kỳ, giảm đa giác nước/địa hình để giữ FPS cao.
            </p>
          )}
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#121c13] px-3 py-2 text-[11px]">
            <span className="text-[#ded6c4]">
              Tự hạ đồ họa khi máy tụt dưới 20 FPS (chống lag 1 FPS)
            </span>
            <button
              type="button"
              data-testid="auto-quality-toggle"
              onClick={() => updateField('autoQuality', !settings.autoQuality)}
              className={`shrink-0 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                settings.autoQuality
                  ? 'bg-[#a8cf8c] text-[#142215]'
                  : 'bg-white/10 text-[#ebe4d3] hover:bg-white/16'
              }`}
            >
              {settings.autoQuality ? 'Đang BẬT' : 'Đang TẮT'}
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          {/* 4 Atmospheric Worlds */}
          <div className="rounded-xl border border-white/10 bg-white/4 p-3">
            <div className="font-semibold text-[#f7f2e4] flex items-center gap-1.5">
              <Sun className="h-3.5 w-3.5 text-[#eed796]" />
              Bầu không khí thế giới (4 thời điểm)
            </div>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  ['morning', 'Ban Mai'],
                  ['afternoon', 'Rừng Chiều'],
                  ['sunset', 'Hoàng Hôn'],
                  ['night', 'Đêm Đom Đóm'],
                ] as const
              ).map(([atm, label]) => (
                <button
                  key={atm}
                  type="button"
                  onClick={() => updateField('atmosphere', atm)}
                  className={`rounded-lg border py-1.5 px-2 font-medium transition-colors ${
                    settings.atmosphere === atm
                      ? 'border-[#eed796] bg-[#eed796] text-[#182419]'
                      : 'border-white/15 bg-white/6 text-[#e4decb] hover:bg-white/12'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Mode + Motion Blur */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-white/4 p-3">
              <div className="font-semibold text-[#f7f2e4] flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5 text-[#9adcf0]" />
                Góc nhìn [F5 / Tab]
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['fps', 'Góc 1'],
                    ['tps-near', 'Vai 3'],
                    ['tps-wide', 'Xa 3'],
                  ] as const
                ).map(([cm, label]) => (
                  <button
                    key={cm}
                    type="button"
                    onClick={() => updateField('cameraMode', cm)}
                    className={`rounded-md border py-1.5 font-medium transition-colors ${
                      settings.cameraMode === cm
                        ? 'border-[#9adcf0] bg-[#9adcf0] text-[#132227]'
                        : 'border-white/15 bg-white/6 text-[#e4decb] hover:bg-white/12'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/4 p-3">
              <div className="font-semibold text-[#f7f2e4] flex items-center gap-1.5">
                <Wind className="h-3.5 w-3.5 text-[#eed796]" />
                Motion Blur (Mờ chuyển động)
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['off', 'Tắt'],
                    ['light', 'Nhẹ'],
                    ['strong', 'Mạnh'],
                  ] as const
                ).map(([mb, label]) => (
                  <button
                    key={mb}
                    type="button"
                    onClick={() => updateField('motionBlur', mb)}
                    className={`rounded-md border py-1.5 font-medium transition-colors ${
                      settings.motionBlur === mb
                        ? 'border-[#eed796] bg-[#eed796] text-[#182419]'
                        : 'border-white/15 bg-white/6 text-[#e4decb] hover:bg-white/12'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Lighting Engine Mode */}
          <div className="rounded-xl border border-white/10 bg-white/4 p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[#f7f2e4] flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#eed796]" />
                  Bộ ánh sáng WebGL (UE5 / Lumen Style)
                </div>
                <div className="text-[11px] text-[#bfb8a5] mt-0.5">
                  Ánh sáng dội ấm-lạnh, chiều sâu điện ảnh & Bloom
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...settings,
                    lightingEngine: settings.lightingEngine === 'ue5' ? 'standard' : 'ue5',
                    bloomEnabled: settings.lightingEngine !== 'ue5',
                  })
                }
                className={`shrink-0 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  settings.lightingEngine === 'ue5'
                    ? 'bg-[#eed796] text-[#182419]'
                    : 'bg-white/10 text-[#ebe4d3] hover:bg-white/16'
                }`}
              >
                {settings.lightingEngine === 'ue5' ? 'UE5 Style: BẬT' : 'Chuẩn WebGL'}
              </button>
            </div>
          </div>

          {/* DLSS-Style Upscaling & Render Scale */}
          <div className="rounded-xl border border-white/10 bg-white/4 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#f7f2e4]">
                Tỷ lệ Render &amp; Upscale (0.4× cho máy rất yếu)
              </span>
              <span className="font-mono-key text-[#eed796]">{settings.renderScale}×</span>
            </div>
            <div className="mt-2 grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {([0.4, 0.5, 0.65, 0.75, 1, 1.5, 2] as const).map((scale) => (
                <button
                  key={scale}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...settings,
                      renderScale: scale,
                      dlssMode:
                        scale <= 0.75 ? 'balanced' : scale === 1 ? 'quality' : 'dlss5',
                    })
                  }
                  className={`rounded-md border py-1.5 font-mono-key font-semibold transition-colors ${
                    settings.renderScale === scale
                      ? 'border-[#9adcf0] bg-[#9adcf0] text-[#132227]'
                      : 'border-white/15 bg-white/6 text-[#e4decb] hover:bg-white/12'
                  }`}
                >
                  {scale}×
                </button>
              ))}
            </div>
          </div>

          {/* Texture Quality */}
          <div className="rounded-xl border border-white/10 bg-white/4 p-3">
            <div className="font-semibold text-[#f7f2e4]">
              Độ nét Texture &amp; Vỏ cây gỗ
            </div>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  ['lite', 'Siêu nhẹ (128px)'],
                  ['standard', 'Chuẩn (256px)'],
                  ['high', 'Cao (1024px)'],
                  ['ultra64x', '64x Ultra (2048px)'],
                ] as const
              ).map(([q, label]) => (
                <button
                  key={q}
                  type="button"
                  data-testid={`tex-btn-${q}`}
                  onClick={() => updateField('textureQuality', q)}
                  className={`rounded-lg border py-1.5 px-2 font-medium transition-colors ${
                    settings.textureQuality === q
                      ? 'border-[#eed796] bg-[#eed796] text-[#182419]'
                      : 'border-white/15 bg-white/6 text-[#e4decb] hover:bg-white/12'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Shadow Resolution */}
          <div className="rounded-xl border border-white/10 bg-white/4 p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#f7f2e4]">Độ phân giải bóng đổ</span>
              <div className="flex items-center gap-1.5">
                {([0, 1024, 2048] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => updateField('shadowResolution', res)}
                    className={`rounded-md border px-2.5 py-1 font-mono-key font-semibold transition-colors ${
                      settings.shadowResolution === res
                        ? 'border-[#eed796] bg-[#eed796] text-[#182419]'
                        : 'border-white/15 bg-white/6 text-[#e4decb] hover:bg-white/12'
                    }`}
                  >
                    {res === 0 ? 'Tắt' : `${res}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Mobile Mode + Pointer Lock & Sensitivity */}
          <div className="rounded-xl border border-white/10 bg-white/4 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[#f7f2e4] flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-[#a8cf8c]" />
                  Chế độ cảm ứng Điện thoại (Joystick + Nút)
                </div>
                <div className="text-[11px] text-[#bfb8a5]">
                  Hiển thị cần điều khiển ảo & thao tác chạm màn hình
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateField('mobileControls', !settings.mobileControls)}
                className={`shrink-0 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  settings.mobileControls
                    ? 'bg-[#a8cf8c] text-[#142215]'
                    : 'bg-white/10 text-[#ebe4d3] hover:bg-white/16'
                }`}
              >
                {settings.mobileControls ? 'Đang BẬT' : 'Đang TẮT'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5">
              <div>
                <div className="font-semibold text-[#f7f2e4] flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#9adcf0]" />
                  Tự động khóa chuột khi click màn hình (FPS)
                </div>
                <div className="text-[11px] text-[#bfb8a5]">
                  Hoặc nhấn phím L bất cứ lúc nào (Esc để mở khóa)
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateField('pointerLockPreferred', !settings.pointerLockPreferred)
                }
                className={`shrink-0 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  settings.pointerLockPreferred
                    ? 'bg-[#9adcf0] text-[#132227]'
                    : 'bg-white/10 text-[#ebe4d3] hover:bg-white/16'
                }`}
              >
                {settings.pointerLockPreferred ? 'Đang BẬT' : 'Đang TẮT'}
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-[#cfc7b5]">
                <span>Độ nhạy xoay chuột / chạm</span>
                <span className="font-mono-key text-[#f7f2e4]">
                  {settings.mouseSensitivity.toFixed(1)}×
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={settings.mouseSensitivity}
                onChange={(e) =>
                  updateField('mouseSensitivity', Number.parseFloat(e.target.value))
                }
                className="mt-1 w-full accent-[#eed796]"
              />
            </div>
          </div>
        </div>
          </>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#eed796] px-5 py-2 text-xs font-semibold text-[#182419] hover:bg-[#f7e5b2] transition-colors"
          >
            Áp dụng & Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
