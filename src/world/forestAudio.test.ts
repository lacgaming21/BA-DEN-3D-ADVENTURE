import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SOUND_PREFERENCES,
  canPlaySfx,
  clampWindVolume,
  computeWindFilterFrequency,
  computeWindTargetGain,
} from './forestAudio';

test('computeWindTargetGain respects windEnabled, volume bounds, profile, and altitude', () => {
  assert.equal(
    computeWindTargetGain({ ...DEFAULT_SOUND_PREFERENCES, windEnabled: false }, 500, 10),
    0,
  );
  assert.equal(
    computeWindTargetGain({ ...DEFAULT_SOUND_PREFERENCES, windVolume: 0 }, 500, 10),
    0,
  );

  const lowGain = computeWindTargetGain(
    { ...DEFAULT_SOUND_PREFERENCES, windProfile: 'breeze', windGustsEnabled: false, windVolume: 0.5 },
    35,
    0,
  );
  const summitGaleGain = computeWindTargetGain(
    { ...DEFAULT_SOUND_PREFERENCES, windProfile: 'gale', windGustsEnabled: true, windVolume: 1.0 },
    986,
    2.5,
  );
  assert.ok(lowGain > 0 && lowGain < summitGaleGain);
  assert.ok(summitGaleGain <= 0.45);
  assert.equal(clampWindVolume(-2), 0);
  assert.equal(clampWindVolume(4), 1);
});

test('computeWindFilterFrequency responds to altitude and gust toggle', () => {
  const staticFreq = computeWindFilterFrequency(
    { ...DEFAULT_SOUND_PREFERENCES, windGustsEnabled: false, windProfile: 'mountain' },
    986,
    12,
  );
  assert.equal(staticFreq, 340);

  const baseFreq = computeWindFilterFrequency(
    { ...DEFAULT_SOUND_PREFERENCES, windGustsEnabled: true, windProfile: 'mountain' },
    35,
    0,
  );
  const peakFreq = computeWindFilterFrequency(
    { ...DEFAULT_SOUND_PREFERENCES, windGustsEnabled: true, windProfile: 'mountain' },
    986,
    0,
  );
  assert.ok(peakFreq > baseFreq);
});

test('canPlaySfx gates audio cues on muted, paused, and sfxEnabled flags', () => {
  assert.equal(canPlaySfx(false, false, true), true);
  assert.equal(canPlaySfx(true, false, true), false);
  assert.equal(canPlaySfx(false, true, true), false);
  assert.equal(canPlaySfx(false, false, false), false);
});
