import React, { useState } from 'react';
import { BookOpen, Layers, X } from 'lucide-react';
import { ALL_CARD_TYPES, CARD_CATALOG } from '../../engine';
import { CARD_VISUAL_ASSETS, getCardImageUrl } from '../../config/cardAssets';

interface RulesModalProps {
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<'rules' | 'cards'>('rules');

  return (
    <div className="fixed inset-0 z-50 bg-[#1A0707]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-2xl rounded-[14px] bg-[#2A1111] border-2 border-[#FFB732]/65 shadow-2xl p-4 sm:p-6 flex flex-col max-h-[90dvh] animate-card-pop text-[#FFF8F0]">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#5C2A2A] shrink-0">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#FFB732]" />
            <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-[#FFB732]">
              Luật Chơi & 19 Lá Bài Mèo Nổ
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#D4B2A7] hover:text-[#FFF8F0] hover:bg-[#4B1E1E] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 my-3 shrink-0">
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`flex-1 py-2 px-3 rounded-[10px] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
              tab === 'rules'
                ? 'bg-[#FFB732] text-[#2A1111]'
                : 'bg-[#1C0A0A] text-[#D4B2A7] hover:bg-[#4B1E1E]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Luật cơ bản
          </button>
          <button
            type="button"
            onClick={() => setTab('cards')}
            className={`flex-1 py-2 px-3 rounded-[10px] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
              tab === 'cards'
                ? 'bg-[#FFB732] text-[#2A1111]'
                : 'bg-[#1C0A0A] text-[#D4B2A7] hover:bg-[#4B1E1E]'
            }`}
          >
            <Layers className="w-4 h-4" />
            19 Lá Bài ({ALL_CARD_TYPES.length})
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto thin-scroll pr-1 space-y-3 text-sm text-[#FFF8F0]">
          {tab === 'rules' ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-[12px] bg-[#1C0A0A]/80 border border-[#5C2A2A] space-y-1.5">
                <h4 className="font-display font-bold uppercase text-base text-[#FFB732]">
                  1. Chia bài khởi đầu
                </h4>
                <p className="text-xs sm:text-sm text-[#D4B2A7] leading-relaxed">
                  Mỗi người nhận <strong className="text-[#FFF8F0]">7 lá ngẫu nhiên + 1 lá Gỡ Bom (Defuse)</strong> = 8 lá. Chồng bài rút được trộn thêm <strong className="text-[#FFF8F0]">(Số người + 1)</strong> lá Mèo Nổ và đúng <strong className="text-[#FFF8F0]">3 lá Gỡ Bom</strong> bổ sung.
                </p>
              </div>

              <div className="p-3.5 rounded-[12px] bg-[#1C0A0A]/80 border border-[#5C2A2A] space-y-1.5">
                <h4 className="font-display font-bold uppercase text-base text-[#FFB732]">
                  2. Quy tắc lượt đi & Rút bài
                </h4>
                <p className="text-xs sm:text-sm text-[#D4B2A7] leading-relaxed">
                  Trong lượt của mình, bạn có thể đánh <strong className="text-[#FFF8F0]">0, 1 hoặc nhiều lá bài</strong> tùy thích, sau đó kết thúc lượt bằng cách <strong className="text-[#FFF8F0]">rút 1 lá</strong> từ chồng bài úp (trừ khi dùng Skip / Super Skip / Attack / Bury). Hết giờ hệ thống tự rút 1 lá!
                </p>
              </div>

              <div className="p-3.5 rounded-[12px] bg-[#1C0A0A]/80 border border-[#5C2A2A] space-y-1.5">
                <h4 className="font-display font-bold uppercase text-base text-[#FFB732]">
                  3. Combo Mèo Thường (2x & 3x)
                </h4>
                <p className="text-xs sm:text-sm text-[#D4B2A7] leading-relaxed">
                  Các lá Mèo thường không có tác dụng lẻ. Đánh <strong className="text-[#FFF8F0]">2 lá giống nhau</strong> để cướp mù 1 lá ngẫu nhiên của đối thủ. Đánh <strong className="text-[#FFF8F0]">3 lá giống nhau</strong> để gọi tên 1 loại lá bài cụ thể và lấy nó nếu đối thủ có!
                </p>
              </div>

              <div className="p-3.5 rounded-[12px] bg-[#1C0A0A]/80 border border-[#5C2A2A] space-y-1.5">
                <h4 className="font-display font-bold uppercase text-base text-[#FFB732]">
                  4. Phản đòn Nope & Yup!
                </h4>
                <p className="text-xs sm:text-sm text-[#D4B2A7] leading-relaxed">
                  Lá <strong className="text-[#FFF8F0]">Nope</strong> có thể đánh trong cửa sổ chờ để hủy hành động vừa đánh (trừ Mèo Nổ & Gỡ Bom). Đánh Nope chồng lên Nope sẽ biến thành <strong className="text-[#FFF8F0]">Yup!</strong> (hiệu lực trở lại).
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ALL_CARD_TYPES.map((type, idx) => {
                const meta = CARD_CATALOG[type];
                const asset = CARD_VISUAL_ASSETS[type];
                return (
                  <div
                    key={type}
                    className="p-3 rounded-[12px] bg-[#1C0A0A]/80 border border-[#5C2A2A] flex gap-3 items-start"
                  >
                    <img
                      src={getCardImageUrl(type)}
                      alt={meta.nameVi}
                      className="w-12 h-[68px] rounded-[8px] border border-[#1F0C0C] object-cover shrink-0 shadow"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] text-[#D4B2A7] font-bold">
                          #{idx + 1}
                        </span>
                        <span
                          className="font-display font-extrabold uppercase text-base leading-none"
                          style={{ color: asset.accentBarColor }}
                        >
                          {meta.nameVi}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#FFB732]/90 font-medium mt-0.5">
                        {meta.nameEn} • {meta.categoryLabelVi}
                      </div>
                      <p className="text-xs text-[#D4B2A7] mt-1 leading-snug">
                        {meta.descriptionVi}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
