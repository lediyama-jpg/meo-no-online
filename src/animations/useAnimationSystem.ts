import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CARD_CATALOG,
  CardInstance,
  MaskedPlayer,
  PlayerView,
  isCatCard,
} from '../engine';
import {
  captureCardRects,
  computeDealingSchedule,
  getViewportCenterRect,
  getVisibleAnchorRect,
} from './anchorRegistry';
import {
  AnimationSnapshot,
  ComicStampItem,
  FlyingCardItem,
  ImpactBurstItem,
  RectSnapshot,
  StreakItem,
} from './types';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function getPlayerCardCount(player: MaskedPlayer, viewerId: string): number {
  return player.id === viewerId ? player.hand.length : player.cardCount;
}

function getPlayerOriginRect(
  playerId: string,
  humanId: string,
  fallbackCardId?: string,
  preCaptured?: Record<string, RectSnapshot>
): RectSnapshot {
  if (fallbackCardId && preCaptured?.[fallbackCardId]) {
    return preCaptured[fallbackCardId];
  }
  if (playerId === humanId) {
    if (fallbackCardId) {
      const cardRect = getVisibleAnchorRect(`hand-card:${fallbackCardId}`);
      if (cardRect) return cardRect;
    }
    return (
      getVisibleAnchorRect('player-hand') ?? getViewportCenterRect(96, 138)
    );
  }
  return (
    getVisibleAnchorRect(`opponent:${playerId}`) ??
    getViewportCenterRect(96, 138)
  );
}

function getPlayerTargetRect(
  playerId: string,
  humanId: string,
  cardId?: string
): RectSnapshot {
  if (playerId === humanId) {
    if (cardId) {
      const cardRect = getVisibleAnchorRect(`hand-card:${cardId}`);
      if (cardRect) return cardRect;
    }
    return (
      getVisibleAnchorRect('player-hand') ?? getViewportCenterRect(96, 138)
    );
  }
  return (
    getVisibleAnchorRect(`opponent:${playerId}`) ??
    getViewportCenterRect(96, 138)
  );
}

export function useAnimationSystem(
  view: PlayerView,
  onDealingComplete?: () => void
) {
  const humanId = view.viewerId;
  const reducedMotion = usePrefersReducedMotion();

  const [isDealing, setIsDealing] = useState(false);
  const [delayModal, setDelayModal] = useState(false);
  const [hiddenHandCardIds, setHiddenHandCardIds] = useState<Set<string>>(
    () => new Set()
  );
  const [recentlyRevealedHandCardIds, setRecentlyRevealedHandCardIds] =
    useState<Set<string>>(() => new Set());
  const [highlightedHandCardIds, setHighlightedHandCardIds] = useState<
    Set<string>
  >(() => new Set());
  const [flyingCardIds, setFlyingCardIds] = useState<Set<string>>(
    () => new Set()
  );
  const [opponentCountOverrides, setOpponentCountOverrides] = useState<Record<
    string,
    number
  > | null>(null);
  const [drawPileCountOverride, setDrawPileCountOverride] = useState<
    number | null
  >(null);
  const [poppingPlayerIds, setPoppingPlayerIds] = useState<Set<string>>(
    () => new Set()
  );
  const [poppingTurnPlayerIds, setPoppingTurnPlayerIds] = useState<Set<string>>(
    () => new Set()
  );
  const [isShuffling, setIsShuffling] = useState(false);
  const [isPeekingFuture, setIsPeekingFuture] = useState(false);
  const [screenShake, setScreenShake] = useState(false);
  const [redFlash, setRedFlash] = useState(false);
  const [timerWarningFlash, setTimerWarningFlash] = useState(false);
  const [flyingCards, setFlyingCards] = useState<FlyingCardItem[]>([]);
  const [stamps, setStamps] = useState<ComicStampItem[]>([]);
  const [impacts, setImpacts] = useState<ImpactBurstItem[]>([]);
  const [streaks, setStreaks] = useState<StreakItem[]>([]);
  const [discardAngleDeg, setDiscardAngleDeg] = useState<number>(4);

  const prevViewRef = useRef<PlayerView>(view);
  const preCapturedRectsRef = useRef<Record<string, RectSnapshot>>({});
  const preStagedCardIdsRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<number[]>([]);
  const animSeqRef = useRef(0);
  const onDealingCompleteRef = useRef(onDealingComplete);
  onDealingCompleteRef.current = onDealingComplete;

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  const nextId = (prefix: string) => `${prefix}_${++animSeqRef.current}`;

  const capturePreActionRects = useCallback((cardIds: string[]) => {
    if (cardIds.length === 0) return;
    preCapturedRectsRef.current = {
      ...preCapturedRectsRef.current,
      ...captureCardRects(cardIds),
    };
  }, []);

  const capturePreActionAnchor = useCallback(
    (key: string, anchorName: string) => {
      const rect = getVisibleAnchorRect(anchorName);
      if (rect) {
        preCapturedRectsRef.current[key] = rect;
      }
    },
    []
  );

  const markCardsPreStaged = useCallback((cardIds: string[]) => {
    const next = new Set(preStagedCardIdsRef.current);
    cardIds.forEach((id) => next.add(id));
    preStagedCardIdsRef.current = next;
    scheduleTimer(() => {
      const cleanup = new Set(preStagedCardIdsRef.current);
      cardIds.forEach((id) => cleanup.delete(id));
      preStagedCardIdsRef.current = cleanup;
    }, 5000);
  }, [scheduleTimer]);

  const unmarkCardsPreStaged = useCallback((cardIds: string[]) => {
    const next = new Set(preStagedCardIdsRef.current);
    cardIds.forEach((id) => next.delete(id));
    preStagedCardIdsRef.current = next;
  }, []);

  const addFlyingCard = useCallback(
    (item: FlyingCardItem, lockCardId?: string) => {
      const totalLife =
        (item.delayMs ?? 0) + item.durationMs + (item.holdAtEndMs ?? 0);
      setFlyingCards((prev) => [...prev, item]);
      if (lockCardId) {
        setFlyingCardIds((prev) => new Set(prev).add(lockCardId));
      }
      scheduleTimer(() => {
        setFlyingCards((prev) => prev.filter((f) => f.id !== item.id));
        if (lockCardId) {
          setFlyingCardIds((prev) => {
            const next = new Set(prev);
            next.delete(lockCardId);
            return next;
          });
        }
      }, totalLife + 40);
    },
    [scheduleTimer]
  );

  const addStamp = useCallback(
    (stamp: ComicStampItem, delayMs = 0) => {
      const spawn = () => {
        setStamps((prev) => [...prev, stamp]);
        scheduleTimer(() => {
          setStamps((prev) => prev.filter((s) => s.id !== stamp.id));
        }, stamp.durationMs);
      };
      if (delayMs > 0) scheduleTimer(spawn, delayMs);
      else spawn();
    },
    [scheduleTimer]
  );

  const addImpact = useCallback(
    (x: number, y: number, color: string, delayMs: number) => {
      const id = nextId('impact');
      scheduleTimer(() => {
        setImpacts((prev) => [...prev, { id, x, y, color, durationMs: 420 }]);
        scheduleTimer(() => {
          setImpacts((prev) => prev.filter((i) => i.id !== id));
        }, 440);
      }, delayMs);
    },
    [scheduleTimer]
  );

  const flyComboToDiscard = useCallback(
    (
      cards: CardInstance[],
      landings: Array<{ rect: RectSnapshot; rotateDeg: number }>,
      onComplete: () => void
    ) => {
      if (cards.length === 0) {
        onComplete();
        return;
      }
      const fromRects = cards.map(
        (c) =>
          getVisibleAnchorRect(`hand-card:${c.id}`) ??
          getVisibleAnchorRect('player-hand') ??
          getViewportCenterRect(96, 138)
      );
      const centerLanding =
        landings[Math.floor(landings.length / 2)]?.rect ??
        getVisibleAnchorRect('discard-pile') ??
        getViewportCenterRect(104, 150);

      const convergePoint = {
        x: (fromRects[0].cx + centerLanding.cx) / 2,
        y: (fromRects[0].cy + centerLanding.cy) / 2 - 22,
      };
      const flightMs = reducedMotion ? 120 : 370;
      const staggerMs = reducedMotion ? 0 : 50;

      cards.forEach((card, idx) => {
        const dest = landings[idx] ?? { rect: centerLanding, rotateDeg: 0 };
        addFlyingCard(
          {
            id: nextId('stage_combo'),
            cardId: card.id,
            cardType: card.type,
            faceDown: false,
            from: fromRects[idx],
            to: dest.rect,
            arcLiftPx: 34,
            endRotateDeg: dest.rotateDeg,
            durationMs: flightMs,
            delayMs: idx * staggerMs,
            convergePoint,
            scaleStart: 1,
            scaleEnd:
              dest.rect.width > 0 && fromRects[idx].width > 0
                ? dest.rect.width / fromRects[idx].width
                : 1,
          },
          card.id
        );
      });

      const totalMs = flightMs + (cards.length - 1) * staggerMs;
      scheduleTimer(() => {
        addImpact(
          centerLanding.cx,
          centerLanding.cy,
          '#FFB732',
          0
        );
        addStamp(
          {
            id: nextId('stage_combo_stamp'),
            kind: 'combo_callout',
            label: `COMBO ${cards.length}x!`,
            sublabel: CARD_CATALOG[cards[0].type].shortNameVi.toUpperCase(),
            durationMs: reducedMotion ? 220 : 620,
          },
          40
        );
        onComplete();
      }, totalMs);
    },
    [reducedMotion, addFlyingCard, scheduleTimer, addImpact, addStamp]
  );

  const flyComboBackToHand = useCallback(
    (
      cards: CardInstance[],
      fromRects: RectSnapshot[],
      onComplete: () => void
    ) => {
      if (cards.length === 0) {
        onComplete();
        return;
      }
      unmarkCardsPreStaged(cards.map((c) => c.id));
      const fallbackDiscard =
        getVisibleAnchorRect('discard-pile') ?? getViewportCenterRect(104, 150);
      const flightMs = reducedMotion ? 110 : 280;

      cards.forEach((card, idx) => {
        const from = fromRects[idx] ?? fallbackDiscard;
        const slotEl =
          typeof document !== 'undefined'
            ? document.querySelector(`[data-hand-slot="${card.id}"]`)
            : null;
        const slotRectRaw = slotEl?.getBoundingClientRect();
        const to: RectSnapshot =
          slotRectRaw && slotRectRaw.width > 0 && slotRectRaw.height > 0
            ? {
                left: slotRectRaw.left,
                top: slotRectRaw.top,
                width: slotRectRaw.width,
                height: slotRectRaw.height,
                cx: slotRectRaw.left + slotRectRaw.width / 2,
                cy: slotRectRaw.top + slotRectRaw.height / 2,
              }
            : getVisibleAnchorRect('player-hand') ??
              getViewportCenterRect(96, 138);

        addFlyingCard(
          {
            id: nextId('return_combo'),
            cardId: card.id,
            cardType: card.type,
            faceDown: false,
            from,
            to,
            arcLiftPx: 24,
            endRotateDeg: 0,
            durationMs: flightMs,
            delayMs: idx * 25,
            scaleStart: 1,
            scaleEnd: 1,
          },
          card.id
        );
      });

      scheduleTimer(onComplete, flightMs + (cards.length - 1) * 25);
    },
    [reducedMotion, addFlyingCard, scheduleTimer, unmarkCardsPreStaged]
  );

  const addStreak = useCallback(
    (streak: StreakItem, delayMs = 0) => {
      const spawn = () => {
        setStreaks((prev) => [...prev, streak]);
        scheduleTimer(() => {
          setStreaks((prev) => prev.filter((s) => s.id !== streak.id));
        }, streak.durationMs + 40);
      };
      if (delayMs > 0) scheduleTimer(spawn, delayMs);
      else spawn();
    },
    [scheduleTimer]
  );

  const triggerPopPlayer = useCallback(
    (playerId: string, delayMs = 0) => {
      scheduleTimer(() => {
        setPoppingPlayerIds((prev) => new Set(prev).add(playerId));
        scheduleTimer(() => {
          setPoppingPlayerIds((prev) => {
            const next = new Set(prev);
            next.delete(playerId);
            return next;
          });
        }, 360);
      }, delayMs);
    },
    [scheduleTimer]
  );

  const triggerPopTurnPlayer = useCallback(
    (playerId: string, delayMs = 0) => {
      scheduleTimer(() => {
        setPoppingTurnPlayerIds((prev) => new Set(prev).add(playerId));
        scheduleTimer(() => {
          setPoppingTurnPlayerIds((prev) => {
            const next = new Set(prev);
            next.delete(playerId);
            return next;
          });
        }, 420);
      }, delayMs);
    },
    [scheduleTimer]
  );

  const triggerShake = useCallback(
    (durationMs = 420, delayMs = 0) => {
      if (reducedMotion) return;
      scheduleTimer(() => {
        setScreenShake(true);
        scheduleTimer(() => setScreenShake(false), durationMs);
      }, delayMs);
    },
    [reducedMotion, scheduleTimer]
  );

  const triggerRedFlash = useCallback(
    (durationMs = 760) => {
      setRedFlash(true);
      scheduleTimer(() => setRedFlash(false), durationMs);
    },
    [scheduleTimer]
  );

  const triggerTimerWarning = useCallback(
    (onAfterWarning: () => void) => {
      setTimerWarningFlash(true);
      const waitMs = reducedMotion ? 120 : 440;
      scheduleTimer(() => {
        setTimerWarningFlash(false);
        onAfterWarning();
      }, waitMs);
    },
    [reducedMotion, scheduleTimer]
  );

  const revealHumanCardWithFlip = useCallback(
    (cardId: string, highlightDefuse = false) => {
      setHiddenHandCardIds((prev) => {
        const next = new Set(prev);
        next.delete(cardId);
        return next;
      });
      setRecentlyRevealedHandCardIds((prev) => new Set(prev).add(cardId));
      scheduleTimer(() => {
        setRecentlyRevealedHandCardIds((prev) => {
          const next = new Set(prev);
          next.delete(cardId);
          return next;
        });
      }, 360);

      if (highlightDefuse) {
        setHighlightedHandCardIds((prev) => new Set(prev).add(cardId));
        scheduleTimer(() => {
          setHighlightedHandCardIds((prev) => {
            const next = new Set(prev);
            next.delete(cardId);
            return next;
          });
        }, 1600);
      }
    },
    [scheduleTimer]
  );

  // Main State-Diff Observer operating purely on masked PlayerView
  useEffect(() => {
    const prev = prevViewRef.current;
    prevViewRef.current = view;

    if (prev === view) return;

    // Returned to lobby or switched room -> reset animation state cleanly
    if (view.phase === 'lobby') {
      clearAllTimers();
      setIsDealing(false);
      setDelayModal(false);
      setHiddenHandCardIds(new Set());
      setRecentlyRevealedHandCardIds(new Set());
      setHighlightedHandCardIds(new Set());
      setFlyingCardIds(new Set());
      setOpponentCountOverrides(null);
      setDrawPileCountOverride(null);
      setFlyingCards([]);
      setStamps([]);
      setImpacts([]);
      setStreaks([]);
      setIsShuffling(false);
      setIsPeekingFuture(false);
      setScreenShake(false);
      setRedFlash(false);
      setTimerWarningFlash(false);
      return;
    }

    // Reconnected directly into an already active match (skip dealing!)
    if (prev.roomCode !== view.roomCode && view.stats.turnsPlayed > 0) {
      clearAllTimers();
      setIsDealing(false);
      setDelayModal(false);
      setHiddenHandCardIds(new Set());
      setOpponentCountOverrides(null);
      setDrawPileCountOverride(null);
      return;
    }

    // ---------------------------------------------------------
    // 1. NEW MATCH DEALING ANIMATION (7 rounds + final Defuse)
    // ---------------------------------------------------------
    const isNewDeal =
      prev.roomCode === view.roomCode &&
      view.phase === 'playing' &&
      (prev.phase === 'lobby' ||
        prev.phase === 'game_over' ||
        (view.stats.turnsPlayed === 0 &&
          view.discardCount === 0 &&
          prev.discardCount > 0));

    if (isNewDeal) {
      clearAllTimers();
      const human = view.players.find((p) => p.id === humanId);
      const allHumanIds = new Set(human?.hand.map((c) => c.id) ?? []);
      const sched = computeDealingSchedule(view.players.length, reducedMotion);

      if (reducedMotion) {
        setIsDealing(true);
        setHiddenHandCardIds(allHumanIds);
        scheduleTimer(() => {
          setHiddenHandCardIds(new Set());
          const defuseCard = human?.hand.find((c) => c.type === 'defuse');
          if (defuseCard) {
            setHighlightedHandCardIds(new Set([defuseCard.id]));
            scheduleTimer(() => setHighlightedHandCardIds(new Set()), 900);
          }
          setIsDealing(false);
          onDealingCompleteRef.current?.();
        }, sched.totalDurationMs);
        return;
      }

      setIsDealing(true);
      setHiddenHandCardIds(allHumanIds);

      const initialOverrides: Record<string, number> = {};
      view.players.forEach((p) => {
        if (p.id !== humanId) initialOverrides[p.id] = 0;
      });
      setOpponentCountOverrides(initialOverrides);

      const totalDealt = view.players.reduce(
        (s, p) => s + getPlayerCardCount(p, humanId),
        0
      );
      setDrawPileCountOverride(view.drawPileCount + totalDealt);

      // Order human's hand so 1 Defuse is dealt LAST (round 7); opponents deal cardCount slots
      const orderedHumanCards: CardInstance[] = (() => {
        if (!human) return [];
        const defuseIdx = human.hand.findIndex((c) => c.type === 'defuse');
        if (defuseIdx === -1) return human.hand;
        const others = human.hand.filter((_, i) => i !== defuseIdx);
        return [...others, human.hand[defuseIdx]];
      })();

      window.requestAnimationFrame(() => {
        const drawRect =
          getVisibleAnchorRect('draw-pile') ?? getViewportCenterRect(100, 145);

        let step = 0;
        const maxRounds = 8;

        for (let round = 0; round < maxRounds; round++) {
          const isDefuseRound = round === 7;
          const extraPause = isDefuseRound ? sched.defusePauseMs : 0;

          view.players.forEach((p) => {
            const pCount = getPlayerCardCount(p, humanId);
            if (round >= pCount) return;

            const card = p.id === humanId ? orderedHumanCards[round] : undefined;
            if (p.id === humanId && !card) return;

            const delayMs = step * sched.staggerMs + extraPause;
            step++;

            const targetRect =
              p.id === humanId && card
                ? (getVisibleAnchorRect(`hand-card:${card.id}`) ??
                  getVisibleAnchorRect('player-hand') ??
                  getViewportCenterRect(96, 138))
                : (getVisibleAnchorRect(`opponent:${p.id}`) ??
                  getViewportCenterRect(96, 138));

            const flyId = nextId('deal');
            const flyItem: FlyingCardItem = {
              id: flyId,
              cardId: card?.id,
              cardType: card?.type,
              faceDown: true,
              flipToFaceUp: p.id === humanId,
              highlightDefuse: isDefuseRound,
              from: drawRect,
              to: targetRect,
              arcLiftPx: p.id === humanId ? 28 : 20,
              endRotateDeg: 0,
              durationMs: sched.flightMs,
              delayMs,
              scaleEnd: p.id === humanId ? 1 : 0.45,
            };

            addFlyingCard(flyItem);

            scheduleTimer(() => {
              setDrawPileCountOverride((curr) =>
                curr !== null ? Math.max(view.drawPileCount, curr - 1) : null
              );
            }, delayMs);

            scheduleTimer(() => {
              if (p.id === humanId && card) {
                revealHumanCardWithFlip(card.id, isDefuseRound);
              } else {
                setOpponentCountOverrides((curr) =>
                  curr
                    ? { ...curr, [p.id]: (curr[p.id] ?? 0) + 1 }
                    : null
                );
                triggerPopPlayer(p.id);
              }
            }, delayMs + sched.flightMs);
          });
        }

        scheduleTimer(() => {
          setIsDealing(false);
          setOpponentCountOverrides(null);
          setDrawPileCountOverride(null);
          setHiddenHandCardIds(new Set());
          onDealingCompleteRef.current?.();
        }, sched.totalDurationMs);
      });

      return;
    }

    // ---------------------------------------------------------
    // 2. EXPLODING KITTEN DRAWN (Defused or Exploded)
    // ---------------------------------------------------------
    const isEliminatedReinsert =
      view.resolution?.type === 'defuse' &&
      Boolean(view.resolution.afterElimination);
    const drewEkDefuse =
      view.phase === 'resolving_defuse' &&
      prev.phase === 'playing' &&
      !isEliminatedReinsert;
    const drewEkExplosion =
      view.lastEvent?.type === 'explosion' &&
      view.lastEvent?.seq !== prev.lastEvent?.seq;

    if (drewEkDefuse || drewEkExplosion) {
      const drawRect =
        getVisibleAnchorRect('draw-pile') ?? getViewportCenterRect(104, 150);
      const centerRect = getViewportCenterRect(128, 184);

      if (!reducedMotion) {
        setDelayModal(true);
      }
      triggerShake(460, 140);
      triggerRedFlash(820);

      addFlyingCard({
        id: nextId('ek_reveal'),
        cardType: 'exploding_kitten',
        faceDown: true,
        flipToFaceUp: true,
        from: drawRect,
        to: centerRect,
        arcLiftPx: 30,
        endRotateDeg: -3,
        durationMs: reducedMotion ? 140 : 420,
        holdAtEndMs: reducedMotion ? 120 : 540,
        scaleStart: 0.9,
        scaleEnd: 1.16,
      });

      addStamp(
        {
          id: nextId('stamp_ek'),
          kind: 'ek_reveal',
          label: '💣 MÈO NỔ!!',
          sublabel: drewEkDefuse ? 'ĐANG GỠ BOM...' : 'KHÔNG CÓ DEFUSE!',
          durationMs: reducedMotion ? 300 : 760,
        },
        reducedMotion ? 0 : 180
      );

      if (drewEkDefuse) {
        addStamp(
          {
            id: nextId('stamp_defuse'),
            kind: 'defuse_slam',
            label: '🛡️ GỠ BOM!',
            sublabel: 'CẮT DÂY THÀNH CÔNG!',
            durationMs: reducedMotion ? 300 : 700,
          },
          reducedMotion ? 80 : 560
        );
      }

      if (!reducedMotion) {
        scheduleTimer(() => {
          setDelayModal(false);
        }, 960);
      }
      return;
    }

    // ---------------------------------------------------------
    // 3. CARD PLAYED / NOPE SLAM (discardCount grew)
    // ---------------------------------------------------------
    if (view.discardCount > prev.discardCount) {
      const delta = view.discardCount - prev.discardCount;
      const addedCards = view.recentDiscardCards.slice(
        -Math.min(delta, view.recentDiscardCards.length)
      );

      if (addedCards.length > 0) {
        const isNopePlay =
          view.phase === 'nope_window' &&
          prev.phase === 'nope_window' &&
          addedCards.length === 1 &&
          addedCards[0].type === 'nope';

        const actualActor =
          view.lastDiscardActorId ??
          (isNopePlay
            ? view.pendingAction?.lastActorId
            : view.phase === 'nope_window'
              ? view.pendingAction?.intent.actorId
              : prev.currentPlayerId) ??
          humanId;

        const discardRect =
          getVisibleAnchorRect('discard-pile') ??
          getViewportCenterRect(104, 150);

        const newAngle = Math.round((Math.random() * 16 - 8) * 10) / 10;
        setDiscardAngleDeg(newAngle);

        const isComboCats =
          addedCards.length >= 2 && isCatCard(addedCards[0].type);

        const allAlreadyStaged = addedCards.every((c) =>
          preStagedCardIdsRef.current.has(c.id)
        );
        if (allAlreadyStaged) {
          addedCards.forEach((c) => {
            preStagedCardIdsRef.current.delete(c.id);
            delete preCapturedRectsRef.current[c.id];
          });
        } else {
          const firstOrigin = getPlayerOriginRect(
            actualActor,
            humanId,
            addedCards[0].id,
            preCapturedRectsRef.current
          );
          const convergePoint = isComboCats
            ? {
                x: (firstOrigin.cx + discardRect.cx) / 2,
                y: (firstOrigin.cy + discardRect.cy) / 2 - 24,
              }
            : undefined;

          addedCards.forEach((card, idx) => {
            const fromRect = getPlayerOriginRect(
              actualActor,
              humanId,
              card.id,
              preCapturedRectsRef.current
            );
            delete preCapturedRectsRef.current[card.id];

            addFlyingCard(
              {
                id: nextId('play'),
                cardId: card.id,
                cardType: card.type,
                faceDown: false,
                from: fromRect,
                to: discardRect,
                arcLiftPx: isNopePlay ? 18 : 34,
                endRotateDeg: newAngle + (idx - (addedCards.length - 1) / 2) * 3,
                durationMs: reducedMotion ? 120 : isNopePlay ? 250 : 350,
                delayMs: isComboCats ? idx * 45 : 0,
                convergePoint,
                scaleStart: actualActor === humanId ? 1 : 0.65,
                scaleEnd: 1,
              },
              card.id
            );
          });
        }

        const primaryCard = addedCards[0];
        const accentColor =
          primaryCard.type === 'nope'
            ? '#E63946'
            : primaryCard.type === 'attack' ||
                primaryCard.type === 'personal_attack'
              ? '#F26419'
              : '#FFB732';

        addImpact(
          discardRect.cx,
          discardRect.cy,
          accentColor,
          reducedMotion ? 0 : 280
        );

        if (isNopePlay && view.pendingAction) {
          const isYup = view.pendingAction.nopeCount % 2 === 0;
          triggerShake(320, 140);
          addStamp(
            {
              id: nextId('nope_slam'),
              kind: isYup ? 'yup' : 'nope',
              label: isYup ? 'YUP!' : 'NOPE!',
              sublabel: isYup ? 'HIỆU LỰC TRỞ LẠI!' : 'HỦY HÀNH ĐỘNG!',
              durationMs: reducedMotion ? 240 : 780,
            },
            reducedMotion ? 0 : 120
          );
        } else if (isComboCats && !allAlreadyStaged) {
          addStamp(
            {
              id: nextId('combo'),
              kind: 'combo_callout',
              label: `COMBO ${addedCards.length}x!`,
              sublabel: CARD_CATALOG[primaryCard.type].shortNameVi.toUpperCase(),
              durationMs: reducedMotion ? 220 : 680,
            },
            100
          );
        } else if (primaryCard.type === 'alter_the_future_now') {
          addStamp(
            {
              id: nextId('alter'),
              kind: 'alter_now',
              label: '⚡ ALTER NOW!',
              sublabel: 'SẮP XẾP TƯƠNG LAI!',
              durationMs: reducedMotion ? 220 : 650,
            },
            80
          );
        }
      }
    }

    // ---------------------------------------------------------
    // 4. SPECIAL RESOLUTION / EXECUTION EFFECTS
    // ---------------------------------------------------------
    // 4a. Shuffle
    if (
      view.lastEvent?.type === 'shuffled' &&
      view.lastEvent?.seq !== prev.lastEvent?.seq
    ) {
      setIsShuffling(true);
      scheduleTimer(() => setIsShuffling(false), reducedMotion ? 150 : 680);
    }

    // 4b. Attack (2x) / Personal Attack (3x)
    const turnsIncreased = view.turnsRemaining > prev.turnsRemaining;
    const turnOwnerChangedToMulti =
      view.phase === 'playing' &&
      view.currentPlayerIndex !== prev.currentPlayerIndex &&
      view.turnsRemaining >= 2;
    const stayedWithPersonalAttack =
      view.phase === 'playing' &&
      view.currentPlayerIndex === prev.currentPlayerIndex &&
      view.turnsRemaining >= 3 &&
      turnsIncreased;

    const lastExecutedType =
      prev.phase === 'nope_window'
        ? prev.pendingAction?.intent.cardType
        : view.topDiscard?.type;

    if (
      (turnOwnerChangedToMulti || stayedWithPersonalAttack) &&
      (lastExecutedType === 'attack' || lastExecutedType === 'personal_attack')
    ) {
      const targetPlayer = view.players[view.currentPlayerIndex];
      const actorPlayer =
        prev.phase === 'nope_window'
          ? view.players.find(
              (p) => p.id === prev.pendingAction?.intent.actorId
            )
          : view.players.find((p) => p.id === prev.currentPlayerId);

      if (targetPlayer && actorPlayer) {
        triggerPopTurnPlayer(targetPlayer.id, 180);

        const fromRect = getPlayerOriginRect(actorPlayer.id, humanId);
        const toRect = getPlayerTargetRect(targetPlayer.id, humanId);

        addStreak({
          id: nextId('atk_streak'),
          kind:
            lastExecutedType === 'personal_attack'
              ? 'personal_attack'
              : 'attack',
          from: { x: fromRect.cx, y: fromRect.cy },
          to: { x: toRect.cx, y: toRect.cy },
          durationMs: reducedMotion ? 150 : 650,
        });
      }
    }

    // 4c. Skip / Super Skip sweep
    const justExecutedSkip =
      view.phase === 'playing' &&
      view.stats.turnsPlayed === prev.stats.turnsPlayed &&
      (prev.phase === 'nope_window'
        ? prev.pendingAction?.intent.cardType === 'skip' ||
          prev.pendingAction?.intent.cardType === 'super_skip'
        : view.discardCount > prev.discardCount &&
          (view.topDiscard?.type === 'skip' ||
            view.topDiscard?.type === 'super_skip'));

    if (justExecutedSkip) {
      const skipType =
        prev.phase === 'nope_window'
          ? prev.pendingAction?.intent.cardType
          : view.topDiscard?.type;
      const isSuper = skipType === 'super_skip';
      addStamp({
        id: nextId('skip_sweep'),
        kind: isSuper ? 'super_skip_sweep' : 'skip_sweep',
        label: isSuper ? '⚡ SIÊU SKIP! XÓA SẠCH LƯỢT!' : '⏭️ BỎ LƯỢT!',
        durationMs: reducedMotion ? 180 : 620,
      });
    }

    // 4d. See / Alter / Share the Future peek fan
    const enteredFuture =
      (view.phase === 'resolving_see_future' &&
        prev.phase !== 'resolving_see_future') ||
      (view.phase === 'resolving_alter_future' &&
        prev.phase !== 'resolving_alter_future') ||
      (view.phase === 'resolving_share_future' &&
        prev.phase !== 'resolving_share_future');

    if (enteredFuture) {
      setIsPeekingFuture(true);
      if (!reducedMotion) {
        setDelayModal(true);
        scheduleTimer(() => setDelayModal(false), 380);
      }
      scheduleTimer(() => setIsPeekingFuture(false), reducedMotion ? 150 : 560);
    }

    if (
      view.resolution?.type === 'share_future' &&
      prev.resolution?.type === 'share_future' &&
      view.resolution.step === 'reveal_to_next' &&
      prev.resolution.step === 'arrange'
    ) {
      const fromRect = getPlayerOriginRect(view.resolution.actorId, humanId);
      const toRect = getPlayerTargetRect(
        view.resolution.nextPlayerId,
        humanId
      );
      addStreak({
        id: nextId('share_streak'),
        kind: 'share_future',
        from: { x: fromRect.cx, y: fromRect.cy },
        to: { x: toRect.cx, y: toRect.cy },
        durationMs: reducedMotion ? 150 : 600,
      });
    }

    // 4e. Bury Draw
    if (view.phase === 'resolving_bury' && prev.phase !== 'resolving_bury') {
      if (view.resolution?.type === 'bury') {
        const actorId = view.resolution.playerId;
        const drawn = view.resolution.drawnCard;
        const drawRect =
          getVisibleAnchorRect('draw-pile') ?? getViewportCenterRect(100, 145);
        const targetRect = getPlayerTargetRect(actorId, humanId);

        if (!reducedMotion && actorId === humanId) {
          setDelayModal(true);
          scheduleTimer(() => setDelayModal(false), 400);
        }

        addFlyingCard({
          id: nextId('bury_draw'),
          cardId: actorId === humanId ? drawn.id : undefined,
          cardType: actorId === humanId ? drawn.type : undefined,
          faceDown: true,
          flipToFaceUp: actorId === humanId,
          from: drawRect,
          to: targetRect,
          arcLiftPx: 28,
          endRotateDeg: 0,
          durationMs: reducedMotion ? 130 : 380,
          scaleEnd: actorId === humanId ? 1.04 : 0.6,
        });
      }
    }

    // 4f. Defuse / Bury Re-Insert back into Draw Pile
    if (
      (prev.phase === 'resolving_defuse' || prev.phase === 'resolving_bury') &&
      view.phase === 'playing' &&
      view.drawPileCount === prev.drawPileCount + 1
    ) {
      const actorId =
        prev.resolution && 'playerId' in prev.resolution
          ? prev.resolution.playerId
          : humanId;
      const fromRect =
        prev.phase === 'resolving_defuse'
          ? getViewportCenterRect(108, 152)
          : getPlayerOriginRect(actorId, humanId);
      const drawRect =
        getVisibleAnchorRect('draw-pile') ?? getViewportCenterRect(104, 150);

      addFlyingCard({
        id: nextId('insert_back'),
        faceDown: true,
        from: fromRect,
        to: drawRect,
        arcLiftPx: 32,
        endRotateDeg: 0,
        durationMs: reducedMotion ? 130 : 400,
        scaleEnd: 0.95,
      });
    }

    // 4g. Normal Safe Card Draw
    if (
      view.drawPileCount === prev.drawPileCount - 1 &&
      prev.phase === 'playing' &&
      view.phase === 'playing'
    ) {
      for (const currP of view.players) {
        const prevP = prev.players.find((p) => p.id === currP.id);
        if (!prevP) continue;
        const currCount = getPlayerCardCount(currP, humanId);
        const prevCount = getPlayerCardCount(prevP, humanId);

        if (currCount === prevCount + 1) {
          const drawRect =
            getVisibleAnchorRect('draw-pile') ?? getViewportCenterRect(104, 150);

          if (currP.id === humanId) {
            const prevIds = new Set(prevP.hand.map((c) => c.id));
            const newCard = currP.hand.find((c) => !prevIds.has(c.id));
            if (!newCard) break;

            setHiddenHandCardIds((s) => new Set(s).add(newCard.id));
            window.requestAnimationFrame(() => {
              const targetRect =
                getVisibleAnchorRect(`hand-card:${newCard.id}`) ??
                getVisibleAnchorRect('player-hand') ??
                getViewportCenterRect(96, 138);
              const flightMs = reducedMotion ? 120 : 430;
              addFlyingCard({
                id: nextId('draw_human'),
                cardId: newCard.id,
                cardType: newCard.type,
                faceDown: true,
                flipToFaceUp: true,
                from: drawRect,
                to: targetRect,
                arcLiftPx: 34,
                endRotateDeg: 0,
                durationMs: flightMs,
              });
              scheduleTimer(
                () => revealHumanCardWithFlip(newCard.id, false),
                flightMs
              );
            });
          } else {
            const targetRect =
              getVisibleAnchorRect(`opponent:${currP.id}`) ??
              getViewportCenterRect(96, 138);
            const flightMs = reducedMotion ? 120 : 350;
            addFlyingCard({
              id: nextId('draw_opp'),
              faceDown: true,
              from: drawRect,
              to: targetRect,
              arcLiftPx: 26,
              endRotateDeg: 0,
              durationMs: flightMs,
              scaleEnd: 0.45,
            });
            triggerPopPlayer(currP.id, flightMs - 40);
          }
          break;
        }
      }
    }

    // 4h. Card Transfer (Favor / Combo 2 / Combo 3 steal: victim -1, thief +1)
    if (
      view.drawPileCount === prev.drawPileCount &&
      view.discardCount === prev.discardCount
    ) {
      let victim: MaskedPlayer | undefined;
      let prevVictim: MaskedPlayer | undefined;
      let thief: MaskedPlayer | undefined;
      let prevThief: MaskedPlayer | undefined;

      for (const currP of view.players) {
        const prevP = prev.players.find((p) => p.id === currP.id);
        if (!prevP) continue;
        const currCount = getPlayerCardCount(currP, humanId);
        const prevCount = getPlayerCardCount(prevP, humanId);

        if (currCount === prevCount - 1) {
          victim = currP;
          prevVictim = prevP;
        } else if (currCount === prevCount + 1) {
          thief = currP;
          prevThief = prevP;
        }
      }

      if (victim && thief && prevVictim && prevThief) {
        let movedCard: CardInstance | undefined;
        if (thief.id === humanId) {
          const prevIds = new Set(prevThief.hand.map((c) => c.id));
          movedCard = thief.hand.find((c) => !prevIds.has(c.id));
        } else if (victim.id === humanId) {
          const currIds = new Set(victim.hand.map((c) => c.id));
          movedCard = prevVictim.hand.find((c) => !currIds.has(c.id));
        }

        const canSeeFace = humanId === victim.id || humanId === thief.id;
        const stolenIdx =
          view.lastEvent?.type === 'stolen' &&
          view.lastEvent.seq !== prev.lastEvent?.seq &&
          typeof view.lastEvent.stolenIndex === 'number'
            ? view.lastEvent.stolenIndex
            : undefined;
        const syncedSlotRect =
          stolenIdx !== undefined
            ? getVisibleAnchorRect(`steal-slot:${stolenIdx}`)
            : null;
        const stealOriginOverride =
          syncedSlotRect ??
          (thief.id === humanId
            ? preCapturedRectsRef.current['__steal_origin__']
            : undefined);
        delete preCapturedRectsRef.current['__steal_origin__'];

        const fromRect =
          stealOriginOverride ??
          getPlayerOriginRect(
            victim.id,
            humanId,
            movedCard?.id,
            preCapturedRectsRef.current
          );
        if (movedCard) delete preCapturedRectsRef.current[movedCard.id];

        if (thief.id === humanId && movedCard) {
          const capturedCard = movedCard;
          setHiddenHandCardIds((s) => new Set(s).add(capturedCard.id));
          window.requestAnimationFrame(() => {
            const toRect =
              getVisibleAnchorRect(`hand-card:${capturedCard.id}`) ??
              getVisibleAnchorRect('player-hand') ??
              getViewportCenterRect(96, 138);
            const flightMs = reducedMotion ? 130 : 440;
            addFlyingCard({
              id: nextId('steal_to_human'),
              cardId: capturedCard.id,
              cardType: capturedCard.type,
              faceDown: true,
              flipToFaceUp: true,
              from: fromRect,
              to: toRect,
              arcLiftPx: 38,
              endRotateDeg: 0,
              durationMs: flightMs,
            });
            scheduleTimer(
              () => revealHumanCardWithFlip(capturedCard.id, false),
              flightMs
            );
          });
        } else {
          const toRect = getPlayerTargetRect(thief.id, humanId);
          const flightMs = reducedMotion ? 130 : 420;
          addFlyingCard({
            id: nextId('steal_opp'),
            cardId: canSeeFace ? movedCard?.id : undefined,
            cardType: canSeeFace ? movedCard?.type : undefined,
            faceDown: !canSeeFace || !movedCard,
            from: fromRect,
            to: toRect,
            arcLiftPx: 34,
            endRotateDeg: 0,
            durationMs: flightMs,
            scaleStart: victim.id === humanId ? 0.95 : 0.55,
            scaleEnd: 0.5,
          });
          triggerPopPlayer(thief.id, flightMs - 40);
        }
      }
    }

    // 4i. Potluck Contribution
    if (
      prev.phase === 'resolving_potluck' &&
      view.drawPileCount === prev.drawPileCount + 1
    ) {
      const giverId =
        prev.resolution?.type === 'potluck' ? prev.resolution.queue[0] : null;
      if (giverId) {
        let givenCardId: string | undefined;
        if (giverId === humanId) {
          const prevH = prev.players.find((p) => p.id === humanId);
          const currH = view.players.find((p) => p.id === humanId);
          if (prevH && currH) {
            const currIds = new Set(currH.hand.map((c) => c.id));
            givenCardId = prevH.hand.find((c) => !currIds.has(c.id))?.id;
          }
        }
        const fromRect = getPlayerOriginRect(
          giverId,
          humanId,
          givenCardId,
          preCapturedRectsRef.current
        );
        if (givenCardId) delete preCapturedRectsRef.current[givenCardId];
        const drawRect =
          getVisibleAnchorRect('draw-pile') ?? getViewportCenterRect(104, 150);

        addFlyingCard({
          id: nextId('potluck_card'),
          faceDown: true,
          from: fromRect,
          to: drawRect,
          arcLiftPx: 32,
          endRotateDeg: 0,
          durationMs: reducedMotion ? 120 : 380,
          scaleStart: giverId === humanId ? 0.95 : 0.55,
          scaleEnd: 0.96,
        });
      }
    }
  }, [
    view,
    humanId,
    reducedMotion,
    clearAllTimers,
    scheduleTimer,
    addFlyingCard,
    addStamp,
    addImpact,
    addStreak,
    triggerPopPlayer,
    triggerPopTurnPlayer,
    triggerShake,
    triggerRedFlash,
    revealHumanCardWithFlip,
  ]);

  const snapshot: AnimationSnapshot = useMemo(
    () => ({
      reducedMotion,
      isDealing,
      delayModal,
      hiddenHandCardIds,
      recentlyRevealedHandCardIds,
      highlightedHandCardIds,
      flyingCardIds,
      opponentCountOverrides,
      drawPileCountOverride,
      poppingPlayerIds,
      poppingTurnPlayerIds,
      isShuffling,
      isPeekingFuture,
      screenShake,
      redFlash,
      timerWarningFlash,
      flyingCards,
      stamps,
      impacts,
      streaks,
      discardAngleDeg,
    }),
    [
      reducedMotion,
      isDealing,
      delayModal,
      hiddenHandCardIds,
      recentlyRevealedHandCardIds,
      highlightedHandCardIds,
      flyingCardIds,
      opponentCountOverrides,
      drawPileCountOverride,
      poppingPlayerIds,
      poppingTurnPlayerIds,
      isShuffling,
      isPeekingFuture,
      screenShake,
      redFlash,
      timerWarningFlash,
      flyingCards,
      stamps,
      impacts,
      streaks,
      discardAngleDeg,
    ]
  );

  return {
    anim: snapshot,
    capturePreActionRects,
    capturePreActionAnchor,
    triggerTimerWarning,
    markCardsPreStaged,
    unmarkCardsPreStaged,
    flyComboToDiscard,
    flyComboBackToHand,
  };
}
