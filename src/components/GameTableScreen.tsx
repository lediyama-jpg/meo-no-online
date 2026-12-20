import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  DoorOpen,
  ScrollText,
  Settings,
  Smile,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimationSnapshot } from '../animations';
import { getVisibleAnchorRect } from '../animations/anchorRegistry';
import type { RectSnapshot } from '../animations/types';
import type { StealHoverPayload } from '../../server/protocol';
import { QUICK_EMOTES, QUICK_REACTIONS } from '../config/cardAssets';
import { CardInstance, CardType, MaskedPlayer, PlayerView } from '../engine';
import { EmoteBubble } from '../hooks/useGameController';
import { ConnectionStatus } from '../network/socketClient';
import { AnimationLayer } from './AnimationLayer';
import { CardView } from './CardView';
import { DiscardSpread, getDiscardCardTransform } from './DiscardSpread';
import { InterruptBar } from './InterruptBar';
import { MeoNoLogo } from './MeoNoLogo';
import { PlayerHand } from './PlayerHand';
import { RoundtableBackground } from './RoundtableBackground';
import { FanPlacement, SeatNode } from './SeatNode';
import { ActiveStealFanSession, TabletopStealFan } from './TabletopStealFan';
import { TargetArrowOverlay } from './TargetArrowOverlay';
import { ExplosionOverlay } from './modals/ExplosionOverlay';
import { FutureModal } from './modals/FutureModal';
import { InsertCardModal } from './modals/InsertCardModal';
import { NameCardModal } from './modals/NameCardModal';

interface GameTableScreenProps {
  view: PlayerView;
  anim: AnimationSnapshot;
  connectionStatus: ConnectionStatus;
  turnSecondsLeft: number | null;
  isMuted: boolean;
  activeEmotes: Record<string, EmoteBubble>;
  stealHover: StealHoverPayload | null;
  onToggleMute: () => void;
  onOpenRules: () => void;
  onPlayCards: (
    cardIds: string[],
    targetId?: string,
    requestedCardType?: CardType
  ) => Promise<boolean>;
  onMarkCardsPreStaged: (cardIds: string[]) => void;
  onFlyComboToDiscard: (
    cards: CardInstance[],
    landings: Array<{ rect: RectSnapshot; rotateDeg: number }>,
    onComplete: () => void
  ) => void;
  onFlyComboBackToHand: (
    cards: CardInstance[],
    fromRects: RectSnapshot[],
    onComplete: () => void
  ) => void;
  onSendStealHover: (cardIndex: number | null) => void;
  onDrawCard: () => void;
  onPlayNope: (cardId: string, expectedNopeCount: number) => void;
  onPassNope: () => void;
  onConfirmInsertCard: (position: number | 'random') => void;
  onConfirmSeeFuture: () => void;
  onConfirmAlterFuture: (orderedCardIds: string[]) => void;
  onConfirmShareArrange: (orderedCardIds: string[]) => void;
  onConfirmShareView: () => void;
  onConfirmGiveCard: (cardId: string) => void;
  onConfirmStealCard: (cardIndex: number) => void;
  onConfirmNameCard: (requestedCardType: CardType) => void;
  onPlayAgain: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onSendEmote: (emoji: string) => void;
}

interface PolarSeatCoord {
  style: React.CSSProperties;
  translateClass: string;
  fanPlacement: FanPlacement;
}

/**
 * Computes clean elliptical coordinates around the roundtable rim,
 * anchoring left/right seats flush inside viewport margins and top seats
 * below the center room pill so ZERO clipping or occlusion occurs at 860px-1920px.
 */
function getPolarSeatCoords(opponentCount: number): PolarSeatCoord[] {
  const leftMid: PolarSeatCoord = {
    style: { left: '14px', top: '46%' },
    translateClass: '-translate-y-1/2',
    fanPlacement: 'right',
  };
  const leftLower: PolarSeatCoord = {
    style: { left: '14px', top: '57%' },
    translateClass: '-translate-y-1/2',
    fanPlacement: 'right',
  };
  const leftUpper: PolarSeatCoord = {
    style: { left: '18px', top: '29%' },
    translateClass: '-translate-y-1/2',
    fanPlacement: 'right',
  };
  const topCenter: PolarSeatCoord = {
    style: { left: '50%', top: '52px' },
    translateClass: '-translate-x-1/2',
    fanPlacement: 'bottom',
  };
  const topLeft: PolarSeatCoord = {
    style: { left: '38%', top: '48px' },
    translateClass: '-translate-x-1/2',
    fanPlacement: 'bottom',
  };
  const topRight: PolarSeatCoord = {
    style: { left: '68%', top: '48px' },
    translateClass: '-translate-x-1/2',
    fanPlacement: 'bottom-left',
  };
  const rightUpper: PolarSeatCoord = {
    style: { right: '14px', top: '25%' },
    translateClass: '-translate-y-1/2',
    fanPlacement: 'left',
  };
  const rightMid: PolarSeatCoord = {
    style: { right: '14px', top: '46%' },
    translateClass: '-translate-y-1/2',
    fanPlacement: 'left',
  };
  const rightLower: PolarSeatCoord = {
    style: { right: '14px', top: '54%' },
    translateClass: '-translate-y-1/2',
    fanPlacement: 'left',
  };

  switch (opponentCount) {
    case 1:
      // 2 players: [12h]
      return [topCenter];

    case 2:
      // 3 players: [9h30 left, 2h30 right]
      return [leftMid, rightMid];

    case 3:
      // 4 players: [9h left, 12h top, 3h right]
      return [leftMid, topCenter, rightMid];

    case 4:
      // 5 players: [9h left, 11h top-left, 1h top-right, 3h right]
      return [leftMid, topLeft, topRight, rightMid];

    case 5:
      // 6 players: [9h30 lower-left, 10h45 upper-left, 12h top, 1h30 top-right, 2h45 right]
      return [leftLower, leftUpper, topCenter, topRight, rightMid];

    case 6:
      // 7 players: 6 balanced seats cleanly outside logo, room pill, BÀI RÚT & bottom buttons
      return [leftLower, leftUpper, topLeft, topRight, rightUpper, rightLower];

    default: {
      const coords: PolarSeatCoord[] = [];
      const startDeg = 196;
      const endDeg = 358;
      for (let i = 0; i < opponentCount; i++) {
        const ratio = opponentCount > 1 ? i / (opponentCount - 1) : 0.5;
        const rad = ((startDeg + ratio * (endDeg - startDeg)) * Math.PI) / 180;
        const xPct = Math.round(50 + Math.cos(rad) * 41);
        const yPct = Math.max(10, Math.round(48 + Math.sin(rad) * 35));
        if (xPct < 22) {
          coords.push({
            style: { left: '14px', top: `${yPct}%` },
            translateClass: '-translate-y-1/2',
            fanPlacement: 'right',
          });
        } else if (xPct > 78) {
          coords.push({
            style: { right: '14px', top: `${yPct}%` },
            translateClass: '-translate-y-1/2',
            fanPlacement: 'left',
          });
        } else {
          coords.push({
            style: { left: `${xPct}%`, top: '52px' },
            translateClass: '-translate-x-1/2',
            fanPlacement: 'bottom',
          });
        }
      }
      return coords;
    }
  }
}

export const GameTableScreen: React.FC<GameTableScreenProps> = ({
  view,
  anim,
  connectionStatus,
  turnSecondsLeft,
  isMuted,
  activeEmotes,
  stealHover,
  onToggleMute,
  onOpenRules,
  onPlayCards,
  onMarkCardsPreStaged,
  onFlyComboToDiscard,
  onFlyComboBackToHand,
  onSendStealHover,
  onDrawCard,
  onPlayNope,
  onPassNope,
  onConfirmInsertCard,
  onConfirmSeeFuture,
  onConfirmAlterFuture,
  onConfirmShareArrange,
  onConfirmShareView,
  onConfirmGiveCard,
  onConfirmStealCard,
  onConfirmNameCard,
  onPlayAgain,
  onReturnToLobby,
  onLeaveRoom,
  onSendEmote,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [emoteCooldownUntil, setEmoteCooldownUntil] = useState(0);
  const [logModalOpen, setLogModalOpen] = useState(false);

  const handleQuickEmote = (item: string) => {
    const now = Date.now();
    if (now < emoteCooldownUntil) return;
    setEmoteCooldownUntil(now + 800);
    onSendEmote(item);
    setEmoteOpen(false);
  };

  // Explicit state machine for Combo 2x / 3x staging before target selection:
  // idle -> playing_combo_cards -> selecting_target -> (canceling | submitting) -> idle
  const [comboStage, setComboStage] = useState<{
    phase: 'playing_combo_cards' | 'selecting_target' | 'canceling' | 'submitting';
    mode: 'combo2' | 'combo3';
    cards: CardInstance[];
    cardIds: string[];
    visibleOnTable: boolean;
    landings: Array<{ rect: RectSnapshot; rotateDeg: number }>;
  } | null>(null);

  const [targetingState, setTargetingState] = useState<{
    mode: 'attack' | 'favor' | 'combo2' | 'combo3';
    cardIds: string[];
    origin: { x: number; y: number };
    pointer: { x: number; y: number } | null;
    hoveredTargetId: string | null;
    lockedTargetId: string | null;
  } | null>(null);

  const comboStageRef = useRef(comboStage);
  comboStageRef.current = comboStage;

  const [bannerToast, setBannerToast] = useState<{
    id: number;
    text: string;
    tone: 'explosion' | 'defused';
  } | null>(null);

  const cancelComboStage = (withReturnFlight = true) => {
    const curr = comboStageRef.current;
    if (!curr || curr.phase === 'canceling') return;
    setTargetingState(null);
    if (!withReturnFlight) {
      setComboStage(null);
      return;
    }
    setComboStage({ ...curr, phase: 'canceling', visibleOnTable: false });
    onFlyComboBackToHand(
      curr.cards,
      curr.landings.map((l) => l.rect),
      () => setComboStage(null)
    );
  };

  // Clear submitting staged combo cards once server confirms them in discardPile
  useEffect(() => {
    if (!comboStage || comboStage.phase !== 'submitting') return;
    const confirmed = comboStage.cardIds.every((id) =>
      view.recentDiscardCards.some((c) => c.id === id)
    );
    if (confirmed) {
      setComboStage(null);
    }
  }, [comboStage, view.recentDiscardCards]);

  // Auto-cancel targeting & return staged cards cleanly on timeout, turn end, phase interrupt, or disconnect
  useEffect(() => {
    const lostTurnOrPhase =
      view.phase !== 'playing' || !view.canViewerPlay || connectionStatus !== 'connected';
    if (!lostTurnOrPhase) return;

    if (targetingState) {
      setTargetingState(null);
    }
    if (comboStage && (comboStage.phase === 'playing_combo_cards' || comboStage.phase === 'selecting_target')) {
      cancelComboStage(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetingState, comboStage?.phase, view.phase, view.canViewerPlay, connectionStatus]);

  // Pointer & Escape tracking while comic targeting arrow is active
  useEffect(() => {
    if (!targetingState) return;
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        setTargetingState((curr) =>
          curr ? { ...curr, pointer: { x: e.clientX, y: e.clientY } } : null
        );
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (comboStageRef.current) {
          cancelComboStage(true);
        } else {
          setTargetingState(null);
        }
      }
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(targetingState)]);

  useEffect(() => {
    const ev = view.lastEvent;
    if (!ev) return;
    if (ev.type === 'explosion' || ev.type === 'defused') {
      const actor = view.players.find((p) => p.id === ev.actorId);
      setBannerToast({
        id: ev.seq,
        text:
          ev.type === 'explosion'
            ? `💥 BÙM! ${actor?.name ?? 'Người chơi'} đã NỔ tung!`
            : `🛡️ ${actor?.name ?? 'Người chơi'} đã GỠ BOM thành công!`,
        tone: ev.type,
      });
      const t = window.setTimeout(() => {
        setBannerToast((curr) => (curr?.id === ev.seq ? null : curr));
      }, 2400);
      return () => window.clearTimeout(t);
    }
  }, [view.lastEvent, view.players]);

  const human = view.players.find((p) => p.id === view.viewerId);
  const humanIndex = view.players.findIndex((p) => p.id === view.viewerId);

  const opponents: MaskedPlayer[] = [];
  if (humanIndex !== -1) {
    for (let offset = 1; offset < view.players.length; offset++) {
      opponents.push(view.players[(humanIndex + offset) % view.players.length]);
    }
  } else {
    opponents.push(...view.players.filter((p) => p.id !== view.viewerId));
  }

  const polarSeats = getPolarSeatCoords(opponents.length);
  const effectiveDrawCount = anim.drawPileCountOverride ?? view.drawPileCount;
  const isDangerLow = effectiveDrawCount > 0 && effectiveDrawCount < 5;

  const res = view.resolution;

  const showInsertModal =
    (res?.type === 'defuse' || res?.type === 'bury') &&
    res.playerId === view.viewerId;

  const showSeeFuture =
    res?.type === 'see_future' && res.playerId === view.viewerId;

  const showAlterFuture =
    res?.type === 'alter_future' && res.playerId === view.viewerId;

  const showShareArrange =
    res?.type === 'share_future' &&
    res.step === 'arrange' &&
    res.actorId === view.viewerId;

  const showShareView =
    res?.type === 'share_future' &&
    res.step === 'reveal_to_next' &&
    res.nextPlayerId === view.viewerId;

  const showGiveFavor =
    res?.type === 'favor' && res.targetId === view.viewerId;

  const showGivePotluck =
    res?.type === 'potluck' && res.queue[0] === view.viewerId;

  const showCombo2Steal =
    res?.type === 'combo2_steal' && res.actorId === view.viewerId;

  const showCombo3Name =
    res?.type === 'combo3_name' && res.actorId === view.viewerId;

  const isInlineGiveActive = !anim.delayModal && (showGiveFavor || showGivePotluck);

  const handleStartTargeting = (
    mode: 'attack' | 'favor' | 'combo2' | 'combo3',
    cardIds: string[]
  ) => {
    if (mode === 'combo2' || mode === 'combo3') {
      if (!human || comboStageRef.current) return;
      const cards = cardIds
        .map((id) => human.hand.find((c) => c.id === id))
        .filter((c): c is CardInstance => Boolean(c));
      if (cards.length < 2) return;

      const discardAnchor = getVisibleAnchorRect('discard-pile');
      const tableCx = discardAnchor?.cx ?? window.innerWidth / 2;
      const tableCy = discardAnchor?.cy ?? window.innerHeight * 0.44;
      const isLg = window.innerWidth >= 1024;
      const isSm = window.innerWidth >= 640;
      const cardW = isLg ? 106 : isSm ? 96 : 72;
      const cardH = isLg ? 148 : isSm ? 136 : 101;

      const landings = cards.map((card, idx) => {
        const tf = getDiscardCardTransform(card.id, idx, cards.length);
        const cx = tableCx + tf.offsetX;
        const cy = tableCy + tf.offsetY;
        return {
          rect: {
            left: cx - cardW / 2,
            top: cy - cardH / 2,
            width: cardW,
            height: cardH,
            cx,
            cy,
          },
          rotateDeg: tf.rotateDeg,
        };
      });

      setComboStage({
        phase: 'playing_combo_cards',
        mode,
        cards,
        cardIds: cards.map((c) => c.id),
        visibleOnTable: false,
        landings,
      });

      const stagedIdsKey = cards.map((c) => c.id).join(',');
      onFlyComboToDiscard(cards, landings, () => {
        const curr = comboStageRef.current;
        if (
          !curr ||
          curr.phase !== 'playing_combo_cards' ||
          curr.cardIds.join(',') !== stagedIdsKey
        ) {
          return;
        }
        setComboStage({ ...curr, phase: 'selecting_target', visibleOnTable: true });
        setTargetingState({
          mode,
          cardIds: curr.cardIds,
          origin: { x: tableCx, y: tableCy },
          pointer: { x: tableCx, y: Math.max(110, tableCy - 120) },
          hoveredTargetId: null,
          lockedTargetId: null,
        });
      });
      return;
    }

    const cardRect = cardIds[0]
      ? getVisibleAnchorRect(`hand-card:${cardIds[0]}`)
      : null;
    const handRect = getVisibleAnchorRect('player-hand');
    const origin = cardRect
      ? { x: cardRect.cx, y: cardRect.top + 12 }
      : handRect
        ? { x: handRect.cx, y: handRect.top + 16 }
        : { x: window.innerWidth / 2, y: window.innerHeight - 150 };

    setTargetingState({
      mode,
      cardIds,
      origin,
      pointer: { x: origin.x, y: Math.max(120, origin.y - 160) },
      hoveredTargetId: null,
      lockedTargetId: null,
    });
  };

  const commitTargetPlay = (targetId: string) => {
    if (!targetingState) return;
    const { mode, cardIds } = targetingState;
    setTargetingState(null);

    if (mode === 'combo2' || mode === 'combo3') {
      const curr = comboStageRef.current;
      if (curr) {
        onMarkCardsPreStaged(cardIds);
        setComboStage({ ...curr, phase: 'submitting', visibleOnTable: true });
      }
      void onPlayCards(cardIds, targetId).then((ok) => {
        if (!ok) {
          cancelComboStage(true);
        }
      });
      return;
    }

    void onPlayCards(cardIds, targetId);
  };

  // Safety cleanup so submitting staged combo never stays stuck if phase changed rapidly
  useEffect(() => {
    if (!comboStage || comboStage.phase !== 'submitting') return;
    if (view.phase !== 'playing') {
      setComboStage(null);
      return;
    }
    const t = window.setTimeout(() => {
      setComboStage((curr) => (curr?.phase === 'submitting' ? null : curr));
    }, 2500);
    return () => window.clearTimeout(t);
  }, [comboStage, view.phase]);

  // Synchronized victim target highlight across nope_window, combo2 steal, and combo3 naming
  const activeTargetedVictimId: string | null = (() => {
    if (
      view.phase === 'nope_window' &&
      (view.pendingAction?.intent.kind === 'combo2' ||
        view.pendingAction?.intent.kind === 'combo3') &&
      view.pendingAction.intent.targetId
    ) {
      return view.pendingAction.intent.targetId;
    }
    if (
      (res?.type === 'combo2_steal' || res?.type === 'combo3_name') &&
      res.targetId
    ) {
      return res.targetId;
    }
    return null;
  })();

  const isViewerTargetedVictim = activeTargetedVictimId === view.viewerId;

  const activeStealFanSession: ActiveStealFanSession | null =
    !anim.delayModal && res?.type === 'combo2_steal'
      ? {
          actorId: res.actorId,
          actorName:
            view.players.find((p) => p.id === res.actorId)?.name ?? 'Người chơi',
          targetId: res.targetId,
          targetName:
            view.players.find((p) => p.id === res.targetId)?.name ?? 'Đối thủ',
          cardCount: res.targetCardCount,
        }
      : null;

  const syncedStealHoverIndex =
    activeStealFanSession &&
    stealHover &&
    stealHover.actorId === activeStealFanSession.actorId &&
    stealHover.targetId === activeStealFanSession.targetId
      ? stealHover.cardIndex
      : null;

  let botModalNotice: string | null = null;
  if (
    res &&
    !showInsertModal &&
    !showSeeFuture &&
    !showAlterFuture &&
    !showShareArrange &&
    !showShareView &&
    !showGiveFavor &&
    !showGivePotluck &&
    !showCombo2Steal &&
    !showCombo3Name
  ) {
    if (res.type === 'defuse') {
      const p = view.players.find((x) => x.id === res.playerId);
      botModalNotice = res.afterElimination
        ? `💥 ${p?.name ?? 'Người chơi'} đã bị loại — đang đặt lại Mèo Nổ...`
        : `${p?.name ?? 'Bot'} đang chọn chỗ nhét Mèo Nổ...`;
    } else if (res.type === 'bury') {
      const p = view.players.find((x) => x.id === res.playerId);
      botModalNotice = `${p?.name ?? 'Bot'} đang chôn lá bài...`;
    } else if (res.type === 'see_future' || res.type === 'alter_future') {
      const p = view.players.find((x) => x.id === res.playerId);
      botModalNotice = `${p?.name ?? 'Bot'} đang xem tương lai...`;
    } else if (res.type === 'share_future') {
      const pid = res.step === 'arrange' ? res.actorId : res.nextPlayerId;
      const p = view.players.find((x) => x.id === pid);
      botModalNotice = `${p?.name ?? 'Bot'} đang Chia sẻ tương lai...`;
    } else if (res.type === 'favor') {
      const p = view.players.find((x) => x.id === res.targetId);
      botModalNotice = `${p?.name ?? 'Bot'} đang chọn lá bài đưa cho bạn...`;
    } else if (res.type === 'potluck') {
      const p = view.players.find((x) => x.id === res.queue[0]);
      botModalNotice = `🍲 ${p?.name ?? 'Bot'} đang góp bài lên chồng rút...`;
    } else if (res.type === 'combo2_steal') {
      botModalNotice = null; // Shown cleanly on the TabletopStealFan pill for all players
    } else if (res.type === 'combo3_name') {
      const actor = view.players.find((x) => x.id === res.actorId);
      botModalNotice = `🎯 ${actor?.name ?? 'Bot'} đang gọi tên lá bài muốn đòi...`;
    }
  }

  return (
    <div
      className={`h-screen w-screen overflow-hidden relative game-room-bg text-[#FFF8F0] ${
        anim.screenShake ? 'animate-screen-shake' : ''
      }`}
    >
      {/* Floating Transparent Top Header (Z-30) */}
      <header className="absolute top-0 inset-x-0 px-3 sm:px-5 pt-1 sm:pt-1.5 flex items-start justify-between gap-2 z-[30] pointer-events-none">
        {/* Top-Left: Fiery Comic MÈO NỔ Logo */}
        <div className="pointer-events-auto shrink-0">
          <MeoNoLogo compact />
        </div>

        {/* Top-Center: Room Status Pill */}
        <div className="pointer-events-auto mt-1 sm:mt-1.5 px-3 sm:px-5 py-1 rounded-full bg-gradient-to-b from-[#5C2012]/92 to-[#2D0D07]/92 border border-[#FFB732]/45 shadow-[0_4px_14px_rgba(0,0,0,0.55)] flex items-center gap-1.5 sm:gap-2">
          <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FFB732] shrink-0" />
          <span className="font-display font-extrabold uppercase tracking-wider text-xs sm:text-base text-[#FFF8F0] whitespace-nowrap">
            PHÒNG #{view.roomCode} - {view.players.length} NGƯỜI
          </span>
        </div>

        {/* Top-Right: Quick Emote + Settings Gear Icons */}
        <div className="pointer-events-auto mt-1 sm:mt-1.5 relative flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEmoteOpen((v) => !v);
              setSettingsOpen(false);
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#2A1111]/88 hover:bg-[#4B1E1E] border border-[#FFB732]/45 flex items-center justify-center shadow-lg cursor-pointer transition"
            title="Biểu cảm nhanh"
            aria-label="Biểu cảm nhanh"
          >
            <Smile className="w-4 h-4 sm:w-5 sm:h-5 text-[#FFB732]" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen((v) => !v);
              setEmoteOpen(false);
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#2A1111]/88 hover:bg-[#4B1E1E] border border-[#FFB732]/40 flex items-center justify-center shadow-lg cursor-pointer transition"
            title="Cài đặt"
          >
            <Settings className="w-4 h-4 sm:w-5 sm:h-5 text-[#D4B2A7]" />
          </button>

          {emoteOpen && (
            <div className="absolute top-11 right-0 w-64 sm:w-72 comic-panel p-2.5 shadow-2xl z-50 space-y-2 animate-card-pop border border-[#FFB732]/50">
              <div className="flex items-center justify-between px-1">
                <span className="font-display font-bold uppercase text-xs tracking-wider text-[#FFB732]">
                  Thả biểu cảm nhanh
                </span>
                <button
                  type="button"
                  onClick={() => setEmoteOpen(false)}
                  className="text-[#D4B2A7] hover:text-white cursor-pointer"
                  aria-label="Đóng biểu cảm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {QUICK_EMOTES.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleQuickEmote(emoji)}
                    className="h-9 rounded-lg bg-[#1C0A0A] hover:bg-[#4B1E1E] border border-[#5C2A2A] hover:border-[#FFB732]/70 flex items-center justify-center text-lg cursor-pointer transition hover:scale-110"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_REACTIONS.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => handleQuickEmote(phrase)}
                    className="px-2 py-1.5 rounded-lg bg-[#1C0A0A] hover:bg-[#4B1E1E] border border-[#5C2A2A] hover:border-[#FFB732]/70 text-[11px] font-bold text-[#FFF8F0] truncate cursor-pointer transition"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            </div>
          )}

          {settingsOpen && (
            <div className="absolute top-11 right-0 w-56 comic-panel p-2 shadow-2xl z-50 space-y-1 animate-card-pop">
              <button
                type="button"
                onClick={() => {
                  onToggleMute();
                  setSettingsOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#4B1E1E] text-xs sm:text-sm font-semibold text-[#FFF8F0] cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-[#E63946]" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#38B000]" />
                )}
                {isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenRules();
                  setSettingsOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#4B1E1E] text-xs sm:text-sm font-semibold text-[#FFF8F0] cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#FFB732]" />
                Luật & 19 Lá Bài
              </button>

              <button
                type="button"
                onClick={() => {
                  setLogModalOpen(true);
                  setSettingsOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#4B1E1E] text-xs sm:text-sm font-semibold text-[#FFF8F0] cursor-pointer"
              >
                <ScrollText className="w-4 h-4 text-[#2EC4B6]" />
                Xem nhật ký ({view.logs.length})
              </button>

              {view.isViewerHost && (
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    onReturnToLobby();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#FFB732]/15 text-xs sm:text-sm font-semibold text-[#FFB732] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Về phòng chờ
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onLeaveRoom();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#E63946]/20 text-xs sm:text-sm font-semibold text-[#E63946] cursor-pointer"
              >
                <DoorOpen className="w-4 h-4" />
                Rời phòng
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Reconnecting Banner if Socket Drops */}
      {connectionStatus !== 'connected' && (
        <div className="pointer-events-none fixed top-11 left-1/2 -translate-x-1/2 z-[49] px-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2A1111]/95 border border-[#E63946] text-[#FFB732] text-xs font-bold shadow-lg animate-pulse">
            <WifiOff className="w-3.5 h-3.5 text-[#E63946]" />
            Đang kết nối lại máy chủ...
          </div>
        </div>
      )}

      {/* Dramatic Explosion / Defuse Banner */}
      {bannerToast && (
        <div className="pointer-events-none fixed top-12 left-1/2 -translate-x-1/2 z-[46] px-4 w-full max-w-md">
          <div
            className={`px-4 py-2 rounded-[12px] border-2 text-center font-display font-extrabold uppercase tracking-wide text-sm sm:text-lg shadow-2xl animate-explode-burst ${
              bannerToast.tone === 'explosion'
                ? 'bg-[#2A1111]/95 border-[#E63946] text-[#FFF8F0]'
                : 'bg-[#122619]/95 border-[#38B000] text-[#FFF8F0]'
            }`}
          >
            {bannerToast.text}
          </div>
        </div>
      )}

      {/* Bot Modal Waiting Pill */}
      {botModalNotice && (
        <div className="pointer-events-none fixed top-12 left-1/2 -translate-x-1/2 z-[44] px-4">
          <div className="px-4 py-1.5 rounded-full bg-[#2A1111]/95 border border-[#FFB732] text-[#FFB732] text-xs sm:text-sm font-bold shadow-lg animate-pulse">
            {botModalNotice}
          </div>
        </div>
      )}

      {/* =========================================================
          UNIFIED FULL-SCREEN 3D ROUNDTABLE STAGE
          (Works cleanly across 16:9, 4:3, split-pane & mobile)
         ========================================================= */}
      <div className="absolute left-1/2 -translate-x-1/2 w-[clamp(330px,90vw,1320px)] top-[clamp(52px,7.5vh,72px)] bottom-[clamp(112px,17vh,152px)] z-[2]">
        <RoundtableBackground>
          {/* Upper-Left Felt Quadrant (10–11h): BÀI RÚT 3D Stack */}
          <div className="absolute left-[19%] top-[30%] -translate-x-1/2 -translate-y-1/2 z-[12] -rotate-[11deg] flex flex-col items-center select-none">
            <span className="font-display font-extrabold uppercase tracking-wider text-[11px] sm:text-sm text-[#FFF3B0] drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)] mb-1">
              BÀI RÚT
            </span>

            <div data-anim-anchor="draw-pile" className="relative">
              {/* Thick White Deck Edge Stack Layers */}
              {effectiveDrawCount > 4 && (
                <div className="absolute top-[7px] left-[5px] w-14 h-20 sm:w-20 sm:h-28 rounded-[10px] sm:rounded-[12px] bg-[#E5E5E5] border border-[#1A0808] pointer-events-none shadow-md" />
              )}
              {effectiveDrawCount > 2 && (
                <div className="absolute top-[4px] left-[3px] w-14 h-20 sm:w-20 sm:h-28 rounded-[10px] sm:rounded-[12px] bg-[#F5F5F5] border border-[#1A0808] pointer-events-none" />
              )}
              {effectiveDrawCount > 1 && (
                <div className="absolute top-[2px] left-[1px] w-14 h-20 sm:w-20 sm:h-28 rounded-[10px] sm:rounded-[12px] bg-[#FFFFFF] border border-[#1A0808] pointer-events-none" />
              )}

              {/* Peek Future 3-Card Fan */}
              {anim.isPeekingFuture && (
                <div className="pointer-events-none absolute inset-0 z-20">
                  <div className="absolute inset-0 animate-peek-fan-0">
                    <CardView faceDown size="sm" className="!w-14 !h-20 sm:!w-20 sm:!h-28" />
                  </div>
                  <div className="absolute inset-0 animate-peek-fan-1">
                    <CardView faceDown size="sm" className="!w-14 !h-20 sm:!w-20 sm:!h-28" />
                  </div>
                  <div className="absolute inset-0 animate-peek-fan-2">
                    <CardView faceDown size="sm" className="!w-14 !h-20 sm:!w-20 sm:!h-28" />
                  </div>
                </div>
              )}

              {anim.isShuffling ? (
                <div className="relative w-14 h-20 sm:w-20 sm:h-28">
                  <div className="absolute inset-0 animate-shuffle-left">
                    <CardView
                      faceDown
                      size="sm"
                      disabled
                      className="!w-14 !h-20 sm:!w-20 sm:!h-28"
                    />
                  </div>
                  <div className="absolute inset-0 animate-shuffle-right">
                    <CardView
                      faceDown
                      size="sm"
                      disabled
                      className="!w-14 !h-20 sm:!w-20 sm:!h-28"
                    />
                  </div>
                </div>
              ) : (
                <div
                  className={`relative rounded-[10px] sm:rounded-[12px] ${
                    isDangerLow ? 'animate-heartbeat' : ''
                  } ${
                    view.canViewerPlay && !anim.isDealing
                      ? 'ring-[3px] ring-[#FFE066] shadow-[0_0_24px_rgba(255,215,70,0.85)]'
                      : 'shadow-[0_0_16px_rgba(249,115,22,0.5)]'
                  }`}
                >
                  <CardView
                    faceDown
                    size="sm"
                    className="!w-14 !h-20 sm:!w-20 sm:!h-28"
                    disabled={!view.canViewerPlay || anim.isDealing}
                    onClick={
                      view.canViewerPlay && !anim.isDealing
                        ? onDrawCard
                        : undefined
                    }
                  />
                </div>
              )}
            </div>

            {/* Count + Bomb Badge Directly Below Draw Stack */}
            <div className="mt-1.5 flex items-center gap-1">
              <span className="font-display font-extrabold text-[11px] sm:text-sm text-[#FFF8F0] bg-[#1C0A0A]/85 px-2 py-0.5 rounded-full border border-[#FFB732]/50 shadow">
                {effectiveDrawCount} lá
              </span>
              <span className="font-display font-extrabold text-[10px] sm:text-xs text-white bg-[#E63946] px-1.5 py-0.5 rounded-full border border-[#1C0A0A] shadow">
                💣 {view.explodingKittensLeft}
              </span>
            </div>
          </div>

          {/* Exact Center of Table: Natural Messy Discard Pile (BÀI ĐÁNH) Inside Golden Arrows */}
          <div className="absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 z-[12] flex flex-col items-center select-none pointer-events-none">
            {view.topDiscard && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 rounded-full bg-radial from-[#FFE066]/38 via-[#F97316]/16 to-transparent blur-md"
              />
            )}

            <div data-anim-anchor="discard-pile" className="relative z-10 pointer-events-auto">
              <DiscardSpread
                recentCards={
                  view.recentDiscardCards.length > 0
                    ? view.recentDiscardCards
                    : view.topDiscard
                      ? [view.topDiscard]
                      : []
                }
                stagedComboCards={
                  comboStage?.visibleOnTable ? comboStage.cards : []
                }
              />
            </div>

            <span className="mt-1 sm:mt-2 px-2.5 py-0.5 rounded-full bg-[#1C0A0A]/80 border border-[#FFB732]/40 font-display font-extrabold uppercase tracking-wider text-[11px] sm:text-sm text-[#FFF3B0] drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)] relative z-20 whitespace-nowrap">
              {view.discardCount > 0
                ? `BÀI ĐÁNH • ${view.discardCount} LÁ`
                : 'BÀI ĐÁNH'}
            </span>
          </div>
        </RoundtableBackground>
      </div>

      {/* Subtle Non-Blocking Dim Backdrop during Inline Hand Selection or Arrow Targeting */}
      {(isInlineGiveActive || Boolean(targetingState)) && (
        <div
          aria-hidden="true"
          className={`fixed inset-0 pointer-events-none transition-opacity ${
            isInlineGiveActive
              ? 'z-[26] bg-[#120303]/56'
              : 'z-[24] bg-[#120303]/38'
          }`}
        />
      )}

      {/* Soft Pulsing Golden Inset Screen Border for Targeted Victim (NEVER blocks Nope/clicks) */}
      {isViewerTargetedVictim && (
        <div
          aria-hidden="true"
          data-testid="victim-screen-glow"
          className="fixed inset-0 pointer-events-none z-[39] target-screen-gold-border"
        />
      )}

      {/* Dynamic Polar / Elliptical Opponent Seats Around Table Rim */}
      <div
        className={`pointer-events-none fixed inset-0 ${
          targetingState ? 'z-[32]' : 'z-[15]'
        }`}
      >
        {opponents.map((opp, idx) => {
          const slot = polarSeats[idx % polarSeats.length];
          const isValidTarget =
            targetingState?.mode === 'attack'
              ? opp.isAlive
              : opp.isAlive && opp.cardCount > 0;
          const snappedId =
            targetingState?.hoveredTargetId ?? targetingState?.lockedTargetId;
          const targetStatus = !targetingState
            ? 'none'
            : !isValidTarget
              ? 'invalid'
              : snappedId === opp.id
                ? 'snapped'
                : 'valid';
          const isCombo2Victim =
            res?.type === 'combo2_steal' && res.targetId === opp.id;
          const isTargetedVictim = activeTargetedVictimId === opp.id;
          const hideMiniFan = activeStealFanSession?.targetId === opp.id;

          return (
            <div
              key={opp.id}
              style={slot.style}
              className={`absolute ${slot.translateClass} pointer-events-auto`}
            >
              <SeatNode
                player={opp}
                isTurn={opp.isAlive && opp.id === view.currentPlayerId}
                turnsRemaining={view.turnsRemaining}
                emote={activeEmotes[opp.id]}
                displayCardCount={anim.opponentCountOverrides?.[opp.id]}
                isCountPopping={anim.poppingPlayerIds.has(opp.id)}
                isTurnPopping={anim.poppingTurnPlayerIds.has(opp.id)}
                fanPlacement={slot.fanPlacement}
                compact={opponents.length >= 6}
                targetStatus={targetStatus}
                isCombo2Victim={isCombo2Victim}
                isTargetedVictim={isTargetedVictim}
                hideMiniFan={hideMiniFan}
                onTargetPointerEnter={() =>
                  setTargetingState((curr) =>
                    curr ? { ...curr, hoveredTargetId: opp.id } : null
                  )
                }
                onTargetPointerLeave={() =>
                  setTargetingState((curr) =>
                    curr && curr.hoveredTargetId === opp.id
                      ? { ...curr, hoveredTargetId: null }
                      : curr
                  )
                }
                onTargetPointerDown={(pointerType) => {
                  if (!targetingState || !isValidTarget) return;
                  if (pointerType === 'touch') {
                    if (targetingState.lockedTargetId === opp.id) {
                      commitTargetPlay(opp.id);
                    } else {
                      setTargetingState((curr) =>
                        curr ? { ...curr, lockedTargetId: opp.id } : null
                      );
                    }
                  } else {
                    commitTargetPlay(opp.id);
                  }
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Main Player Seat (Fixed Bottom-Left Rim, Z-25) */}
      {human && (
        <div className="fixed bottom-2.5 left-2.5 sm:bottom-4 sm:left-5 z-[25]">
          <SeatNode
            player={human}
            isTurn={human.isAlive && human.id === view.currentPlayerId}
            turnsRemaining={view.turnsRemaining}
            emote={activeEmotes[human.id]}
            isSelf
            isTargetedVictim={isViewerTargetedVictim}
            fanPlacement="none"
          />
        </div>
      )}

      {/* Floating Nope / Alter NOW Overlay (Z-40, never resizes table) */}
      <InterruptBar
        view={view}
        turnSecondsLeft={turnSecondsLeft}
        onPlayNope={onPlayNope}
        onPassNope={onPassNope}
      />

      {/* Bottom-Center Dynamic Curved Fan + Timer Banner + Inline Selection + Bottom-Right Buttons */}
      <PlayerHand
        view={view}
        anim={anim}
        turnSecondsLeft={turnSecondsLeft}
        isTargetingActive={Boolean(targetingState)}
        targetingCardIds={targetingState?.cardIds}
        stagedComboCardIds={comboStage?.cardIds ?? []}
        onPlayCards={(ids) => {
          void onPlayCards(ids);
        }}
        onStartTargeting={handleStartTargeting}
        onConfirmGiveCard={onConfirmGiveCard}
        onPlayNope={onPlayNope}
        onDrawCard={onDrawCard}
      />

      {/* Comic Curved SVG Targeting Arrow Overlay (Attack / Favor / Combo 2 / Combo 3) */}
      {targetingState && (
        <TargetArrowOverlay
          mode={targetingState.mode}
          origin={targetingState.origin}
          pointer={targetingState.pointer}
          snappedTargetId={
            targetingState.hoveredTargetId ?? targetingState.lockedTargetId
          }
          lockedTargetId={targetingState.lockedTargetId}
          lockedTargetName={
            targetingState.lockedTargetId
              ? view.players.find((p) => p.id === targetingState.lockedTargetId)
                  ?.name
              : undefined
          }
          turnSecondsLeft={turnSecondsLeft}
          onConfirmLocked={() => {
            if (targetingState.lockedTargetId) {
              commitTargetPlay(targetingState.lockedTargetId);
            }
          }}
          onCancel={() => {
            if (comboStageRef.current) {
              cancelComboStage(true);
            } else {
              setTargetingState(null);
            }
          }}
        />
      )}

      {/* Optional Match Log Modal (only via Settings Gear) */}
      {logModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1A0707]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md comic-panel p-4 shadow-2xl space-y-3 max-h-[75dvh] flex flex-col animate-card-pop">
            <div className="flex items-center justify-between pb-2 border-b border-[#FFB732]/25">
              <div className="flex items-center gap-2">
                <ScrollText className="w-4 h-4 text-[#FFB732]" />
                <h3 className="font-display font-extrabold uppercase text-lg text-[#FFB732]">
                  Nhật ký trận đấu
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLogModalOpen(false)}
                className="p-1 rounded-lg text-[#D4B2A7] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto thin-scroll space-y-1.5 text-xs">
              {view.logs.map((log) => (
                <div
                  key={log.id}
                  className="bg-[#1C0A0A]/75 border border-[#5C2A2A]/50 rounded-lg px-2.5 py-1.5 text-[#FFF8F0]"
                >
                  {log.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Defuse / Bury Card Insertion */}
      {!anim.delayModal &&
        showInsertModal &&
        res &&
        (res.type === 'defuse' || res.type === 'bury') && (
          <InsertCardModal
            mode={res.type}
            afterElimination={
              res.type === 'defuse' ? Boolean(res.afterElimination) : false
            }
            card={res.type === 'defuse' ? res.kittenCard : res.drawnCard}
            drawPileCount={view.drawPileCount}
            onConfirm={onConfirmInsertCard}
          />
        )}

      {/* Modal 2: See / Alter / Share the Future */}
      {!anim.delayModal && showSeeFuture && res?.type === 'see_future' && (
        <FutureModal
          mode="see"
          cards={res.cards}
          onConfirmSee={onConfirmSeeFuture}
        />
      )}

      {!anim.delayModal && showAlterFuture && res?.type === 'alter_future' && (
        <FutureModal
          mode="alter"
          cards={res.cards}
          onConfirmReorder={onConfirmAlterFuture}
        />
      )}

      {!anim.delayModal && showShareArrange && res?.type === 'share_future' && (
        <FutureModal
          mode="share_arrange"
          cards={res.cards}
          nextPlayerName={
            view.players.find((p) => p.id === res.nextPlayerId)?.name
          }
          onConfirmReorder={onConfirmShareArrange}
        />
      )}

      {!anim.delayModal && showShareView && res?.type === 'share_future' && (
        <FutureModal
          mode="share_view"
          cards={res.cards}
          actorName={view.players.find((p) => p.id === res.actorId)?.name}
          onConfirmShareView={onConfirmShareView}
        />
      )}

      {/* Synchronized Tabletop Face-Down Fan for Combo 2x (visible to ALL players, NO modal!) */}
      <TabletopStealFan
        session={activeStealFanSession}
        viewerId={view.viewerId}
        syncedHoverIndex={syncedStealHoverIndex}
        turnSecondsLeft={turnSecondsLeft}
        lastEvent={view.lastEvent}
        reducedMotion={anim.reducedMotion}
        onHoverChange={onSendStealHover}
        onConfirmSteal={onConfirmStealCard}
      />

      {/* Combo 3x Post-Nope Card Name Modal */}
      {!anim.delayModal &&
        showCombo3Name &&
        res?.type === 'combo3_name' && (() => {
          const targetPlayer = view.players.find((p) => p.id === res.targetId);
          if (!targetPlayer) return null;
          return (
            <NameCardModal
              target={targetPlayer}
              turnSecondsLeft={turnSecondsLeft}
              onConfirm={onConfirmNameCard}
            />
          );
        })()}

      {/* Game Over / Victory Overlay */}
      {!anim.delayModal && (
        <ExplosionOverlay
          view={view}
          onPlayAgain={onPlayAgain}
          onReturnToLobby={onReturnToLobby}
          onLeaveRoom={onLeaveRoom}
        />
      )}

      {/* GPU Card & Comic Effects Overlay */}
      <AnimationLayer anim={anim} />
    </div>
  );
};
