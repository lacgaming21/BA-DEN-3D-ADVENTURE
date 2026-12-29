export type RestTrailerKind = 'hammock' | 'camp_gathering';

export interface RestTrailerParticipant {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
}

export interface RestTrailerState {
  kind: RestTrailerKind;
  elapsed: number;
  paused: boolean;
  completed: boolean;
  startTimeMinutes: number;
  targetTimeMinutes: number;
  participants: RestTrailerParticipant[];
}

export interface CampSeatPose {
  participant: RestTrailerParticipant;
  seatAngleRad: number;
  xOffsetNorm: number; // relative to campfire center
  yOffsetNorm: number;
  seatedProgress: number; // 0 = approaching, 1 = seated
  waveAmount: number;
  speaking: boolean;
  speechText: string | null;
}

export interface RestTrailerFrame {
  kind: RestTrailerKind;
  progress: number; // 0..1
  actIndex: number; // 0..2
  actLabel: string;
  chapterTitle: string;
  narrative: string;
  clockMinutes: number;
  skyProgress: number; // hammock: noon->afternoon; camp: sunset->night->dawn
  nightAlpha: number; // 0..1
  dawnAlpha: number; // 0..1
  hammockSwingAngle: number;
  campfireIntensity: number;
  fadeOutAlpha: number;
  crowdMood: 'solo' | 'cozy' | 'lively';
  seats: CampSeatPose[];
  completed: boolean;
}

export const HAMMOCK_TRAILER_DURATION_S = 6.4;
export const CAMP_TRAILER_DURATION_S = 8.4;
export const MAX_CAMP_VISUAL_PARTICIPANTS = 8;

const SOLO_THOUGHTS = ['Đêm Núi Bà yên bình quá...', 'Ấm áp bên ánh lửa trại'];
const COZY_LINES = ['Trà nóng thơm ghê!', 'Chuyến đi Tây Ninh vui quá', 'Mai leo đỉnh 986m nhé!'];
const LIVELY_LINES = [
  'Cụng ly nước mía nào!',
  'Hát vang bên lửa trại!',
  'Chụp ảnh kỷ niệm nhé!',
  'Không khí mát rượi luôn!',
  'Ngày mai đón bình minh!',
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

export function normalizeTrailerParticipants(
  rawList: readonly RestTrailerParticipant[],
): RestTrailerParticipant[] {
  const seen = new Set<string>();
  const players: RestTrailerParticipant[] = [];
  const others: RestTrailerParticipant[] = [];

  for (let i = 0; i < rawList.length; i += 1) {
    const p = rawList[i];
    const id = p.id?.trim() || `pax-${i}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const clean: RestTrailerParticipant = {
      id,
      name: (p.name?.trim() || 'Du khách').slice(0, 16),
      color: /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#4f8f5b',
      isPlayer: Boolean(p.isPlayer),
    };
    if (clean.isPlayer) players.push(clean);
    else others.push(clean);
  }

  const ordered = [...players, ...others].slice(0, MAX_CAMP_VISUAL_PARTICIPANTS);
  if (ordered.length === 0) {
    return [{ id: 'local', name: 'Bạn', color: '#4f8f5b', isPlayer: true }];
  }
  return ordered;
}

export function createRestTrailerState(opts: {
  kind: RestTrailerKind;
  startTimeMinutes: number;
  targetTimeMinutes: number;
  participants: readonly RestTrailerParticipant[];
}): RestTrailerState {
  return {
    kind: opts.kind,
    elapsed: 0,
    paused: false,
    completed: false,
    startTimeMinutes: ((opts.startTimeMinutes % 1440) + 1440) % 1440,
    targetTimeMinutes: ((opts.targetTimeMinutes % 1440) + 1440) % 1440,
    participants: normalizeTrailerParticipants(opts.participants),
  };
}

export function getRestTrailerDuration(kind: RestTrailerKind): number {
  return kind === 'hammock' ? HAMMOCK_TRAILER_DURATION_S : CAMP_TRAILER_DURATION_S;
}

export function toggleRestTrailerPause(state: RestTrailerState): RestTrailerState {
  return { ...state, paused: !state.paused };
}

export function advanceRestTrailerState(
  state: RestTrailerState,
  rawDt: number,
): RestTrailerState {
  if (state.completed || state.paused) return state;
  const dt = Math.max(0, Math.min(0.05, rawDt));
  const duration = getRestTrailerDuration(state.kind);
  const nextElapsed = state.elapsed + dt;
  if (nextElapsed >= duration) {
    return { ...state, elapsed: duration, completed: true };
  }
  return { ...state, elapsed: nextElapsed };
}

export function computeRestTrailerFrame(state: RestTrailerState): RestTrailerFrame {
  const duration = getRestTrailerDuration(state.kind);
  const progress = clamp01(state.elapsed / duration);
  const count = state.participants.length;
  const crowdMood: 'solo' | 'cozy' | 'lively' =
    count <= 1 ? 'solo' : count <= 3 ? 'cozy' : 'lively';

  if (state.kind === 'hammock') {
    const actIndex = progress < 0.25 ? 0 : progress < 0.8 ? 1 : 2;
    const startM = state.startTimeMinutes;
    const targetM = state.targetTimeMinutes;
    let deltaM = targetM - startM;
    if (deltaM <= 0 || deltaM > 600) {
      // Visually sweep from midday toward 14:30 afternoon nicely
      deltaM = 150;
    }
    const clockT = smoothstep(Math.min(1, progress / 0.85));
    const clockMinutes = ((startM + deltaM * clockT) % 1440 + 1440) % 1440;
    const fadeOutAlpha = progress > 0.82 ? smoothstep((progress - 0.82) / 0.18) : 0;

    return {
      kind: 'hammock',
      progress,
      actIndex,
      actLabel:
        actIndex === 0
          ? '01. Ngả lưng dưới bóng râm'
          : actIndex === 1
            ? '02. Đung đưa ngủ trưa'
            : '03. Tỉnh giấc chiều mát',
      chapterTitle:
        actIndex === 0
          ? 'Cafe Võng Hồ Thủy Dương'
          : actIndex === 1
            ? 'Giấc Trưa Êm Dịu Bên Hồ'
            : 'Tràn Đầy Năng Lượng · Buổi Chiều',
      narrative:
        actIndex === 0
          ? 'Gió hồ thổi mát rượi qua mái lá dừa, bạn thả mình lên chiếc võng đay quen thuộc.'
          : actIndex === 1
            ? 'Nhịp võng đung đưa êm ái, nắng trưa dần ngả vàng sang buổi chiều đầy thư thái.'
            : 'Bạn đã nghỉ ngơi khỏe khoắn (+Máu, +Nước). Sẵn sàng tiếp tục khám phá Núi Bà Đen!',
      clockMinutes,
      skyProgress: smoothstep(progress),
      nightAlpha: 0,
      dawnAlpha: progress > 0.65 ? smoothstep((progress - 0.65) / 0.35) * 0.3 : 0,
      hammockSwingAngle: Math.sin(state.elapsed * 2.1) * (actIndex === 1 ? 0.16 : 0.08),
      campfireIntensity: 0,
      fadeOutAlpha,
      crowdMood: 'solo',
      seats: [],
      completed: state.completed,
    };
  }

  // Dynamic Campfire Gathering trailer scaled to actual participant count
  const actIndex = progress < 0.28 ? 0 : progress < 0.78 ? 1 : 2;
  const nightAlpha =
    progress < 0.28
      ? smoothstep(progress / 0.28)
      : progress < 0.74
        ? 1
        : 1 - smoothstep((progress - 0.74) / 0.22);
  const dawnAlpha = progress > 0.72 ? smoothstep((progress - 0.72) / 0.24) : 0;
  const fadeOutAlpha = progress > 0.86 ? smoothstep((progress - 0.86) / 0.14) : 0;

  // Sweep night clock smoothly from 20:00 -> 06:30 next morning
  const nightElapsedT = smoothstep(Math.min(1, progress / 0.9));
  const clockMinutes = ((20 * 60 + nightElapsedT * (10.5 * 60)) % 1440 + 1440) % 1440;

  const lines =
    crowdMood === 'solo' ? SOLO_THOUGHTS : crowdMood === 'cozy' ? COZY_LINES : LIVELY_LINES;

  const seats: CampSeatPose[] = state.participants.map((participant, idx) => {
    // Spread participants cleanly in a semicircle facing the viewer & campfire
    const span = count === 1 ? 0 : Math.min(Math.PI * 0.86, 0.42 + (count - 1) * 0.26);
    const angle = count === 1 ? 0 : -span / 2 + (span * idx) / (count - 1);
    const radiusX = count <= 2 ? 0.11 : count <= 4 ? 0.17 : 0.21;
    const radiusY = count <= 3 ? 0.025 : 0.04;
    const seatT = smoothstep((progress - idx * 0.025) / 0.22);
    const xTarget = Math.sin(angle) * radiusX;
    const yTarget = Math.cos(angle) * radiusY;
    const xStart = xTarget + (xTarget >= 0 ? 0.14 : -0.14);

    const speakSlot = Math.floor(state.elapsed * 0.85) % count;
    const speaking = actIndex === 1 && speakSlot === idx;
    const speechText = speaking ? lines[(idx + Math.floor(state.elapsed * 0.4)) % lines.length] : null;

    return {
      participant,
      seatAngleRad: angle,
      xOffsetNorm: xStart + (xTarget - xStart) * seatT,
      yOffsetNorm: yTarget,
      seatedProgress: seatT,
      waveAmount: actIndex === 1 ? Math.sin(state.elapsed * (crowdMood === 'lively' ? 5.2 : 2.6) + idx * 1.4) : 0,
      speaking,
      speechText,
    };
  });

  const moodLabel =
    crowdMood === 'solo'
      ? 'Đêm một mình yên bình bên lửa trại'
      : crowdMood === 'cozy'
        ? `Nhóm nhỏ ${count} người ấm cúng trò chuyện`
        : `Tụ họp đông vui ${count} người quanh lửa trại`;

  return {
    kind: 'camp_gathering',
    progress,
    actIndex,
    actLabel:
      actIndex === 0
        ? `01. Tụ họp quanh lửa (${count} người)`
        : actIndex === 1
          ? `02. Đêm trại Núi Bà (${moodLabel})`
          : '03. Đón bình minh 06:30',
    chapterTitle:
      crowdMood === 'solo'
        ? 'Lửa Trại Yên Bình · Đêm Núi Bà'
        : crowdMood === 'cozy'
          ? `Đêm Trại Ấm Cúng · ${count} Bạn Đồng Hành`
          : `Đêm Hội Lửa Trại · ${count} Người Tụ Họp`,
    narrative:
      actIndex === 0
        ? count === 1
          ? 'Ánh hoàng hôn buông xuống bãi cỏ rộng. Bạn tự tay nhóm lửa trại ấm áp giữa rừng núi Tây Ninh.'
          : `${count} thành viên lần lượt quây quần quanh ánh lửa bập bùng dưới tán trời Núi Bà Đen.`
        : actIndex === 1
          ? count === 1
            ? 'Bầu trời ngàn sao lấp lánh, tiếng củi tí tách nhẹ nhàng ru giấc ngủ sâu hồi đầy 100% Máu.'
            : 'Mọi người cùng chia sẻ câu chuyện, tách trà nóng và tiếng cười vang giữa đêm trăng Tây Ninh.'
          : 'Bình minh rực rỡ ló dạng trên đỉnh 986m. Chúc bạn một ngày mới tràn đầy năng lượng (Máu 100%)!',
    clockMinutes,
    skyProgress: progress,
    nightAlpha,
    dawnAlpha,
    hammockSwingAngle: 0,
    campfireIntensity: 0.72 + Math.sin(state.elapsed * 9.2) * 0.14 + Math.cos(state.elapsed * 14.5) * 0.08,
    fadeOutAlpha,
    crowdMood,
    seats,
    completed: state.completed,
  };
}
