export type DevicePerformanceTier = 'normal' | 'low' | 'ultra-low';

export interface DeviceSpecInput {
  userAgent: string;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  gpuName?: string;
  isCoarsePointer?: boolean;
}

export interface DeviceSpecResult {
  tier: DevicePerformanceTier;
  isOldMobile: boolean;
  isLegacyOs: boolean;
  isSoftwareGl: boolean;
  isWeakGpu: boolean;
  isLegacyMali: boolean;
  reason: string;
}

export type SupportedRenderScale = 0.4 | 0.5 | 0.65 | 0.75 | 1 | 1.5 | 2;

export const RENDER_SCALE_LADDER: readonly SupportedRenderScale[] = [
  0.4,
  0.5,
  0.65,
  0.75,
  1,
  1.5,
  2,
];

const SOFTWARE_GL_RE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;
const LEGACY_WINDOWS_RE = /Windows NT (?:5\.|6\.[0123])/i;
const LEGACY_MAC_RE = /Mac OS X 10_(?:[0-9]|1[0-3])(?:_|\b)/i;
const MOBILE_RE = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|UCBrowser|KaiOS/i;
const OLD_ANDROID_RE = /Android\s*(?:[2-9]|10)(?:\.|\b|;)/i;
const VERY_OLD_ANDROID_RE = /Android\s*(?:[2-8])(?:\.|\b|;)/i;
const OLD_IOS_RE = /(?:OS|iPhone OS|CPU OS)\s*(?:[7-9]|1[0-4])_/i;
const VERY_OLD_IOS_RE = /(?:OS|iPhone OS|CPU OS)\s*(?:[7-9]|1[0-2])_/i;
const LEGACY_MOBILE_BROWSER_RE = /Opera Mini|UCBrowser|KaiOS|armv7|wv\)|Kindle|PlayBook|BB10/i;
const LEGACY_MALI_OR_BELOW_RE =
  /Mali-4\d\d|Mali-T(?:4\d\d|6\d\d|7\d\d|8[0-3]\d)|Mali-G31|Adreno\s*(?:\(TM\)\s*)?(?:2\d\d|3\d\d|40\d|50[4-6])|PowerVR\s*(?:SGX|GE81\d\d|GE830\d|GE8320)|Vivante|VideoCore/i;
const WEAK_MOBILE_GPU_RE =
  /Mali-4\d\d|Mali-T\d+|Mali-G3\d|Mali-G5[12]|Adreno\s*\(TM\)\s*[2345]\d\d|Adreno\s*[2345]\d\d|PowerVR|SGX\d*|GE8\d+|Vivante|VideoCore|Immersion|Tegra|Apple A(?:[5-9]|10)\b/i;
const WEAK_DESKTOP_GPU_RE =
  /Intel\(R\) HD|Intel\(R\) G41|Intel\(R\) Q45|Intel\(R\) G33|Intel\(R\) Graphics|GMA|GeForce (?:210|610|710|730|[89]\d{3})|Radeon HD [2-6]\d{3}|Direct3D9|Microsoft Basic/i;

export function isSoftwareGlRenderer(gpuName: string): boolean {
  return SOFTWARE_GL_RE.test(gpuName || '');
}

export function isLegacyMaliOrBelowRenderer(gpuName: string): boolean {
  return LEGACY_MALI_OR_BELOW_RE.test(gpuName || '');
}

export function getOptimizedFrameIntervalMs(isLegacyMali: boolean): number {
  return isLegacyMali ? 33 : 0; // Cap ~30 FPS on Mali-T830/older to prevent thermal stall & context loss
}

export function getOptimizedCameraFar(opts: {
  isLegacyMali: boolean;
  isUltraLow: boolean;
  isLowSpec: boolean;
}): number {
  if (opts.isLegacyMali) return 132;
  if (opts.isUltraLow) return 165;
  if (opts.isLowSpec) return 250;
  return 520;
}

export function getOptimizedPixelRatio(
  renderScale: number,
  opts: { isLegacyMali: boolean; isLowSpec: boolean; isSoftwareGl: boolean },
): number {
  if (opts.isLegacyMali) return Math.min(0.45, Math.max(0.32, renderScale));
  if (opts.isSoftwareGl || opts.isLowSpec) return Math.min(1, renderScale);
  return Math.min(2.2, renderScale);
}

export function detectLegacyOrOldMobileSpec(input: DeviceSpecInput): DeviceSpecResult {
  const ua = input.userAgent || '';
  const gpuName = input.gpuName || '';
  const cores = typeof input.hardwareConcurrency === 'number' ? input.hardwareConcurrency : undefined;
  const mem = typeof input.deviceMemory === 'number' ? input.deviceMemory : undefined;

  const isMobile = MOBILE_RE.test(ua) || Boolean(input.isCoarsePointer);
  const isSoftwareGl = isSoftwareGlRenderer(gpuName);
  const isLegacyWindows = LEGACY_WINDOWS_RE.test(ua);
  const isLegacyMac = LEGACY_MAC_RE.test(ua);
  const isOldAndroid = OLD_ANDROID_RE.test(ua);
  const isVeryOldAndroid = VERY_OLD_ANDROID_RE.test(ua);
  const isOldIos = OLD_IOS_RE.test(ua);
  const isVeryOldIos = VERY_OLD_IOS_RE.test(ua);
  const isLegacyMobileBrowser = LEGACY_MOBILE_BROWSER_RE.test(ua);
  const isLegacyMali = isLegacyMaliOrBelowRenderer(gpuName);
  const isWeakMobileGpu = isLegacyMali || WEAK_MOBILE_GPU_RE.test(gpuName);
  const isWeakDesktopGpu = WEAK_DESKTOP_GPU_RE.test(gpuName);

  const isLegacyOs = isLegacyWindows || isLegacyMac || isOldAndroid || isOldIos || isLegacyMobileBrowser;
  const isWeakGpu = isSoftwareGl || isWeakMobileGpu || isWeakDesktopGpu;

  const veryLowRam = typeof mem === 'number' && mem <= 2;
  const lowRam = typeof mem === 'number' && mem <= 4;
  const veryLowCores = typeof cores === 'number' && cores <= 2;
  const lowMobileCores = isMobile && typeof cores === 'number' && cores <= 4;

  const isOldMobile =
    isOldAndroid ||
    isOldIos ||
    isLegacyMobileBrowser ||
    isWeakMobileGpu ||
    (isMobile && (veryLowRam || lowMobileCores));

  // Ultra-low tier for very old phones, tiny RAM, Mali-T830 & below, or legacy mobile GPUs so players stay smooth
  if (
    isVeryOldAndroid ||
    isVeryOldIos ||
    isLegacyMobileBrowser ||
    isLegacyMali ||
    isWeakMobileGpu ||
    (isMobile && veryLowRam) ||
    (veryLowRam && veryLowCores)
  ) {
    return {
      tier: 'ultra-low',
      isOldMobile: true,
      isLegacyOs,
      isSoftwareGl,
      isWeakGpu,
      isLegacyMali,
      reason: isLegacyMali
        ? 'Phát hiện GPU Mali-T830 trở xuống · Đã bật chế độ Siêu tối ưu'
        : isWeakMobileGpu
          ? 'Phát hiện GPU điện thoại đời cũ'
          : veryLowRam
            ? 'Bộ nhớ RAM thấp (≤ 2GB)'
            : 'Điện thoại / hệ điều hành đời cũ',
    };
  }

  // Low tier for Windows 7/8, older Android/iOS, low-RAM PCs, weak integrated GPUs, or software GL
  if (
    isOldMobile ||
    isLegacyOs ||
    isWeakDesktopGpu ||
    isSoftwareGl ||
    veryLowCores ||
    lowRam
  ) {
    return {
      tier: 'low',
      isOldMobile,
      isLegacyOs,
      isSoftwareGl,
      isWeakGpu,
      isLegacyMali: false,
      reason: isLegacyWindows
        ? 'Windows 7 / 8 hoặc máy cấu hình nhẹ'
        : isOldMobile
          ? 'Điện thoại cấu hình nhẹ'
          : isWeakDesktopGpu
            ? 'Card đồ họa tích hợp / đời cũ'
            : 'CPU / RAM hạn chế',
    };
  }

  return {
    tier: 'normal',
    isOldMobile: false,
    isLegacyOs: false,
    isSoftwareGl: false,
    isWeakGpu: false,
    isLegacyMali: false,
    reason: 'Thiết bị đáp ứng tốt đồ họa 3D',
  };
}

export function stepDownRenderScale(currentScale: SupportedRenderScale): SupportedRenderScale {
  let idx = RENDER_SCALE_LADDER.indexOf(currentScale);
  if (idx === -1) {
    idx = RENDER_SCALE_LADDER.findIndex((s) => s >= currentScale);
    if (idx === -1) idx = RENDER_SCALE_LADDER.length - 1;
  }
  if (idx <= 0) return RENDER_SCALE_LADDER[0];
  return RENDER_SCALE_LADDER[idx - 1];
}

export interface AdaptiveQualityInput {
  avgFps: number;
  currentScale: SupportedRenderScale;
  lowFpsStreak: number;
  isUltraLow: boolean;
  isSoftwareGl: boolean;
  autoQualityEnabled: boolean;
}

export interface AdaptiveQualityDecision {
  nextStreak: number;
  action: 'none' | 'lower-scale' | 'switch-ultralow' | 'suggest-2d';
  nextScale: SupportedRenderScale;
}

export function evaluateAdaptiveQuality(input: AdaptiveQualityInput): AdaptiveQualityDecision {
  if (!input.autoQualityEnabled || input.isSoftwareGl) {
    return { nextStreak: 0, action: 'none', nextScale: input.currentScale };
  }

  // Healthy frame rate resets streak
  if (input.avgFps >= 20) {
    return { nextStreak: 0, action: 'none', nextScale: input.currentScale };
  }

  const nextStreak = input.lowFpsStreak + 1;
  if (nextStreak < 3) {
    return { nextStreak, action: 'none', nextScale: input.currentScale };
  }

  // Persistent lag (< 20 FPS for ~1.5s+)
  if (!input.isUltraLow) {
    return {
      nextStreak: 0,
      action: 'switch-ultralow',
      nextScale: Math.min(input.currentScale, 0.5) as SupportedRenderScale,
    };
  }

  const lowered = stepDownRenderScale(input.currentScale);
  if (lowered < input.currentScale) {
    return {
      nextStreak: 0,
      action: 'lower-scale',
      nextScale: lowered,
    };
  }

  // Already at lowest 3D settings and still severely lagging (< 10 FPS)
  if (input.avgFps <= 10) {
    return {
      nextStreak: 0,
      action: 'suggest-2d',
      nextScale: input.currentScale,
    };
  }

  return { nextStreak: 2, action: 'none', nextScale: input.currentScale };
}

export function probeWebGLSupport(): {
  available: boolean;
  gpuName: string;
  isSoftwareGl: boolean;
} {
  if (typeof document === 'undefined') {
    return { available: false, gpuName: 'No DOM', isSoftwareGl: false };
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) as WebGLRenderingContext | null) ||
      (probeCanvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { available: false, gpuName: 'Không có WebGL (2D Canvas)', isSoftwareGl: false };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuName = String(gl.getParameter(param) ?? 'WebGL GPU');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {
      available: true,
      gpuName,
      isSoftwareGl: isSoftwareGlRenderer(gpuName),
    };
  } catch {
    return { available: false, gpuName: 'Không hỗ trợ WebGL (2D Canvas)', isSoftwareGl: false };
  }
}

export function getBrowserDeviceSpec(): DeviceSpecResult {
  if (typeof navigator === 'undefined') {
    return {
      tier: 'normal',
      isOldMobile: false,
      isLegacyOs: false,
      isSoftwareGl: false,
      isWeakGpu: false,
      isLegacyMali: false,
      reason: 'SSR',
    };
  }
  const navMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const coarse =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)')?.matches === true;
  return detectLegacyOrOldMobileSpec({
    userAgent: navigator.userAgent || '',
    hardwareConcurrency:
      typeof navigator.hardwareConcurrency === 'number'
        ? navigator.hardwareConcurrency
        : undefined,
    deviceMemory: typeof navMem === 'number' ? navMem : undefined,
    isCoarsePointer: coarse,
  });
}
