import type { GroundSurfaceType } from './forestMath';

export type WindProfile = 'breeze' | 'mountain' | 'gale';

export interface SoundPreferences {
  windEnabled: boolean;
  windVolume: number; // 0..1
  windGustsEnabled: boolean;
  windProfile: WindProfile;
  sfxEnabled: boolean;
}

export const DEFAULT_SOUND_PREFERENCES: SoundPreferences = {
  windEnabled: true,
  windVolume: 0.65,
  windGustsEnabled: true,
  windProfile: 'mountain',
  sfxEnabled: true,
};

export function clampWindVolume(raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_SOUND_PREFERENCES.windVolume;
  return Math.max(0, Math.min(1, raw));
}

export function computeWindTargetGain(
  prefs: SoundPreferences,
  altitudeMeters: number,
  nowSec: number,
): number {
  if (!prefs.windEnabled) return 0;
  const vol = clampWindVolume(prefs.windVolume);
  if (vol <= 0.001) return 0;

  const profileMultiplier =
    prefs.windProfile === 'breeze' ? 0.68 : prefs.windProfile === 'gale' ? 1.32 : 1.0;
  const altRatio = Math.max(0, Math.min(1, (altitudeMeters - 35) / 951));
  const altitudeBoost = prefs.windGustsEnabled ? 0.88 + altRatio * 0.42 : 1.0;
  const gustWave = prefs.windGustsEnabled
    ? 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(nowSec * 0.55 + Math.sin(nowSec * 0.21) * 1.4))
    : 1.0;

  return Math.min(0.45, vol * 0.26 * profileMultiplier * altitudeBoost * gustWave);
}

export function computeWindFilterFrequency(
  prefs: SoundPreferences,
  altitudeMeters: number,
  nowSec: number,
): number {
  const baseFreq =
    prefs.windProfile === 'breeze' ? 250 : prefs.windProfile === 'gale' ? 510 : 340;
  if (!prefs.windGustsEnabled) {
    return baseFreq;
  }
  const altRatio = Math.max(0, Math.min(1, (altitudeMeters - 35) / 951));
  const gustSweep = 0.5 + 0.5 * Math.sin(nowSec * 0.48 + 0.7);
  return Math.round(baseFreq + altRatio * 240 + gustSweep * 190);
}

export function canPlaySfx(
  muted: boolean,
  paused: boolean,
  sfxEnabled: boolean,
): boolean {
  return !muted && !paused && sfxEnabled;
}

export class ForestAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private breezeGain: GainNode | null = null;
  private breezeFilter: BiquadFilterNode | null = null;
  private muted = false;
  private paused = false;
  private prefs: SoundPreferences = { ...DEFAULT_SOUND_PREFERENCES };
  private lastAltitudeMeters = 35;
  private lastWindSyncSec = -1;
  private lastStepMilestone = 0;
  private nextChirpTime = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.syncMasterGain();
  }

  public setSoundPreferences(next: Partial<SoundPreferences>): void {
    this.prefs = {
      windEnabled: next.windEnabled ?? this.prefs.windEnabled,
      windVolume:
        next.windVolume !== undefined ? clampWindVolume(next.windVolume) : this.prefs.windVolume,
      windGustsEnabled: next.windGustsEnabled ?? this.prefs.windGustsEnabled,
      windProfile: next.windProfile ?? this.prefs.windProfile,
      sfxEnabled: next.sfxEnabled ?? this.prefs.sfxEnabled,
    };
    this.syncWindNodes(this.lastAltitudeMeters, this.lastWindSyncSec >= 0 ? this.lastWindSyncSec : 0);
  }

  private syncMasterGain(): void {
    if (this.masterGain && this.ctx) {
      const target = this.muted || this.paused ? 0 : 0.38;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  private syncWindNodes(altitudeMeters: number, nowSec: number): void {
    if (!this.ctx || !this.breezeGain || !this.breezeFilter) return;
    const targetGain = computeWindTargetGain(this.prefs, altitudeMeters, nowSec);
    const targetFreq = computeWindFilterFrequency(this.prefs, altitudeMeters, nowSec);
    this.breezeGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.08);
    this.breezeFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.12);
  }

  public updateWind(altitudeMeters: number, nowSec: number): void {
    this.lastAltitudeMeters = altitudeMeters;
    if (
      !this.ctx ||
      !this.breezeGain ||
      !this.breezeFilter ||
      this.muted ||
      this.paused ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    if (this.lastWindSyncSec >= 0 && nowSec - this.lastWindSyncSec < 0.1) {
      return;
    }
    this.lastWindSyncSec = nowSec;
    this.syncWindNodes(altitudeMeters, nowSec);
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted || this.paused ? 0 : 0.38;
      this.masterGain.connect(this.ctx.destination);

      this.startAmbientBreeze();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private startAmbientBreeze(): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.25;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    this.breezeFilter = this.ctx.createBiquadFilter();
    this.breezeFilter.type = 'lowpass';
    this.breezeFilter.frequency.value = computeWindFilterFrequency(
      this.prefs,
      this.lastAltitudeMeters,
      0,
    );

    this.breezeGain = this.ctx.createGain();
    this.breezeGain.gain.value = computeWindTargetGain(
      this.prefs,
      this.lastAltitudeMeters,
      0,
    );

    noise.connect(this.breezeFilter);
    this.breezeFilter.connect(this.breezeGain);
    this.breezeGain.connect(this.masterGain);
    noise.start();
  }

  public updateFootstepsAndBirds(
    stepDistance: number,
    grounded: boolean,
    surface: GroundSurfaceType,
    nowSec: number,
  ): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }

    const stepStride = surface === 'water' ? 1.45 : 1.75;
    if ((grounded || surface === 'water') && stepDistance - this.lastStepMilestone >= stepStride) {
      this.lastStepMilestone = stepDistance;
      this.playSurfaceStep(surface);
    }

    if (nowSec > this.nextChirpTime) {
      this.nextChirpTime = nowSec + 3.5 + Math.random() * 5.0;
      this.playSoftBirdChirp();
    }
  }

  private playSurfaceStep(surface: GroundSurfaceType): void {
    if (!this.ctx || !this.masterGain || !this.prefs.sfxEnabled) return;
    if (surface === 'water') {
      this.playWaterSplash(0.08);
      return;
    }

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = surface === 'wood' ? 'sine' : 'triangle';
    const baseFreq =
      surface === 'wood'
        ? 145 * (0.94 + Math.random() * 0.12)
        : surface === 'stone'
          ? 185 * (0.94 + Math.random() * 0.12)
          : 105 * (0.92 + Math.random() * 0.16);
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, t + 0.08);

    gain.gain.setValueAtTime(surface === 'wood' ? 0.1 : 0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playWaterSplash(volume = 0.16): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.22);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, t);
    filter.frequency.exponentialRampToValueAtTime(380, t + 0.2);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
  }

  public playJump(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(290, t + 0.12);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playLanding(surface: GroundSurfaceType): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    if (surface === 'water') {
      this.playWaterSplash(0.2);
      return;
    }
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = surface === 'wood' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(surface === 'wood' ? 128 : 92, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  private playSoftBirdChirp(): void {
    if (!this.ctx || !this.masterGain || !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled)) return;
    const t = this.ctx.currentTime;
    const notes = [1760, 1975, 2217, 2637];
    const startFreq = notes[Math.floor(Math.random() * notes.length)];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.18, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.94, t + 0.16);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.032, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playAnimalSound(species: 'dog' | 'cat' | 'fox' | 'tiger' | 'deer' | 'rabbit', action: 'pet' | 'feed'): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (species === 'dog') {
      osc.type = 'triangle';
      const base = action === 'pet' ? 320 : 280;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(base * 0.85, t + 0.14);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    } else if (species === 'cat') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(760, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(480, t + 0.24);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    } else if (species === 'tiger') {
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      osc.frequency.setValueAtTime(115, t);
      osc.frequency.exponentialRampToValueAtTime(84, t + 0.28);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.32);
      return;
    } else if (species === 'fox') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680, t);
      osc.frequency.exponentialRampToValueAtTime(980, t + 0.07);
      osc.frequency.exponentialRampToValueAtTime(720, t + 0.15);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(action === 'pet' ? 880 : 740, t);
      osc.frequency.exponentialRampToValueAtTime(1060, t + 0.1);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    }

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  public playThrow(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.11);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  public playImpact(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(155, t);
    osc.frequency.exponentialRampToValueAtTime(65, t + 0.08);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playRockBonk(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    // Playful hollow cartoon bonk + bright ding
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(240, t);
    thud.frequency.exponentialRampToValueAtTime(95, t + 0.11);
    thudGain.gain.setValueAtTime(0.16, t);
    thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(t);
    thud.stop(t + 0.14);

    const ding = this.ctx.createOscillator();
    const dingGain = this.ctx.createGain();
    ding.type = 'sine';
    ding.frequency.setValueAtTime(660, t + 0.02);
    ding.frequency.exponentialRampToValueAtTime(880, t + 0.12);
    dingGain.gain.setValueAtTime(0.08, t + 0.02);
    dingGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    ding.connect(dingGain);
    dingGain.connect(this.masterGain);
    ding.start(t + 0.02);
    ding.stop(t + 0.17);
  }

  private lastVehicleTick = 0;
  public updateVehicleHum(speed: number, riding: boolean, nowSec: number): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    if (!riding || speed < 0.8) return;
    if (nowSec - this.lastVehicleTick < 0.18) return;
    this.lastVehicleTick = nowSec;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(58 + speed * 2.2, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.032, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  public playBagAdd(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(780, t + 0.08);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playEatCrunch(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    // Two soft crunch bursts + warm chime
    for (let i = 0; i < 2; i += 1) {
      const bt = t + i * 0.13;
      const bufLen = Math.floor(this.ctx.sampleRate * 0.065);
      const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < bufLen; j += 1) {
        data[j] = (Math.random() * 2 - 1) * (1 - j / bufLen);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100 + i * 280;
      filter.Q.value = 1.6;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.11, bt);
      gain.gain.exponentialRampToValueAtTime(0.001, bt + 0.065);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(bt);
    }
    const chime = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(587, t + 0.22);
    chime.frequency.exponentialRampToValueAtTime(880, t + 0.36);
    cg.gain.setValueAtTime(0.001, t + 0.22);
    cg.gain.linearRampToValueAtTime(0.065, t + 0.24);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    chime.connect(cg);
    cg.connect(this.masterGain);
    chime.start(t + 0.22);
    chime.stop(t + 0.44);
  }

  public playDrinkSip(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !canPlaySfx(this.muted, this.paused, this.prefs.sfxEnabled) ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    // Rising liquid bubble gulps
    [0, 0.14, 0.26].forEach((off, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      const base = 320 + idx * 120;
      osc.frequency.setValueAtTime(base, t + off);
      osc.frequency.exponentialRampToValueAtTime(base * 1.9, t + off + 0.09);
      gain.gain.setValueAtTime(0.001, t + off);
      gain.gain.linearRampToValueAtTime(0.09, t + off + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + off + 0.11);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t + off);
      osc.stop(t + off + 0.12);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.breezeGain = null;
      this.breezeFilter = null;
    }
  }
}
