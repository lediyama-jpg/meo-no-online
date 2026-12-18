import React, { useEffect, useRef, useState } from 'react';
import { Check, Hand } from 'lucide-react';
import { MaskedPlayer } from '../engine';
import { AvatarView } from './AvatarView';
import { CardView } from './CardView';

interface Combo2StealOverlayProps {
  target: MaskedPlayer;
  cardCount: number;
  turnSecondsLeft: number | null;
  onConfirmSteal: (cardIndex: number) => void;
}

/**
 * Interactive face-down fan steal for Combo 2x.
 * Security: receives ONLY `cardCount: number` and dispatches ONLY `cardIndex` (`0..n-1`);
 * no card IDs or types from the target's hand are ever present on the client.
 */
export const Combo2StealOverlay: React.FC<Combo2StealOverlayProps> = ({
  target,
  cardCount,
  turnSecondsLeft,
  onConfirmSteal,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const fanContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(560);

  useEffect(() => {
    setSelectedIndex(null);
  }, [target.id, cardCount]);

  useEffect(() => {
    const el = fanContainerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setContainerWidth(w);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = Math.max(1, cardCount);
  const cardW = Math.round(Math.max(62, Math.min(104, containerWidth / 5.4)));
  const cardH = Math.round(cardW * 1.42);

  let overlapMarginPx = 0;
  if (n > 1) {
    const usable = Math.max(cardW + 24, containerWidth - 36);
    const maxStep = cardW * 0.88;
    const minStep = cardW * 0.28;
    const fittedStep = (usable - cardW) / (n - 1);
    const step = Math.min(maxStep, Math.max(minStep, fittedStep));
    overlapMarginPx = Math.round(step - cardW);
  }

  const maxFanDeg = Math.min(13, Math.max(5, n * 1.5));
  const maxArcDropPx = Math.min(20, n * 2.2);

  const secsText =
    turnSecondsLeft !== null ? `${Math.max(0, Math.ceil(turnSecondsLeft))}s` : null;

  const handleSlotClick = (idx: number) => {
    if (selectedIndex === idx) {
      onConfirmSteal(idx);
      return;
    }
    setSelectedIndex(idx);
  };

  return (
    <div className="fixed inset-0 z-[48] bg-[#120303]/72 backdrop-blur-[3px] flex flex-col items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-2xl rounded-[18px] bg-[#240B0B]/95 border-2 border-[#FFB732] shadow-[0_0_36px_rgba(255,183,50,0.35),0_16px_40px_rgba(0,0,0,0.8)] p-4 sm:p-6 flex flex-col items-center gap-4 animate-card-pop text-[#FFF8F0]">
        {/* Header with Target Avatar & Timer */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#3A1616] border-2 border-[#FFB732] p-0.5 flex items-center justify-center shrink-0">
              <AvatarView
                avatar={target.avatar}
                alt={target.name}
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FFB732]/20 border border-[#FFB732]/45 text-[#FFB732] text-[10px] sm:text-xs font-extrabold uppercase">
                <Hand className="w-3 h-3" />
                COMBO 2x — RÚT BÀI ÚP
              </div>
              <h3 className="font-display text-lg sm:text-2xl font-extrabold uppercase tracking-wide text-[#FFF8F0] truncate">
                Chọn 1 lá trên tay {target.name} ({cardCount} lá)
              </h3>
            </div>
          </div>

          {secsText && (
            <span className="px-3 py-1 rounded-full bg-[#E63946] border border-[#1C0A0A] font-display font-extrabold text-sm sm:text-base text-white shadow">
              ⏱️ {secsText}
            </span>
          )}
        </div>

        <p className="text-xs text-[#D4B2A7] text-center">
          Toàn bộ {cardCount} lá trên tay {target.name} đang úp đúng thứ tự từ trái sang phải. Chạm chọn vị trí rồi bấm xác nhận để cướp!
        </p>

        {/* Responsive Enlarged Face-Down Fan (0..cardCount-1) */}
        <div
          ref={fanContainerRef}
          className="w-full pt-8 pb-4 flex items-end justify-center overflow-visible"
        >
          <div className="flex items-end justify-center overflow-visible">
            {Array.from({ length: cardCount }).map((_, idx) => {
              const isSelected = selectedIndex === idx;
              const t = n > 1 ? (idx / (n - 1)) * 2 - 1 : 0;
              const fanAngle = t * maxFanDeg;
              const arcY = t * t * maxArcDropPx;

              return (
                <button
                  key={idx}
                  type="button"
                  data-anim-anchor={`steal-slot:${idx}`}
                  aria-label={`Lá úp vị trí ${idx + 1}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSlotClick(idx)}
                  style={{
                    marginLeft: idx === 0 ? '0px' : `${overlapMarginPx}px`,
                    zIndex: isSelected ? 40 : 10 + idx,
                    transform: isSelected
                      ? 'translateY(-26px) scale(1.12) rotate(0deg)'
                      : `rotate(${fanAngle.toFixed(1)}deg) translateY(${arcY.toFixed(1)}px)`,
                    animationDelay: `${Math.min(idx * 28, 220)}ms`,
                  }}
                  className={`relative shrink-0 rounded-[12px] transition-transform duration-150 focus:outline-none cursor-pointer animate-card-pop ${
                    isSelected
                      ? 'ring-[3px] ring-[#FFB732] shadow-[0_0_24px_rgba(255,183,50,0.85)]'
                      : 'hover:-translate-y-4 hover:z-30'
                  }`}
                >
                  <CardView
                    faceDown
                    size="md"
                    className="!cursor-pointer hover:!translate-y-0"
                    style={{
                      width: `${cardW}px`,
                      height: `${cardH}px`,
                    }}
                  />
                  <span
                    className={`absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold border border-[#1C0A0A] shadow ${
                      isSelected
                        ? 'bg-[#FFB732] text-[#1C0A0A]'
                        : 'bg-[#2A1111]/95 text-[#FFF8F0]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            disabled={selectedIndex === null}
            onClick={() => {
              if (selectedIndex !== null) onConfirmSteal(selectedIndex);
            }}
            className="comic-cta inline-flex items-center gap-2 px-6 py-2.5 rounded-[12px] disabled:opacity-45 disabled:cursor-not-allowed text-[#FFF8F0] font-display font-extrabold uppercase tracking-wider text-base sm:text-lg cursor-pointer"
          >
            <Check className="w-5 h-5" />
            {selectedIndex !== null
              ? `Cướp lá vị trí #${selectedIndex + 1}!`
              : 'Chọn 1 lá úp bên trên'}
          </button>
        </div>
      </div>
    </div>
  );
};
