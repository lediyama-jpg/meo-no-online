import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Crown,
  DoorOpen,
  Globe,
  Link2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sparkles,
  Timer,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR,
  getCardImageUrl,
} from '../config/cardAssets';
import { PlayerView, RoomSettings } from '../engine';
import { StoredRoomSession } from '../network/sessionStorage';
import { ConnectionStatus } from '../network/socketClient';
import { AvatarView } from './AvatarView';
import { MeoNoLogo } from './MeoNoLogo';

interface LobbyScreenProps {
  view: PlayerView;
  inRoom: boolean;
  connectionStatus: ConnectionStatus;
  roomError: string | null;
  isBusy: boolean;
  inviteRoomCode: string | null;
  resumableSession: StoredRoomSession | null;
  onClearError: () => void;
  onReconnectSaved: () => Promise<boolean>;
  onDismissResumable: () => void;
  onUpdateProfile: (name: string, avatar: string) => void;
  onCreateRoom: (regenerateCurrentRoom?: boolean) => Promise<boolean>;
  onJoinRoom: (roomCode: string) => Promise<boolean>;
  onLeaveRoom: () => Promise<void>;
  onAddBot: () => void;
  onRemovePlayer: (playerId: string) => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onStartGame: () => void;
  onOpenRules: () => void;
}

type LobbyModal = 'none' | 'avatar_picker' | 'online_choice' | 'join_room';

const LOBBY_EMBERS = [
  { left: '10%', bottom: '18%', delay: '0s', size: 5 },
  { left: '22%', bottom: '75%', delay: '1.2s', size: 4 },
  { left: '84%', bottom: '20%', delay: '0.7s', size: 5 },
  { left: '90%', bottom: '68%', delay: '1.9s', size: 4 },
  { left: '6%', bottom: '48%', delay: '2.6s', size: 4 },
  { left: '94%', bottom: '45%', delay: '1.4s', size: 4 },
];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  view,
  inRoom,
  connectionStatus,
  roomError,
  isBusy,
  inviteRoomCode,
  resumableSession,
  onClearError,
  onReconnectSaved,
  onDismissResumable,
  onUpdateProfile,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onAddBot,
  onRemovePlayer,
  onUpdateSettings,
  onStartGame,
  onOpenRules,
}) => {
  const human =
    view.players.find((p) => p.id === view.viewerId) ?? view.players[0];

  const [modal, setModal] = useState<LobbyModal>('none');
  const [nameInput, setNameInput] = useState(human?.name ?? '');
  const [joinCodeInput, setJoinCodeInput] = useState(inviteRoomCode ?? '');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const hasValidName = nameInput.trim().length > 0;
  const isOnlineConnected = connectionStatus === 'connected';

  // Sync local input if host profile changes externally
  useEffect(() => {
    if (document.activeElement?.id !== 'lobby-player-name') {
      setNameInput(human?.name ?? '');
    }
  }, [human?.name]);

  // Keep invite code pre-filled when URL ?room=XXXX is present
  useEffect(() => {
    if (inviteRoomCode && !joinCodeInput) {
      setJoinCodeInput(inviteRoomCode);
    }
  }, [inviteRoomCode, joinCodeInput]);

  // Close active modal on Escape
  useEffect(() => {
    if (modal === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModal('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  const handleNameChange = (val: string) => {
    setNameInput(val);
    onUpdateProfile(val, human?.avatar ?? DEFAULT_AVATAR);
  };

  const handleAvatarSelect = (avatar: string) => {
    onUpdateProfile(nameInput, avatar);
  };

  const handleCreateRoomAndEnter = async () => {
    if (!hasValidName || !isOnlineConnected || isBusy) return;
    const ok = await onCreateRoom(false);
    if (ok) {
      setModal('none');
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasValidName || !isOnlineConnected || isBusy) return;
    const code = joinCodeInput.trim().toUpperCase();
    if (code.length < 4) return;
    const ok = await onJoinRoom(code);
    if (ok) {
      setJoinCodeInput('');
      setModal('none');
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(view.roomCode);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyInviteLink = async () => {
    const inviteUrl = `${window.location.origin}/?room=${view.roomCode}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const turnTimeOptions: Array<{
    value: RoomSettings['turnTimeSeconds'];
    label: string;
  }> = [
    { value: 15, label: '15s' },
    { value: 30, label: '30s' },
    { value: 45, label: '45s' },
    { value: 0, label: 'Vô hạn' },
  ];

  return (
    <div className="min-h-[100dvh] w-full lobby-lounge-bg text-[#FFF8F0] relative overflow-x-hidden overflow-y-auto flex flex-col">
      {/* Subtle Ambient Floating Fire Sparks */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-[1]"
      >
        {LOBBY_EMBERS.map((e, idx) => (
          <span
            key={idx}
            className="animate-ember-rise absolute rounded-full bg-gradient-to-t from-[#F97316] to-[#FFE066] blur-[0.5px]"
            style={{
              left: e.left,
              bottom: e.bottom,
              width: `${e.size}px`,
              height: `${e.size}px`,
              animationDelay: e.delay,
            }}
          />
        ))}
      </div>

      {/* Subtle Soft-Focus Decorative Cards in Far Outer Corners (Home Only) */}
      {!inRoom && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-[1] hidden md:block"
        >
          <img
            src={getCardImageUrl('exploding_kitten')}
            alt=""
            className="absolute -left-8 top-24 w-36 rounded-2xl -rotate-[18deg] opacity-[0.12] blur-[1px] shadow-2xl"
          />
          <img
            src={getCardImageUrl('defuse')}
            alt=""
            className="absolute -left-4 bottom-12 w-32 rounded-2xl rotate-[14deg] opacity-[0.1] blur-[1px] shadow-2xl"
          />
          <img
            src={getCardImageUrl('attack')}
            alt=""
            className="absolute -right-8 top-28 w-36 rounded-2xl rotate-[18deg] opacity-[0.12] blur-[1px] shadow-2xl"
          />
          <img
            src={getCardImageUrl('taco_cat')}
            alt=""
            className="absolute -right-4 bottom-14 w-32 rounded-2xl -rotate-[14deg] opacity-[0.1] blur-[1px] shadow-2xl"
          />
        </div>
      )}

      {/* Minimal Floating Top Bar */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 flex items-center justify-between gap-2 shrink-0">
        {inRoom ? (
          <button
            type="button"
            onClick={() => void onLeaveRoom()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#240A08]/90 hover:bg-[#4B1E1E] text-[#FFF8F0] border border-[#FFB732]/35 text-xs sm:text-sm font-bold shadow-lg cursor-pointer transition"
          >
            <ArrowLeft className="w-4 h-4 text-[#FFB732]" />
            Rời phòng
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#240A08]/80 border border-[#FFB732]/25 text-[11px] sm:text-xs font-semibold text-[#D4B2A7]">
            <span
              className={`w-2 h-2 rounded-full ${
                connectionStatus === 'connected'
                  ? 'bg-[#38B000] animate-pulse'
                  : connectionStatus === 'connecting'
                    ? 'bg-[#FFB732] animate-ping'
                    : 'bg-[#E63946]'
              }`}
            />
            <span>
              {connectionStatus === 'connected'
                ? 'Online • Đã kết nối'
                : connectionStatus === 'connecting'
                  ? 'Đang kết nối máy chủ...'
                  : 'Mất kết nối máy chủ'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-[#240A08]/90 hover:bg-[#4B1E1E] text-[#FFF8F0] border border-[#FFB732]/30 text-xs sm:text-sm font-semibold shadow-lg cursor-pointer transition"
          >
            <BookOpen className="w-4 h-4 text-[#FFB732]" />
            <span className="hidden sm:inline">Luật & 19 Lá Bài</span>
            <span className="sm:hidden">Luật</span>
          </button>
        </div>
      </header>

      {/* =========================================================
          STEP 1: CLEAN FOCUSED HOME LOBBY
         ========================================================= */}
      {!inRoom ? (
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-8">
          <div className="w-full max-w-md flex flex-col items-center text-center space-y-5">
            {/* Hero Logo */}
            <div className="scale-110 sm:scale-125 mb-1">
              <MeoNoLogo />
            </div>

            <p className="text-xs sm:text-sm text-[#D4B2A7] max-w-sm leading-relaxed">
              Rút bài sinh tồn, né Mèo Nổ và phản đòn kịch tính cùng bạn bè.
            </p>

            {/* Optional 1-tap Reconnect Banner if previous session exists */}
            {resumableSession && isOnlineConnected && (
              <div className="w-full rounded-xl bg-[#240A08]/95 border border-[#2EC4B6]/60 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left shadow-lg">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#2EC4B6]">
                    Phòng #{resumableSession.roomCode} đang hoạt động
                  </div>
                  <div className="text-[11px] text-[#D4B2A7] truncate">
                    Quay lại bàn chơi gần nhất của bạn
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onReconnectSaved()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2EC4B6] hover:brightness-110 text-[#1C0A0A] font-bold text-xs cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Vào lại
                  </button>
                  <button
                    type="button"
                    onClick={onDismissResumable}
                    className="p-1 rounded-lg text-[#D4B2A7] hover:text-white cursor-pointer"
                    title="Bỏ qua"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Inline Avatar Picker + Player Name Bar (Directly Outside on Lobby) */}
            <div
              className={`w-full rounded-2xl bg-[#240A08]/88 border shadow-[0_12px_32px_rgba(0,0,0,0.45)] p-2.5 flex items-center gap-3 transition ${
                hasValidName
                  ? 'border-[#FFB732]/40'
                  : 'border-[#E63946]/70 ring-1 ring-[#FFB732]/40'
              }`}
            >
              <button
                type="button"
                onClick={() => setModal('avatar_picker')}
                className="w-14 h-14 rounded-full bg-[#3A1616] hover:bg-[#4B1E1E] border-2 border-[#FFB732] p-0.5 relative flex items-center justify-center shrink-0 cursor-pointer transition hover:scale-105 shadow-[0_0_12px_rgba(255,183,50,0.3)]"
                title="Chọn Avatar (28 mẫu)"
                aria-label="Chọn Avatar"
              >
                <AvatarView
                  avatar={human?.avatar ?? DEFAULT_AVATAR}
                  alt={human?.name || 'Avatar của bạn'}
                  className="w-full h-full object-contain rounded-full"
                  emojiClassName="text-2xl"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#FFB732] border-2 border-[#240A08] flex items-center justify-center shadow">
                  <Pencil className="w-2.5 h-2.5 text-[#240A08]" />
                </span>
              </button>

              <div className="flex-1 text-left min-w-0">
                <label
                  htmlFor="lobby-player-name"
                  className="block text-[10px] font-bold uppercase tracking-wider text-[#D4B2A7]"
                >
                  Tên người chơi
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="lobby-player-name"
                    type="text"
                    maxLength={18}
                    value={nameInput}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Nhập tên của bạn..."
                    className="w-full bg-transparent text-[#FFF8F0] font-bold text-sm sm:text-base placeholder:text-[#D4B2A7]/45 focus:outline-none"
                  />
                  <Pencil className="w-3.5 h-3.5 text-[#FFB732]/70 shrink-0" />
                </div>
              </div>
            </div>

            {!hasValidName && (
              <p className="text-xs font-semibold text-[#FFB732] -mt-2">
                Vui lòng nhập tên người chơi để Chơi Online
              </p>
            )}

            {roomError && modal === 'none' && (
              <div className="w-full rounded-xl bg-[#E63946]/15 border border-[#E63946]/60 px-3 py-2 text-xs font-semibold text-[#FFE5E7] flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-[#E63946] shrink-0" />
                  {roomError}
                </span>
                <button
                  type="button"
                  onClick={onClearError}
                  className="text-[#D4B2A7] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Primary CTA Button (+ Quick Invite Join if ?room=XXXX in URL) */}
            <div className="w-full pt-1 space-y-2.5">
              {inviteRoomCode && (
                <button
                  type="button"
                  disabled={!hasValidName || !isOnlineConnected || isBusy}
                  onClick={() => void onJoinRoom(inviteRoomCode)}
                  className="comic-cta w-full py-3 px-5 rounded-2xl disabled:opacity-45 disabled:cursor-not-allowed text-[#FFF8F0] font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <DoorOpen className="w-5 h-5" />
                  Vào phòng được mời #{inviteRoomCode}
                </button>
              )}

              <button
                type="button"
                disabled={!hasValidName || !isOnlineConnected || isBusy}
                onClick={() => {
                  if (hasValidName && isOnlineConnected) {
                    onClearError();
                    setModal('online_choice');
                  }
                }}
                className="btn-draw-glow w-full py-4 px-6 rounded-2xl disabled:opacity-45 disabled:cursor-not-allowed text-[#FFF8F0] font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-3 cursor-pointer"
              >
                <Globe className="w-6 h-6 sm:w-7 sm:h-7" />
                {isOnlineConnected ? 'CHƠI ONLINE' : 'ĐANG KẾT NỐI...'}
              </button>
            </div>
          </div>
        </main>
      ) : (
        /* =========================================================
           STEP 2: DEDICATED ROOM WAITING VIEW (After Tạo / Tham gia phòng)
           Contains Room Code, Player List & Cài Đặt Nhanh
           ========================================================= */
        <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-5">
          {/* Room Header Strip */}
          <section className="comic-panel p-4 sm:p-5 shadow-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F26419] to-[#E63946] border-2 border-[#1C0A0A] flex items-center justify-center text-2xl shrink-0">
                🏠
              </div>
              <div>
                <div className="text-xs font-semibold text-[#D4B2A7] uppercase tracking-wider">
                  Phòng chờ Mèo Nổ
                </div>
                <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
                  <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-widest text-[#FFB732]">
                    #{view.roomCode}
                  </span>
                  {view.players.length < 2 ? (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FFB732]/20 text-[#FFB732] border border-[#FFB732]/45">
                      Chờ thêm người (tối thiểu 2)
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#38B000]/20 text-[#38B000] border border-[#38B000]/45">
                      Sẵn sàng
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Copy Room Code + Invite Link + Regenerate */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFB732] hover:brightness-105 text-[#240A08] font-bold text-xs sm:text-sm cursor-pointer transition shadow"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-4 h-4" />
                    Đã sao chép mã!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Sao chép mã
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1C0A0A] hover:bg-[#3A1616] text-[#FFF8F0] border border-[#5C2A2A] text-xs sm:text-sm font-semibold cursor-pointer transition"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-[#38B000]" />
                    Đã chép link!
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4 text-[#FFB732]" />
                    Link mời
                  </>
                )}
              </button>

              {view.isViewerHost && (
                <button
                  type="button"
                  onClick={() => void onCreateRoom(true)}
                  className="p-2 rounded-xl bg-[#1C0A0A] hover:bg-[#3A1616] text-[#D4B2A7] hover:text-[#FFB732] border border-[#5C2A2A] cursor-pointer transition"
                  title="Đổi mã phòng mới"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}
            </div>
          </section>

          {/* Two-Column Room Body: Players List + Cài Đặt Nhanh */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
            {/* Players List */}
            <section className="lg:col-span-6 comic-panel p-4 sm:p-5 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold uppercase tracking-wide text-[#FFB732] flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#2EC4B6]" />
                  Người chơi ({view.players.length}/{view.settings.maxPlayers})
                </h2>

                {view.isViewerHost && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          maxPlayers: view.settings.maxPlayers === 7 ? 10 : 7,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-[10px] bg-[#1C0A0A] hover:bg-[#3A1616] text-xs font-semibold text-[#D4B2A7] border border-[#5C2A2A] cursor-pointer transition"
                    >
                      Tối đa: {view.settings.maxPlayers}
                    </button>
                    <button
                      type="button"
                      onClick={onAddBot}
                      disabled={view.players.length >= view.settings.maxPlayers}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#38B000] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-white border border-[#1C0A0A] text-xs sm:text-sm font-bold transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Thêm Bot
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {view.players.map((p) => {
                  const isSelf = p.id === view.viewerId;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 p-3 rounded-[12px] border ${
                        p.isHost
                          ? 'bg-[#4B1E1E]/85 border-[#FFB732]/65 shadow-[0_0_10px_rgba(255,183,50,0.2)]'
                          : isSelf
                            ? 'bg-[#2A1712] border-[#2EC4B6]/55'
                            : 'bg-[#1C0A0A]/80 border-[#5C2A2A]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isSelf ? (
                          <button
                            type="button"
                            onClick={() => setModal('avatar_picker')}
                            title="Đổi Avatar"
                            className="w-11 h-11 rounded-full bg-[#3A1616] border-2 border-[#FFB732]/70 hover:border-[#FFB732] p-0.5 flex items-center justify-center shrink-0 cursor-pointer transition hover:scale-105"
                          >
                            <AvatarView
                              avatar={p.avatar}
                              alt={p.name}
                              className="w-full h-full object-contain rounded-full"
                              emojiClassName="text-2xl"
                            />
                          </button>
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-[#3A1616] border border-[#1A0808] p-0.5 flex items-center justify-center shrink-0">
                            <AvatarView
                              avatar={p.avatar}
                              alt={p.name}
                              className="w-full h-full object-contain rounded-full"
                              emojiClassName="text-2xl"
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-sm text-[#FFF8F0] truncate">
                              {p.name}
                              {isSelf ? ' (Bạn)' : ''}
                            </span>
                            {p.isHost && (
                              <Crown className="w-3.5 h-3.5 text-[#FFB732] shrink-0" />
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#D4B2A7]">
                            {!p.isBot && (
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  p.isConnected === false
                                    ? 'bg-[#E63946]'
                                    : 'bg-[#38B000]'
                                }`}
                              />
                            )}
                            {p.isBot
                              ? 'Bot AI'
                              : p.isHost
                                ? 'Chủ phòng'
                                : p.isConnected === false
                                  ? 'Mất kết nối'
                                  : 'Người chơi'}
                          </span>
                        </div>
                      </div>

                      {view.isViewerHost && !p.isHost && (
                        <button
                          type="button"
                          onClick={() => onRemovePlayer(p.id)}
                          title={p.isBot ? 'Xóa Bot' : 'Mời ra khỏi phòng'}
                          className="p-1.5 rounded-lg text-[#D4B2A7] hover:text-[#E63946] hover:bg-[#E63946]/15 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Quick Room Settings (Host editable, Guest read-only synced) */}
            <section className="lg:col-span-6 comic-panel p-4 sm:p-5 shadow-xl space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <h2 className="font-display text-xl font-bold uppercase tracking-wide text-[#FFB732] flex items-center gap-2">
                  <Settings className="w-5 h-5 text-[#F26419]" />
                  {view.isViewerHost
                    ? 'Cài đặt nhanh (Chủ phòng)'
                    : 'Cài đặt phòng (Chỉ chủ phòng chỉnh)'}
                </h2>

                <div className="space-y-3">
                  {/* Toggle Nope */}
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-[12px] bg-[#1C0A0A]/80 border border-[#5C2A2A]">
                    <div className="flex items-center gap-2.5">
                      <ShieldAlert className="w-5 h-5 text-[#E63946] shrink-0" />
                      <div>
                        <div className="text-sm font-bold text-[#FFF8F0]">
                          Dùng lá Nope
                        </div>
                        <div className="text-[11px] text-[#D4B2A7]">
                          Cửa sổ phản đòn 4.5s
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={view.settings.enableNope}
                      disabled={!view.isViewerHost}
                      onClick={() =>
                        onUpdateSettings({
                          enableNope: !view.settings.enableNope,
                        })
                      }
                      className={`w-12 h-7 rounded-full p-1 transition shrink-0 border border-[#1C0A0A] disabled:opacity-65 disabled:cursor-not-allowed ${
                        view.isViewerHost ? 'cursor-pointer' : ''
                      } ${
                        view.settings.enableNope
                          ? 'bg-[#F26419]'
                          : 'bg-[#4B1E1E]'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-[#FFF8F0] shadow transition-transform ${
                          view.settings.enableNope
                            ? 'translate-x-5'
                            : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Turn Timer */}
                  <div className="p-3.5 rounded-[12px] bg-[#1C0A0A]/80 border border-[#5C2A2A] space-y-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#FFF8F0]">
                      <Timer className="w-4 h-4 text-[#FFB732]" />
                      Thời gian mỗi lượt
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {turnTimeOptions.map((opt) => {
                        const active =
                          view.settings.turnTimeSeconds === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={!view.isViewerHost}
                            onClick={() =>
                              onUpdateSettings({ turnTimeSeconds: opt.value })
                            }
                            className={`py-1.5 rounded-lg text-xs font-bold transition disabled:cursor-not-allowed ${
                              view.isViewerHost ? 'cursor-pointer' : ''
                            } ${
                              active
                                ? 'bg-[#FFB732] text-[#2A1111] shadow'
                                : 'bg-[#2A1111] text-[#D4B2A7] hover:bg-[#4B1E1E]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 space-y-2">
                {view.isViewerHost ? (
                  <>
                    {view.players.length < 2 && (
                      <div className="px-3 py-2 rounded-xl bg-[#FFB732]/12 border border-[#FFB732]/40 text-xs text-[#FFF3B0] font-semibold text-center">
                        Cần tối thiểu 2 người chơi để bắt đầu. Mời bạn bè bằng mã phòng hoặc bấm + Thêm Bot.
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={onStartGame}
                      disabled={view.players.length < 2}
                      className="comic-cta w-full py-3.5 px-6 rounded-[12px] disabled:opacity-45 disabled:cursor-not-allowed text-[#FFF8F0] font-display text-2xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2.5 cursor-pointer"
                    >
                      <Play className="w-6 h-6 fill-current" />
                      BẮT ĐẦU VÁN ĐẤU ({view.players.length} người)
                    </button>
                  </>
                ) : (
                  <div className="px-4 py-3.5 rounded-[12px] bg-[#1C0A0A]/90 border border-[#FFB732]/40 text-sm font-bold text-[#FFF3B0] text-center animate-pulse">
                    ⏳ Đang chờ chủ phòng bắt đầu ván đấu...
                  </div>
                )}
              </div>
            </section>
          </div>
        </main>
      )}

      {/* =========================================================
          POPUP 1: CHỌN AVATAR (28 MẪU)
         ========================================================= */}
      {modal === 'avatar_picker' && (
        <div
          onClick={() => setModal('none')}
          className="fixed inset-0 z-50 bg-[#120303]/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-2xl bg-[#2A1111] border-2 border-[#FFB732]/65 shadow-2xl p-4 sm:p-5 space-y-4 animate-card-pop"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#5C2A2A] shrink-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-[#FFB732]">
                  Chọn Avatar
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-[#FFB732]/20 border border-[#FFB732]/45 text-[11px] font-bold text-[#FFB732]">
                  {AVATAR_PRESETS.length} mẫu
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModal('none')}
                className="p-1.5 rounded-xl text-[#D4B2A7] hover:text-white hover:bg-[#4B1E1E] cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-xl bg-[#1C0A0A] border border-[#5C2A2A] shrink-0">
              <div className="w-14 h-14 rounded-full bg-[#3A1616] border-2 border-[#FFB732] p-0.5 flex items-center justify-center shrink-0">
                <AvatarView
                  avatar={human?.avatar ?? DEFAULT_AVATAR}
                  alt={human?.name ?? nameInput}
                  className="w-full h-full object-contain rounded-full"
                  emojiClassName="text-3xl"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[#D4B2A7] uppercase font-bold">
                  Avatar đang chọn cho
                </div>
                <div className="font-bold text-base text-[#FFF8F0] truncate">
                  {human?.name || nameInput.trim() || 'Chưa nhập tên'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5 overflow-y-auto thin-scroll p-1">
              {AVATAR_PRESETS.map((av, idx) => {
                const active = human?.avatar === av;
                return (
                  <button
                    key={av}
                    type="button"
                    onClick={() => handleAvatarSelect(av)}
                    aria-label={`Avatar ${idx + 1}`}
                    aria-pressed={active}
                    className={`relative aspect-square rounded-full p-1 flex items-center justify-center transition cursor-pointer ${
                      active
                        ? 'bg-[#F26419]/30 ring-2 ring-[#FFB732] shadow-[0_0_14px_rgba(255,183,50,0.5)] scale-105'
                        : 'bg-[#1C0A0A] border border-[#5C2A2A] hover:bg-[#4B1E1E] hover:scale-105'
                    }`}
                  >
                    <AvatarView
                      avatar={av}
                      alt={`Avatar ${idx + 1}`}
                      className="w-full h-full object-contain rounded-full"
                    />
                    {active && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#38B000] border-2 border-[#2A1111] flex items-center justify-center shadow">
                        <Check className="w-3 h-3 text-white stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-1 shrink-0">
              <button
                type="button"
                onClick={() => setModal('none')}
                className="comic-cta px-5 py-2.5 rounded-xl text-[#FFF8F0] font-display font-extrabold uppercase tracking-wide text-base cursor-pointer"
              >
                Xong
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          POPUP 2: CHỌN CHẾ ĐỘ CHƠI ONLINE (Tạo phòng / Tham gia phòng)
         ========================================================= */}
      {modal === 'online_choice' && (
        <div
          onClick={() => setModal('none')}
          className="fixed inset-0 z-50 bg-[#120303]/82 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#2A1111] border-2 border-[#FFB732]/70 shadow-2xl p-5 space-y-4 animate-card-pop"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#5C2A2A]">
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-[#FFB732] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#F26419]" />
                Chơi Online
              </h3>
              <button
                type="button"
                onClick={() => setModal('none')}
                className="p-1.5 rounded-xl text-[#D4B2A7] hover:text-white hover:bg-[#4B1E1E] cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {roomError && (
              <div className="rounded-xl bg-[#E63946]/15 border border-[#E63946]/60 px-3 py-2 text-xs font-semibold text-[#FFE5E7] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-[#E63946] shrink-0" />
                <span>{roomError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleCreateRoomAndEnter()}
                className="btn-draw-glow p-4 rounded-2xl disabled:opacity-50 text-left flex items-center gap-3.5 cursor-pointer"
              >
                <div className="w-12 h-12 rounded-xl bg-[#240A08]/40 border border-[#FFF3B0]/50 flex items-center justify-center shrink-0">
                  <Plus className="w-7 h-7 text-[#FFF3B0]" />
                </div>
                <div>
                  <div className="font-display text-xl font-extrabold uppercase tracking-wide text-[#FFF8F0]">
                    {isBusy ? 'Đang tạo phòng...' : 'Tạo phòng'}
                  </div>
                  <div className="text-xs text-[#FFF8F0]/85">
                    Khởi tạo phòng mới kèm mã phòng & tùy chỉnh luật chơi
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  onClearError();
                  setModal('join_room');
                }}
                className="p-4 rounded-2xl bg-[#1C0A0A] hover:bg-[#3A1616] border-2 border-[#FFB732]/45 text-left flex items-center gap-3.5 cursor-pointer transition shadow-lg"
              >
                <div className="w-12 h-12 rounded-xl bg-[#4B1E1E] border border-[#FFB732]/40 flex items-center justify-center shrink-0">
                  <DoorOpen className="w-6 h-6 text-[#FFB732]" />
                </div>
                <div>
                  <div className="font-display text-xl font-extrabold uppercase tracking-wide text-[#FFB732]">
                    Tham gia phòng
                  </div>
                  <div className="text-xs text-[#D4B2A7]">
                    Nhập mã phòng 4 ký tự để vào bàn của bạn bè
                  </div>
                </div>
              </button>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setModal('none')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1C0A0A] hover:bg-[#4B1E1E] text-[#D4B2A7] border border-[#5C2A2A] text-sm font-semibold cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Quay lại
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          POPUP 3: NHẬP MÃ THAM GIA PHÒNG
         ========================================================= */}
      {modal === 'join_room' && (
        <div
          onClick={() => setModal('none')}
          className="fixed inset-0 z-50 bg-[#120303]/82 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleJoinSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#2A1111] border-2 border-[#FFB732]/70 shadow-2xl p-5 space-y-4 animate-card-pop"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#5C2A2A]">
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-[#FFB732] flex items-center gap-2">
                <DoorOpen className="w-5 h-5 text-[#F26419]" />
                Tham gia phòng
              </h3>
              <button
                type="button"
                onClick={() => setModal('none')}
                className="p-1.5 rounded-xl text-[#D4B2A7] hover:text-white hover:bg-[#4B1E1E] cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label
                htmlFor="join-room-modal-input"
                className="block text-xs font-semibold text-[#D4B2A7] mb-2"
              >
                Nhập mã phòng (4 ký tự)
              </label>
              <input
                id="join-room-modal-input"
                type="text"
                autoFocus
                maxLength={4}
                value={joinCodeInput}
                onChange={(e) => {
                  onClearError();
                  setJoinCodeInput(e.target.value.toUpperCase());
                }}
                placeholder="VD: M4N9"
                className="w-full px-4 py-3 rounded-xl bg-[#1C0A0A] border-2 border-[#5C2A2A] focus:border-[#FFB732] text-[#FFB732] font-mono text-2xl font-extrabold text-center uppercase tracking-[0.35em] placeholder:text-[#D4B2A7]/35 placeholder:tracking-normal placeholder:text-base focus:outline-none"
              />
            </div>

            {roomError && (
              <div className="rounded-xl bg-[#E63946]/15 border border-[#E63946]/60 px-3 py-2 text-xs font-semibold text-[#FFE5E7] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-[#E63946] shrink-0" />
                <span>{roomError}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClearError();
                  setModal('online_choice');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1C0A0A] hover:bg-[#4B1E1E] text-[#D4B2A7] border border-[#5C2A2A] text-sm font-semibold cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Quay lại
              </button>

              <button
                type="submit"
                disabled={joinCodeInput.trim().length < 4 || isBusy}
                className="comic-cta px-5 py-2.5 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed text-[#FFF8F0] font-display font-extrabold uppercase tracking-wide text-base cursor-pointer"
              >
                {isBusy ? 'Đang vào...' : 'Xác nhận vào phòng'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
