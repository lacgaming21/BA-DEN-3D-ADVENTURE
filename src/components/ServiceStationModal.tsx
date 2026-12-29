import { Backpack, Coffee, Coins, CupSoda, Tent, UtensilsCrossed, X } from 'lucide-react';
import { MAX_INVENTORY_ITEMS } from '../world/inventorySystem';
import { formatVnd } from '../world/saveSystem';
import {
  SERVICE_STATION_BADGE_LABEL,
  type ServiceMenuItem,
  type ServiceStationDef,
} from '../world/serviceStations';
import type { SurvivalState } from '../world/survivalAndEconomy';

interface ServiceStationModalProps {
  station: ServiceStationDef;
  survival: SurvivalState;
  inventoryCount?: number;
  onOpenInventory?: () => void;
  onSelect: (item: ServiceMenuItem) => void;
  onClose: () => void;
}

export function ServiceStationModal({
  station,
  survival,
  inventoryCount = 0,
  onOpenInventory,
  onSelect,
  onClose,
}: ServiceStationModalProps) {
  const isBagItemStation = station.kind === 'food' || station.kind === 'drink';
  const bagFull = isBagItemStation && inventoryCount >= MAX_INVENTORY_ITEMS;
  const Icon =
    station.kind === 'food'
      ? UtensilsCrossed
      : station.kind === 'drink'
        ? CupSoda
        : station.kind === 'hammock'
          ? Coffee
          : Tent;

  return (
    <div
      data-testid="service-station-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#eed796]/35 bg-[#122015]/96 p-5 text-[#f4efe1] shadow-[0_24px_64px_rgba(0,0,0,0.55)]">
        <div className="flex items-start justify-between gap-3 border-b border-[#eed796]/18 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#eed796]/35 bg-[#eed796]/15 text-[#eed796]">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#eed796]/85">
                {SERVICE_STATION_BADGE_LABEL[station.kind]}
              </div>
              <h3 className="font-display text-lg font-bold text-[#fff8e6]">
                {station.name}
              </h3>
              <p className="text-[11px] text-[#c7d3c2]">
                {isBagItemStation
                  ? `${station.subtitle} · Mua xong sẽ bỏ vào túi đồ`
                  : station.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg border border-white/15 p-1.5 text-[#d9d2bd] transition hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/25 px-3 py-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-bold tabular-nums text-[#f3d67d]">
            <Coins className="h-3.5 w-3.5" />
            {formatVnd(survival.money)}
          </span>
          {isBagItemStation && (
            <button
              type="button"
              data-testid="service-open-bag-btn"
              onClick={onOpenInventory}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums transition ${
                bagFull
                  ? 'border-rose-400/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                  : 'border-[#eed796]/35 bg-[#eed796]/12 text-[#eed796] hover:bg-[#eed796]/22'
              }`}
            >
              <Backpack className="h-3 w-3" />
              <span>
                Túi đồ {inventoryCount}/{MAX_INVENTORY_ITEMS}
              </span>
            </button>
          )}
        </div>

        {bagFull && (
          <div className="mt-2 rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-[11px] font-medium text-rose-200">
            Túi đồ đã đầy ({MAX_INVENTORY_ITEMS}/{MAX_INVENTORY_ITEMS}). Hãy mở túi ăn/uống hoặc bỏ bớt món trước khi mua thêm.
          </div>
        )}

        <div className="mt-3 space-y-2">
          {station.items.map((item) => {
            const canAfford = survival.money >= item.priceVnd;
            const disabled = !canAfford || bagFull;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.04] p-3 transition hover:border-[#eed796]/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#fff8e6]">{item.name}</div>
                  <div className="mt-0.5 text-[11px] text-[#c5d1c0]">{item.description}</div>
                  <div className="mt-1 text-[11px] font-medium text-[#9fe0ab]">
                    {item.effectLabel}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  data-testid={`buy-service-${item.id}`}
                  onClick={() => onSelect(item)}
                  className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold tabular-nums transition ${
                    !disabled
                      ? 'bg-[#eed796] text-[#132115] hover:bg-[#f6e3a8]'
                      : 'cursor-not-allowed bg-white/10 text-white/40'
                  }`}
                >
                  <div>{formatVnd(item.priceVnd)}</div>
                  {isBagItemStation && (
                    <div className="text-[10px] font-medium opacity-80">+ Vào túi</div>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          {isBagItemStation && onOpenInventory ? (
            <button
              type="button"
              onClick={onOpenInventory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#eed796]/35 bg-[#eed796]/12 px-3 py-1.5 text-xs font-semibold text-[#eed796] hover:bg-[#eed796]/22"
            >
              <Backpack className="h-3.5 w-3.5" />
              Mở Túi đồ [B]
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 px-3.5 py-1.5 text-xs text-[#dfd9c5] hover:bg-white/10"
          >
            Đóng (ESC)
          </button>
        </div>
      </div>
    </div>
  );
}
