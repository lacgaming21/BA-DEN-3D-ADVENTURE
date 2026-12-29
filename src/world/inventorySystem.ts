import type { ServiceEffect } from './survivalAndEconomy';

export const MAX_INVENTORY_ITEMS = 200;

export type InventoryItemCategory = 'food' | 'drink';

export interface InventoryItemEntry {
  itemId: string;
  name: string;
  category: InventoryItemCategory;
  effectLabel: string;
  effect: ServiceEffect;
  quantity: number;
}

export interface InventoryOpResult {
  ok: boolean;
  items: InventoryItemEntry[];
  totalCount: number;
  reason?: string;
}

export interface InventoryConsumeResult extends InventoryOpResult {
  consumed: InventoryItemEntry | null;
}

export function getTotalInventoryCount(items: readonly InventoryItemEntry[]): number {
  let total = 0;
  for (let i = 0; i < items.length; i += 1) {
    const q = Math.floor(Number.isFinite(items[i].quantity) ? items[i].quantity : 0);
    if (q > 0) total += q;
  }
  return total;
}

export function getRemainingInventoryCapacity(items: readonly InventoryItemEntry[]): number {
  return Math.max(0, MAX_INVENTORY_ITEMS - getTotalInventoryCount(items));
}

export function canAddInventoryItem(
  items: readonly InventoryItemEntry[],
  qty = 1,
): boolean {
  const safeQty = Math.floor(qty);
  if (safeQty <= 0) return false;
  return getTotalInventoryCount(items) + safeQty <= MAX_INVENTORY_ITEMS;
}

export function addItemToInventory(
  items: readonly InventoryItemEntry[],
  entry: Omit<InventoryItemEntry, 'quantity'>,
  qty = 1,
): InventoryOpResult {
  const safeQty = Math.max(0, Math.floor(qty));
  const currentTotal = getTotalInventoryCount(items);
  if (safeQty <= 0) {
    return {
      ok: false,
      items: items.map((it) => ({ ...it })),
      totalCount: currentTotal,
      reason: 'Số lượng không hợp lệ.',
    };
  }
  if (currentTotal + safeQty > MAX_INVENTORY_ITEMS) {
    return {
      ok: false,
      items: items.map((it) => ({ ...it })),
      totalCount: currentTotal,
      reason: `Túi đồ đã đầy (${currentTotal}/${MAX_INVENTORY_ITEMS} món). Hãy ăn/uống bớt hoặc bỏ bớt.`,
    };
  }

  const next = items.map((it) => ({ ...it, effect: { ...it.effect } }));
  const existingIdx = next.findIndex((it) => it.itemId === entry.itemId);
  if (existingIdx >= 0) {
    next[existingIdx].quantity += safeQty;
  } else {
    next.push({
      itemId: entry.itemId,
      name: entry.name,
      category: entry.category,
      effectLabel: entry.effectLabel,
      effect: { ...entry.effect },
      quantity: safeQty,
    });
  }

  return {
    ok: true,
    items: next,
    totalCount: currentTotal + safeQty,
  };
}

export function consumeInventoryItem(
  items: readonly InventoryItemEntry[],
  itemId: string,
): InventoryConsumeResult {
  const idx = items.findIndex((it) => it.itemId === itemId && it.quantity > 0);
  if (idx < 0) {
    return {
      ok: false,
      consumed: null,
      items: items.map((it) => ({ ...it })),
      totalCount: getTotalInventoryCount(items),
      reason: 'Không còn vật phẩm này trong túi đồ.',
    };
  }

  const next: InventoryItemEntry[] = [];
  let consumed: InventoryItemEntry | null = null;
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (i === idx) {
      consumed = { ...it, effect: { ...it.effect }, quantity: 1 };
      if (it.quantity > 1) {
        next.push({ ...it, effect: { ...it.effect }, quantity: it.quantity - 1 });
      }
    } else if (it.quantity > 0) {
      next.push({ ...it, effect: { ...it.effect } });
    }
  }

  return {
    ok: true,
    consumed,
    items: next,
    totalCount: getTotalInventoryCount(next),
  };
}

export function dropInventoryItem(
  items: readonly InventoryItemEntry[],
  itemId: string,
  qty = 1,
): InventoryOpResult {
  const safeQty = Math.max(1, Math.floor(qty));
  const idx = items.findIndex((it) => it.itemId === itemId && it.quantity > 0);
  if (idx < 0) {
    return {
      ok: false,
      items: items.map((it) => ({ ...it })),
      totalCount: getTotalInventoryCount(items),
      reason: 'Không tìm thấy vật phẩm để bỏ.',
    };
  }

  const next: InventoryItemEntry[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (i === idx) {
      const remain = it.quantity - safeQty;
      if (remain > 0) {
        next.push({ ...it, effect: { ...it.effect }, quantity: remain });
      }
    } else if (it.quantity > 0) {
      next.push({ ...it, effect: { ...it.effect } });
    }
  }

  return {
    ok: true,
    items: next,
    totalCount: getTotalInventoryCount(next),
  };
}

function sanitizeEffect(raw: unknown): ServiceEffect {
  if (!raw || typeof raw !== 'object') return { costVnd: 0 };
  const obj = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  return {
    costVnd: 0,
    hpDelta: num(obj.hpDelta),
    hungerDelta: num(obj.hungerDelta),
    thirstDelta: num(obj.thirstDelta),
    setFullHp: obj.setFullHp === true ? true : undefined,
    setFullThirst: obj.setFullThirst === true ? true : undefined,
  };
}

export function sanitizeInventory(raw: unknown): InventoryItemEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: InventoryItemEntry[] = [];
  let runningTotal = 0;

  for (let i = 0; i < raw.length; i += 1) {
    if (runningTotal >= MAX_INVENTORY_ITEMS) break;
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const itemId = typeof obj.itemId === 'string' && obj.itemId.trim() ? obj.itemId.trim().slice(0, 48) : '';
    const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 64) : '';
    const category: InventoryItemCategory | null =
      obj.category === 'food' ? 'food' : obj.category === 'drink' ? 'drink' : null;
    if (!itemId || !name || !category) continue;
    const rawQty =
      typeof obj.quantity === 'number' && Number.isFinite(obj.quantity)
        ? Math.floor(obj.quantity)
        : 0;
    if (rawQty <= 0) continue;
    const allowed = Math.min(rawQty, MAX_INVENTORY_ITEMS - runningTotal);
    if (allowed <= 0) break;

    const existing = out.find((e) => e.itemId === itemId);
    if (existing) {
      existing.quantity += allowed;
    } else {
      out.push({
        itemId,
        name,
        category,
        effectLabel:
          typeof obj.effectLabel === 'string' ? obj.effectLabel.slice(0, 64) : '',
        effect: sanitizeEffect(obj.effect),
        quantity: allowed,
      });
    }
    runningTotal += allowed;
  }

  return out;
}
