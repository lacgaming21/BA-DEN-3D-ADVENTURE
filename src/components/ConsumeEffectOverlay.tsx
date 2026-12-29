import { CupSoda, Sparkles, UtensilsCrossed } from 'lucide-react';
import type { InventoryItemCategory } from '../world/inventorySystem';

export interface ActiveConsumeEffect {
  id: number;
  category: InventoryItemCategory;
  itemName: string;
  effectLabel: string;
}

interface ConsumeEffectOverlayProps {
  effect: ActiveConsumeEffect | null;
  lowSpec: boolean;
}

export function ConsumeEffectOverlay({ effect, lowSpec }: ConsumeEffectOverlayProps) {
  if (!effect) return null;
  const isFood = effect.category === 'food';

  return (
    <div
      key={effect.id}
      data-testid="consume-effect-overlay"
      data-kind={effect.category}
      className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center overflow-hidden"
    >
      {/* Screen-edge energy vignette pulse (pure CSS gradient, zero blur filter) */}
      <div
        className="absolute inset-0 animate-[consumeFlash_1.2s_ease-out_forwards]"
        style={{
          background: isFood
            ? 'radial-gradient(circle at center, rgba(251,191,36,0) 46%, rgba(245,158,11,0.34) 100%)'
            : 'radial-gradient(circle at center, rgba(56,189,248,0) 46%, rgba(14,165,233,0.38) 100%)',
        }}
      />

      {/* Lightweight crumb / droplet burst particles (disabled on ultra-low Mali) */}
      {!lowSpec && (
        <div className="relative h-40 w-40">
          {Array.from({ length: 10 }, (_, idx) => {
            const angle = (idx / 10) * Math.PI * 2;
            const tx = Math.round(Math.cos(angle) * (62 + (idx % 3) * 18));
            const ty = Math.round(Math.sin(angle) * (54 + (idx % 2) * 20) - (isFood ? 10 : 28));
            return (
              <span
                key={idx}
                className={`absolute left-1/2 top-1/2 h-2.5 w-2.5 rounded-full animate-[consumeParticle_0.95s_ease-out_forwards] ${
                  isFood ? 'bg-amber-300' : 'bg-sky-300'
                }`}
                style={
                  {
                    '--tx': `${tx}px`,
                    '--ty': `${ty}px`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
      )}

      {/* Center Action Pop Card */}
      <div
        className={`absolute flex flex-col items-center gap-1 rounded-2xl border px-5 py-3 shadow-2xl animate-[consumeBadge_1.35s_ease-out_forwards] ${
          isFood
            ? 'border-amber-300/65 bg-[#2a1b08]/90 text-amber-100'
            : 'border-sky-300/65 bg-[#082230]/90 text-sky-100'
        }`}
      >
        <div className="flex items-center gap-2 text-sm font-bold">
          {isFood ? (
            <UtensilsCrossed className="h-5 w-5 text-amber-300" />
          ) : (
            <CupSoda className="h-5 w-5 text-sky-300" />
          )}
          <span>{isFood ? `Đang ăn ${effect.itemName}...` : `Đang uống ${effect.itemName}...`}</span>
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="text-xs font-semibold text-emerald-300">{effect.effectLabel}</div>
      </div>
    </div>
  );
}
