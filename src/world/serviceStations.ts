import type { ServiceEffect } from './survivalAndEconomy';

export type ServiceStationKind = 'food' | 'drink' | 'hammock' | 'camp';

export interface ServiceMenuItem {
  id: string;
  name: string;
  description: string;
  priceVnd: number;
  effectLabel: string;
  effect: ServiceEffect;
}

export interface ServiceStationDef {
  id: string;
  kind: ServiceStationKind;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  rotationY: number;
  interactRadius: number;
  isRestStation: boolean;
  items: ServiceMenuItem[];
}

export const SERVICE_STATIONS: readonly ServiceStationDef[] = [
  {
    id: 'quan-an-tay-ninh',
    kind: 'food',
    name: 'Quán Ăn Đặc Sản Tây Ninh',
    subtitle: 'Bánh tráng phơi sương, bánh canh Trảng Bàng & bò tơ nướng',
    x: -10.5,
    z: 60.5,
    rotationY: Math.PI * 0.42,
    interactRadius: 5.8,
    isRestStation: true,
    items: [
      {
        id: 'banh-trang',
        name: 'Bánh tráng phơi sương',
        description: 'Cuốn thịt luộc, rau rừng Tây Ninh chấm mắm nêm.',
        priceVnd: 50_000,
        effectLabel: '+35 Đói · +10 Máu',
        effect: { costVnd: 50_000, hungerDelta: 35, hpDelta: 10 },
      },
      {
        id: 'banh-canh',
        name: 'Bánh canh Trảng Bàng',
        description: 'Tô nóng hổi, nước lèo xương ngọt thanh, giò heo mềm.',
        priceVnd: 95_000,
        effectLabel: '+60 Đói · +18 Máu',
        effect: { costVnd: 95_000, hungerDelta: 60, hpDelta: 18 },
      },
      {
        id: 'bo-to',
        name: 'Bò tơ Tây Ninh nướng',
        description: 'Đặc sản trứ danh nướng than hồng thơm lừng.',
        priceVnd: 200_000,
        effectLabel: '+100 Đói · +30 Máu',
        effect: { costVnd: 200_000, hungerDelta: 100, hpDelta: 30 },
      },
    ],
  },
  {
    id: 'quan-nuoc-chan-nui',
    kind: 'drink',
    name: 'Quán Nước Giải Khát Chân Núi',
    subtitle: 'Nước mía siêu sạch, trà tắc & nước suối mát lạnh',
    x: 10.5,
    z: 59.5,
    rotationY: -Math.PI * 0.42,
    interactRadius: 5.8,
    isRestStation: true,
    items: [
      {
        id: 'nuoc-suoi',
        name: 'Nước suối mát lạnh',
        description: 'Giải nhiệt nhanh dưới chân Núi Bà Đen.',
        priceVnd: 20_000,
        effectLabel: '+45 Nước',
        effect: { costVnd: 20_000, thirstDelta: 45 },
      },
      {
        id: 'tra-tac',
        name: 'Trà tắc mật ong',
        description: 'Chua thanh, thơm tắc tươi, dịu cổ họng khi leo bộ.',
        priceVnd: 35_000,
        effectLabel: '+75 Nước · +5 Máu',
        effect: { costVnd: 35_000, thirstDelta: 75, hpDelta: 5 },
      },
      {
        id: 'nuoc-mia',
        name: 'Nước mía ép tắc',
        description: 'Mía tươi ép lạnh phục hồi năng lượng tức thì.',
        priceVnd: 50_000,
        effectLabel: 'Đầy 100% Nước · +12 Máu',
        effect: { costVnd: 50_000, setFullThirst: true, hpDelta: 12 },
      },
    ],
  },
  {
    id: 'cafe-vong-ho',
    kind: 'hammock',
    name: 'Quán Cafe Võng Nghỉ Trưa',
    subtitle: 'Gió hồ mát rượi, nằm võng nghỉ ngơi tua nhanh sang buổi chiều',
    x: 16.5,
    z: 36.5,
    rotationY: -Math.PI * 0.58,
    interactRadius: 6.2,
    isRestStation: true,
    items: [
      {
        id: 'nam-vong',
        name: 'Nằm võng nghỉ trưa',
        description: 'Thư giãn dưới bóng mát bên hồ, tua nhanh đến 14:30 Chiều.',
        priceVnd: 30_000,
        effectLabel: '+45 Máu · Sang buổi Chiều',
        effect: { costVnd: 30_000, hpDelta: 45, thirstDelta: 15, advanceToMinutes: 14 * 60 + 30 },
      },
    ],
  },
  {
    id: 'quan-nuoc-chua-ba',
    kind: 'drink',
    name: 'Quầy Nước Suối Chùa Bà',
    subtitle: 'Trạm tiếp nước mát bên sân phẳng Chùa Bà',
    x: 34.5,
    z: -3.5,
    rotationY: -2.05,
    interactRadius: 5.8,
    isRestStation: true,
    items: [
      {
        id: 'nuoc-suoi-chua',
        name: 'Nước suối lạnh',
        description: 'Tiếp nước trước chặng lên đỉnh 986m.',
        priceVnd: 20_000,
        effectLabel: '+50 Nước',
        effect: { costVnd: 20_000, thirstDelta: 50 },
      },
      {
        id: 'nuoc-mia-chua',
        name: 'Nước mía giải nhiệt',
        description: 'Hồi đầy Thanh Nước và chút sức lực leo núi.',
        priceVnd: 50_000,
        effectLabel: 'Đầy 100% Nước · +15 Máu',
        effect: { costVnd: 50_000, setFullThirst: true, hpDelta: 15 },
      },
    ],
  },
  {
    id: 'khu-cam-trai',
    kind: 'camp',
    name: 'Khu Cắm Trại Đêm Núi Bà',
    subtitle: 'Dựng lều đốt lửa trại ở bãi cỏ thoáng rộng, hồi đầy 100% Máu & đón bình minh',
    x: -6.0,
    z: 32.0,
    rotationY: 0.35,
    interactRadius: 6.8,
    isRestStation: true,
    items: [
      {
        id: 'cam-trai-dem',
        name: 'Dựng lều đốt lửa trại qua đêm',
        description: 'Ngủ ấm bên lửa trại, hồi đầy 100% Máu và sang 06:30 Sáng hôm sau.',
        priceVnd: 300_000,
        effectLabel: 'Đầy 100% Máu · Sáng hôm sau',
        effect: {
          costVnd: 300_000,
          setFullHp: true,
          hungerDelta: 15,
          thirstDelta: 15,
          advanceToMinutes: 6 * 60 + 30,
          advanceDayIfNeeded: true,
        },
      },
    ],
  },
];

export function findNearestServiceStation(
  x: number,
  z: number,
  maxRadius?: number,
): ServiceStationDef | null {
  let best: ServiceStationDef | null = null;
  let bestDist = Infinity;
  for (const s of SERVICE_STATIONS) {
    const r = maxRadius ?? s.interactRadius;
    const d = Math.hypot(x - s.x, z - s.z);
    if (d <= r && d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}

export function findNearestRestRespawn(x: number, z: number): {
  x: number;
  z: number;
  yaw: number;
  name: string;
} {
  let best: ServiceStationDef | null = null;
  let bestDist = Infinity;
  for (const s of SERVICE_STATIONS) {
    if (!s.isRestStation) continue;
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  if (!best) {
    return { x: 0, z: 75, yaw: 0, name: 'Cổng Núi Bà Đen' };
  }
  // Place player cleanly in front of the station (never inside its stall collider)
  const outX = best.x + Math.sin(best.rotationY) * 3.8;
  const outZ = best.z + Math.cos(best.rotationY) * 3.8;
  return { x: outX, z: outZ, yaw: best.rotationY + Math.PI, name: best.name };
}

export const SERVICE_STATION_COLORS: Record<ServiceStationKind, string> = {
  food: '#f59e0b',
  drink: '#38bdf8',
  hammock: '#c08457',
  camp: '#ef4444',
};

export const SERVICE_STATION_BADGE_LABEL: Record<ServiceStationKind, string> = {
  food: 'Quán Ăn',
  drink: 'Quán Nước',
  hammock: 'Cafe Võng',
  camp: 'Cắm Trại',
};
