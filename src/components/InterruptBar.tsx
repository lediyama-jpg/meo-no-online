import React from 'react';
import { Ban, CheckCircle2, Zap } from 'lucide-react';
import { CARD_CATALOG, PlayerView } from '../engine';
import { AvatarView } from './AvatarView';

interface InterruptBarProps {
  view: PlayerView;
  turnSecondsLeft: number | null;
  onPlayNope: (cardId: string, expectedNopeCount: number) => void;
  onPassNope: () => void;
  onAlterNow: (cardId: string) => void;
}

export const InterruptBar: React.FC<InterruptBarProps> = ({
  view,
  turnSecondsLeft,
  onPlayNope,
  onPassNope,
  onAlterNow,
}) => {
  const human = view.players.find((p) => p.id === view.viewerId);
  const nopeCard = human?.hand.find((c) => c.type === 'nope');
  const alterCard = human?.hand.find((c) => c.type === 'alter_the_future_now');

  // Case 1: Active Nope Window (Fixed Floating Overlay — NEVER compresses roundtable)
  if (view.phase === 'nope_window' && view.pendingAction) {
    const { intent, nopeCount, lastActorId } = view.pendingAction;
    const actor = view.players.find((p) => p.id === intent.actorId);
    const meta = CARD_CATALOG[intent.cardType];
    const isCancelled = nopeCount % 2 === 1;
    const lastActor = view.players.find((p) => p.id === lastActorId);
    const totalWindowSec = view.settings.nopeWindowMs / 1000;
    const pct =
      turnSecondsLeft !== null
        ? Math.min(100, Math.max(0, (turnSecondsLeft / totalWindowSec) * 100))
        : 0;

    return (
      <div className="fixed left-1/2 -translate-x-1/2 bottom-[clamp(215px,32vh,285px)] z-[40] w-[min(92vw,660px)] pointer-events-auto">
        <div className="rounded-[14px] border-2 border-[#FFB732] bg-[#240B0B]/95 backdrop-blur-md shadow-[0_8px_28px_rgba(0,0,0,0.65),0_0_22px_rgba(230,57,70,0.5)] px-3.5 py-2 sm:px-4 space-y-1.5 animate-card-pop">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`px-2 py-0.5 rounded font-display font-bold uppercase text-xs tracking-wide shrink-0 ${
                  isCancelled
                    ? 'bg-[#E63946] text-white'
                    : nopeCount > 0
                      ? 'bg-[#38B000] text-white'
                      : 'bg-[#FFB732] text-[#2A1111]'
                }`}
              >
                {nopeCount === 0
                  ? 'CHỜ PHẢN ĐÒN'
                  : isCancelled
                    ? `BỊ NOPE (${nopeCount}x)`
                    : `YUP! (${nopeCount}x)`}
              </span>
              <span className="text-xs sm:text-sm font-semibold text-[#FFF8F0] truncate flex items-center gap-1">
                <AvatarView
                  avatar={actor?.avatar}
                  alt={actor?.name}
                  className="w-5 h-5 object-contain shrink-0 inline-block"
                  emojiClassName="text-sm leading-none"
                />
                <span>{actor?.name}:</span>{' '}
                <span className="text-[#FFB732] font-bold">
                  {intent.kind === 'combo2'
                    ? `Combo 2x ${meta.shortNameVi}`
                    : intent.kind === 'combo3'
                      ? `Combo 3x ${meta.shortNameVi}`
                      : meta.nameVi}
                </span>
                {nopeCount > 0 && lastActor && (
                  <span className="text-[#D4B2A7] font-normal">
                    {' '}
                    • {lastActor.name} vừa {isCancelled ? 'NOPE' : 'YUP'}
                  </span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {view.canViewerNope && nopeCard && (
                <div className="flex flex-col items-end">
                  <button
                    type="button"
                    onClick={() => onPlayNope(nopeCard.id, nopeCount)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[#E63946] hover:brightness-110 text-white font-display font-extrabold uppercase tracking-wide text-sm border-2 border-[#1C0A0A] shadow-[0_2px_0_#1C0A0A] cursor-pointer animate-pulse"
                  >
                    <Ban className="w-4 h-4" />
                    {isCancelled ? 'ĐÁNH YUP!' : 'KHÔNG! (NOPE)'}
                  </button>
                  <span className="text-[10px] text-[#FFE066]/85 mt-0.5 hidden sm:inline">
                    hoặc chạm lá KHÔNG! trên tay
                  </span>
                </div>
              )}

              {view.canViewerNope && !view.hasViewerPassedNope && (
                <button
                  type="button"
                  onClick={onPassNope}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] bg-[#4B1E1E] hover:bg-[#5C2A2A] text-[#FFF8F0] text-xs font-semibold border border-[#FFB732]/30 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Bỏ qua
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-1.5 rounded-full bg-[#1C0A0A] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#FFB732] to-[#E63946] transition-all duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Out-of-turn Alter the Future NOW Floating Interrupt Button
  if (
    view.phase === 'playing' &&
    view.canViewerAlterNow &&
    alterCard &&
    !view.canViewerPlay
  ) {
    return (
      <div className="fixed left-1/2 -translate-x-1/2 bottom-[clamp(215px,32vh,285px)] z-[40] pointer-events-auto">
        <button
          type="button"
          onClick={() => onAlterNow(alterCard.id)}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#7C3AED] hover:brightness-110 text-[#FFF8F0] font-display font-extrabold uppercase tracking-wide text-sm border-2 border-[#FFB732] shadow-[0_0_15px_rgba(255,183,50,0.5)] cursor-pointer animate-bounce"
        >
          <Zap className="w-4 h-4 text-[#FFB732] fill-current" />
          ALTER NOW — SỬA TƯƠNG LAI NGAY!
        </button>
      </div>
    );
  }

  return null;
};
