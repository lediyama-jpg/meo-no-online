import React, { useState } from 'react';
import { Bomb, Check, Shuffle } from 'lucide-react';
import { CardInstance } from '../../engine';
import { CardView } from '../CardView';

interface InsertCardModalProps {
  mode: 'defuse' | 'bury';
  afterElimination?: boolean;
  card: CardInstance;
  drawPileCount: number;
  onConfirm: (position: number | 'random') => void;
}

export const InsertCardModal: React.FC<InsertCardModalProps> = ({
  mode,
  afterElimination = false,
  card,
  drawPileCount,
  onConfirm,
}) => {
  const maxHumanPos = drawPileCount + 1;
  const [humanPos, setHumanPos] = useState<number>(1);

  const isDefuse = mode === 'defuse';
  const isEliminated = isDefuse && afterElimination;

  const quickSlots: Array<{ label: string; pos: number }> = [
    { label: 'Trên cùng (#1)', pos: 0 },
    ...(drawPileCount >= 1 ? [{ label: 'Vị trí 2', pos: 1 }] : []),
    ...(drawPileCount >= 2 ? [{ label: 'Vị trí 3', pos: 2 }] : []),
    { label: `Dưới cùng (#${maxHumanPos})`, pos: drawPileCount },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-[#1A0707]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-md rounded-[14px] bg-[#2A1111] border-2 border-[#E63946] shadow-[0_0_28px_rgba(230,57,70,0.4)] p-4 sm:p-6 space-y-4 animate-card-pop max-h-[92dvh] overflow-y-auto thin-scroll text-[#FFF8F0]">
        <div className="text-center space-y-1">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase border ${
              isEliminated
                ? 'bg-[#E63946]/25 text-[#FFB4A2] border-[#E63946]/70'
                : 'bg-[#38B000]/20 text-[#38B000] border-[#38B000]/50'
            }`}
          >
            {isEliminated ? (
              <>
                <Bomb className="w-3.5 h-3.5" />
                BẠN ĐÃ BỊ LOẠI!
              </>
            ) : isDefuse ? (
              <>
                <Bomb className="w-3.5 h-3.5" />
                GỠ BOM THÀNH CÔNG!
              </>
            ) : (
              'CHÔN BÀI (BURY)'
            )}
          </div>
          <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-[#FFB732]">
            {isEliminated
              ? 'Đặt lại Mèo Nổ vào chồng bài'
              : isDefuse
                ? 'Đặt lại Mèo Nổ vào chồng bài'
                : 'Xem bí mật & Chôn lại lá bài'}
          </h3>
          <p className="text-xs text-[#D4B2A7]">
            {isEliminated
              ? 'Bạn không có Gỡ Bom và đã nổ tung! Hãy chọn vị trí đặt lại lá Mèo Nổ — cả bàn sẽ nhận thông báo thứ tự bạn đặt.'
              : isDefuse
                ? 'Chọn vị trí đặt lại Mèo Nổ — toàn bộ người chơi sẽ nhận thông báo thứ tự bạn đặt (vị trí 1 = trên cùng!).'
                : card.type === 'exploding_kitten'
                  ? 'Hú hồn! Bạn rút trúng Mèo Nổ bằng Chôn Bài nên KHÔNG NỔ — chọn chỗ giấu nó đi!'
                  : 'Chọn vị trí muốn đặt lá bài này trở lại chồng bài rút.'}
          </p>
        </div>

        <div className="flex justify-center">
          <CardView type={card.type} cardId={card.id} size="lg" />
        </div>

        {/* Quick Position Buttons */}
        <div className="grid grid-cols-2 gap-2">
          {quickSlots.map((slot) => {
            const isActive = humanPos === slot.pos + 1;
            return (
              <button
                key={slot.label}
                type="button"
                onClick={() => setHumanPos(slot.pos + 1)}
                className={`py-2 px-3 rounded-[10px] text-xs sm:text-sm font-bold border transition cursor-pointer ${
                  isActive
                    ? 'bg-[#FFB732] text-[#2A1111] border-[#1C0A0A] shadow'
                    : 'bg-[#1C0A0A] text-[#FFF8F0] border-[#5C2A2A] hover:bg-[#4B1E1E]'
                }`}
              >
                {slot.label}
              </button>
            );
          })}
        </div>

        {/* Exact Position Slider + Numeric Input */}
        <div className="p-3 rounded-[12px] bg-[#1C0A0A] border border-[#5C2A2A] space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#D4B2A7]">
            <span>Vị trí tùy ý (1 = Trên cùng):</span>
            <div className="flex items-center gap-1.5">
              <span>#</span>
              <input
                type="number"
                min={1}
                max={maxHumanPos}
                value={humanPos}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) {
                    setHumanPos(Math.max(1, Math.min(maxHumanPos, val)));
                  }
                }}
                className="w-16 px-2 py-1 rounded-lg bg-[#2A1111] border border-[#5C2A2A] text-[#FFB732] font-extrabold text-center text-sm"
              />
              <span className="text-[#D4B2A7]/60">/ {maxHumanPos}</span>
            </div>
          </div>

          <input
            type="range"
            min={1}
            max={maxHumanPos}
            value={humanPos}
            onChange={(e) => setHumanPos(Number(e.target.value))}
            className="w-full accent-[#F26419] cursor-pointer"
          />
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onConfirm('random')}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-[10px] bg-[#4B1E1E] hover:bg-[#5C2A2A] text-[#FFF8F0] text-sm font-bold border border-[#FFB732]/30 cursor-pointer transition"
          >
            <Shuffle className="w-4 h-4 text-[#FFB732]" />
            Ngẫu nhiên
          </button>

          <button
            type="button"
            onClick={() => onConfirm(humanPos - 1)}
            className="comic-cta inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-[10px] text-[#FFF8F0] font-display text-base font-extrabold uppercase tracking-wide cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Xác nhận (#{humanPos})
          </button>
        </div>
      </div>
    </div>
  );
};
