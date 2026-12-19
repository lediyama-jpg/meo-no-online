import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Play, Undo2 } from 'lucide-react';
import { CARD_CATALOG, CardInstance } from '../engine';
import { CardView } from './CardView';

export interface InspectOrigin {
  cx: number;
  cy: number;
  width: number;
  rotateDeg: number;
}

export interface InspectAction {
  key: string;
  label: string;
  tone: 'primary' | 'secondary';
  disabled?: boolean;
  onClick: () => void;
}

interface CardInspectOverlayProps {
  card: CardInstance;
  origin: InspectOrigin | null;
  closing: boolean;
  actions: InspectAction[];
  disabledReason?: string | null;
  extraLink?: { label: string; onClick: () => void } | null;
  onRequestClose: () => void;
  onClosed: () => void;
}

const ENTER_MS = 380;
const EXIT_MS = 280;
const TILT_DEG = -2.5;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Full-screen "inspect" layer: the tapped hand card lifts out of the fan,
 * flies (FLIP, GPU transform only) to the screen centre, enlarges with a slight
 * natural tilt, and offers Play / Return actions. Closing reverses the flight
 * back into the exact slot it came from.
 */
export const CardInspectOverlay: React.FC<CardInspectOverlayProps> = ({
  card,
  origin,
  closing,
  actions,
  disabledReason,
  extraLink,
  onRequestClose,
  onClosed,
}) => {
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [vp, setVp] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [stage, setStage] = useState<'from' | 'open'>('from');
  const closingRef = useRef(closing);
  closingRef.current = closing;

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Two RAFs so the browser paints the "from" transform before transitioning
  useLayoutEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (!closingRef.current) setStage('open');
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  useEffect(() => {
    if (!closing) return;
    setStage('from');
    const t = window.setTimeout(onClosed, reduced ? 140 : EXIT_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onRequestClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onRequestClose]);

  // Responsive target size: large enough to read card text on phone & desktop
  const reservedBelow = 186;
  const cardW = Math.round(
    Math.max(
      130,
      Math.min(315, vp.w * 0.64, (vp.h - reservedBelow - 24) / 1.41)
    )
  );
  const cardH = Math.round(cardW * 1.41);
  const top = Math.max(12, Math.round((vp.h - (cardH + reservedBelow)) / 2));
  const targetCx = vp.w / 2;
  const targetCy = top + cardH / 2;

  const fromTransform = origin
    ? `translate3d(${(origin.cx - targetCx).toFixed(1)}px, ${(
        origin.cy - targetCy
      ).toFixed(1)}px, 0) scale(${(origin.width / cardW).toFixed(3)}) rotate(${origin.rotateDeg.toFixed(1)}deg)`
    : 'translate3d(0, 60px, 0) scale(0.55) rotate(0deg)';
  const openTransform = `translate3d(0, 0, 0) scale(1) rotate(${TILT_DEG}deg)`;

  const isOpen = stage === 'open';
  const cardTransform = reduced ? openTransform : isOpen ? openTransform : fromTransform;
  const cardTransition = reduced
    ? 'opacity 140ms ease'
    : closing
      ? `transform ${EXIT_MS}ms cubic-bezier(0.55, 0, 0.75, 0.3)`
      : `transform ${ENTER_MS}ms cubic-bezier(0.2, 1.15, 0.35, 1)`;

  const meta = CARD_CATALOG[card.type];

  return (
    <div
      className="fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label={`Xem lá bài ${meta.nameVi}`}
    >
      {/* Dim backdrop (click to return card) */}
      <div
        onClick={onRequestClose}
        className="absolute inset-0 bg-[#0D0202]/70 backdrop-blur-[2px]"
        style={{
          opacity: isOpen ? 1 : 0,
          transition: `opacity ${closing ? EXIT_MS : 260}ms ease`,
        }}
      />

      {/* Enlarged card flying from its hand slot */}
      <div
        data-anim-anchor={closing ? undefined : `hand-card:${card.id}`}
        className="absolute pointer-events-none will-change-transform"
        style={{
          left: targetCx - cardW / 2,
          top,
          width: cardW,
          height: cardH,
          transform: cardTransform,
          transformOrigin: 'center center',
          transition: cardTransition,
          opacity: reduced && !isOpen ? 0 : 1,
          filter: 'drop-shadow(0 18px 30px rgba(0,0,0,0.65)) drop-shadow(0 0 22px rgba(255,183,50,0.35))',
        }}
      >
        <CardView
          type={card.type}
          cardId={card.id}
          size="lg"
          className="!rounded-[18px] !border-[3px]"
          style={{ width: cardW, height: cardH }}
        />
      </div>

      {/* Caption + action buttons directly under the enlarged card */}
      <div
        className="absolute left-1/2 w-[min(94vw,440px)] flex flex-col items-center gap-2 px-2"
        style={{
          top: top + cardH + 16,
          opacity: isOpen && !closing ? 1 : 0,
          transform: `translateX(-50%) translateY(${isOpen && !closing ? 0 : 10}px)`,
          transition: `opacity 200ms ease ${isOpen && !closing ? '120ms' : '0ms'}, transform 220ms ease ${isOpen && !closing ? '120ms' : '0ms'}`,
          pointerEvents: isOpen && !closing ? 'auto' : 'none',
        }}
      >
        <div className="text-center leading-tight">
          <span className="font-display font-extrabold uppercase tracking-wide text-base sm:text-lg text-[#FFB732] drop-shadow">
            {meta.nameVi}
          </span>
          <span className="hidden sm:inline text-[#D4B2A7] text-xs ml-1.5">
            ({meta.nameEn})
          </span>
        </div>

        <p className="text-[11px] sm:text-xs text-[#E8D5CD] text-center leading-snug max-w-[380px] line-clamp-2">
          {meta.descriptionVi}
        </p>

        {disabledReason && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2A0B0B]/95 border border-[#FFB732]/60 text-[#FFE066] text-[11px] sm:text-xs font-semibold text-center">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#FFB732]" />
            <span>{disabledReason}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              disabled={a.disabled}
              onClick={a.onClick}
              className={
                a.tone === 'primary'
                  ? 'btn-play-glow inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-[#240705] font-display font-extrabold uppercase tracking-wider text-sm sm:text-base cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:grayscale-[30%] whitespace-nowrap'
                  : 'btn-draw-glow inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[#FFF8F0] font-display font-extrabold uppercase tracking-wider text-sm sm:text-base cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap'
              }
            >
              <Play className="w-4 h-4 fill-current" />
              {a.label}
            </button>
          ))}

          <button
            type="button"
            onClick={onRequestClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3A1C1C]/95 hover:bg-[#4B2626] text-[#FFF8F0] border-2 border-[#8C6A5E]/70 font-display font-extrabold uppercase tracking-wider text-sm sm:text-base cursor-pointer whitespace-nowrap shadow-[0_3px_0_#1C0A0A]"
          >
            <Undo2 className="w-4 h-4" />
            Thu lại bài
          </button>
        </div>

        {extraLink && (
          <button
            type="button"
            onClick={extraLink.onClick}
            className="text-[11px] sm:text-xs text-[#FFD166] underline underline-offset-2 hover:text-[#FFF3B0] cursor-pointer"
          >
            {extraLink.label}
          </button>
        )}
      </div>
    </div>
  );
};
