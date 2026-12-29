import { Backpack, Clock, Coins, Droplets, Heart, Utensils } from 'lucide-react';
import { MAX_INVENTORY_ITEMS } from '../world/inventorySystem';
import { formatVnd } from '../world/saveSystem';
import { formatTimePeriodVi, type SurvivalState } from '../world/survivalAndEconomy';

interface SurvivalHudProps {
  survival: SurvivalState;
  activeSaveName: string | null;
  inventoryCount?: number;
  onOpenInventory?: () => void;
}

export function SurvivalHud({
  survival,
  activeSaveName,
  inventoryCount = 0,
  onOpenInventory,
}: SurvivalHudProps) {
  const hpPct = Math.round(Math.max(0, Math.min(100, survival.hp)));
  const hungerPct = Math.round(Math.max(0, Math.min(100, survival.hunger)));
  const thirstPct = Math.round(Math.max(0, Math.min(100, survival.thirst)));
  const clockText = formatTimePeriodVi(survival.timeOfDayMinutes);

  return (
    <div
      data-testid="survival-hud"
      className="pointer-events-none flex w-[224px] flex-col gap-1.5 rounded-xl border border-[#eed796]/28 bg-[#0f1c12]/80 px-3 py-2 text-[#f4efe1] shadow-[0_8px_24px_rgba(0,0,0,0.34)]"
    >
      {/* Money + Active Save */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1">
        <span
          data-testid="hud-money"
          className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-[#f3d67d]"
        >
          <Coins className="h-3.5 w-3.5 text-[#eed796]" />
          {formatVnd(survival.money)}
        </span>
        {activeSaveName && (
          <span className="truncate text-[10px] font-medium text-[#b8c7b6]">
            {activeSaveName}
          </span>
        )}
      </div>

      {/* HP / Hunger / Thirst bars */}
      <div className="space-y-1">
        <BarRow
          icon={<Heart className="h-3 w-3 text-rose-400" />}
          label="Máu"
          value={hpPct}
          barClass="bg-gradient-to-r from-red-600 to-rose-400"
          warn={hpPct <= 25}
        />
        <BarRow
          icon={<Utensils className="h-3 w-3 text-amber-400" />}
          label="Đói"
          value={hungerPct}
          barClass="bg-gradient-to-r from-orange-600 to-amber-400"
          warn={hungerPct <= 20}
        />
        <BarRow
          icon={<Droplets className="h-3 w-3 text-sky-400" />}
          label="Nước"
          value={thirstPct}
          barClass="bg-gradient-to-r from-blue-600 to-sky-400"
          warn={thirstPct <= 20}
        />
      </div>

      {/* Day / Time clock */}
      <div className="flex items-center justify-between border-t border-white/10 pt-1 text-[10px] text-[#d5e0d1]">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3 w-3 text-[#eed796]/85" />
          <span data-testid="hud-clock">{clockText}</span>
        </span>
        <span className="text-[#a8baa4]">Ngày {survival.dayNumber}</span>
      </div>

      {/* 200-Item Backpack Button */}
      {onOpenInventory && (
        <button
          type="button"
          tabIndex={-1}
          data-testid="hud-inventory-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenInventory();
          }}
          className="pointer-events-auto flex items-center justify-between rounded-lg border border-[#eed796]/30 bg-[#18291b]/92 px-2 py-1 text-[11px] font-semibold text-[#f3e6bd] transition hover:border-[#eed796]/60 hover:bg-[#223926]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Backpack className="h-3.5 w-3.5 text-[#eed796]" />
            <span>Túi đồ</span>
          </span>
          <span
            data-testid="hud-inventory-count"
            className={`tabular-nums ${
              inventoryCount >= MAX_INVENTORY_ITEMS ? 'text-rose-300' : 'text-[#a8cf8c]'
            }`}
          >
            {inventoryCount}/{MAX_INVENTORY_ITEMS} <span className="text-[#b8c7b6]">[B]</span>
          </span>
        </button>
      )}
    </div>
  );
}

function BarRow({
  icon,
  label,
  value,
  barClass,
  warn,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  barClass: string;
  warn: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="shrink-0">{icon}</span>
      <span className="w-8 shrink-0 text-[10px] text-[#d8dfd5]">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/12">
        <div
          className={`h-full rounded-full transition-all duration-200 ${barClass} ${
            warn ? 'animate-pulse' : ''
          }`}
          style={{ width: `${value}%` }}
        />
      </div>
      <span
        className={`w-10 shrink-0 text-right text-[10px] font-semibold tabular-nums ${
          warn ? 'text-rose-300' : 'text-[#efe9d8]'
        }`}
      >
        {value}/100
      </span>
    </div>
  );
}
