import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Eye, Sparkles } from 'lucide-react';
import { CardInstance } from '../../engine';
import { CardView } from '../CardView';

interface FutureModalProps {
  mode: 'see' | 'alter' | 'share_arrange' | 'share_view';
  cards: CardInstance[];
  actorName?: string;
  nextPlayerName?: string;
  onConfirmSee?: () => void;
  onConfirmReorder?: (orderedCardIds: string[]) => void;
  onConfirmShareView?: () => void;
}

export const FutureModal: React.FC<FutureModalProps> = ({
  mode,
  cards,
  actorName,
  nextPlayerName,
  onConfirmSee,
  onConfirmReorder,
  onConfirmShareView,
}) => {
  const [ordered, setOrdered] = useState<CardInstance[]>(cards);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const canReorder = mode === 'alter' || mode === 'share_arrange';

  const moveCard = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= ordered.length || fromIdx === toIdx) return;
    const copy = [...ordered];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setOrdered(copy);
  };

  const title =
    mode === 'see'
      ? 'Xem Tương Lai (1 - 2 - 3)'
      : mode === 'alter'
        ? 'Sửa Tương Lai NGAY'
        : mode === 'share_arrange'
          ? `Chia Sẻ Tương Lai với ${nextPlayerName ?? 'người kế'}`
          : `${actorName ?? 'Người chơi trước'} chia sẻ Tương Lai`;

  const subtitle =
    mode === 'see'
      ? 'Thứ tự 3 lá bài trên cùng của chồng bài rút (Lá #1 rút đầu tiên).'
      : mode === 'alter'
        ? 'Kéo thả hoặc bấm mũi tên ◀ ▶ để đổi vị trí các lá 1 - 2 - 3!'
        : mode === 'share_arrange'
          ? 'Sắp xếp lại 3 lá trên cùng — người kế tiếp sẽ được xem thứ tự mới này!'
          : 'Đây là thứ tự các lá trên cùng mà người chơi trước đã sắp xếp.';

  return (
    <div className="fixed inset-0 z-50 bg-[#1A0707]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-xl rounded-[14px] bg-[#2A1111] border-2 border-[#FFB732] shadow-[0_0_26px_rgba(255,183,50,0.3)] p-4 sm:p-6 space-y-5 animate-card-pop max-h-[92dvh] overflow-y-auto thin-scroll text-[#FFF8F0]">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#4B1E1E] text-[#FFB732] border border-[#FFB732]/45 text-xs font-extrabold uppercase">
            {canReorder ? (
              <Sparkles className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            {canReorder ? 'CÓ THỂ ĐỔI THỨ TỰ' : 'CHỈ XEM'}
          </div>
          <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-[#FFB732]">
            {title}
          </h3>
          <p className="text-xs sm:text-sm text-[#D4B2A7]">{subtitle}</p>
        </div>

        {ordered.length === 0 ? (
          <div className="py-8 text-center text-[#D4B2A7] text-sm">
            Chồng bài rút hiện không còn lá nào!
          </div>
        ) : (
          <div className="flex flex-wrap items-start justify-center gap-3 sm:gap-4">
            {ordered.map((card, idx) => (
              <div
                key={card.id}
                draggable={canReorder}
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  if (canReorder) e.preventDefault();
                }}
                onDrop={() => {
                  if (canReorder && dragIndex !== null) {
                    moveCard(dragIndex, idx);
                    setDragIndex(null);
                  }
                }}
                className={`flex flex-col items-center gap-2 p-2.5 rounded-[12px] border ${
                  idx === 0
                    ? 'bg-[#4B1E1E]/85 border-[#FFB732]'
                    : 'bg-[#1C0A0A]/80 border-[#5C2A2A]'
                } ${canReorder ? 'cursor-grab active:cursor-grabbing' : ''}`}
              >
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    idx === 0
                      ? 'bg-[#FFB732] text-[#2A1111]'
                      : 'bg-[#4B1E1E] text-[#FFF8F0]'
                  }`}
                >
                  {idx === 0 ? '1 • Rút đầu tiên' : `${idx + 1}`}
                </span>

                <CardView type={card.type} cardId={card.id} size="md" />

                {canReorder && ordered.length > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveCard(idx, idx - 1)}
                      className="p-1.5 rounded-lg bg-[#4B1E1E] hover:bg-[#5C2A2A] disabled:opacity-30 text-[#FFF8F0] border border-[#FFB732]/30 cursor-pointer"
                      title="Đưa lên trước"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === ordered.length - 1}
                      onClick={() => moveCard(idx, idx + 1)}
                      className="p-1.5 rounded-lg bg-[#4B1E1E] hover:bg-[#5C2A2A] disabled:opacity-30 text-[#FFF8F0] border border-[#FFB732]/30 cursor-pointer"
                      title="Đẩy ra sau"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              if (mode === 'see') onConfirmSee?.();
              else if (mode === 'share_view') onConfirmShareView?.();
              else onConfirmReorder?.(ordered.map((c) => c.id));
            }}
            className="comic-cta inline-flex items-center justify-center gap-2 px-6 py-3 rounded-[12px] text-[#FFF8F0] font-display font-extrabold uppercase tracking-wider text-base cursor-pointer"
          >
            <Check className="w-5 h-5" />
            {canReorder ? 'Xác nhận thứ tự mới' : 'Đã xem xong'}
          </button>
        </div>
      </div>
    </div>
  );
};
