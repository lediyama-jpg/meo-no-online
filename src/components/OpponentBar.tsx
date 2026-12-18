import React from 'react';
import { Swords } from 'lucide-react';
import { EmoteBubble } from '../hooks/useGameController';
import { MaskedPlayer } from '../engine';
import { AvatarView } from './AvatarView';

interface OpponentCardProps {
  player: MaskedPlayer;
  isTurn: boolean;
  turnsRemaining: number;
  emote?: EmoteBubble;
  compact?: boolean;
  displayCardCount?: number;
  isCountPopping?: boolean;
  isTurnPopping?: boolean;
}

export const OpponentCard: React.FC<OpponentCardProps> = ({
  player,
  isTurn,
  turnsRemaining,
  emote,
  compact = false,
  displayCardCount,
  isCountPopping = false,
  isTurnPopping = false,
}) => {
  const effectiveCount = displayCardCount ?? player.cardCount;
  const miniCount = Math.min(8, effectiveCount);
  const extraCount = Math.max(0, effectiveCount - 8);

  return (
    <div
      data-anim-anchor={`opponent:${player.id}`}
      className={`relative flex items-center gap-2.5 px-2.5 py-2 rounded-[12px] bg-[#2A1111]/90 backdrop-blur-sm transition-all shrink-0 ${
        compact ? 'min-w-[160px]' : 'min-w-[180px] sm:min-w-[196px]'
      } ${
        !player.isAlive
          ? 'border border-[#E63946]/50 opacity-65 grayscale-[30%]'
          : isTurn
            ? 'active-turn-glow'
            : 'border border-[#5C2A2A]'
      }`}
    >
      {/* Floating Emote Bubble */}
      {emote && (
        <div
          key={emote.seq}
          className="animate-float-up absolute -bottom-3 right-2 z-30 text-2xl drop-shadow-lg pointer-events-none"
        >
          {emote.emoji}
        </div>
      )}

      {/* Left: Rounded-Square Avatar */}
      <div
        className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-[10px] flex items-center justify-center text-2xl shrink-0 border-2 p-0.5 ${
          isTurn && player.isAlive
            ? 'bg-[#4B1E1E] border-[#FFB732]'
            : 'bg-[#3A1616] border-[#1A0808]'
        }`}
      >
        <AvatarView
          avatar={player.avatar}
          alt={player.name}
          className="w-full h-full object-contain"
        />
        {!player.isAlive && (
          <span className="absolute -bottom-1 -right-1 text-xs">💥</span>
        )}
      </div>

      {/* Right: Name, Status, Count, Mini Cards */}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs sm:text-sm font-bold text-[#FFF8F0] truncate">
            {player.name}
          </span>
          {player.isAlive && (
            <span
              className={`px-1.5 py-0.5 rounded bg-[#1C0A0A] border border-[#5C2A2A] text-[10px] font-bold text-[#D4B2A7] shrink-0 inline-block ${
                isCountPopping ? 'animate-badge-pop text-[#FFB732]' : ''
              }`}
            >
              {effectiveCount} lá
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {!player.isAlive ? (
            <span className="px-1.5 py-0.5 rounded bg-[#E63946] text-white font-display font-bold uppercase text-[10px] tracking-wide leading-none">
              ĐÃ NỔ
            </span>
          ) : isTurn ? (
            <span className="px-1.5 py-0.5 rounded bg-[#F26419] text-[#FFF8F0] font-display font-bold uppercase text-[10px] tracking-wide leading-none">
              ĐANG LƯỢT
            </span>
          ) : (
            <span className="text-[10px] text-[#D4B2A7] font-medium leading-none">
              Chờ lượt
            </span>
          )}

          {isTurn && player.isAlive && turnsRemaining > 1 && (
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#E63946] text-white text-[10px] font-extrabold leading-none ${
                isTurnPopping ? 'animate-badge-pop' : 'animate-pulse'
              }`}
            >
              <Swords className="w-2.5 h-2.5" />x{turnsRemaining}
            </span>
          )}
        </div>

        {/* Mini face-down cards row */}
        {player.isAlive && effectiveCount > 0 && (
          <div className="flex items-center gap-0.5 pt-0.5">
            {Array.from({ length: miniCount }).map((_, idx) => (
              <span
                key={idx}
                className="w-2 h-3 rounded-[2px] bg-[#4B1E1E] border border-[#FFB732]/45 shadow-xs"
              />
            ))}
            {extraCount > 0 && (
              <span className="text-[9px] font-bold text-[#FFB732] ml-0.5">
                +{extraCount}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface OpponentBarProps {
  opponents: MaskedPlayer[];
  currentPlayerId: string;
  turnsRemaining: number;
  activeEmotes: Record<string, EmoteBubble>;
  opponentCountOverrides?: Record<string, number> | null;
  poppingPlayerIds?: Set<string>;
  poppingTurnPlayerIds?: Set<string>;
  className?: string;
}

export const OpponentBar: React.FC<OpponentBarProps> = ({
  opponents,
  currentPlayerId,
  turnsRemaining,
  activeEmotes,
  opponentCountOverrides,
  poppingPlayerIds,
  poppingTurnPlayerIds,
  className = '',
}) => {
  return (
    <div className={`w-full px-2 sm:px-4 pt-1.5 pb-1 shrink-0 ${className}`}>
      <div className="flex items-stretch gap-2 overflow-x-auto thin-scroll pb-1 justify-start sm:justify-center">
        {opponents.map((p) => (
          <OpponentCard
            key={p.id}
            player={p}
            isTurn={p.isAlive && p.id === currentPlayerId}
            turnsRemaining={turnsRemaining}
            emote={activeEmotes[p.id]}
            displayCardCount={opponentCountOverrides?.[p.id]}
            isCountPopping={Boolean(poppingPlayerIds?.has(p.id))}
            isTurnPopping={Boolean(poppingTurnPlayerIds?.has(p.id))}
            compact
          />
        ))}
      </div>
    </div>
  );
};
