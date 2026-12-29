import { formatTimePeriodVi, getTimePeriod, type DayPeriodVi } from './survivalAndEconomy';
import { sanitizeInventory, type InventoryItemEntry } from './inventorySystem';

export const SAVE_STORAGE_KEY = 'nui_ba_den_saves_v1';
export const MAX_SAVE_SLOTS = 5;
export const DEFAULT_MONEY_VND = 50_000_000;
export const DEFAULT_START_TIME_MINUTES = 7 * 60 + 30; // 07:30 Sáng
export const DEFAULT_SPAWN_POSE = { x: 0, y: 0, z: 75, yaw: 0 } as const;

export type SaveSlotIndex = 1 | 2 | 3 | 4 | 5;
export type QuickGraphicsMode = 'high' | 'low';

export interface SaveSlotRecord {
  slotIndex: SaveSlotIndex;
  /** Formatted display identifier, e.g. "saveHuy" */
  saveName: string;
  /** Raw trimmed name entered by the user */
  rawName: string;
  playerName: string;
  playerColor: string;
  money: number;
  hp: number;
  hunger: number;
  thirst: number;
  /** Minutes in [0, 1440) */
  timeOfDayMinutes: number;
  dayNumber: number;
  position: {
    x: number;
    y: number;
    z: number;
    yaw: number;
  };
  graphicsMode: QuickGraphicsMode;
  inventory?: InventoryItemEntry[];
  updatedAt: number;
}

export type SaveSlotList = [
  SaveSlotRecord | null,
  SaveSlotRecord | null,
  SaveSlotRecord | null,
  SaveSlotRecord | null,
  SaveSlotRecord | null,
];

export function emptySaveSlotList(): SaveSlotList {
  return [null, null, null, null, null];
}

/**
 * Formats a user-entered session name as "save{tên}", e.g. "Huy" -> "saveHuy".
 */
export function formatSaveName(rawInput: string): string {
  const cleaned = rawInput
    .trim()
    .replace(/\s+/g, '')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .slice(0, 20);
  if (!cleaned) return 'saveDuKhach';
  if (/^save/i.test(cleaned) && cleaned.length > 4) {
    return `save${cleaned.slice(4)}`;
  }
  return `save${cleaned}`;
}

export function formatVnd(amount: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

export function formatSavedDateTimeVi(timestampMs: number): string {
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) return 'Vừa lưu';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function summarizeSaveSlot(slot: SaveSlotRecord): {
  saveName: string;
  moneyText: string;
  periodLabel: DayPeriodVi;
  clockText: string;
  savedAtText: string;
} {
  const periodLabel = getTimePeriod(slot.timeOfDayMinutes);
  return {
    saveName: slot.saveName,
    moneyText: formatVnd(slot.money),
    periodLabel,
    clockText: formatTimePeriodVi(slot.timeOfDayMinutes),
    savedAtText: formatSavedDateTimeVi(slot.updatedAt),
  };
}

function normalizeSlotIndex(idx: unknown): SaveSlotIndex | null {
  if (idx === 1 || idx === 2 || idx === 3 || idx === 4 || idx === 5) return idx;
  return null;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

export function sanitizeSaveRecord(raw: unknown): SaveSlotRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const slotIndex = normalizeSlotIndex(obj.slotIndex);
  if (!slotIndex) return null;
  const rawName =
    typeof obj.rawName === 'string' && obj.rawName.trim()
      ? obj.rawName.trim().slice(0, 20)
      : 'DuKhach';
  const posObj =
    obj.position && typeof obj.position === 'object'
      ? (obj.position as Record<string, unknown>)
      : {};
  const x = typeof posObj.x === 'number' && Number.isFinite(posObj.x) ? posObj.x : DEFAULT_SPAWN_POSE.x;
  const y = typeof posObj.y === 'number' && Number.isFinite(posObj.y) ? posObj.y : DEFAULT_SPAWN_POSE.y;
  const z = typeof posObj.z === 'number' && Number.isFinite(posObj.z) ? posObj.z : DEFAULT_SPAWN_POSE.z;
  const yaw =
    typeof posObj.yaw === 'number' && Number.isFinite(posObj.yaw) ? posObj.yaw : DEFAULT_SPAWN_POSE.yaw;

  const rawTime =
    typeof obj.timeOfDayMinutes === 'number' && Number.isFinite(obj.timeOfDayMinutes)
      ? ((obj.timeOfDayMinutes % 1440) + 1440) % 1440
      : DEFAULT_START_TIME_MINUTES;

  return {
    slotIndex,
    saveName:
      typeof obj.saveName === 'string' && obj.saveName.trim()
        ? obj.saveName.trim().slice(0, 24)
        : formatSaveName(rawName),
    rawName,
    playerName:
      typeof obj.playerName === 'string' && obj.playerName.trim()
        ? obj.playerName.trim().slice(0, 24)
        : rawName,
    playerColor:
      typeof obj.playerColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.playerColor)
        ? obj.playerColor
        : '#4f8f5b',
    money:
      typeof obj.money === 'number' && Number.isFinite(obj.money)
        ? Math.max(0, Math.round(obj.money))
        : DEFAULT_MONEY_VND,
    hp: clamp(typeof obj.hp === 'number' ? obj.hp : 100, 0, 100),
    hunger: clamp(typeof obj.hunger === 'number' ? obj.hunger : 100, 0, 100),
    thirst: clamp(typeof obj.thirst === 'number' ? obj.thirst : 100, 0, 100),
    timeOfDayMinutes: rawTime,
    dayNumber:
      typeof obj.dayNumber === 'number' && Number.isFinite(obj.dayNumber)
        ? Math.max(1, Math.floor(obj.dayNumber))
        : 1,
    position: { x, y, z, yaw },
    graphicsMode: obj.graphicsMode === 'low' ? 'low' : 'high',
    inventory: sanitizeInventory(obj.inventory),
    updatedAt:
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now(),
  };
}

export function createNewSaveRecord(opts: {
  slotIndex: SaveSlotIndex;
  rawName: string;
  playerColor?: string;
  graphicsMode?: QuickGraphicsMode;
  nowMs?: number;
}): SaveSlotRecord {
  const cleanRaw = opts.rawName.trim().slice(0, 20) || 'DuKhach';
  return {
    slotIndex: opts.slotIndex,
    saveName: formatSaveName(cleanRaw),
    rawName: cleanRaw,
    playerName: cleanRaw,
    playerColor: opts.playerColor ?? '#4f8f5b',
    money: DEFAULT_MONEY_VND,
    hp: 100,
    hunger: 100,
    thirst: 100,
    timeOfDayMinutes: DEFAULT_START_TIME_MINUTES,
    dayNumber: 1,
    position: { ...DEFAULT_SPAWN_POSE },
    graphicsMode: opts.graphicsMode ?? 'high',
    inventory: [],
    updatedAt: opts.nowMs ?? Date.now(),
  };
}

export function serializeSaveSlots(slots: SaveSlotList): string {
  return JSON.stringify({ version: 1, slots });
}

export function parseSaveSlots(rawJson: string | null | undefined): SaveSlotList {
  const out = emptySaveSlotList();
  if (!rawJson) return out;
  try {
    const parsed = JSON.parse(rawJson) as { slots?: unknown };
    const arr = Array.isArray(parsed?.slots) ? parsed.slots : [];
    for (let i = 0; i < MAX_SAVE_SLOTS; i += 1) {
      const rec = sanitizeSaveRecord(arr[i]);
      if (rec) {
        out[i] = { ...rec, slotIndex: (i + 1) as SaveSlotIndex };
      }
    }
  } catch {
    return emptySaveSlotList();
  }
  return out;
}

export function loadSaveSlotsFromStorage(storage?: Pick<Storage, 'getItem'> | null): SaveSlotList {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return emptySaveSlotList();
  try {
    return parseSaveSlots(store.getItem(SAVE_STORAGE_KEY));
  } catch {
    return emptySaveSlotList();
  }
}

export function writeSaveSlotsToStorage(
  slots: SaveSlotList,
  storage?: Pick<Storage, 'setItem'> | null,
): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(SAVE_STORAGE_KEY, serializeSaveSlots(slots));
    return true;
  } catch {
    return false;
  }
}

export function upsertSaveSlot(slots: SaveSlotList, record: SaveSlotRecord): SaveSlotList {
  const next = [...slots] as SaveSlotList;
  next[record.slotIndex - 1] = { ...record, updatedAt: record.updatedAt || Date.now() };
  return next;
}

export function removeSaveSlot(slots: SaveSlotList, slotIndex: SaveSlotIndex): SaveSlotList {
  const next = [...slots] as SaveSlotList;
  next[slotIndex - 1] = null;
  return next;
}
