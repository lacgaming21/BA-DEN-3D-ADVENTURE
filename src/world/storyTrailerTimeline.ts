export type StoryTrailerAct = 'boarding' | 'driving' | 'ticket_booth' | 'entering';

export interface TrailerPassengerProfile {
  id: string;
  name: string;
  shirtColor: string;
  hatColor: string | null;
  pantsColor: string;
  isPlayer: boolean;
}

export interface TrailerPassengerFrameState {
  profile: TrailerPassengerProfile;
  /** Horizontal position normalized across the 16:9 trailer stage (0 = left, 1 = right). */
  xNorm: number;
  /** Vertical step lift above sidewalk in pixels-normalized units (0 = ground, 1 = bus step top). */
  stepLift: number;
  /** Opacity (0..1) so boarded passengers fade smoothly inside the bus windows. */
  opacity: number;
  walking: boolean;
  walkPhase: number;
  holdingTicket: boolean;
  boarded: boolean;
  passedGate: boolean;
}

export interface StoryTrailerState {
  act: StoryTrailerAct;
  elapsedInAct: number;
  totalTime: number;
  paused: boolean;
  playerTicketSubmitted: boolean;
  ticketSubmitElapsed: number;
  completed: boolean;
  passengers: TrailerPassengerProfile[];
}

export interface StoryTrailerFrame {
  act: StoryTrailerAct;
  actIndex: number; // 0..3
  actLabel: string;
  chapterTitle: string;
  narrative: string;
  actProgress: number; // 0..1
  busXNorm: number; // Center X of the bus on stage
  busDoorOpen: number; // 0..1
  busWheelAngle: number;
  roadScroll: number;
  mountainScale: number; // 0.65 -> 1.12 as bus nears Núi Bà Đen
  skyWarmth: number; // 0 = cool morning -> 1 = golden arrival
  boardedCount: number;
  ticketCheckedCount: number;
  totalPassengers: number;
  awaitingPlayerTicket: boolean;
  ticketHandProgress: number; // 0..1
  ticketStamped: boolean;
  barrierOpen: number; // 0..1
  enterFade: number; // 0..1
  passengers: TrailerPassengerFrameState[];
  completed: boolean;
}

export const BOARDING_DURATION_S = 8.8;
export const DRIVING_DURATION_S = 6.5;
export const TICKET_APPROACH_DURATION_S = 4.6;
export const TICKET_ACCEPT_DURATION_S = 2.1;
export const ENTERING_DURATION_S = 1.5;

const BUS_DOOR_X_BOARDING = 0.56;
const BUS_DOOR_X_BOOTH = 0.25;
const BOOTH_WINDOW_X = 0.63;
const GATE_EXIT_X = 0.86;

export function createPassengerRoster(
  playerName: string,
  playerColor: string,
): TrailerPassengerProfile[] {
  const safeName = playerName.trim().slice(0, 18) || 'Bạn';
  const safeColor = /^#[0-9a-f]{6}$/i.test(playerColor.trim()) ? playerColor.trim() : '#4f8f5b';
  return [
    {
      id: 'pax-1',
      name: 'Chú Tư',
      shirtColor: '#4e6f8c',
      hatColor: '#d9c28c',
      pantsColor: '#2c3540',
      isPlayer: false,
    },
    {
      id: 'pax-2',
      name: 'Minh Anh',
      shirtColor: '#c96f53',
      hatColor: null,
      pantsColor: '#2f3d47',
      isPlayer: false,
    },
    {
      id: 'pax-3',
      name: 'Hoàng Nam',
      shirtColor: '#3f7c73',
      hatColor: '#34495e',
      pantsColor: '#262f33',
      isPlayer: false,
    },
    {
      id: 'pax-4',
      name: 'Bé Lan',
      shirtColor: '#d99e4c',
      hatColor: '#efe1ba',
      pantsColor: '#38464d',
      isPlayer: false,
    },
    {
      id: 'pax-player',
      name: safeName,
      shirtColor: safeColor,
      hatColor: '#eed796',
      pantsColor: '#1f2922',
      isPlayer: true,
    },
  ];
}

export function createInitialTrailerState(
  playerName: string,
  playerColor: string,
): StoryTrailerState {
  return {
    act: 'boarding',
    elapsedInAct: 0,
    totalTime: 0,
    paused: false,
    playerTicketSubmitted: false,
    ticketSubmitElapsed: 0,
    completed: false,
    passengers: createPassengerRoster(playerName, playerColor),
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

export function submitPlayerTicket(state: StoryTrailerState): StoryTrailerState {
  if (state.act !== 'ticket_booth' || state.playerTicketSubmitted) {
    return state;
  }
  return {
    ...state,
    paused: false,
    elapsedInAct: Math.max(state.elapsedInAct, TICKET_APPROACH_DURATION_S),
    playerTicketSubmitted: true,
    ticketSubmitElapsed: 0,
  };
}

export function toggleTrailerPause(state: StoryTrailerState): StoryTrailerState {
  return { ...state, paused: !state.paused };
}

export function skipToNextAct(state: StoryTrailerState): StoryTrailerState {
  if (state.completed) return state;
  if (state.act === 'boarding') {
    return { ...state, act: 'driving', elapsedInAct: 0, paused: false };
  }
  if (state.act === 'driving') {
    return { ...state, act: 'ticket_booth', elapsedInAct: 0, paused: false };
  }
  if (state.act === 'ticket_booth') {
    if (!state.playerTicketSubmitted) {
      return {
        ...state,
        elapsedInAct: TICKET_APPROACH_DURATION_S,
        paused: false,
      };
    }
    return { ...state, act: 'entering', elapsedInAct: 0, paused: false };
  }
  return { ...state, completed: true, elapsedInAct: ENTERING_DURATION_S };
}

export function advanceTrailerState(state: StoryTrailerState, rawDt: number): StoryTrailerState {
  if (state.completed || state.paused) return state;
  const dt = Math.max(0, Math.min(0.05, rawDt));
  const nextTotal = state.totalTime + dt;

  if (state.act === 'boarding') {
    const nextElapsed = state.elapsedInAct + dt;
    if (nextElapsed >= BOARDING_DURATION_S) {
      return {
        ...state,
        act: 'driving',
        elapsedInAct: 0,
        totalTime: nextTotal,
      };
    }
    return { ...state, elapsedInAct: nextElapsed, totalTime: nextTotal };
  }

  if (state.act === 'driving') {
    const nextElapsed = state.elapsedInAct + dt;
    if (nextElapsed >= DRIVING_DURATION_S) {
      return {
        ...state,
        act: 'ticket_booth',
        elapsedInAct: 0,
        totalTime: nextTotal,
      };
    }
    return { ...state, elapsedInAct: nextElapsed, totalTime: nextTotal };
  }

  if (state.act === 'ticket_booth') {
    if (!state.playerTicketSubmitted) {
      // Wait smoothly right in front of the booth until the player hands over the ticket
      const nextElapsed = Math.min(TICKET_APPROACH_DURATION_S, state.elapsedInAct + dt);
      return { ...state, elapsedInAct: nextElapsed, totalTime: nextTotal };
    }
    const nextSubmitElapsed = state.ticketSubmitElapsed + dt;
    if (nextSubmitElapsed >= TICKET_ACCEPT_DURATION_S) {
      return {
        ...state,
        act: 'entering',
        elapsedInAct: 0,
        ticketSubmitElapsed: TICKET_ACCEPT_DURATION_S,
        totalTime: nextTotal,
      };
    }
    return {
      ...state,
      ticketSubmitElapsed: nextSubmitElapsed,
      totalTime: nextTotal,
    };
  }

  // entering
  const nextElapsed = state.elapsedInAct + dt;
  if (nextElapsed >= ENTERING_DURATION_S) {
    return {
      ...state,
      elapsedInAct: ENTERING_DURATION_S,
      totalTime: nextTotal,
      completed: true,
    };
  }
  return { ...state, elapsedInAct: nextElapsed, totalTime: nextTotal };
}

export function computeTrailerFrame(state: StoryTrailerState): StoryTrailerFrame {
  const totalPassengers = state.passengers.length;
  const actMeta: Record<
    StoryTrailerAct,
    { index: number; label: string; title: string; narrative: string }
  > = {
    boarding: {
      index: 0,
      label: '01. Lên xe buýt',
      title: 'Bến Xe Tây Ninh · Khởi Hành Sớm Mai',
      narrative:
        'Từng du khách xếp hàng lần lượt bước lên chuyến xe buýt Núi Bà Đen Express, mang theo niềm háo hức về vùng đất thánh.',
    },
    driving: {
      index: 1,
      label: '02. Chờ xe tới nơi',
      title: 'Trên Đường Đến Núi Bà Đen',
      narrative:
        'Chuyến xe lăn bánh qua hàng cây xanh và đồng lúa Tây Ninh. Phía xa, ngọn Núi Bà Đen 986m dần hiện ra trong nắng sớm.',
    },
    ticket_booth: {
      index: 2,
      label: '03. Soát vé vào cổng',
      title: 'Phòng Soát Vé · Cổng Khu Du Lịch',
      narrative: state.playerTicketSubmitted
        ? 'Vé hợp lệ! Thanh chắn mở ra — mời bạn bước vào hành trình khám phá Núi Bà Đen & Di Tích Lịch Sử.'
        : 'Đoàn khách lần lượt đưa vé tại phòng soát vé. Đến lượt bạn rồi — hãy đưa vé để mở cổng vào khu du lịch.',
    },
    entering: {
      index: 3,
      label: '04. Vào khu du lịch',
      title: 'Chào Mừng Đến Núi Bà Đen',
      narrative: 'Cổng lớn đã mở. Chúc bạn một chuyến tham quan tràn đầy kỷ niệm!',
    },
  };

  const meta = actMeta[state.act];
  const passengers: TrailerPassengerFrameState[] = [];
  let boardedCount = 0;
  let ticketCheckedCount = 0;
  let busXNorm = 0.56;
  let busDoorOpen = 1;
  let busWheelAngle = 0;
  let roadScroll = 0;
  let mountainScale = 0.62;
  let skyWarmth = 0.25;
  let awaitingPlayerTicket = false;
  let ticketHandProgress = 0;
  let ticketStamped = false;
  let barrierOpen = 0;
  let enterFade = 0;
  let actProgress = 0;

  if (state.act === 'boarding') {
    actProgress = clamp01(state.elapsedInAct / BOARDING_DURATION_S);
    // Bus rolls gently into stop in first 0.8s, opens door, then closes door after last passenger boards
    const arriveT = smoothstep(state.elapsedInAct / 0.8);
    busXNorm = 0.42 + (0.56 - 0.42) * arriveT;
    busWheelAngle = arriveT * 5.2;

    const boardingStart = 0.85;
    const slotLen = 1.42; // per passenger
    const lastFinish = boardingStart + totalPassengers * slotLen;
    if (state.elapsedInAct < 0.7) {
      busDoorOpen = 0;
    } else if (state.elapsedInAct < 1.1) {
      busDoorOpen = smoothstep((state.elapsedInAct - 0.7) / 0.4);
    } else if (state.elapsedInAct < lastFinish) {
      busDoorOpen = 1;
    } else {
      busDoorOpen = 1 - smoothstep((state.elapsedInAct - lastFinish) / 0.5);
    }

    for (let i = 0; i < totalPassengers; i++) {
      const profile = state.passengers[i];
      const pStart = boardingStart + i * slotLen;
      const pBoardEnd = pStart + 1.18;
      const queueX = 0.34 - i * 0.068;

      if (state.elapsedInAct >= pBoardEnd) {
        boardedCount += 1;
        passengers.push({
          profile,
          xNorm: BUS_DOOR_X_BOARDING,
          stepLift: 1,
          opacity: 0,
          walking: false,
          walkPhase: 0,
          holdingTicket: false,
          boarded: true,
          passedGate: false,
        });
      } else if (state.elapsedInAct >= pStart) {
        const localT = clamp01((state.elapsedInAct - pStart) / (pBoardEnd - pStart));
        // Walk from current slot toward bus door (0..0.72), climb steps (0.72..1.0)
        const walkT = smoothstep(Math.min(1, localT / 0.72));
        const climbT = localT > 0.72 ? smoothstep((localT - 0.72) / 0.28) : 0;
        const startX = BUS_DOOR_X_BOARDING - 0.22;
        const xNorm =
          i === 0
            ? queueX + (BUS_DOOR_X_BOARDING - queueX) * walkT
            : startX + (BUS_DOOR_X_BOARDING - startX) * walkT;
        passengers.push({
          profile,
          xNorm,
          stepLift: climbT,
          opacity: 1 - clamp01((localT - 0.8) / 0.2),
          walking: true,
          walkPhase: state.totalTime * 11 + i * 1.4,
          holdingTicket: profile.isPlayer,
          boarded: false,
          passedGate: false,
        });
      } else {
        // Queue shuffles forward gently as earlier travelers board
        const advanced = Math.min(i, Math.max(0, Math.floor((state.elapsedInAct - boardingStart) / slotLen) + 1));
        const effectiveIdx = Math.max(0, i - advanced);
        const targetQueueX = 0.34 - effectiveIdx * 0.068;
        const shuffleFraction =
          state.elapsedInAct > boardingStart
            ? smoothstep(((state.elapsedInAct - boardingStart) % slotLen) / 0.6)
            : 0;
        const prevIdx = Math.min(i, effectiveIdx + 1);
        const prevX = 0.34 - prevIdx * 0.068;
        const xNorm = state.elapsedInAct > boardingStart ? prevX + (targetQueueX - prevX) * shuffleFraction : queueX;
        passengers.push({
          profile,
          xNorm,
          stepLift: 0,
          opacity: 1,
          walking: state.elapsedInAct > boardingStart && shuffleFraction < 0.98,
          walkPhase: state.totalTime * 7 + i * 1.2,
          holdingTicket: profile.isPlayer && effectiveIdx <= 1,
          boarded: false,
          passedGate: false,
        });
      }
    }
  } else if (state.act === 'driving') {
    actProgress = clamp01(state.elapsedInAct / DRIVING_DURATION_S);
    boardedCount = totalPassengers;
    busDoorOpen = 0;
    // Ease speed up then gently brake as the gate nears
    const accel = smoothstep(Math.min(1, actProgress / 0.22));
    const decel = actProgress > 0.78 ? 1 - smoothstep((actProgress - 0.78) / 0.22) * 0.65 : 1;
    const speedFactor = accel * decel;
    busXNorm = 0.44 + Math.sin(actProgress * Math.PI) * 0.08;
    roadScroll = actProgress * 1400 + speedFactor * 30;
    busWheelAngle = actProgress * 54;
    mountainScale = 0.62 + smoothstep(actProgress) * 0.5;
    skyWarmth = 0.25 + actProgress * 0.55;

    for (let i = 0; i < totalPassengers; i++) {
      passengers.push({
        profile: state.passengers[i],
        xNorm: busXNorm,
        stepLift: 1,
        opacity: 0,
        walking: false,
        walkPhase: 0,
        holdingTicket: false,
        boarded: true,
        passedGate: false,
      });
    }
  } else if (state.act === 'ticket_booth') {
    boardedCount = totalPassengers;
    mountainScale = 1.12;
    skyWarmth = 0.85;
    busXNorm = 0.24;
    busDoorOpen = 1;
    roadScroll = 1430;

    const npcCount = totalPassengers - 1;
    const npcSlot = 0.9; // 4 NPCs walk out and get checked over ~3.6s
    const playerStart = npcCount * npcSlot;

    if (!state.playerTicketSubmitted) {
      actProgress = clamp01(state.elapsedInAct / TICKET_APPROACH_DURATION_S) * 0.76;
    } else {
      actProgress = 0.76 + clamp01(state.ticketSubmitElapsed / TICKET_ACCEPT_DURATION_S) * 0.24;
      ticketHandProgress = clamp01(state.ticketSubmitElapsed / 0.65);
      ticketStamped = state.ticketSubmitElapsed >= 0.62;
      barrierOpen = smoothstep((state.ticketSubmitElapsed - 0.62) / 0.55);
    }

    for (let i = 0; i < totalPassengers; i++) {
      const profile = state.passengers[i];
      if (!profile.isPlayer) {
        const startT = i * 0.72;
        const atBoothT = startT + 0.65;
        const passT = atBoothT + 0.48;
        if (state.elapsedInAct >= passT) {
          ticketCheckedCount += 1;
          const afterT = clamp01((state.elapsedInAct - passT) / 1.2);
          passengers.push({
            profile,
            xNorm: BOOTH_WINDOW_X + (GATE_EXIT_X + 0.14 - BOOTH_WINDOW_X) * afterT,
            stepLift: 0,
            opacity: 1 - clamp01((afterT - 0.7) / 0.3),
            walking: afterT < 0.95,
            walkPhase: state.totalTime * 10 + i * 1.1,
            holdingTicket: false,
            boarded: false,
            passedGate: true,
          });
        } else if (state.elapsedInAct >= atBoothT) {
          // Brief pause showing ticket to staff -> lift barrier briefly
          ticketCheckedCount += 0;
          barrierOpen = Math.max(barrierOpen, 0.75 * smoothstep((state.elapsedInAct - atBoothT) / 0.25));
          passengers.push({
            profile,
            xNorm: BOOTH_WINDOW_X - 0.03,
            stepLift: 0,
            opacity: 1,
            walking: false,
            walkPhase: 0,
            holdingTicket: true,
            boarded: false,
            passedGate: false,
          });
        } else if (state.elapsedInAct >= startT) {
          const walkT = smoothstep((state.elapsedInAct - startT) / (atBoothT - startT));
          passengers.push({
            profile,
            xNorm: BUS_DOOR_X_BOOTH + (BOOTH_WINDOW_X - 0.03 - BUS_DOOR_X_BOOTH) * walkT,
            stepLift: 0,
            opacity: 1,
            walking: true,
            walkPhase: state.totalTime * 11 + i,
            holdingTicket: true,
            boarded: false,
            passedGate: false,
          });
        } else {
          passengers.push({
            profile,
            xNorm: BUS_DOOR_X_BOOTH,
            stepLift: 1,
            opacity: 0,
            walking: false,
            walkPhase: 0,
            holdingTicket: false,
            boarded: true,
            passedGate: false,
          });
        }
      } else {
        // Player character (last in line!)
        const pWalkStart = Math.max(0.8, playerStart - 0.45);
        if (!state.playerTicketSubmitted) {
          if (state.elapsedInAct >= TICKET_APPROACH_DURATION_S - 0.05) {
            awaitingPlayerTicket = true;
            passengers.push({
              profile,
              xNorm: BOOTH_WINDOW_X - 0.035,
              stepLift: 0,
              opacity: 1,
              walking: false,
              walkPhase: 0,
              holdingTicket: true,
              boarded: false,
              passedGate: false,
            });
          } else if (state.elapsedInAct >= pWalkStart) {
            const walkT = smoothstep(
              (state.elapsedInAct - pWalkStart) / (TICKET_APPROACH_DURATION_S - pWalkStart),
            );
            passengers.push({
              profile,
              xNorm: BUS_DOOR_X_BOOTH + (BOOTH_WINDOW_X - 0.035 - BUS_DOOR_X_BOOTH) * walkT,
              stepLift: 0,
              opacity: 1,
              walking: true,
              walkPhase: state.totalTime * 10,
              holdingTicket: true,
              boarded: false,
              passedGate: false,
            });
          } else {
            passengers.push({
              profile,
              xNorm: BUS_DOOR_X_BOOTH,
              stepLift: 1,
              opacity: 0,
              walking: false,
              walkPhase: 0,
              holdingTicket: false,
              boarded: true,
              passedGate: false,
            });
          }
        } else {
          if (ticketStamped) {
            ticketCheckedCount = totalPassengers;
          }
          const walkPastT =
            state.ticketSubmitElapsed >= 0.72
              ? smoothstep((state.ticketSubmitElapsed - 0.72) / 1.25)
              : 0;
          passengers.push({
            profile,
            xNorm: BOOTH_WINDOW_X - 0.035 + (GATE_EXIT_X + 0.09 - (BOOTH_WINDOW_X - 0.035)) * walkPastT,
            stepLift: 0,
            opacity: 1 - clamp01((walkPastT - 0.78) / 0.22),
            walking: walkPastT > 0,
            walkPhase: state.totalTime * 11,
            holdingTicket: !ticketStamped,
            boarded: false,
            passedGate: walkPastT > 0.35,
          });
        }
      }
    }
  } else {
    // entering
    actProgress = clamp01(state.elapsedInAct / ENTERING_DURATION_S);
    boardedCount = totalPassengers;
    ticketCheckedCount = totalPassengers;
    busXNorm = 0.24;
    busDoorOpen = 1;
    mountainScale = 1.15;
    skyWarmth = 0.92;
    ticketStamped = true;
    barrierOpen = 1;
    enterFade = smoothstep(actProgress);
    for (let i = 0; i < totalPassengers; i++) {
      passengers.push({
        profile: state.passengers[i],
        xNorm: GATE_EXIT_X + 0.14,
        stepLift: 0,
        opacity: 0,
        walking: false,
        walkPhase: 0,
        holdingTicket: false,
        boarded: false,
        passedGate: true,
      });
    }
  }

  return {
    act: state.act,
    actIndex: meta.index,
    actLabel: meta.label,
    chapterTitle: meta.title,
    narrative: meta.narrative,
    actProgress,
    busXNorm,
    busDoorOpen,
    busWheelAngle,
    roadScroll,
    mountainScale,
    skyWarmth,
    boardedCount,
    ticketCheckedCount,
    totalPassengers,
    awaitingPlayerTicket,
    ticketHandProgress,
    ticketStamped,
    barrierOpen,
    enterFade,
    passengers,
    completed: state.completed,
  };
}
