import React from 'react';
import { Swords } from 'lucide-react';
import { CARD_BACK_IMAGE } from '../config/cardAssets';
import { MaskedPlayer } from '../engine';
import { EmoteBubble } from '../hooks/useGameController';
import { AvatarView } from './AvatarView';

export type FanPlacement =
  | 'right'
  | 'bottom'
  | 'left'
  | 'bottom-left'
  | 'bottom-right'
  | 'none';

interface SeatNodeProps {
  player: MaskedPlayer;
  isTurn: boolean;
  turnsRemaining: number;
  emote?: EmoteBubble;
  displayCardCount?: number;
  isCountPopping?: boolean;
  isTurnPopping?: boolean;
  fanPlacement?: FanPlacement;
  compact?: boolean;
  isSelf?: boolean;
  targetStatus?: 'none' | 'valid' | 'invalid' | 'snapped';
  isCombo2Victim?: boolean;
  isTargetedVictim?: boolean;
  hideMiniFan?: boolean;
  onTargetPointerEnter?: () => void;
  onTargetPointerLeave?: () => void;
  onTargetPointerDown?: (pointerType: string) => void;
}

const AVATAR_BG_GRADIENTS = [
  'from-[#BAE6FD] to-[#38BDF8]',
  'from-[#FDE68A] to-[#F59E0B]',
  'from-[#FBCFE8] to-[#EC4899]',
  'from-[#DDD6FE] to-[#8B5CF6]',
  'from-[#BBF7D0] to-[#22C55E]',
  'from-[#FED7AA] to-[#F97316]',
];

function avatarBgForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_BG_GRADIENTS[hash % AVATAR_BG_GRADIENTS.length];
}

export const SeatNode: React.FC<SeatNodeProps> = ({
  player,
  isTurn,
  turnsRemaining,
  emote,
  displayCardCount,
  isCountPopping = false,
  isTurnPopping = false,
  fanPlacement = 'none',
  compact = false,
  isSelf = false,
  targetStatus = 'none',
  isCombo2Victim = false,
  isTargetedVictim = false,
  hideMiniFan = false,
  onTargetPointerEnter,
  onTargetPointerLeave,
  onTargetPointerDown,
}) => {
  const effectiveCount = displayCardCount ?? player.cardCount;
  const fanVisibleCount = Math.min(7, effectiveCount);
  const avatarBg = avatarBgForId(player.id);

  const renderFanCards = (isReflection = false) => {
    const mid = (fanVisibleCount - 1) / 2;
    const isSide = fanPlacement === 'right' || fanPlacement === 'left';

    return (
      <div className="relative flex items-center">
        {Array.from({ length: fanVisibleCount }).map((_, idx) => {
          const offset = idx - mid;
          const rot = isSide
            ? (fanPlacement === 'right' ? 1 : -1) * (offset * 4.5 + 8)
            : fanPlacement === 'bottom-left'
              ? offset * 4.5 + 10
              : fanPlacement === 'bottom-right'
                ? offset * 4.5 - 10
                : offset * 4.5;
          const shiftY = Math.abs(offset) * 1.4;

          return (
            <div
              key={idx}
              className="w-[24px] h-[34px] sm:w-[28px] sm:h-[40px] lg:w-[32px] lg:h-[45px] rounded-[4px] border border-[#1A0808] bg-[#240B0B] shadow-md overflow-hidden -ml-3 sm:-ml-3.5 first:ml-0"
              style={{
                transform: `rotate(${rot}deg) translateY(${shiftY}px)`,
              }}
            >
              <img
                src={CARD_BACK_IMAGE}
                alt=""
                draggable={false}
                className={`w-full h-full object-cover ${
                  isReflection ? 'opacity-70' : ''
                }`}
              />
            </div>
          );
        })}
      </div>
    );
  };

  const renderFanCluster = () => {
    if (
      fanPlacement === 'none' ||
      hideMiniFan ||
      !player.isAlive ||
      fanVisibleCount === 0
    ) {
      return null;
    }

    const offsetClass =
      fanPlacement === 'bottom'
        ? 'mt-1.5'
        : fanPlacement === 'bottom-left'
          ? 'mt-1 -ml-4'
          : fanPlacement === 'bottom-right'
            ? 'mt-1 ml-4'
            : '';

    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none flex flex-col items-center justify-center relative z-[8] ${offsetClass} ${
          isCombo2Victim ? 'animate-victim-fan-pulse scale-105 transition-transform' : ''
        }`}
      >
        {renderFanCards(false)}
        {/* Subtle mirror reflection on the red felt */}
        <div className="felt-card-reflection -mt-1.5 pointer-events-none">
          {renderFanCards(true)}
        </div>
      </div>
    );
  };

  const isTargetable = targetStatus === 'valid' || targetStatus === 'snapped';
  const isInvalidTarget = targetStatus === 'invalid';

  const seatBlock = (
    <div
      data-anim-anchor={isSelf ? undefined : `opponent:${player.id}`}
      role={isTargetable ? 'button' : undefined}
      tabIndex={isTargetable ? 0 : undefined}
      aria-label={isTargetable ? `Chọn mục tiêu ${player.name}` : undefined}
      onPointerEnter={isTargetable ? onTargetPointerEnter : undefined}
      onPointerLeave={isTargetable ? onTargetPointerLeave : undefined}
      onPointerDown={
        isTargetable
          ? (e) => {
              e.stopPropagation();
              onTargetPointerDown?.(e.pointerType || 'mouse');
            }
          : undefined
      }
      onKeyDown={
        isTargetable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onTargetPointerDown?.('mouse');
              }
            }
          : undefined
      }
      className={`relative z-[15] flex flex-col items-start select-none transition-all ${
        !player.isAlive ? 'opacity-55 grayscale-[35%]' : ''
      } ${isInvalidTarget ? 'opacity-35 grayscale pointer-events-none' : ''} ${
        isTargetable ? 'cursor-crosshair' : ''
      } ${targetStatus === 'snapped' ? 'scale-110 z-[35]' : ''}`}
    >
      {targetStatus === 'snapped' && (
        <div className="absolute -top-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#FFB732] text-[#1C0A0A] border border-[#1C0A0A] font-display font-extrabold text-[10px] uppercase tracking-wider shadow-lg whitespace-nowrap animate-bounce z-30">
          🎯 CHỌN
        </div>
      )}
      {isTargetedVictim && targetStatus === 'none' && (
        <div className="absolute -top-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#FFE066] text-[#1C0A0A] border border-[#1C0A0A] font-display font-extrabold text-[9px] sm:text-[10px] uppercase tracking-wider shadow-[0_0_12px_rgba(255,200,60,0.85)] whitespace-nowrap animate-pulse z-30">
          🎯 MỤC TIÊU
        </div>
      )}
      {/* Floating Emote / Short Comic Speech Bubble */}
      {emote && (() => {
        const isShortEmoji = emote.emoji.length <= 4;
        return (
          <div
            key={emote.seq}
            className={`animate-float-up pointer-events-none absolute -top-8 z-40 ${
              isSelf ? 'left-0' : 'left-1/2 -translate-x-1/2'
            } ${
              isShortEmoji
                ? 'text-2xl sm:text-3xl drop-shadow-lg'
                : 'px-2.5 py-1 rounded-full bg-[#FFF8F0] text-[#1C0A0A] border-2 border-[#1C0A0A] font-display font-extrabold text-[11px] sm:text-xs whitespace-nowrap shadow-[0_3px_0_#1C0A0A,0_8px_16px_rgba(0,0,0,0.5)]'
            }`}
          >
            {emote.emoji}
          </div>
        );
      })()}

      {/* Name Ribbon Above Avatar */}
      <div
        className={`mb-1 px-2 sm:px-2.5 py-0.5 rounded-r-full rounded-tl-md text-[11px] sm:text-xs font-bold shadow truncate max-w-[125px] sm:max-w-[145px] ${
          isTurn && player.isAlive
            ? 'bg-gradient-to-r from-[#FFB732] via-[#F26419] to-[#F26419]/25 text-[#1C0A0A]'
            : 'bg-gradient-to-r from-[#2186A4]/90 to-[#14556B]/25 text-[#FFF8F0]'
        }`}
      >
        {player.name}
      </div>

      {/* Avatar Box + White Numeric Card Badge */}
      <div className="relative flex items-center gap-1 sm:gap-1.5">
        <div
          className={`relative ${
            compact
              ? 'w-10 h-10 rounded-xl text-xl'
              : 'w-12 h-12 sm:w-14 sm:h-14 xl:w-16 xl:h-16 rounded-2xl text-2xl sm:text-3xl xl:text-4xl'
          } bg-gradient-to-br ${avatarBg} border-[2.5px] sm:border-[3px] border-white flex items-center justify-center shadow-lg shrink-0 transition-all ${
            targetStatus === 'snapped'
              ? 'ring-[4px] ring-[#FFE066] border-[#FFB732] shadow-[0_0_26px_rgba(255,183,50,0.95)]'
              : targetStatus === 'valid'
                ? 'ring-[2px] ring-[#FFB732]/75 animate-pulse'
                : isTargetedVictim
                  ? 'ring-[4px] ring-[#FFE066] border-[#FFB732] shadow-[0_0_28px_rgba(255,200,60,0.92)] animate-pulse'
                  : isTurn && player.isAlive
                    ? 'animate-active-halo border-[#FFF3B0]'
                    : ''
          }`}
        >
          <AvatarView
            avatar={player.avatar}
            alt={player.name}
            className="w-[90%] h-[90%] object-contain drop-shadow-sm"
          />

          {!player.isAlive ? (
            <div className="absolute inset-0 rounded-xl bg-[#1A0707]/75 flex items-center justify-center">
              <span className="px-1 py-0.5 rounded bg-[#E63946] text-white font-display font-extrabold uppercase text-[9px] leading-none">
                ĐÃ NỔ
              </span>
            </div>
          ) : (
            !player.isBot &&
            player.isConnected === false && (
              <div
                title="Người chơi đang mất kết nối"
                className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-[#1C0A0A]/95 border border-[#E63946] text-[#FFB732] font-bold uppercase text-[8px] leading-none whitespace-nowrap shadow"
              >
                Offline
              </div>
            )
          )}
        </div>

        {/* White Numeric Card Count Badge + Stacked Turn Badge */}
        {player.isAlive && (
          <div className="flex flex-col items-start gap-1">
            <span
              className={`min-w-[24px] px-1.5 py-0.5 rounded-md bg-white text-[#1A0808] border-2 border-[#1A0808] font-display font-extrabold text-xs sm:text-sm xl:text-base leading-none text-center shadow-md ${
                isCountPopping ? 'animate-badge-pop ring-2 ring-[#FFB732]' : ''
              }`}
            >
              {effectiveCount}
            </span>

            {isTurn && turnsRemaining > 1 && (
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#E63946] text-white text-[10px] font-extrabold leading-none border border-[#1A0808] ${
                  isTurnPopping ? 'animate-badge-pop' : ''
                }`}
              >
                <Swords className="w-2.5 h-2.5" />x{turnsRemaining}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (fanPlacement === 'left') {
    return (
      <div className="flex items-center gap-2 sm:gap-3">
        {renderFanCluster()}
        {seatBlock}
      </div>
    );
  }

  if (fanPlacement === 'right') {
    return (
      <div className="flex items-center gap-2 sm:gap-3">
        {seatBlock}
        {renderFanCluster()}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      {seatBlock}
      {renderFanCluster()}
    </div>
  );
};
