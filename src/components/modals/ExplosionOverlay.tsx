import React from 'react';
import { DoorOpen, Home, RotateCcw, Trophy } from 'lucide-react';
import { PlayerView } from '../../engine';
import { AvatarView } from '../AvatarView';

interface ExplosionOverlayProps {
  view: PlayerView;
  onPlayAgain: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
}

export const ExplosionOverlay: React.FC<ExplosionOverlayProps> = ({
  view,
  onPlayAgain,
  onReturnToLobby,
  onLeaveRoom,
}) => {
  if (view.phase !== 'game_over') return null;

  const winner = view.players.find((p) => p.id === view.winnerId);
  const humanWon = winner?.id === view.viewerId;

  return (
    <div className="fixed inset-0 z-50 bg-[#1A0707]/88 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[14px] bg-[#2A1111] border-2 border-[#FFB732] shadow-[0_0_32px_rgba(255,183,50,0.45)] p-6 text-center space-y-5 animate-explode-burst text-[#FFF8F0]">
        <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-[#F26419] to-[#FFB732] border-2 border-[#1C0A0A] shadow-[0_4px_0_#1C0A0A] flex items-center justify-center text-5xl p-1.5">
          {humanWon ? (
            '🏆'
          ) : (
            <AvatarView
              avatar={winner?.avatar}
              alt={winner?.name ?? 'Người thắng'}
              className="w-full h-full object-contain"
            />
          )}
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFB732]/20 text-[#FFB732] border border-[#FFB732]/45 text-xs font-extrabold uppercase">
            <Trophy className="w-3.5 h-3.5" />
            Kết thúc ván đấu
          </div>
          <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-[#FFB732]">
            {humanWon
              ? 'BẠN ĐÃ CHIẾN THẮNG!'
              : `${winner?.name ?? 'Đối thủ'} Chiến Thắng!`}
          </h2>
          <p className="text-sm text-[#D4B2A7]">
            {humanWon
              ? 'Tuyệt vời! Bạn là chú mèo sống sót cuối cùng trên bàn đấu.'
              : 'Mèo Nổ quá gắt! Làm lại ván mới để phục thù ngay thôi.'}
          </p>
        </div>

        {/* Match Stats */}
        <div className="grid grid-cols-3 gap-2 p-3 rounded-[12px] bg-[#1C0A0A] border border-[#5C2A2A] text-center">
          <div>
            <div className="text-lg font-extrabold text-[#FFB732]">
              {view.stats.turnsPlayed}
            </div>
            <div className="text-[11px] text-[#D4B2A7]">Lượt đã rút</div>
          </div>
          <div>
            <div className="text-lg font-extrabold text-[#38B000]">
              {view.stats.totalDefuses}
            </div>
            <div className="text-[11px] text-[#D4B2A7]">Pha Gỡ Bom</div>
          </div>
          <div>
            <div className="text-lg font-extrabold text-[#E63946]">
              {view.stats.totalNopes}
            </div>
            <div className="text-[11px] text-[#D4B2A7]">Lần Nope</div>
          </div>
        </div>

        {view.isViewerHost ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onReturnToLobby}
                className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-[12px] bg-[#4B1E1E] hover:bg-[#5C2A2A] text-[#FFF8F0] text-sm font-bold border border-[#5C2A2A] cursor-pointer transition"
              >
                <Home className="w-4 h-4" />
                Về phòng chờ
              </button>

              <button
                type="button"
                onClick={onPlayAgain}
                className="comic-cta inline-flex items-center justify-center gap-2 py-3 px-4 rounded-[12px] text-[#FFF8F0] font-display text-lg font-extrabold uppercase tracking-wide cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Chơi ván mới
              </button>
            </div>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-[10px] text-xs font-semibold text-[#D4B2A7] hover:text-[#E63946] hover:bg-[#1C0A0A]/60 cursor-pointer transition"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              Rời phòng
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="px-3 py-2 rounded-xl bg-[#1C0A0A] border border-[#FFB732]/35 text-xs font-semibold text-[#FFF3B0]">
              Đang chờ chủ phòng mở ván mới hoặc quay về phòng chờ...
            </div>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-[12px] bg-[#4B1E1E] hover:bg-[#E63946] text-[#FFF8F0] text-sm font-bold border border-[#5C2A2A] cursor-pointer transition"
            >
              <DoorOpen className="w-4 h-4" />
              Rời phòng
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
