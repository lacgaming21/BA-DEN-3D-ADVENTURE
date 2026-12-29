import { useState } from 'react';
import { Backpack, CupSoda, Trash2, UtensilsCrossed, X } from 'lucide-react';
import {
  MAX_INVENTORY_ITEMS,
  getTotalInventoryCount,
  type InventoryItemEntry,
} from '../world/inventorySystem';

interface InventoryModalProps {
  open: boolean;
  items: readonly InventoryItemEntry[];
  onConsume: (itemId: string) => void;
  onDropOne: (itemId: string) => void;
  onClose: () => void;
}

export function InventoryModal({
  open,
  items,
  onConsume,
  onDropOne,
  onClose,
}: InventoryModalProps) {
  const [filter, setFilter] = useState<'all' | 'food' | 'drink'>('all');
  if (!open) return null;

  const totalCount = getTotalInventoryCount(items);
  const pct = Math.min(100, Math.round((totalCount / MAX_INVENTORY_ITEMS) * 100));
  const filtered =
    filter === 'all' ? items : items.filter((it) => it.category === filter);

  return (
    <div
      role="dialog"
      aria-label="Túi đồ hành trang"
      data-testid="inventory-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/58 p-4"
    >
      <div className="flex max-h-[84vh] w-full max-w-lg flex-col rounded-2xl border border-[#eed796]/35 bg-[#122015]/96 p-5 text-[#f4efe1] shadow-[0_24px_64px_rgba(0,0,0,0.55)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#eed796]/18 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#eed796]/35 bg-[#eed796]/15 text-[#eed796]">
              <Backpack className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#fff8e6]">
                Túi Đồ Hành Trang
              </h3>
              <p className="text-[11px] text-[#c7d3c2]">
                Đựng tối đa {MAX_INVENTORY_ITEMS} món · Mua đồ ăn &amp; nước sẽ tự cất vào túi
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="inventory-close-btn"
            onClick={onClose}
            aria-label="Đóng túi đồ"
            className="rounded-lg border border-white/15 p-1.5 text-[#d9d2bd] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Capacity Bar */}
        <div className="mt-3 rounded-xl border border-white/10 bg-black/28 px-3 py-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#c5d1c0]">Sức chứa túi đồ</span>
            <span
              data-testid="inventory-capacity-text"
              className={`font-bold tabular-nums ${
                totalCount >= MAX_INVENTORY_ITEMS ? 'text-rose-300' : 'text-[#eed796]'
              }`}
            >
              {totalCount}/{MAX_INVENTORY_ITEMS} món
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/12">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                totalCount >= MAX_INVENTORY_ITEMS
                  ? 'bg-rose-400'
                  : 'bg-gradient-to-r from-[#a8cf8c] to-[#eed796]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="mt-3 flex items-center gap-1.5 text-xs">
          {(
            [
              ['all', 'Tất cả'],
              ['food', 'Đồ ăn'],
              ['drink', 'Nước uống'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg border px-3 py-1.5 font-semibold transition ${
                filter === key
                  ? 'border-[#eed796] bg-[#eed796] text-[#142215]'
                  : 'border-white/12 bg-white/[0.05] text-[#d5dfd2] hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Item List */}
        <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/18 py-10 text-center">
              <Backpack className="h-8 w-8 text-[#9ab099]/50" />
              <div className="mt-2 text-sm font-semibold text-[#e6e0ce]">
                {items.length === 0 ? 'Túi đồ đang trống' : 'Không có món thuộc mục này'}
              </div>
              <p className="mt-1 max-w-xs text-[11px] text-[#aebfaa]">
                Ghé Quán Ăn Đặc Sản Tây Ninh hoặc Quán Nước Giải Khát để mua đồ mang theo leo núi!
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const ItemIcon = item.category === 'food' ? UtensilsCrossed : CupSoda;
              return (
                <div
                  key={item.itemId}
                  data-testid={`inventory-item-${item.itemId}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.04] p-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                        item.category === 'food'
                          ? 'border-amber-300/35 bg-amber-400/15 text-amber-300'
                          : 'border-sky-300/35 bg-sky-400/15 text-sky-300'
                      }`}
                    >
                      <ItemIcon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-[#fff8e6]">
                          {item.name}
                        </span>
                        <span
                          data-testid={`inventory-qty-${item.itemId}`}
                          className="shrink-0 rounded-md bg-white/12 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#eed796]"
                        >
                          ×{item.quantity}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-[#9fe0ab]">
                        {item.effectLabel}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`consume-item-${item.itemId}`}
                      onClick={() => onConsume(item.itemId)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        item.category === 'food'
                          ? 'bg-amber-300 text-[#2b1d0b] hover:bg-amber-200'
                          : 'bg-sky-300 text-[#0c2736] hover:bg-sky-200'
                      }`}
                    >
                      {item.category === 'food' ? 'Ăn' : 'Uống'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Bỏ 1 ${item.name}`}
                      onClick={() => onDropOne(item.itemId)}
                      className="rounded-lg border border-white/15 p-1.5 text-[#c7d3c2] hover:bg-rose-500/20 hover:text-rose-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-[#aebfaa]">
          <span>Phím tắt: [B] hoặc [I] để mở/đóng nhanh</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 px-3 py-1 text-xs text-[#efe8d5] hover:bg-white/10"
          >
            Đóng (ESC)
          </button>
        </div>
      </div>
    </div>
  );
}
