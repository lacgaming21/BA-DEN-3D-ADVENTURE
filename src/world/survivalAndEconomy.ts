export type DayPeriodVi = 'Sáng' | 'Trưa' | 'Chiều' | 'Tối';

export const MINUTES_PER_DAY = 1440;
/** ~3 game minutes per real second => full 24h cycle in ~8 minutes */
export const DEFAULT_CLOCK_MINUTES_PER_SEC = 3.0;
export const KNOCKOUT_RESPAWN_FEE_VND = 200_000;

export interface SurvivalState {
  hp: number;
  hunger: number;
  thirst: number;
  money: number;
  timeOfDayMinutes: number;
  dayNumber: number;
}

export interface SurvivalStepInput {
  dt: number;
  moving: boolean;
  sprinting: boolean;
  climbing: boolean;
  ridingVehicle: boolean;
  inCableCar: boolean;
  paused: boolean;
}

export interface SurvivalStepResult {
  next: SurvivalState;
  knockedOut: boolean;
  warning: 'none' | 'hungry' | 'thirsty' | 'both';
}

export function clamp100(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

export function wrapMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 450;
  return ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

export function getTimePeriod(timeOfDayMinutes: number): DayPeriodVi {
  const m = wrapMinutes(timeOfDayMinutes);
  const hour = Math.floor(m / 60);
  if (hour >= 5 && hour < 11) return 'Sáng';
  if (hour >= 11 && hour < 14) return 'Trưa';
  if (hour >= 14 && hour < 18) return 'Chiều';
  return 'Tối';
}

export function formatClockHHMM(timeOfDayMinutes: number): string {
  const m = Math.floor(wrapMinutes(timeOfDayMinutes));
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatTimePeriodVi(timeOfDayMinutes: number): string {
  return `${formatClockHHMM(timeOfDayMinutes)} · ${getTimePeriod(timeOfDayMinutes)}`;
}

export function advanceDayClock(
  timeOfDayMinutes: number,
  dayNumber: number,
  deltaMinutes: number,
): { timeOfDayMinutes: number; dayNumber: number } {
  const total = timeOfDayMinutes + deltaMinutes;
  const wrapped = wrapMinutes(total);
  const extraDays = total >= MINUTES_PER_DAY ? Math.floor(total / MINUTES_PER_DAY) : 0;
  return {
    timeOfDayMinutes: wrapped,
    dayNumber: Math.max(1, dayNumber + extraDays),
  };
}

/**
 * Steps survival stats and day/night clock smoothly.
 * Moving, sprinting, and climbing drain hunger & thirst faster.
 * When hunger or thirst hits 0, HP drains until knockout.
 */
export function stepSurvivalAndClock(
  state: SurvivalState,
  input: SurvivalStepInput,
  clockMinutesPerSec: number = DEFAULT_CLOCK_MINUTES_PER_SEC,
): SurvivalStepResult {
  if (input.paused || input.dt <= 0) {
    return { next: state, knockedOut: false, warning: 'none' };
  }
  const dt = Math.min(input.dt, 0.25);
  const clock = advanceDayClock(state.timeOfDayMinutes, state.dayNumber, dt * clockMinutesPerSec);

  const effortMult = input.inCableCar
    ? 0.25
    : input.ridingVehicle
      ? 0.45
      : input.moving
        ? (input.sprinting ? 2.2 : 1.35) + (input.climbing ? 0.65 : 0)
        : 0.35;

  // Base drain tuned so players experience survival gently (~8–15 min active before needing snacks/water)
  const hungerDrain = 0.26 * effortMult * dt;
  const thirstDrain = 0.38 * effortMult * dt;

  const hunger = clamp100(state.hunger - hungerDrain);
  const thirst = clamp100(state.thirst - thirstDrain);

  const isHungry = hunger <= 0.01;
  const isThirsty = thirst <= 0.01;

  let hpDrain = 0;
  if (isHungry) hpDrain += 1.6 * dt;
  if (isThirsty) hpDrain += 2.2 * dt;

  let hp = state.hp;
  if (hpDrain > 0) {
    hp = clamp100(state.hp - hpDrain);
  } else if (hunger >= 75 && thirst >= 75 && hp < 100) {
    // Gentle passive recovery when well fed & hydrated
    hp = clamp100(state.hp + 0.35 * dt);
  }

  const warning: SurvivalStepResult['warning'] =
    isHungry && isThirsty ? 'both' : isHungry ? 'hungry' : isThirsty ? 'thirsty' : 'none';

  return {
    next: {
      ...state,
      hp,
      hunger,
      thirst,
      timeOfDayMinutes: clock.timeOfDayMinutes,
      dayNumber: clock.dayNumber,
    },
    knockedOut: hp <= 0.01,
    warning,
  };
}

export function applyKnockoutRespawn(state: SurvivalState): {
  next: SurvivalState;
  feePaid: number;
} {
  const feePaid = Math.min(state.money, KNOCKOUT_RESPAWN_FEE_VND);
  return {
    next: {
      ...state,
      money: Math.max(0, state.money - feePaid),
      hp: 100,
      hunger: Math.max(state.hunger, 65),
      thirst: Math.max(state.thirst, 65),
    },
    feePaid,
  };
}

export interface ServiceEffect {
  costVnd: number;
  hpDelta?: number;
  hungerDelta?: number;
  thirstDelta?: number;
  setFullHp?: boolean;
  setFullThirst?: boolean;
  advanceToMinutes?: number;
  advanceDayIfNeeded?: boolean;
}

export interface ServicePurchaseResult {
  ok: boolean;
  reason?: string;
  next: SurvivalState;
}

export function applyServicePurchase(
  state: SurvivalState,
  effect: ServiceEffect,
): ServicePurchaseResult {
  if (state.money < effect.costVnd) {
    return {
      ok: false,
      reason: 'Không đủ tiền để sử dụng dịch vụ này.',
      next: state,
    };
  }
  let hp = state.hp;
  let hunger = state.hunger;
  let thirst = state.thirst;
  let timeOfDayMinutes = state.timeOfDayMinutes;
  let dayNumber = state.dayNumber;

  if (effect.setFullHp) hp = 100;
  else if (effect.hpDelta) hp = clamp100(hp + effect.hpDelta);

  if (effect.hungerDelta) hunger = clamp100(hunger + effect.hungerDelta);

  if (effect.setFullThirst) thirst = 100;
  else if (effect.thirstDelta) thirst = clamp100(thirst + effect.thirstDelta);

  if (effect.advanceToMinutes !== undefined) {
    const target = wrapMinutes(effect.advanceToMinutes);
    if (effect.advanceDayIfNeeded || target <= timeOfDayMinutes) {
      dayNumber += 1;
    }
    timeOfDayMinutes = target;
  }

  return {
    ok: true,
    next: {
      money: state.money - effect.costVnd,
      hp,
      hunger,
      thirst,
      timeOfDayMinutes,
      dayNumber,
    },
  };
}

export interface DayLightingSample {
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  fogHex: number;
  fogDensity: number;
  skyTurbidity: number;
  skyRayleigh: number;
  nightFactor: number; // 0 = bright day, 1 = deep night
  lanternIntensity: number;
  campfireIntensity: number;
  exposure: number;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHexColor(hexA: number, hexB: number, t: number): number {
  const ar = (hexA >> 16) & 0xff;
  const ag = (hexA >> 8) & 0xff;
  const ab = hexA & 0xff;
  const br = (hexB >> 16) & 0xff;
  const bg = (hexB >> 8) & 0xff;
  const bb = hexB & 0xff;
  const r = Math.round(lerpNum(ar, br, t));
  const g = Math.round(lerpNum(ag, bg, t));
  const b = Math.round(lerpNum(ab, bb, t));
  return (r << 16) | (g << 8) | b;
}

interface LightingKeyframe {
  hour: number;
  sample: DayLightingSample;
}

const LIGHTING_KEYFRAMES: readonly LightingKeyframe[] = [
  {
    hour: 0,
    sample: {
      sunElevationDeg: 24,
      sunAzimuthDeg: 35,
      sunColorHex: 0x8db5ff,
      sunIntensity: 0.58,
      hemiSkyHex: 0x30476e,
      hemiGroundHex: 0x121e16,
      hemiIntensity: 0.62,
      fogHex: 0x0f1d30,
      fogDensity: 0.0072,
      skyTurbidity: 2.0,
      skyRayleigh: 1.5,
      nightFactor: 1,
      lanternIntensity: 2.6,
      campfireIntensity: 4.5,
      exposure: 1.05,
    },
  },
  {
    hour: 5,
    sample: {
      sunElevationDeg: 6,
      sunAzimuthDeg: 95,
      sunColorHex: 0xffb67e,
      sunIntensity: 1.15,
      hemiSkyHex: 0x8da4cc,
      hemiGroundHex: 0x393c32,
      hemiIntensity: 0.78,
      fogHex: 0xcbb6ab,
      fogDensity: 0.0056,
      skyTurbidity: 5.8,
      skyRayleigh: 2.6,
      nightFactor: 0.45,
      lanternIntensity: 1.5,
      campfireIntensity: 2.4,
      exposure: 1.08,
    },
  },
  {
    hour: 7.5,
    sample: {
      sunElevationDeg: 29,
      sunAzimuthDeg: 138,
      sunColorHex: 0xfff0cf,
      sunIntensity: 2.15,
      hemiSkyHex: 0xd9efff,
      hemiGroundHex: 0x4f6841,
      hemiIntensity: 1.05,
      fogHex: 0xd7e7db,
      fogDensity: 0.0044,
      skyTurbidity: 3.1,
      skyRayleigh: 1.2,
      nightFactor: 0,
      lanternIntensity: 0.75,
      campfireIntensity: 0.7,
      exposure: 1.08,
    },
  },
  {
    hour: 12,
    sample: {
      sunElevationDeg: 62,
      sunAzimuthDeg: 185,
      sunColorHex: 0xfff6e0,
      sunIntensity: 2.42,
      hemiSkyHex: 0xe6f4ff,
      hemiGroundHex: 0x5c7242,
      hemiIntensity: 1.18,
      fogHex: 0xe0ece0,
      fogDensity: 0.0036,
      skyTurbidity: 2.3,
      skyRayleigh: 0.92,
      nightFactor: 0,
      lanternIntensity: 0.35,
      campfireIntensity: 0.45,
      exposure: 1.06,
    },
  },
  {
    hour: 16,
    sample: {
      sunElevationDeg: 28,
      sunAzimuthDeg: 228,
      sunColorHex: 0xffd599,
      sunIntensity: 2.18,
      hemiSkyHex: 0xffe4c4,
      hemiGroundHex: 0x534a36,
      hemiIntensity: 0.98,
      fogHex: 0xe2d3be,
      fogDensity: 0.0046,
      skyTurbidity: 4.5,
      skyRayleigh: 1.85,
      nightFactor: 0.08,
      lanternIntensity: 1.0,
      campfireIntensity: 1.3,
      exposure: 1.1,
    },
  },
  {
    hour: 17.8,
    sample: {
      sunElevationDeg: 7,
      sunAzimuthDeg: 256,
      sunColorHex: 0xff9b54,
      sunIntensity: 2.05,
      hemiSkyHex: 0xffb98f,
      hemiGroundHex: 0x3e3025,
      hemiIntensity: 0.88,
      fogHex: 0xdfb190,
      fogDensity: 0.0054,
      skyTurbidity: 7.2,
      skyRayleigh: 3.1,
      nightFactor: 0.38,
      lanternIntensity: 2.0,
      campfireIntensity: 3.0,
      exposure: 1.12,
    },
  },
  {
    hour: 19.5,
    sample: {
      sunElevationDeg: 20,
      sunAzimuthDeg: 295,
      sunColorHex: 0x8cb4ff,
      sunIntensity: 0.68,
      hemiSkyHex: 0x375078,
      hemiGroundHex: 0x15221a,
      hemiIntensity: 0.68,
      fogHex: 0x122238,
      fogDensity: 0.0068,
      skyTurbidity: 2.2,
      skyRayleigh: 1.5,
      nightFactor: 0.92,
      lanternIntensity: 2.6,
      campfireIntensity: 4.3,
      exposure: 1.06,
    },
  },
  {
    hour: 24,
    sample: {
      sunElevationDeg: 24,
      sunAzimuthDeg: 35,
      sunColorHex: 0x8db5ff,
      sunIntensity: 0.58,
      hemiSkyHex: 0x30476e,
      hemiGroundHex: 0x121e16,
      hemiIntensity: 0.62,
      fogHex: 0x0f1d30,
      fogDensity: 0.0072,
      skyTurbidity: 2.0,
      skyRayleigh: 1.5,
      nightFactor: 1,
      lanternIntensity: 2.6,
      campfireIntensity: 4.5,
      exposure: 1.05,
    },
  },
];

export function sampleDayNightLighting(timeOfDayMinutes: number): DayLightingSample {
  const hour = wrapMinutes(timeOfDayMinutes) / 60;
  let a = LIGHTING_KEYFRAMES[0];
  let b = LIGHTING_KEYFRAMES[LIGHTING_KEYFRAMES.length - 1];
  for (let i = 0; i < LIGHTING_KEYFRAMES.length - 1; i += 1) {
    if (hour >= LIGHTING_KEYFRAMES[i].hour && hour <= LIGHTING_KEYFRAMES[i + 1].hour) {
      a = LIGHTING_KEYFRAMES[i];
      b = LIGHTING_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, b.hour - a.hour);
  const t = Math.max(0, Math.min(1, (hour - a.hour) / span));
  return {
    sunElevationDeg: lerpNum(a.sample.sunElevationDeg, b.sample.sunElevationDeg, t),
    sunAzimuthDeg: lerpNum(a.sample.sunAzimuthDeg, b.sample.sunAzimuthDeg, t),
    sunColorHex: lerpHexColor(a.sample.sunColorHex, b.sample.sunColorHex, t),
    sunIntensity: lerpNum(a.sample.sunIntensity, b.sample.sunIntensity, t),
    hemiSkyHex: lerpHexColor(a.sample.hemiSkyHex, b.sample.hemiSkyHex, t),
    hemiGroundHex: lerpHexColor(a.sample.hemiGroundHex, b.sample.hemiGroundHex, t),
    hemiIntensity: lerpNum(a.sample.hemiIntensity, b.sample.hemiIntensity, t),
    fogHex: lerpHexColor(a.sample.fogHex, b.sample.fogHex, t),
    fogDensity: lerpNum(a.sample.fogDensity, b.sample.fogDensity, t),
    skyTurbidity: lerpNum(a.sample.skyTurbidity, b.sample.skyTurbidity, t),
    skyRayleigh: lerpNum(a.sample.skyRayleigh, b.sample.skyRayleigh, t),
    nightFactor: lerpNum(a.sample.nightFactor, b.sample.nightFactor, t),
    lanternIntensity: lerpNum(a.sample.lanternIntensity, b.sample.lanternIntensity, t),
    campfireIntensity: lerpNum(a.sample.campfireIntensity, b.sample.campfireIntensity, t),
    exposure: lerpNum(a.sample.exposure, b.sample.exposure, t),
  };
}

/** Representative minutes for atmosphere quick presets */
export function atmosphereToMinutes(atmosphere: 'morning' | 'afternoon' | 'sunset' | 'night'): number {
  if (atmosphere === 'morning') return 7 * 60 + 30;
  if (atmosphere === 'afternoon') return 13 * 60 + 30;
  if (atmosphere === 'sunset') return 17 * 60 + 45;
  return 21 * 60 + 30;
}
