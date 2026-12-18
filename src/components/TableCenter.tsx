import React from 'react';
import { Flame, Swords } from 'lucide-react';
import { AnimationSnapshot } from '../animations';
import { PlayerView } from '../engine';
import { AvatarView } from './AvatarView';
import { CardView } from './CardView';

interface TableCenterProps {
  view: PlayerView;
  anim: AnimationSnapshot;
  onDrawCard: () => void;
}

export const TableCenter: React.FC<TableCenterProps> = ({
  view,
  anim,
  onDrawCard,
}) => {
  const effectiveDrawCount = anim.drawPileCountOverride ?? view.drawPileCount;
  const isDangerLow = effectiveDrawCount > 0 && effectiveDrawCount < 5;
  const activePlayer = view.players[view.currentPlayerIndex];
  const isHumanTurn = activePlayer?.id === view.viewerId;
  const isTurnPopping = activePlayer
    ? anim.poppingTurnPlayerIds.has(activePlayer.id)
    : false;

  return (
    <div className="flex flex-col items-center justify-center gap-2 sm:gap-2.5 px-2 py-1">
      {/* Two Center Piles */}
      <div className="flex items-end justify-center gap-6 sm:gap-10">
        {/* Left: Draw Pile */}
        <div className="flex flex-col items-center gap-1.5">
          <span className="font-display font-bold uppercase tracking-wider text-xs sm:text-sm text-[#D4B2A7]">
            Chồng bài rút
          </span>

          <div
            data-anim-anchor="draw-pile"
            className="relative"
          >
            {/* Stacked Deck Depth */}
            {effectiveDrawCount > 3 && (
              <div className="absolute top-2 left-2 w-[92px] h-[134px] sm:w-[112px] sm:h-[160px] rounded-[13px] bg-[#1A0707] border-2 border-[#0E0303] pointer-events-none" />
            )}
            {effectiveDrawCount > 1 && (
              <div className="absolute top-1 left-1 w-[92px] h-[134px] sm:w-[112px] sm:h-[160px] rounded-[13px] bg-[#260B0B] border-2 border-[#120404] pointer-events-none" />
            )}

            {/* Peek Future 3-Card Fan Overlay */}
            {anim.isPeekingFuture && (
              <div className="pointer-events-none absolute inset-0 z-20">
                <div className="absolute inset-0 animate-peek-fan-0">
                  <CardView faceDown size="md" />
                </div>
                <div className="absolute inset-0 animate-peek-fan-1">
                  <CardView faceDown size="md" />
                </div>
                <div className="absolute inset-0 animate-peek-fan-2">
                  <CardView faceDown size="md" />
                </div>
              </div>
            )}

            {/* Shuffle Riffle 2-Half Animation vs Normal Draw Pile */}
            {anim.isShuffling ? (
              <div className="relative w-[92px] h-[134px] sm:w-[112px] sm:h-[160px]">
                <div className="absolute inset-0 animate-shuffle-left">
                  <CardView
                    faceDown
                    backLabel="XÀO BÀI..."
                    size="md"
                    disabled
                  />
                </div>
                <div className="absolute inset-0 animate-shuffle-right">
                  <CardView
                    faceDown
                    backLabel={`BỘ BÀI ÚP (${effectiveDrawCount} lá)`}
                    size="md"
                    disabled
                  />
                </div>
              </div>
            ) : (
              <div
                className={`relative rounded-[13px] ${
                  isDangerLow ? 'animate-heartbeat' : ''
                } ${
                  view.canViewerPlay && !anim.isDealing
                    ? 'ring-[3px] ring-[#FFB732] shadow-[0_0_18px_rgba(255,183,50,0.55)]'
                    : ''
                }`}
              >
                <CardView
                  faceDown
                  backLabel={`BỘ BÀI ÚP (${effectiveDrawCount} lá)`}
                  size="md"
                  disabled={!view.canViewerPlay || anim.isDealing}
                  onClick={
                    view.canViewerPlay && !anim.isDealing
                      ? onDrawCard
                      : undefined
                  }
                />

                {/* Exploding Kittens Remaining Pill */}
                <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#E63946] text-white text-[10px] font-extrabold whitespace-nowrap shadow-md flex items-center gap-1 border border-[#1C0A0A]">
                  <Flame className="w-3 h-3 fill-current" />
                  {view.explodingKittensLeft} Mèo Nổ
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Discard Pile */}
        <div className="flex flex-col items-center gap-1.5">
          <span className="font-display font-bold uppercase tracking-wider text-xs sm:text-sm text-[#D4B2A7]">
            Chồng bài bỏ
          </span>

          <div data-anim-anchor="discard-pile" className="relative">
            {view.topDiscard ? (
              <div className="relative">
                {view.discardCount > 1 && (
                  <div className="absolute inset-0 rounded-[13px] bg-white/85 border-2 border-[#1F0C0C] -rotate-6 pointer-events-none" />
                )}
                <div
                  className="relative transition-transform duration-200"
                  style={{ transform: `rotate(${anim.discardAngleDeg}deg)` }}
                  key={view.topDiscard.id}
                >
                  <CardView
                    type={view.topDiscard.type}
                    cardId={view.topDiscard.id}
                    size="md"
                  />
                  <div className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-[#2A1111] border border-[#FFB732]/60 text-[#FFB732] font-extrabold text-[11px] shadow">
                    {view.discardCount}
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-[92px] h-[134px] sm:w-[112px] sm:h-[160px] rounded-[13px] border-2 border-dashed border-[#D4B2A7]/35 bg-[#2A1111]/45 flex flex-col items-center justify-center text-center p-2 text-[#D4B2A7]">
                <span className="text-2xl mb-1 opacity-75">🃏</span>
                <span className="text-[11px] font-medium">Chưa có bài đánh</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Turn Banner directly beneath the two piles */}
      <div
        className={`comic-panel px-4 py-2 text-center shadow-lg transition-all ${
          isHumanTurn && !anim.isDealing
            ? 'border-[#FFB732]/70 shadow-[0_0_16px_rgba(255,183,50,0.22)]'
            : 'border-[#5C2A2A]'
        }`}
      >
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <span className="font-display font-extrabold uppercase tracking-wide text-base sm:text-lg text-[#FFF8F0]">
            {anim.isDealing ? (
              <span className="text-[#FFB732]">🃏 ĐANG CHIA BÀI...</span>
            ) : isHumanTurn ? (
              <span className="text-[#FFB732]">
                ĐẾN LƯỢT CỦA BẠN ({activePlayer?.name})!
              </span>
            ) : (
              <>
                ĐẾN LƯỢT CỦA{' '}
                <span className="text-[#FFB732] inline-flex items-center gap-1 align-middle">
                  <AvatarView
                    avatar={activePlayer?.avatar}
                    alt={activePlayer?.name}
                    className="w-5 h-5 object-contain inline-block"
                    emojiClassName="text-base leading-none"
                  />
                  <span>{activePlayer?.name}</span>
                </span>
                !
              </>
            )}
          </span>
          {!anim.isDealing && view.turnsRemaining > 1 && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E63946] text-white text-xs font-extrabold ${
                isTurnPopping ? 'animate-badge-pop' : ''
              }`}
            >
              <Swords className="w-3 h-3" />
              Còn {view.turnsRemaining} lượt
            </span>
          )}
        </div>
        <p className="text-[11px] sm:text-xs text-[#D4B2A7]">
          {anim.isDealing
            ? 'Chia 7 lá ngẫu nhiên + lá Gỡ Bom cuối cùng'
            : view.canViewerPlay
              ? 'Đánh bài hoặc bấm vào chồng bài để rút kết thúc lượt'
              : view.phase === 'nope_window'
                ? 'Đang mở cửa sổ phản đòn Nope...'
                : 'Đang chờ đối thủ hành động...'}
        </p>
      </div>
    </div>
  );
};
