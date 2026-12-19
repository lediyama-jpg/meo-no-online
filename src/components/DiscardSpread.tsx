import React from 'react';
import { CardInstance, isCatCard } from '../engine';
import { CardView } from './CardView';

const MAX_DISPLAYED_DISCARD = 5;

function seededTiltDeg(cardId: string): number {
  let hash = 0;
  for (let i = 0; i < cardId.length; i++) {
    hash = (hash * 31 + cardId.charCodeAt(i)) >>> 0;
  }
  // Gentle deterministic angle between -3.5° and +3.5°
  const normalized = (hash % 71) - 35; // -35..+35
  return Math.round(normalized) / 10;
}

export function getTrailingComboCount(cards: readonly CardInstance[]): number {
  const len = cards.length;
  if (len < 2) return 0;
  const lastType = cards[len - 1].type;
  if (!isCatCard(lastType)) return 0;
  if (
    len >= 3 &&
    cards[len - 2].type === lastType &&
    cards[len - 3].type === lastType
  ) {
    return 3;
  }
  if (cards[len - 2].type === lastType) {
    return 2;
  }
  return 0;
}

interface DiscardSpreadProps {
  recentCards: CardInstance[];
  totalCount: number;
  latestAngleDeg?: number;
}

/**
 * Renders the center discard area as a tidy horizontal spread instead of
 * stacking everything at one coordinate. Trailing Cat Combos (x2/x3) are
 * cleanly separated side-by-side with a compact badge, and overflow cards
 * are capped to the most recent 5 so nothing spills into avatars or hands.
 */
export const DiscardSpread: React.FC<DiscardSpreadProps> = ({
  recentCards,
  totalCount,
  latestAngleDeg = 0,
}) => {
  const displayed = recentCards.slice(-MAX_DISPLAYED_DISCARD);
  const count = displayed.length;

  if (count === 0) {
    return (
      <div className="w-[74px] h-[104px] sm:w-[96px] sm:h-[136px] lg:w-[106px] lg:h-[148px] rounded-[12px] border-2 border-dashed border-[#FFD166]/45 bg-[#240705]/45 flex flex-col items-center justify-center text-center p-2 text-[#FFF3B0]/85">
        <span className="text-xl sm:text-2xl mb-0.5">🃏</span>
        <span className="text-[10px] font-semibold">Chưa đánh</span>
      </div>
    );
  }

  const trailingComboCount = getTrailingComboCount(displayed);
  const comboStartIdx =
    trailingComboCount >= 2 ? count - trailingComboCount : -1;

  // Responsive card width shrinks slightly as more cards are fanned horizontally
  const cardWidthClass =
    count === 1
      ? 'w-[74px] sm:w-[96px] lg:w-[106px]'
      : count === 2
        ? 'w-[clamp(64px,15.5vw,96px)]'
        : count === 3
          ? 'w-[clamp(58px,13vw,88px)]'
          : 'w-[clamp(52px,10.5vw,80px)]';

  const hasHiddenOlder = totalCount > count;

  const getMarginLeft = (idx: number): string => {
    if (idx === 0) return '0px';
    const isInsideTrailingCombo =
      comboStartIdx !== -1 && idx > comboStartIdx;

    if (isInsideTrailingCombo) {
      if (count === 2) return 'clamp(4px, 0.9vw, 10px)';
      if (count === 3) return 'clamp(-8px, 0.3vw, 8px)';
      return 'clamp(-14px, -0.3vw, 4px)';
    }

    if (count === 2) return 'clamp(-10px, 0.3vw, 6px)';
    if (count === 3) return 'clamp(-22px, -1.2vw, -6px)';
    if (count === 4) return 'clamp(-28px, -1.8vw, -12px)';
    return 'clamp(-30px, -2.2vw, -16px)';
  };

  const getAngle = (card: CardInstance, idx: number): number => {
    if (comboStartIdx !== -1 && idx >= comboStartIdx) {
      const localIdx = idx - comboStartIdx;
      if (trailingComboCount === 2) return localIdx === 0 ? -3.5 : 3.5;
      if (trailingComboCount === 3) {
        return localIdx === 0 ? -5 : localIdx === 1 ? 0 : 5;
      }
    }
    if (idx === count - 1) {
      // Keep the newest card very readable (subtle tilt only)
      return Math.max(-4, Math.min(4, Math.round(latestAngleDeg * 0.45 * 10) / 10));
    }
    return seededTiltDeg(card.id);
  };

  return (
    <div className="relative flex items-end justify-center overflow-visible">
      {displayed.map((card, idx) => {
        const isLatest = idx === count - 1;
        const isComboCard = comboStartIdx !== -1 && idx >= comboStartIdx;
        const showComboBadge =
          comboStartIdx !== -1 && idx === count - 1 && trailingComboCount >= 2;
        const angle = getAngle(card, idx);
        const liftY = isComboCard ? -3 : isLatest ? -2 : 0;

        return (
          <div
            key={card.id}
            className={`relative shrink-0 aspect-[5/7] ${cardWidthClass} transition-transform duration-200`}
            style={{
              marginLeft: getMarginLeft(idx),
              zIndex: 10 + idx,
              transform: `translateY(${liftY}px) rotate(${angle}deg)`,
            }}
          >
            {/* Subtle paper stack edge behind the oldest displayed card when more exist */}
            {idx === 0 && hasHiddenOlder && (
              <div
                aria-hidden="true"
                className="absolute inset-0 -translate-x-1.5 translate-y-1 rounded-[12px] bg-white/75 border-[1.5px] border-[#1F0C0C] -rotate-6 pointer-events-none"
              />
            )}

            <CardView
              type={card.type}
              cardId={card.id}
              size="md"
              className={`!w-full !h-full relative ${
                isComboCard
                  ? 'ring-2 ring-[#FFE066]/90 shadow-[0_0_16px_rgba(255,215,70,0.65)]'
                  : ''
              }`}
            />

            {showComboBadge && (
              <span className="pointer-events-none absolute -top-2.5 -right-1.5 z-20 px-1.5 py-0.5 rounded-full bg-[#FFB732] text-[#1C0A0A] border-2 border-[#1C0A0A] font-display font-extrabold text-[10px] sm:text-xs leading-none shadow-md">
                x{trailingComboCount}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
