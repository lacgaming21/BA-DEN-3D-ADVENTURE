import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectLegacyOrOldMobileSpec,
  evaluateAdaptiveQuality,
  isSoftwareGlRenderer,
  stepDownRenderScale,
} from './deviceCompat';

test('detectLegacyOrOldMobileSpec flags very old Android and Mali GPUs as ultra-low', () => {
  const res = detectLegacyOrOldMobileSpec({
    userAgent:
      'Mozilla/5.0 (Linux; Android 7.1.1; SM-J250F) AppleWebKit/537.36 Chrome/89.0 Mobile Safari/537.36',
    hardwareConcurrency: 4,
    deviceMemory: 1.5,
  });
  assert.equal(res.tier, 'ultra-low');
  assert.equal(res.isOldMobile, true);
  assert.equal(res.isLegacyOs, true);

  const gpuRes = detectLegacyOrOldMobileSpec({
    userAgent:
      'Mozilla/5.0 (Linux; Android 11; Redmi 9A) AppleWebKit/537.36 Chrome/110.0 Mobile Safari/537.36',
    hardwareConcurrency: 4,
    deviceMemory: 4,
    gpuName: 'ARM Mali-G31',
  });
  assert.equal(gpuRes.tier, 'ultra-low');
  assert.equal(gpuRes.isWeakGpu, true);
});

test('detectLegacyOrOldMobileSpec flags old iOS devices accurately', () => {
  const oldIos = detectLegacyOrOldMobileSpec({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 12_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
    isCoarsePointer: true,
  });
  assert.equal(oldIos.tier, 'ultra-low');
  assert.equal(oldIos.isOldMobile, true);
  assert.equal(oldIos.isLegacyOs, true);

  const midIos = detectLegacyOrOldMobileSpec({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
    isCoarsePointer: true,
  });
  assert.equal(midIos.tier, 'low');
  assert.equal(midIos.isOldMobile, true);
});

test('detectLegacyOrOldMobileSpec flags Win 7 / Intel HD as low and modern RTX desktop as normal', () => {
  const win7 = detectLegacyOrOldMobileSpec({
    userAgent: 'Mozilla/5.0 (Windows NT 6.1; Win64; x64) Chrome/109.0.0.0 Safari/537.36',
    hardwareConcurrency: 4,
    deviceMemory: 8,
    gpuName: 'Intel(R) HD Graphics 4000',
  });
  assert.equal(win7.tier, 'low');
  assert.equal(win7.isLegacyOs, true);
  assert.equal(win7.isWeakGpu, true);

  const modern = detectLegacyOrOldMobileSpec({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
    hardwareConcurrency: 12,
    deviceMemory: 16,
    gpuName: 'ANGLE (NVIDIA GeForce RTX 3060 Direct3D11)',
  });
  assert.equal(modern.tier, 'normal');
  assert.equal(modern.isWeakGpu, false);
  assert.equal(modern.isOldMobile, false);
});

test('isSoftwareGlRenderer matches SwiftShader and llvmpipe', () => {
  assert.equal(isSoftwareGlRenderer('Google SwiftShader'), true);
  assert.equal(isSoftwareGlRenderer('llvmpipe (LLVM 15.0.7)'), true);
  assert.equal(isSoftwareGlRenderer('NVIDIA GeForce GTX 1650'), false);
});

test('stepDownRenderScale walks smoothly down to 0.4', () => {
  assert.equal(stepDownRenderScale(2), 1.5);
  assert.equal(stepDownRenderScale(1), 0.75);
  assert.equal(stepDownRenderScale(0.75), 0.65);
  assert.equal(stepDownRenderScale(0.65), 0.5);
  assert.equal(stepDownRenderScale(0.5), 0.4);
  assert.equal(stepDownRenderScale(0.4), 0.4);
});

test('evaluateAdaptiveQuality downgrades to ultralow, lowers scale, then suggests 2D', () => {
  // Never triggers on software GL
  const sw = evaluateAdaptiveQuality({
    avgFps: 3,
    currentScale: 1,
    lowFpsStreak: 5,
    isUltraLow: false,
    isSoftwareGl: true,
    autoQualityEnabled: true,
  });
  assert.equal(sw.action, 'none');

  // Triggers switch-ultralow after 3 consecutive lag samples
  const d1 = evaluateAdaptiveQuality({
    avgFps: 10,
    currentScale: 1,
    lowFpsStreak: 2,
    isUltraLow: false,
    isSoftwareGl: false,
    autoQualityEnabled: true,
  });
  assert.equal(d1.action, 'switch-ultralow');
  assert.equal(d1.nextScale, 0.5);

  // Already ultra-low at 0.5 -> lower to 0.4
  const d2 = evaluateAdaptiveQuality({
    avgFps: 8,
    currentScale: 0.5,
    lowFpsStreak: 2,
    isUltraLow: true,
    isSoftwareGl: false,
    autoQualityEnabled: true,
  });
  assert.equal(d2.action, 'lower-scale');
  assert.equal(d2.nextScale, 0.4);

  // Already at 0.4 and still <= 10 FPS -> suggest 2D Lite
  const d3 = evaluateAdaptiveQuality({
    avgFps: 2,
    currentScale: 0.4,
    lowFpsStreak: 2,
    isUltraLow: true,
    isSoftwareGl: false,
    autoQualityEnabled: true,
  });
  assert.equal(d3.action, 'suggest-2d');

  // Healthy FPS resets streak
  const ok = evaluateAdaptiveQuality({
    avgFps: 45,
    currentScale: 0.75,
    lowFpsStreak: 2,
    isUltraLow: false,
    isSoftwareGl: false,
    autoQualityEnabled: true,
  });
  assert.equal(ok.action, 'none');
  assert.equal(ok.nextStreak, 0);
});

test('Mali-T830 and below detection triggers extreme low-end optimizations', async () => {
  const {
    isLegacyMaliOrBelowRenderer,
    getOptimizedCameraFar,
    getOptimizedFrameIntervalMs,
    getOptimizedPixelRatio,
  } = await import('./deviceCompat');

  assert.equal(isLegacyMaliOrBelowRenderer('ARM Mali-T830 MP2'), true);
  assert.equal(isLegacyMaliOrBelowRenderer('Mali-T720'), true);
  assert.equal(isLegacyMaliOrBelowRenderer('Mali-400 MP'), true);
  assert.equal(isLegacyMaliOrBelowRenderer('Adreno (TM) 308'), true);
  assert.equal(isLegacyMaliOrBelowRenderer('PowerVR GE8320'), true);
  assert.equal(isLegacyMaliOrBelowRenderer('Mali-G78'), false);

  const spec = detectLegacyOrOldMobileSpec({
    userAgent: 'Mozilla/5.0 (Linux; Android 8.1.0; SM-J730G)',
    gpuName: 'ARM Mali-T830',
  });
  assert.equal(spec.tier, 'ultra-low');
  assert.equal(spec.isLegacyMali, true);
  assert.equal(getOptimizedFrameIntervalMs(true), 33);
  assert.equal(getOptimizedCameraFar({ isLegacyMali: true, isUltraLow: true, isLowSpec: true }), 132);
  assert.equal(getOptimizedPixelRatio(1, { isLegacyMali: true, isLowSpec: true, isSoftwareGl: false }), 0.45);
});
