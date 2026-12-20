import React from 'react';
import { CardInstance, isCatCard } from '../engine';
import { CardView } from './CardView';

const MAX_DISPLAYED_DISCARD = 8;

function hashString(input: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h;
}

function seededRange(cardId: string, salt: number, min: number, max: number): number {
  const ratio = hashString(`${cardId}:${salt}`, 0x811c9dc5 + salt * 97) / 0xffffffff;
  return min + ratio * (max - min);
}

export interface DiscardCardTransform {
  offsetX: number;
  offsetY: number;
  rotateDeg: number;
}

/**
 * Deterministic organic offset/rotation per card so the discard stack never
 * jumps or re-shuffles when new cards are played.
 */
export function getDiscardCardTransform(
  cardId: string,
  comboIndex?: number,
  comboSize?: number
): DiscardCardTransform {
  if (comboIndex !== undefined && comboSize && comboSize >= 2) {
    const jitterX = seededRange(cardId, 11, -4, 4);
    const jitterY = seededRange(cardId, 23, -5, 5);
    const jitterRot = seededRange(cardId, 37, -2.5, 2.5);

    if (comboSize === 2) {
      const baseOffset = comboIndex === 0 ? -28 : 28;
      const baseRot = comboIndex === 0 ? -10 : 10;
      return {
        offsetX: Math.round((baseOffset + jitterX) * 10) / 10,
        offsetY: Math.round(jitterY * 10) / 10,
        rotateDeg: Math.round((baseRot + jitterRot) * 10) / 10,
      };
    }

    // Combo 3x: evenly fanned around the center
    const baseOffset = comboIndex === 0 ? -38 : comboIndex === 1 ? 0 : 38;
    const baseRot = comboIndex === 0 ? -14 : comboIndex === 1 ? 0 : 14;
    return {
      offsetX: Math.round((baseOffset + jitterX) * 10) / 10,
      offsetY: Math.round((comboIndex === 1 ? -4 : 2) + jitterY),
      rotateDeg: Math.round((baseRot + jitterRot) * 10) / 10,
    };
  }

  return {
    offsetX: Math.round(seededRange(cardId, 1, -20, 20) * 10) / 10,
    offsetY: Math.round(seededRange(cardId, 2, -15, 15) * 10) / 10,
    rotateDeg: Math.round(seededRange(cardId, 3, -25, 25) * 10) / 10,
  };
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
  stagedComboCards?: CardInstance[];
}

/**
 * Renders the center discard pile as a natural messy tabletop stack:
 * every card is positioned absolutely around the exact same center with
 * deterministic seeded offsets/rotations (offsetX -20..+20px, offsetY -15..+15px,
 * rotate -25..+25deg), while trailing Cat Combos (x2/x3) — including staged
 * pre-target combo cards — fan slightly side-by-side on top.
 */
export const DiscardSpread: React.FC<DiscardSpreadProps> = ({
  recentCards,
  stagedComboCards = [],
}) => {
  const combined =
    stagedComboCards.length > 0
      ? [
          ...recentCards.filter(
            (c) => !stagedComboCards.some((s) => s.id === c.id)
          ),
          ...stagedComboCards,
        ]
      : recentCards;
  const displayed = combined.slice(-MAX_DISPLAYED_DISCARD);
  const count = displayed.length;

  if (count === 0) {
    return (
      <div className="relative flex items-center justify-center w-[156px] h-[142px] sm:w-[216px] sm:h-[184px] lg:w-[240px] lg:h-[206px]">
        <div className="w-[74px] h-[104px] sm:w-[96px] sm:h-[136px] lg:w-[106px] lg:h-[148px] rounded-[12px] border-2 border-dashed border-[#FFD166]/45 bg-[#240705]/45 flex flex-col items-center justify-center text-center p-2 text-[#FFF3B0]/85">
          <span className="text-xl sm:text-2xl mb-0.5">🃏</span>
          <span className="text-[10px] font-semibold">Chưa đánh</span>
        </div>
      </div>
    );
  }

  const trailingComboCount = getTrailingComboCount(displayed);
  const comboStartIdx =
    trailingComboCount >= 2 ? count - trailingComboCount : -1;

  return (
    <div className="relative flex items-center justify-center w-[156px] h-[142px] sm:w-[216px] sm:h-[184px] lg:w-[240px] lg:h-[206px] overflow-visible">
      {displayed.map((card, idx) => {
        const isComboCard = comboStartIdx !== -1 && idx >= comboStartIdx;
        const showComboBadge =
          comboStartIdx !== -1 && idx === count - 1 && trailingComboCount >= 2;
        const tf = getDiscardCardTransform(
          card.id,
          isComboCard ? idx - comboStartIdx : undefined,
          isComboCard ? trailingComboCount : undefined
        );

        return (
          <div
            key={card.id}
            className="absolute left-1/2 top-1/2 w-[72px] h-[101px] sm:w-[96px] sm:h-[136px] lg:w-[106px] lg:h-[148px]"
            style={{
              zIndex: 10 + idx,
              transform: `translate(-50%, -50%) translate3d(${tf.offsetX}px, ${tf.offsetY}px, 0) rotate(${tf.rotateDeg}deg)`,
            }}
          >
            <CardView
              type={card.type}
              cardId={card.id}
              size="md"
              className={`!w-full !h-full !shadow-[0_6px_14px_rgba(0,0,0,0.52),0_2px_4px_rgba(0,0,0,0.4)] ${
                isComboCard
                  ? 'ring-2 ring-[#FFE066]/90 !shadow-[0_8px_18px_rgba(0,0,0,0.58),0_0_16px_rgba(255,215,70,0.65)]'
                  : ''
              }`}
            />

            {showComboBadge && (
              <span className="pointer-events-none absolute -top-2.5 -right-2 z-20 px-1.5 py-0.5 rounded-full bg-[#FFB732] text-[#1C0A0A] border-2 border-[#1C0A0A] font-display font-extrabold text-[10px] sm:text-xs leading-none shadow-md">
                x{trailingComboCount}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
