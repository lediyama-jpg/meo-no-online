import React, { useEffect, useRef } from 'react';
import {
  AnimationSnapshot,
  FlyingCardItem,
  StreakItem,
} from '../animations';
import { CardView } from './CardView';

const FlyingCardNode: React.FC<{
  item: FlyingCardItem;
  reducedMotion: boolean;
}> = ({ item, reducedMotion }) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const flipRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;

    const dx = item.to.cx - item.from.cx;
    const dy = item.to.cy - item.from.cy;
    const sStart = item.scaleStart ?? 1;
    const sEnd = item.scaleEnd ?? 1;
    const delay = item.delayMs ?? 0;
    const duration = item.durationMs;

    if (reducedMotion) {
      const anim = el.animate(
        [
          {
            opacity: 0,
            transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sEnd}) rotate(${item.endRotateDeg}deg)`,
          },
          {
            opacity: 1,
            transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sEnd}) rotate(${item.endRotateDeg}deg)`,
          },
        ],
        {
          duration: Math.max(100, duration),
          delay,
          easing: 'ease-out',
          fill: 'both',
        }
      );
      return () => anim.cancel();
    }

    const midX = item.convergePoint
      ? item.convergePoint.x - item.from.cx
      : dx * 0.5;
    const midY = item.convergePoint
      ? item.convergePoint.y - item.from.cy
      : dy * 0.5 - item.arcLiftPx;
    const sMid = (sStart + sEnd) * 0.54;

    const anim = el.animate(
      [
        {
          opacity: 0.95,
          transform: `translate3d(0px, 0px, 0) scale(${sStart}) rotate(0deg)`,
        },
        {
          opacity: 1,
          offset: 0.5,
          transform: `translate3d(${midX}px, ${midY}px, 0) scale(${sMid}) rotate(${item.endRotateDeg * 0.5}deg)`,
        },
        {
          opacity: 1,
          offset: 0.88,
          transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sEnd * 1.06}) rotate(${item.endRotateDeg}deg)`,
        },
        {
          opacity: 1,
          transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sEnd}) rotate(${item.endRotateDeg}deg)`,
        },
      ],
      {
        duration,
        delay,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'both',
      }
    );

    let flipAnim: Animation | undefined;
    if (flipRef.current && (item.flipToFaceUp || item.flipToFaceDown)) {
      const startDeg = item.flipToFaceUp ? 180 : 0;
      const endDeg = item.flipToFaceUp ? 0 : 180;
      flipAnim = flipRef.current.animate(
        [
          { transform: `rotateY(${startDeg}deg)` },
          { transform: `rotateY(${endDeg}deg)` },
        ],
        {
          duration: Math.max(180, duration * 0.78),
          delay: delay + duration * 0.14,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both',
        }
      );
    }

    return () => {
      anim.cancel();
      flipAnim?.cancel();
    };
  }, [item, reducedMotion]);

  const cardWidth = Math.max(76, Math.min(116, item.from.width || 98));
  const cardHeight = Math.round(cardWidth * 1.43);

  const showTwoFaces =
    Boolean(item.cardType) && (item.flipToFaceUp || item.flipToFaceDown);

  return (
    <div
      ref={outerRef}
      style={{
        position: 'fixed',
        left: `${item.from.cx - cardWidth / 2}px`,
        top: `${item.from.cy - cardHeight / 2}px`,
        width: `${cardWidth}px`,
        height: `${cardHeight}px`,
        willChange: 'transform, opacity',
      }}
      className="flip-perspective pointer-events-none"
    >
      <div
        ref={flipRef}
        className={`flip-card-inner ${
          item.highlightDefuse ? 'animate-defuse-highlight' : ''
        }`}
      >
        {showTwoFaces ? (
          <>
            <div className="flip-face-front absolute inset-0 flex items-center justify-center">
              <CardView
                type={item.cardType}
                cardId={item.cardId}
                size="md"
                className="!w-full !h-full"
              />
            </div>
            <div className="flip-face-back absolute inset-0 flex items-center justify-center">
              <CardView
                faceDown
                size="md"
                className="!w-full !h-full"
              />
            </div>
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <CardView
              type={item.faceDown ? undefined : item.cardType}
              cardId={item.cardId}
              faceDown={item.faceDown || !item.cardType}
              size="md"
              className="!w-full !h-full"
            />
          </div>
        )}
      </div>
    </div>
  );
};

const StreakPath: React.FC<{ streak: StreakItem }> = ({ streak }) => {
  const { from, to, kind } = streak;

  let pathD = '';
  if (kind === 'personal_attack') {
    // Boomerang loop curving outward and back onto self
    const loopX = from.x + (from.x > window.innerWidth / 2 ? -110 : 110);
    const loopY = from.y - 120;
    pathD = `M ${from.x} ${from.y} C ${loopX} ${loopY - 50}, ${loopX} ${loopY + 70}, ${to.x} ${to.y}`;
  } else {
    const mx = (from.x + to.x) / 2;
    const my = Math.min(from.y, to.y) - 65;
    pathD = `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;
  }

  const strokeColor =
    kind === 'share_future'
      ? '#C084FC'
      : kind === 'personal_attack'
        ? '#E63946'
        : '#F26419';

  return (
    <g>
      <path
        d={pathD}
        fill="none"
        stroke="#FFB732"
        strokeWidth="10"
        strokeLinecap="round"
        opacity="0.35"
        className="animate-streak-draw"
      />
      <path
        d={pathD}
        fill="none"
        stroke={strokeColor}
        strokeWidth="5"
        strokeLinecap="round"
        markerEnd={`url(#arrow-${kind})`}
        className="animate-streak-draw"
      />
    </g>
  );
};

export const AnimationLayer: React.FC<{ anim: AnimationSnapshot }> = ({
  anim,
}) => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[45] overflow-hidden"
    >
      {/* Red Alarm Vignette Flash for Exploding Kitten */}
      {anim.redFlash && (
        <div
          className="fixed inset-0 animate-red-alarm-flash"
          style={{
            background:
              'radial-gradient(circle at center, transparent 28%, rgba(230, 57, 70, 0.58) 100%)',
          }}
        />
      )}

      {/* SVG Comic Directional Streaks (Attack, Personal Attack, Share Future) */}
      {anim.streaks.length > 0 && (
        <svg className="fixed inset-0 w-full h-full">
          <defs>
            <marker
              id="arrow-attack"
              viewBox="0 0 10 10"
              refX="6"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#F26419" />
            </marker>
            <marker
              id="arrow-personal_attack"
              viewBox="0 0 10 10"
              refX="6"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#E63946" />
            </marker>
            <marker
              id="arrow-share_future"
              viewBox="0 0 10 10"
              refX="6"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#C084FC" />
            </marker>
          </defs>
          {anim.streaks.map((s) => (
            <StreakPath key={s.id} streak={s} />
          ))}
        </svg>
      )}

      {/* Comic Impact Bursts on Discard Landing */}
      {anim.impacts.map((imp) => (
        <div
          key={imp.id}
          style={{ left: `${imp.x}px`, top: `${imp.y}px` }}
          className="fixed w-36 h-36 animate-comic-burst-ring"
        >
          <svg viewBox="0 0 100 100" className="w-full h-full">
            <polygon
              points="50,2 60,26 86,14 72,38 98,50 72,62 86,86 60,74 50,98 40,74 14,86 28,62 2,50 28,38 14,14 40,26"
              fill="none"
              stroke={imp.color}
              strokeWidth="4"
            />
          </svg>
        </div>
      ))}

      {/* Flying Cards */}
      {anim.flyingCards.map((fc) => (
        <FlyingCardNode
          key={fc.id}
          item={fc}
          reducedMotion={anim.reducedMotion}
        />
      ))}

      {/* Center / Sweep Comic Stamps */}
      {anim.stamps.map((st) => {
        if (st.kind === 'skip_sweep' || st.kind === 'super_skip_sweep') {
          const isSuper = st.kind === 'super_skip_sweep';
          return (
            <div
              key={st.id}
              className="fixed inset-x-0 top-1/2 -translate-y-1/2 flex justify-center"
            >
              <div
                className={`animate-skip-sweep px-6 py-2.5 rounded-xl border-[3px] border-[#1C0A0A] shadow-2xl font-display font-extrabold uppercase tracking-wider text-xl sm:text-3xl ${
                  isSuper
                    ? 'bg-gradient-to-r from-[#0284C7] via-[#38BDF8] to-[#FFB732] text-[#1C0A0A]'
                    : 'bg-[#0284C7] text-[#FFF8F0]'
                }`}
              >
                {st.label}
              </div>
            </div>
          );
        }

        const badgeStyles =
          st.kind === 'nope' || st.kind === 'ek_reveal'
            ? 'bg-[#E63946] text-white border-[#1C0A0A]'
            : st.kind === 'yup' || st.kind === 'defuse_slam'
              ? 'bg-[#38B000] text-white border-[#1C0A0A]'
              : st.kind === 'alter_now'
                ? 'bg-[#7C3AED] text-[#FFF8F0] border-[#FFB732]'
                : 'bg-[#FFB732] text-[#1C0A0A] border-[#1C0A0A]';

        return (
          <div
            key={st.id}
            className="fixed inset-0 flex items-center justify-center p-4"
          >
            <div
              className={`animate-comic-slam px-6 py-3 rounded-2xl border-[3px] shadow-[0_8px_0_#1C0A0A,0_16px_32px_rgba(0,0,0,0.65)] text-center ${badgeStyles}`}
            >
              <div className="font-display font-extrabold uppercase tracking-wider text-3xl sm:text-5xl leading-none drop-shadow-sm">
                {st.label}
              </div>
              {st.sublabel && (
                <div className="font-display font-bold uppercase tracking-widest text-xs sm:text-sm mt-1 opacity-95">
                  {st.sublabel}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
