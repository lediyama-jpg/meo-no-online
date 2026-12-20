import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, Hand, ShieldAlert } from 'lucide-react';
import { getVisibleAnchorRect } from '../animations/anchorRegistry';
import { GameEvent } from '../engine';
import { CardView } from './CardView';

export interface ActiveStealFanSession {
  actorId: string;
  actorName: string;
  targetId: string;
  targetName: string;
  cardCount: number;
}

export interface TabletopFanCardPose {
  x: number;
  y: number;
  rotateDeg: number;
}

export interface TabletopFanLayout {
  cx: number;
  cy: number;
  cardW: number;
  cardH: number;
  fanWidth: number;
  fanHeight: number;
  step: number;
  cards: TabletopFanCardPose[];
  pillTop: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Pure layout solver for the synchronized Combo 2x face-down fan on the roundtable.
 * Guarantees the fan stays inside safe viewport margins for 2-7 players and 1-14+ cards
 * on both PC (1280x720+) and Mobile (390x844).
 */
export function computeTabletopFanLayout(
  cardCount: number,
  seatCenter: { x: number; y: number },
  viewport: { w: number; h: number },
  isSelfVictim: boolean
): TabletopFanLayout {
  const n = Math.max(1, cardCount);
  const isDesktop = viewport.w >= 640;

  const cardW = isDesktop
    ? n >= 10
      ? 58
      : n >= 7
        ? 66
        : 76
    : n >= 10
      ? 40
      : n >= 7
        ? 46
        : 54;
  const cardH = Math.round(cardW * 1.42);

  const maxFanW = Math.min(viewport.w - 28, isDesktop ? 560 : viewport.w - 20);
  const maxStep = cardW * 0.9;
  const minStep = cardW * 0.25;
  const step =
    n <= 1
      ? 0
      : Math.min(maxStep, Math.max(minStep, (maxFanW - cardW) / (n - 1)));
  const fanWidth = cardW + step * (n - 1);
  const fanHeight = cardH + 34;

  const tableCx = viewport.w * 0.5;
  const tableCy = viewport.h * 0.45;

  let rawCx = tableCx;
  let rawCy = isDesktop ? viewport.h * 0.47 : viewport.h * 0.46;

  if (!isSelfVictim) {
    const dx = tableCx - seatCenter.x;
    const dy = tableCy - seatCenter.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      const pull = Math.min(138, Math.max(76, dist * 0.48));
      rawCx = seatCenter.x + (dx / dist) * pull;
      rawCy = seatCenter.y + (dy / dist) * pull;
    }
  }

  const topSafe = isDesktop ? 66 : 60;
  const bottomSafe = isDesktop ? 174 : 188;
  const minCx = fanWidth / 2 + 12;
  const maxCx = viewport.w - fanWidth / 2 - 12;
  const minCy = fanHeight / 2 + topSafe;
  const maxCy = viewport.h - fanHeight / 2 - bottomSafe;

  const cx = minCx <= maxCx ? clamp(rawCx, minCx, maxCx) : tableCx;
  const cy = minCy <= maxCy ? clamp(rawCy, minCy, maxCy) : viewport.h * 0.43;

  const maxFanDeg = n <= 1 ? 0 : Math.min(11, (n - 1) * 1.45);
  const maxArcDrop = n <= 1 ? 0 : Math.min(16, n * 1.7);

  const cards: TabletopFanCardPose[] = Array.from({ length: n }, (_, idx) => {
    const x = (idx - (n - 1) / 2) * step;
    const t = n > 1 ? (idx / (n - 1)) * 2 - 1 : 0;
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(t * t * maxArcDrop * 10) / 10,
      rotateDeg: Math.round(t * maxFanDeg * 10) / 10,
    };
  });

  // Place compact status/confirm pill just below the fan (or above if close to bottom hand)
  const belowCandidate = cy + cardH / 2 + 22;
  const pillTop =
    belowCandidate + 44 <= viewport.h - (isDesktop ? 156 : 168)
      ? belowCandidate
      : Math.max(topSafe - 6, cy - cardH / 2 - 58);

  return {
    cx: Math.round(cx),
    cy: Math.round(cy),
    cardW,
    cardH,
    fanWidth: Math.round(fanWidth),
    fanHeight: Math.round(fanHeight),
    step: Math.round(step * 10) / 10,
    cards,
    pillTop: Math.round(pillTop),
  };
}

interface TabletopStealFanProps {
  session: ActiveStealFanSession | null;
  viewerId: string;
  syncedHoverIndex: number | null;
  turnSecondsLeft: number | null;
  lastEvent: GameEvent | null;
  reducedMotion: boolean;
  onHoverChange: (index: number | null) => void;
  onConfirmSteal: (cardIndex: number) => void;
}

const COLLAPSE_MS = 340;

/**
 * Synchronized tabletop face-down fan for Combo 2x steals (NO modal popup).
 * All clients see the victim's hand slide and fan out in front of their seat,
 * strictly face-down with only `cardCount` and hover/stolen `index` synchronized.
 */
export const TabletopStealFan: React.FC<TabletopStealFanProps> = ({
  session,
  viewerId,
  syncedHoverIndex,
  turnSecondsLeft,
  lastEvent,
  reducedMotion,
  onHoverChange,
  onConfirmSteal,
}) => {
  const [rendered, setRendered] = useState<ActiveStealFanSession | null>(session);
  const [stage, setStage] = useState<'stacked' | 'open' | 'collapsing'>('stacked');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [hoveredLocal, setHoveredLocal] = useState<number | null>(null);
  const [removedSlotIndex, setRemovedSlotIndex] = useState<number | null>(null);
  const [vp, setVp] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const collapseTimerRef = useRef<number | null>(null);
  const lastSubmittedRef = useRef<boolean>(false);

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
    };
  }, []);

  // Lifecycle state machine: hidden -> stacked -> open -> collapsing -> hidden
  useEffect(() => {
    if (session) {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
        collapseTimerRef.current = null;
      }
      lastSubmittedRef.current = false;
      setRemovedSlotIndex(null);
      setSelectedIndex(null);
      setHoveredLocal(null);
      setRendered(session);
      setStage('stacked');
      return;
    }

    if (rendered) {
      const stolenIdx =
        lastEvent?.type === 'stolen' &&
        lastEvent.targetId === rendered.targetId &&
        typeof lastEvent.stolenIndex === 'number'
          ? lastEvent.stolenIndex
          : null;
      setRemovedSlotIndex(stolenIdx);
      setSelectedIndex(null);
      setHoveredLocal(null);
      setStage('collapsing');

      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
      collapseTimerRef.current = window.setTimeout(
        () => {
          collapseTimerRef.current = null;
          setRendered(null);
          setRemovedSlotIndex(null);
          setStage('stacked');
        },
        reducedMotion ? 130 : COLLAPSE_MS
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.actorId, session?.targetId, session?.cardCount, Boolean(session)]);

  // Trigger open fan transition on the next animation frames so slide-out animates from seat
  useLayoutEffect(() => {
    if (!rendered || stage !== 'stacked') return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setStage('open'));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [rendered, stage]);

  const seatCenter = useMemo(() => {
    if (!rendered) return { x: vp.w / 2, y: vp.h * 0.45 };
    const isSelf = rendered.targetId === viewerId;
    const anchor = isSelf
      ? getVisibleAnchorRect('player-hand')
      : getVisibleAnchorRect(`opponent:${rendered.targetId}`);
    if (anchor) return { x: anchor.cx, y: anchor.cy };
    return isSelf
      ? { x: vp.w / 2, y: vp.h - 100 }
      : { x: vp.w / 2, y: 120 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendered?.targetId, viewerId, vp.w, vp.h]);

  if (!rendered) return null;

  const isActor = viewerId === rendered.actorId;
  const isVictim = viewerId === rendered.targetId;
  const isCollapsing = stage === 'collapsing';
  const isOpen = stage === 'open';

  const layout = computeTabletopFanLayout(
    rendered.cardCount,
    seatCenter,
    vp,
    isVictim
  );

  const originDx = seatCenter.x - layout.cx;
  const originDy = seatCenter.y - layout.cy;

  const activeHighlightIndex = isActor
    ? hoveredLocal ?? selectedIndex
    : syncedHoverIndex;

  const secsText =
    turnSecondsLeft !== null ? `${Math.max(0, Math.ceil(turnSecondsLeft))}s` : null;

  const commitSteal = (idx: number) => {
    if (!isActor || isCollapsing || lastSubmittedRef.current) return;
    lastSubmittedRef.current = true;
    onHoverChange(null);
    onConfirmSteal(idx);
  };

  const handleCardPointerDown = (idx: number) => {
    if (!isActor || isCollapsing) return;
    if (selectedIndex === idx) {
      commitSteal(idx);
      return;
    }
    setSelectedIndex(idx);
    onHoverChange(idx);
  };

  return (
    <div
      className="fixed inset-0 z-[34] pointer-events-none select-none"
      aria-live="polite"
    >
      {/* Fanned Face-Down Cards Anchored On Table In Front Of Victim */}
      <div
        className="absolute"
        style={{
          left: layout.cx,
          top: layout.cy,
          width: 0,
          height: 0,
        }}
      >
        {layout.cards.map((pose, idx) => {
          const isStolenSlot = isCollapsing && removedSlotIndex === idx;
          const isSelected = isActor && !isCollapsing && selectedIndex === idx;
          const isHighlighted =
            !isCollapsing &&
            activeHighlightIndex === idx &&
            !isSelected;

          const liftY = isSelected ? -24 : isHighlighted ? -14 : 0;
          const scale = isSelected ? 1.13 : isHighlighted ? 1.06 : 1;
          const rot = isSelected ? 0 : isHighlighted ? pose.rotateDeg * 0.4 : pose.rotateDeg;

          const transformStr = isOpen
            ? `translate(-50%, -50%) translate3d(${pose.x}px, ${pose.y + liftY}px, 0) rotate(${rot}deg) scale(${scale})`
            : `translate(-50%, -50%) translate3d(${originDx.toFixed(1)}px, ${originDy.toFixed(1)}px, 0) rotate(0deg) scale(0.38)`;

          const delayMs = reducedMotion
            ? 0
            : isOpen && !isSelected && !isHighlighted
              ? Math.min(idx * 20, 150)
              : 0;

          const transitionStr = reducedMotion
            ? 'opacity 120ms ease'
            : `transform ${isCollapsing ? 300 : 280}ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, opacity 180ms ease`;

          const cardClass = `rounded-[9px] sm:rounded-[11px] transition-shadow duration-150 ${
            isSelected
              ? 'ring-[3px] ring-[#FFE066] shadow-[0_0_24px_rgba(255,200,60,0.95)]'
              : isHighlighted
                ? 'ring-[2.5px] ring-[#FFB732] shadow-[0_0_18px_rgba(255,183,50,0.8)]'
                : 'shadow-[0_6px_14px_rgba(0,0,0,0.6)]'
          }`;

          const commonStyle: React.CSSProperties = {
            width: `${layout.cardW}px`,
            height: `${layout.cardH}px`,
            transform: transformStr,
            transition: transitionStr,
            zIndex: isSelected ? 40 : isHighlighted ? 30 : 10 + idx,
            opacity: isStolenSlot ? 0 : isOpen ? 1 : isCollapsing ? 0.15 : 0.7,
          };

          const inner = (
            <>
              <CardView
                faceDown
                size="sm"
                className={`!w-full !h-full !cursor-inherit hover:!translate-y-0 ${cardClass}`}
              />
              {isOpen && (isSelected || isHighlighted) && (
                <span
                  className={`pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-extrabold border border-[#1C0A0A] shadow whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#FFE066] text-[#1C0A0A]'
                      : 'bg-[#2A1111]/95 text-[#FFB732]'
                  }`}
                >
                  #{idx + 1}
                </span>
              )}
            </>
          );

          if (isActor && !isCollapsing) {
            return (
              <button
                key={idx}
                type="button"
                data-anim-anchor={`steal-slot:${idx}`}
                aria-label={`Chọn lá úp vị trí ${idx + 1}`}
                aria-pressed={isSelected}
                style={commonStyle}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') {
                    setHoveredLocal(idx);
                    onHoverChange(idx);
                  }
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') {
                    setHoveredLocal((curr) => (curr === idx ? null : curr));
                    onHoverChange(selectedIndex);
                  }
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  handleCardPointerDown(idx);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCardPointerDown(idx);
                  }
                }}
                className="pointer-events-auto absolute left-0 top-0 cursor-pointer focus:outline-none bg-transparent border-0 p-0"
              >
                {inner}
              </button>
            );
          }

          return (
            <div
              key={idx}
              data-anim-anchor={`steal-slot:${idx}`}
              style={commonStyle}
              className="pointer-events-none absolute left-0 top-0"
            >
              {inner}
            </div>
          );
        })}
      </div>

      {/* Compact Non-Blocking Status / Confirm Pill (NEVER covers the cards) */}
      {!isCollapsing && (
        <div
          className="fixed left-1/2 -translate-x-1/2 max-w-[94vw] pointer-events-auto z-[36]"
          style={{ top: `${layout.pillTop}px` }}
        >
          {isActor ? (
            <div className="flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1C0A0A]/95 border-2 border-[#FFB732] shadow-[0_6px_22px_rgba(0,0,0,0.75),0_0_18px_rgba(255,183,50,0.45)] animate-card-pop text-xs sm:text-sm">
              <Hand className="w-4 h-4 text-[#FFB732] shrink-0" />
              <span className="font-bold text-[#FFF8F0]">
                {selectedIndex !== null
                  ? `Chọn lá #${selectedIndex + 1} của ${rendered.targetName}`
                  : `Chọn 1 lá úp của ${rendered.targetName} (${rendered.cardCount} lá)`}
              </span>
              {secsText && (
                <span className="px-1.5 py-0.5 rounded bg-[#4B1E1E] border border-[#FFB732]/40 text-[#FFE066] text-[11px] font-extrabold">
                  {secsText}
                </span>
              )}
              <button
                type="button"
                disabled={selectedIndex === null}
                onClick={() => {
                  if (selectedIndex !== null) commitSteal(selectedIndex);
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#38B000] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-white border border-[#1C0A0A] font-display font-extrabold uppercase tracking-wide text-xs sm:text-sm shadow cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {selectedIndex !== null ? `Lấy lá #${selectedIndex + 1}` : 'Xác nhận'}
              </button>
            </div>
          ) : (
            <div
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1C0A0A]/95 border-2 shadow-lg text-xs sm:text-sm font-bold animate-pulse ${
                isVictim
                  ? 'border-[#FFE066] text-[#FFE066]'
                  : 'border-[#FFB732]/75 text-[#FFF8F0]'
              }`}
            >
              <ShieldAlert className="w-4 h-4 text-[#FFB732] shrink-0" />
              <span>
                {isVictim
                  ? `${rendered.actorName} đang chọn 1 lá bài từ tay bạn...`
                  : `${rendered.actorName} đang chọn 1 lá úp từ ${rendered.targetName}...`}
              </span>
              {secsText && (
                <span className="px-1.5 py-0.5 rounded bg-[#4B1E1E] border border-[#FFB732]/40 text-[#FFE066] text-[11px] font-extrabold">
                  {secsText}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
