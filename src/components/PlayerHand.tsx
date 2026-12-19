import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Check,
  Gift,
  Info,
  Layers,
  Play,
  ShieldAlert,
  Swords,
  X,
} from 'lucide-react';
import { AnimationSnapshot } from '../animations';
import { getVisibleAnchorRect } from '../animations/anchorRegistry';
import {
  CARD_CATALOG,
  CardInstance,
  isCatCard,
  PlayerView,
  validatePlayCards,
} from '../engine';
import { CardInspectOverlay, InspectAction, InspectOrigin } from './CardInspectOverlay';
import { CardView } from './CardView';

type TargetMode = false | 'attack' | 'favor' | 'combo2' | 'combo3';

interface PlayInfo {
  canPlay: boolean;
  needsTarget: TargetMode;
  label: string;
  hint: string | null;
}

interface InspectState {
  cardId: string;
  origin: InspectOrigin | null;
  closing: boolean;
}

interface PlayerHandProps {
  view: PlayerView;
  anim: AnimationSnapshot;
  turnSecondsLeft: number | null;
  isTargetingActive: boolean;
  targetingCardIds?: string[];
  onPlayCards: (cardIds: string[]) => void;
  onStartTargeting: (
    mode: 'attack' | 'favor' | 'combo2' | 'combo3',
    cardIds: string[]
  ) => void;
  onConfirmGiveCard: (cardId: string) => void;
  onPlayNope: (cardId: string, expectedNopeCount: number) => void;
  onDrawCard: () => void;
}

export const PlayerHand: React.FC<PlayerHandProps> = ({
  view,
  anim,
  turnSecondsLeft,
  isTargetingActive,
  targetingCardIds = [],
  onPlayCards,
  onStartTargeting,
  onConfirmGiveCard,
  onPlayNope,
  onDrawCard,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedIdsRef = useRef<string[]>(selectedIds);
  selectedIdsRef.current = selectedIds;
  const [sortByType, setSortByType] = useState(true);
  const fanBoxRef = useRef<HTMLDivElement | null>(null);
  const [fanBoxWidth, setFanBoxWidth] = useState<number>(640);

  useEffect(() => {
    const el = fanBoxRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setFanBoxWidth(w);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const res = view.resolution;
  const inlineGiveMode: 'favor' | 'potluck' | null =
    !anim.delayModal && res?.type === 'favor' && res.targetId === view.viewerId
      ? 'favor'
      : !anim.delayModal &&
          res?.type === 'potluck' &&
          res.queue[0] === view.viewerId
        ? 'potluck'
        : null;

  const isNopeInlineActive =
    view.phase === 'nope_window' &&
    view.canViewerNope &&
    !view.hasViewerPassedNope;

  const isBeingStolenFrom =
    res?.type === 'combo2_steal' && res.targetId === view.viewerId;

  // ---- Inspect (enlarge) overlay state ----
  const [inspect, setInspect] = useState<InspectState | null>(null);
  const inspectRef = useRef<InspectState | null>(null);
  inspectRef.current = inspect;
  const afterCloseRef = useRef<(() => void) | null>(null);
  const fanAngleByIdRef = useRef<Record<string, number>>({});
  const [ghostIds, setGhostIds] = useState<string[]>([]);
  const cardWRef = useRef<number>(90);

  // Never leave stale selection across phases, turns, Nope chains, or targeting changes
  useEffect(() => {
    setSelectedIds([]);
  }, [
    view.phase,
    res?.type,
    view.currentPlayerIndex,
    view.pendingAction?.nopeCount,
    isTargetingActive,
  ]);

  const human = view.players.find((p) => p.id === view.viewerId);
  const activePlayer = view.players[view.currentPlayerIndex];
  const isHumanTurn = activePlayer?.id === view.viewerId;

  const effectiveSelectedIds = useMemo(() => {
    if (isTargetingActive && targetingCardIds.length > 0) {
      return targetingCardIds;
    }
    if (!human) return [];
    const handIds = new Set(human.hand.map((c) => c.id));
    return selectedIds.filter((id) => handIds.has(id));
  }, [human, selectedIds, isTargetingActive, targetingCardIds]);

  const sortedHand: CardInstance[] = useMemo(() => {
    if (!human) return [];
    if (!sortByType) return human.hand;
    return [...human.hand].sort((a, b) => a.type.localeCompare(b.type));
  }, [human, sortByType]);

  const selectedCards = useMemo(() => {
    if (!human) return [];
    return effectiveSelectedIds
      .map((id) => human.hand.find((c) => c.id === id))
      .filter((c): c is CardInstance => Boolean(c));
  }, [human, effectiveSelectedIds]);

  const activeCatHighlightType =
    !inlineGiveMode &&
    !isNopeInlineActive &&
    selectedCards.length > 0 &&
    selectedCards.every((c) => isCatCard(c.type)) &&
    selectedCards.every((c) => c.type === selectedCards[0].type)
      ? selectedCards[0].type
      : null;

  const isCardEligibleForInlineMode = (card: CardInstance): boolean => {
    if (inlineGiveMode) return true;
    if (isNopeInlineActive) return card.type === 'nope';
    if (isTargetingActive) return false;
    return true;
  };

  const measureSlotOrigin = (cardId: string): InspectOrigin | null => {
    if (typeof document === 'undefined') return null;
    const el = document.querySelector(`[data-hand-slot="${cardId}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    const isSel = selectedIdsRef.current.includes(cardId);
    return {
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2,
      width: isSel ? Math.round(cardWRef.current * 1.14) : cardWRef.current,
      rotateDeg: isSel ? 0 : fanAngleByIdRef.current[cardId] ?? 0,
    };
  };

  const openInspect = (card: CardInstance) => {
    const rect = getVisibleAnchorRect(`hand-card:${card.id}`);
    const isSel = selectedIdsRef.current.includes(card.id);
    const origin: InspectOrigin | null = rect
      ? {
          cx: rect.cx,
          cy: rect.cy,
          width: isSel ? Math.round(cardWRef.current * 1.14) : cardWRef.current,
          rotateDeg: isSel ? 0 : fanAngleByIdRef.current[card.id] ?? 0,
        }
      : null;
    afterCloseRef.current = null;
    setInspect({ cardId: card.id, origin, closing: false });
  };

  const closeInspect = useCallback((after?: () => void) => {
    const curr = inspectRef.current;
    if (!curr) {
      after?.();
      return;
    }
    if (curr.closing) return;
    afterCloseRef.current = after ?? null;
    setInspect({
      ...curr,
      origin: measureSlotOrigin(curr.cardId) ?? curr.origin,
      closing: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInspectClosed = useCallback(() => {
    setInspect(null);
    const after = afterCloseRef.current;
    afterCloseRef.current = null;
    after?.();
  }, []);

  const hideBriefly = (ids: string[]) => {
    setGhostIds((prev) => [...prev, ...ids]);
    window.setTimeout(() => {
      setGhostIds((prev) => prev.filter((id) => !ids.includes(id)));
    }, 1600);
  };

  const toggleSelect = (card: CardInstance) => {
    if (anim.isDealing || anim.flyingCardIds.has(card.id)) return;
    if (!isCardEligibleForInlineMode(card)) return;

    // Single-select inline modes: Favor, Potluck, Nope interrupt
    if (inlineGiveMode || isNopeInlineActive) {
      setSelectedIds((prev) => (prev[0] === card.id ? [] : [card.id]));
      return;
    }

    // 1st click selects the card; 2nd click on the same selected card zooms to inspect.
    // Matching cat cards still stack into Combo 2x/3x when tapped sequentially.
    const cleaned = selectedIdsRef.current.filter((id) =>
      human?.hand.some((c) => c.id === id)
    );
    if (cleaned.length === 1 && cleaned[0] === card.id) {
      openInspect(card);
      return;
    }
    if (cleaned.includes(card.id)) {
      const next = cleaned.filter((id) => id !== card.id);
      selectedIdsRef.current = next;
      setSelectedIds(next);
      return;
    }
    if (cleaned.length > 0) {
      const firstCard = human?.hand.find((c) => c.id === cleaned[0]);
      if (
        firstCard &&
        isCatCard(firstCard.type) &&
        firstCard.type === card.type &&
        cleaned.length < 3
      ) {
        const next = [...cleaned, card.id];
        selectedIdsRef.current = next;
        setSelectedIds(next);
        return;
      }
    }

    const next = [card.id];
    selectedIdsRef.current = next;
    setSelectedIds(next);
  };

  const evaluatePlay = (cards: CardInstance[]): PlayInfo => {
    if (cards.length === 0) {
      return { canPlay: false, needsTarget: false, label: 'ĐÁNH BÀI', hint: null };
    }
    const first = cards[0];
    const meta = CARD_CATALOG[first.type];
    const hasTargets = view.players.some(
      (p) => p.id !== view.viewerId && p.isAlive && p.cardCount > 0
    );
    const notTurnReason =
      view.phase !== 'playing'
        ? 'Đang chờ xử lý hành động khác trên bàn...'
        : 'Chưa tới lượt của bạn!';

    if (cards.length === 1 && first.type === 'attack') {
      const hasAliveOpponents = view.players.some(
        (p) => p.id !== view.viewerId && p.isAlive
      );
      const canPlay = view.canViewerPlay && hasAliveOpponents;
      return {
        canPlay,
        needsTarget: 'attack',
        label: hasAliveOpponents ? 'ĐÁNH BÀI' : 'HẾT MỤC TIÊU',
        hint: canPlay
          ? meta.descriptionVi
          : !view.canViewerPlay
            ? notTurnReason
            : 'Không có đối thủ nào còn sống để Tấn Công!',
      };
    }

    if (cards.length === 1 && first.type === 'favor') {
      const canPlay = view.canViewerPlay && hasTargets;
      return {
        canPlay,
        needsTarget: 'favor',
        label: hasTargets ? 'ĐÁNH BÀI' : 'HẾT MỤC TIÊU',
        hint: canPlay
          ? meta.descriptionVi
          : !view.canViewerPlay
            ? notTurnReason
            : 'Không có đối thủ nào còn bài để Xin Bài!',
      };
    }

    if (
      (cards.length === 2 || cards.length === 3) &&
      isCatCard(first.type) &&
      cards.every((c) => c.type === first.type)
    ) {
      const canPlay = view.canViewerPlay && hasTargets;
      return {
        canPlay,
        needsTarget: cards.length === 2 ? 'combo2' : 'combo3',
        label: hasTargets ? `COMBO ${cards.length}x` : 'HẾT MỤC TIÊU',
        hint: canPlay
          ? cards.length === 2
            ? 'Cướp 1 lá úp theo vị trí từ tay đối thủ!'
            : 'Chỉ mũi tên vào đối thủ rồi gọi tên lá bài muốn đòi!'
          : !view.canViewerPlay
            ? notTurnReason
            : 'Không có đối thủ nào còn bài để cướp!',
      };
    }

    const check = validatePlayCards(
      {
        roomCode: view.roomCode,
        phase: view.phase,
        settings: view.settings,
        players: view.players.map((p) => ({
          ...p,
          hand: p.id === view.viewerId ? p.hand : [],
        })),
        drawPile: [],
        discardPile: [],
        currentPlayerIndex: view.currentPlayerIndex,
        turnsRemaining: view.turnsRemaining,
        pendingAction: view.pendingAction,
        resolution: view.resolution,
        winnerId: view.winnerId,
        logs: [],
        lastEvent: null,
        turnStartedAt: view.turnStartedAt,
        stats: view.stats,
        privateKnowledge: {},
        eventSeq: 0,
      },
      view.viewerId,
      cards.map((c) => c.id)
    );

    const canPlay = check.valid && view.canViewerPlay;
    return {
      canPlay,
      needsTarget: false,
      label: 'ĐÁNH BÀI',
      hint: canPlay
        ? meta.descriptionVi
        : check.reason ?? (view.canViewerPlay ? meta.descriptionVi : notTurnReason),
    };
  };

  const playActionInfo = useMemo((): PlayInfo => {
    if (inlineGiveMode || isTargetingActive) {
      return { canPlay: false, needsTarget: false, label: 'ĐÁNH BÀI', hint: null };
    }

    if (isNopeInlineActive) {
      const nopeCard = selectedCards.find((c) => c.type === 'nope');
      const isCancelled = (view.pendingAction?.nopeCount ?? 0) % 2 === 1;
      return {
        canPlay: Boolean(nopeCard),
        needsTarget: false,
        label: isCancelled ? 'ĐÁNH YUP!' : 'ĐÁNH NOPE!',
        hint: nopeCard
          ? 'Bấm nút xác nhận để phản đòn ngay!'
          : 'Chọn lá KHÔNG! (Nope) đang phát sáng trên tay.',
      };
    }

    return evaluatePlay(selectedCards);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedCards,
    view,
    inlineGiveMode,
    isTargetingActive,
    isNopeInlineActive,
  ]);

  const handlePlayClick = () => {
    if (!playActionInfo.canPlay) return;
    if (isNopeInlineActive && view.pendingAction) {
      const nopeCard = selectedCards.find((c) => c.type === 'nope');
      if (nopeCard) {
        onPlayNope(nopeCard.id, view.pendingAction.nopeCount);
        setSelectedIds([]);
      }
      return;
    }
    const ids = selectedCards.map((c) => c.id);
    if (playActionInfo.needsTarget) {
      onStartTargeting(playActionInfo.needsTarget, ids);
      return;
    }
    onPlayCards(ids);
    setSelectedIds([]);
  };

  // Auto-dismiss the inspect layer whenever the table context changes underneath it
  useEffect(() => {
    const curr = inspectRef.current;
    if (!curr || curr.closing) return;
    const stillInHand = human?.hand.some((c) => c.id === curr.cardId);
    if (!stillInHand || !human?.isAlive) {
      afterCloseRef.current = null;
      setInspect(null);
      return;
    }
    if (inlineGiveMode || isNopeInlineActive || isTargetingActive || anim.isDealing) {
      closeInspect();
    }
  }, [
    human,
    inlineGiveMode,
    isNopeInlineActive,
    isTargetingActive,
    anim.isDealing,
    closeInspect,
  ]);

  const prevPhaseRef = useRef(view.phase);
  useEffect(() => {
    if (prevPhaseRef.current === view.phase) return;
    prevPhaseRef.current = view.phase;
    if (view.phase !== 'playing') closeInspect();
  }, [view.phase, closeInspect]);

  if (!human) return null;

  // Dynamic card dimensions + overlap so EVERY hand size fits without clipping or horizontal scroll
  const n = sortedHand.length;
  const cardW = Math.round(Math.max(60, Math.min(102, fanBoxWidth / 6.1)));
  const cardH = Math.round(cardW * 1.41);
  cardWRef.current = cardW;

  let overlapMarginPx = 0;
  if (n > 1) {
    const usable = Math.max(cardW + 20, fanBoxWidth - 36);
    const maxStep = cardW * 0.84;
    const minStep = cardW * 0.24;
    const fittedStep = (usable - cardW) / (n - 1);
    const step = Math.min(maxStep, Math.max(minStep, fittedStep));
    overlapMarginPx = Math.round(step - cardW);
  }

  const maxFanDeg = Math.min(10, Math.max(4, n * 1.3));
  const maxArcDropPx = Math.min(18, n * 2.1);

  const secsText =
    turnSecondsLeft !== null ? `: ${Math.max(0, Math.ceil(turnSecondsLeft))}s` : '';
  const isTurnPopping = activePlayer
    ? anim.poppingTurnPlayerIds.has(activePlayer.id)
    : false;

  const favorRequesterName =
    res?.type === 'favor'
      ? view.players.find((p) => p.id === res.actorId)?.name
      : undefined;

  const combo2ThiefName =
    res?.type === 'combo2_steal'
      ? view.players.find((p) => p.id === res.actorId)?.name
      : undefined;

  const selectedGiveCard = inlineGiveMode ? selectedCards[0] : undefined;
  const isHighZ = inlineGiveMode !== null || isNopeInlineActive;

  // ---- Inspect overlay actions ----
  const inspectCard = inspect
    ? human.hand.find((c) => c.id === inspect.cardId)
    : undefined;
  const inspectActions: InspectAction[] = [];
  let inspectReason: string | null = null;
  let inspectExtra: { label: string; onClick: () => void } | null = null;

  if (inspectCard) {
    const runPlay = (cards: CardInstance[], info: PlayInfo) => {
      if (!info.canPlay || anim.isDealing) return;
      const ids = cards.map((c) => c.id);
      if (info.needsTarget) {
        const mode = info.needsTarget;
        closeInspect(() => onStartTargeting(mode, ids));
        return;
      }
      onPlayCards(ids);
      selectedIdsRef.current = [];
      setSelectedIds([]);
      hideBriefly(ids);
      afterCloseRef.current = null;
      setInspect(null);
    };

    if (isCatCard(inspectCard.type)) {
      const copies = [
        inspectCard,
        ...human.hand.filter(
          (c) => c.type === inspectCard.type && c.id !== inspectCard.id
        ),
      ];
      if (copies.length >= 2) {
        const pair = copies.slice(0, 2);
        const info2 = evaluatePlay(pair);
        inspectActions.push({
          key: 'combo2',
          label: 'Đánh Combo 2x',
          tone: 'primary',
          disabled: !info2.canPlay || anim.isDealing,
          onClick: () => runPlay(pair, info2),
        });
        if (copies.length >= 3) {
          const trio = copies.slice(0, 3);
          const info3 = evaluatePlay(trio);
          inspectActions.push({
            key: 'combo3',
            label: 'Combo 3x',
            tone: 'secondary',
            disabled: !info3.canPlay || anim.isDealing,
            onClick: () => runPlay(trio, info3),
          });
        }
        if (!info2.canPlay) inspectReason = info2.hint;
        const keepId = inspectCard.id;
        inspectExtra = {
          label: 'Tự chọn từng lá Mèo trên tay để ghép Combo',
          onClick: () => closeInspect(() => setSelectedIds([keepId])),
        };
      } else {
        inspectActions.push({
          key: 'play',
          label: 'Đánh bài',
          tone: 'primary',
          disabled: true,
          onClick: () => {},
        });
        inspectReason =
          'Lá Mèo cần ghép đủ 2–3 lá giống nhau mới đánh được Combo.';
      }
    } else {
      const info = evaluatePlay([inspectCard]);
      inspectActions.push({
        key: 'play',
        label: 'Đánh bài',
        tone: 'primary',
        disabled: !info.canPlay || anim.isDealing,
        onClick: () => runPlay([inspectCard], info),
      });
      if (!info.canPlay) inspectReason = info.hint;
    }
    if (anim.isDealing) inspectReason = 'Đang chia bài, vui lòng chờ giây lát...';
  }

  return (
    <>
      {/* Enlarged card inspect layer (rendered first so its anim anchor wins while open) */}
      {inspect && inspectCard && (
        <CardInspectOverlay
          key={inspect.cardId}
          card={inspectCard}
          origin={inspect.origin}
          closing={inspect.closing}
          actions={inspectActions}
          disabledReason={inspectReason}
          extraLink={inspectExtra}
          onRequestClose={() => closeInspect()}
          onClosed={handleInspectClosed}
        />
      )}
      {/* Bottom-Center Foreground Fan + Curved Timer Banner
          Elevated cleanly above dim backdrop whenever inline selection is active */}
      <div
        className={`fixed bottom-14 sm:bottom-2 left-[3vw] right-[3vw] sm:left-[clamp(115px,13vw,185px)] sm:right-[clamp(355px,28vw,375px)] ${
          isHighZ ? 'z-[32]' : 'z-[22]'
        } flex flex-col items-center pointer-events-none`}
      >
        {/* Priority 1: Inline Task & Confirmation Banner (Favor / Potluck) */}
        {inlineGiveMode && (
          <div className="pointer-events-auto mb-2 max-w-[95vw] sm:max-w-xl flex flex-col items-center gap-1.5 animate-card-pop">
            <div className="flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1C0A0A]/95 border-2 border-[#2EC4B6] shadow-[0_6px_22px_rgba(0,0,0,0.75),0_0_18px_rgba(46,196,182,0.45)] text-xs sm:text-sm">
              <Gift className="w-4 h-4 text-[#2EC4B6] shrink-0" />
              <span className="font-bold text-[#FFF8F0]">
                {inlineGiveMode === 'favor'
                  ? `Chọn 1 lá trên tay để đưa cho ${favorRequesterName ?? 'đối thủ'}`
                  : 'Chọn 1 lá trên tay đặt lên đầu chồng rút'}
              </span>
              {turnSecondsLeft !== null && (
                <span className="px-1.5 py-0.5 rounded bg-[#4B1E1E] border border-[#FFB732]/45 text-[#FFE066] text-[11px] font-extrabold">
                  {Math.max(0, Math.ceil(turnSecondsLeft))}s
                </span>
              )}
              <button
                type="button"
                disabled={!selectedGiveCard}
                onClick={() => {
                  if (selectedGiveCard) {
                    onConfirmGiveCard(selectedGiveCard.id);
                    setSelectedIds([]);
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#38B000] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-white border border-[#1C0A0A] font-display font-extrabold uppercase tracking-wide text-xs sm:text-sm shadow cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {inlineGiveMode === 'favor' ? 'Đưa lá này' : 'Đặt lên chồng rút'}
              </button>
            </div>
            {selectedGiveCard?.type === 'defuse' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#4B1E1E]/95 border border-[#FFB732]/70 text-[#FFB732] text-[11px] font-bold shadow">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Bạn đang chọn lá Gỡ Bom (Defuse)! Chắc chắn muốn đưa đi chứ?
              </div>
            )}
          </div>
        )}

        {/* Priority 2: Victim Warning when someone is Combo 2 picking from your hand */}
        {isBeingStolenFrom && (
          <div className="pointer-events-auto mb-2 max-w-[92vw] px-3.5 py-1.5 rounded-full bg-[#2A0B0B]/95 border-2 border-[#E63946] shadow-lg text-xs sm:text-sm font-bold text-[#FFE066] flex items-center gap-1.5 animate-pulse">
            <ShieldAlert className="w-4 h-4 text-[#E63946] shrink-0" />
            <span>
              {combo2ThiefName ?? 'Đối thủ'} đang chọn 1 lá bài từ tay của bạn...
            </span>
          </div>
        )}

        {/* Priority 3: Inline Nope / Alter NOW / Selected Card Tooltip Pill */}
        {!inlineGiveMode &&
          !isBeingStolenFrom &&
          (selectedCards.length > 0 || isNopeInlineActive) && (
            <div className="pointer-events-auto mb-2 max-w-[94vw] sm:max-w-xl flex items-center justify-between gap-2 px-3 py-1 rounded-full bg-[#1C0A0A]/94 border border-[#FFB732]/70 shadow-lg text-xs animate-card-pop">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <Info className="w-3.5 h-3.5 text-[#FFB732] shrink-0" />
                {selectedCards.length > 0 ? (
                  <>
                    <span className="font-display font-bold uppercase text-xs sm:text-sm text-[#FFB732] shrink-0">
                      {CARD_CATALOG[selectedCards[0].type].nameVi}
                      {selectedCards.length > 1
                        ? ` (x${selectedCards.length})`
                        : ''}
                      :
                    </span>
                    <span className="text-[#FFF8F0] truncate">
                      {playActionInfo.hint}
                    </span>
                  </>
                ) : (
                  <span className="text-[#FFE066] font-semibold truncate">
                    {playActionInfo.hint}
                  </span>
                )}
              </div>

              {isNopeInlineActive &&
                selectedCards.some((c) => c.type === 'nope') &&
                view.pendingAction && (
                  <button
                    type="button"
                    onClick={handlePlayClick}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E63946] hover:brightness-110 text-white border border-[#1C0A0A] font-display font-extrabold uppercase text-xs cursor-pointer shrink-0"
                  >
                    {playActionInfo.label}
                  </button>
                )}

              {!inlineGiveMode &&
                !isNopeInlineActive &&
                !isTargetingActive &&
                selectedCards.length === 1 && (
                  <button
                    type="button"
                    onClick={() => openInspect(selectedCards[0])}
                    className="text-[#FFD166]/90 hover:text-[#FFF3B0] text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer underline underline-offset-2"
                    title="Hoặc nhấn lần 2 vào lá bài để phóng to"
                  >
                    Phóng to
                  </button>
                )}

              {selectedCards.length > 0 && !isTargetingActive && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-[#D4B2A7] hover:text-[#FFF8F0] p-0.5 cursor-pointer shrink-0"
                  title="Bỏ chọn"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

        {/* Curved Glowing Amber-Orange Timer Banner Directly Above Fan Crest */}
        <div
          data-anim-anchor="turn-timer"
          className={`pointer-events-auto relative inline-flex items-center justify-center gap-2 px-4 sm:px-7 py-1 rounded-t-[24px] rounded-b-[12px] timer-banner-curve mb-[-4px] z-[26] ${
            anim.timerWarningFlash ? 'animate-timer-panic' : ''
          }`}
        >
          <span className="font-display font-extrabold uppercase tracking-wider text-xs sm:text-base text-[#FFF8F0] drop-shadow-[0_2px_2px_rgba(0,0,0,0.75)] whitespace-nowrap">
            {anim.isDealing ? (
              '🃏 ĐANG CHIA BÀI...'
            ) : isHumanTurn ? (
              <>
                LƯỢT CỦA <span className="text-[#FFF3B0]">BẠN</span>
                {secsText}
              </>
            ) : (
              <>
                LƯỢT CỦA{' '}
                <span className="text-[#FFF3B0]">
                  {activePlayer?.name ?? '...'}
                </span>
                {secsText}
              </>
            )}
          </span>

          {!anim.isDealing && view.turnsRemaining > 1 && (
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#E63946] text-white text-[11px] font-extrabold border border-[#1C0A0A] ${
                isTurnPopping ? 'animate-badge-pop' : ''
              }`}
            >
              <Swords className="w-3 h-3" />x{view.turnsRemaining}
            </span>
          )}

          <span
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#3A1414] border-2 border-[#FFD166] flex items-center justify-center text-xs sm:text-sm shadow-md shrink-0"
            title="Đồng hồ đếm ngược lượt"
          >
            ⏱️
          </span>
        </div>

        {/* Dynamic Curved Fan Container (NO horizontal scroll clipping!) */}
        <div
          ref={fanBoxRef}
          data-anim-anchor="player-hand"
          className={`pointer-events-auto w-full flex items-end justify-center pt-5 pb-1 overflow-visible ${
            isBeingStolenFrom ? 'animate-victim-fan-pulse' : ''
          }`}
        >
          {human.isAlive ? (
            sortedHand.length > 0 ? (
              <div className="flex items-end justify-center overflow-visible">
                {sortedHand.map((card, idx) => {
                  const isSelected = effectiveSelectedIds.includes(card.id);
                  const isHidden = anim.hiddenHandCardIds.has(card.id);
                  const isRecentlyRevealed =
                    anim.recentlyRevealedHandCardIds.has(card.id);
                  const isDefuseHighlighted = anim.highlightedHandCardIds.has(
                    card.id
                  );
                  const eligible = isCardEligibleForInlineMode(card);
                  const isCardLocked =
                    anim.isDealing ||
                    anim.flyingCardIds.has(card.id) ||
                    !eligible;

                  const isSpecialGlow =
                    !isSelected &&
                    ((isNopeInlineActive && card.type === 'nope') ||
                      (activeCatHighlightType !== null &&
                        card.type === activeCatHighlightType));

                  const t = n > 1 ? (idx / (n - 1)) * 2 - 1 : 0;
                  const fanAngle = t * maxFanDeg;
                  const arcY = t * t * maxArcDropPx;
                  fanAngleByIdRef.current[card.id] = fanAngle;
                  const isLiftedOut =
                    inspect?.cardId === card.id || ghostIds.includes(card.id);

                  return (
                    <div
                      key={card.id}
                      data-anim-anchor={`hand-card:${card.id}`}
                      data-hand-slot={card.id}
                      className={`hand-card-slot shrink-0 relative ${
                        isSelected ? 'hand-card-slot-selected' : ''
                      } ${isCardLocked ? 'hand-card-slot-disabled' : ''} ${
                        isHidden ? 'opacity-0 pointer-events-none' : ''
                      } ${isLiftedOut ? 'invisible pointer-events-none' : ''} ${
                        isRecentlyRevealed ? 'animate-flip-in' : ''
                      } ${
                        isDefuseHighlighted ? 'animate-defuse-highlight' : ''
                      }`}
                      style={{
                        marginLeft: idx === 0 ? '0px' : `${overlapMarginPx}px`,
                        zIndex: isSelected ? 48 : 10 + idx,
                        transform: isSelected
                          ? undefined
                          : `rotate(${fanAngle.toFixed(1)}deg) translateY(${arcY.toFixed(1)}px)`,
                      }}
                    >
                      <CardView
                        type={card.type}
                        cardId={card.id}
                        size="md"
                        selected={isSelected}
                        highlighted={isSpecialGlow}
                        disabled={isCardLocked}
                        onClick={() => toggleSelect(card)}
                        className="hover:!translate-y-0"
                        style={{
                          width: `${cardW}px`,
                          height: `${cardH}px`,
                          transform: isSelected ? 'none' : undefined,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-[#FFF8F0]/80 py-6 px-4 rounded-xl bg-[#240705]/75 border border-[#FFB732]/30">
                Bạn đang có 0 lá bài — hãy bấm RÚT BÀI!
              </div>
            )
          ) : (
            <div className="py-4 px-5 rounded-2xl bg-[#240705]/88 border border-[#E63946] font-display text-sm sm:text-base font-bold uppercase tracking-wide text-[#E63946]">
              💥 Bạn đã nổ tung! Đang theo dõi các người chơi còn lại...
            </div>
          )}
        </div>
      </div>

      {/* Bottom-Right Glowing Action Cluster (↓↑, RÚT BÀI, ĐÁNH BÀI) */}
      <div className="fixed bottom-2.5 right-3 sm:bottom-4 sm:right-4 z-[28] flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => setSortByType((s) => !s)}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#2A1111]/92 hover:bg-[#4B1E1E] text-[#FFD166] border border-[#FFD166]/45 flex items-center justify-center cursor-pointer transition shadow-lg"
          title="Sắp xếp bài trên tay"
        >
          <ArrowDownUp className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={
            !view.canViewerPlay ||
            anim.isDealing ||
            Boolean(inlineGiveMode) ||
            isTargetingActive
          }
          onClick={() => {
            setSelectedIds([]);
            onDrawCard();
          }}
          className="btn-draw-glow inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl text-[#FFF8F0] font-display font-extrabold uppercase tracking-wider text-sm sm:text-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
          RÚT BÀI
        </button>

        <button
          type="button"
          disabled={
            !playActionInfo.canPlay ||
            anim.isDealing ||
            Boolean(inlineGiveMode) ||
            isTargetingActive
          }
          onClick={handlePlayClick}
          className="btn-play-glow inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl text-[#240705] font-display font-extrabold uppercase tracking-wider text-sm sm:text-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
          {playActionInfo.label}
        </button>
      </div>
    </>
  );
};
