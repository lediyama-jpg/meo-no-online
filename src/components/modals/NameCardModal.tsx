import React, { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { getCardImageUrl } from '../../config/cardAssets';
import {
  CARD_CATALOG,
  CardType,
  MaskedPlayer,
  REQUESTABLE_CARD_TYPES,
} from '../../engine';
import { AvatarView } from '../AvatarView';

interface NameCardModalProps {
  target: MaskedPlayer;
  turnSecondsLeft: number | null;
  onConfirm: (requestedCardType: CardType) => void;
}

export const NameCardModal: React.FC<NameCardModalProps> = ({
  target,
  turnSecondsLeft,
  onConfirm,
}) => {
  const [selectedCardType, setSelectedCardType] = useState<CardType>('defuse');

  const secsText =
    turnSecondsLeft !== null ? `${Math.max(0, Math.ceil(turnSecondsLeft))}s` : null;

  return (
    <div className="fixed inset-0 z-50 bg-[#1A0707]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-xl rounded-[14px] bg-[#2A1111] border-2 border-[#FFB732] shadow-[0_0_26px_rgba(255,183,50,0.3)] p-4 sm:p-6 space-y-4 animate-card-pop max-h-[92dvh] flex flex-col text-[#FFF8F0]">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#3A1616] border border-[#FFB732]/60 p-0.5 flex items-center justify-center shrink-0">
              <AvatarView
                avatar={target.avatar}
                alt={target.name}
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase text-[#F26419]">
                <Sparkles className="w-3.5 h-3.5" />
                Combo 3 Lá Mèo
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-[#FFB732] truncate">
                Gọi tên lá đòi từ {target.name}
              </h3>
            </div>
          </div>

          {secsText && (
            <span className="px-2.5 py-1 rounded-full bg-[#E63946] border border-[#1C0A0A] font-display font-extrabold text-xs sm:text-sm text-white shrink-0">
              ⏱️ {secsText}
            </span>
          )}
        </div>

        <p className="text-xs text-[#D4B2A7] shrink-0">
          Nếu {target.name} ({target.cardCount} lá) đang giữ loại lá này, bạn sẽ lấy ngay 1 lá về tay!
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 overflow-y-auto thin-scroll pr-1">
          {REQUESTABLE_CARD_TYPES.map((type) => {
            const meta = CARD_CATALOG[type];
            const active = selectedCardType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedCardType(type)}
                className={`flex items-center gap-2 p-2 rounded-[10px] border text-left text-xs transition cursor-pointer ${
                  active
                    ? 'bg-[#FFB732] text-[#2A1111] border-[#1C0A0A] font-extrabold shadow'
                    : 'bg-[#1C0A0A] text-[#FFF8F0] border-[#5C2A2A] hover:bg-[#4B1E1E] font-medium'
                }`}
              >
                <img
                  src={getCardImageUrl(type)}
                  alt={meta.shortNameVi}
                  className="w-6 h-8 rounded object-cover border border-[#1C0A0A] shrink-0"
                />
                <span className="truncate">{meta.shortNameVi}</span>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end pt-1 shrink-0">
          <button
            type="button"
            onClick={() => onConfirm(selectedCardType)}
            className="comic-cta inline-flex items-center gap-2 px-6 py-2.5 rounded-[10px] text-[#FFF8F0] font-display font-extrabold uppercase tracking-wide text-base cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Đòi {CARD_CATALOG[selectedCardType].shortNameVi}!
          </button>
        </div>
      </div>
    </div>
  );
};
