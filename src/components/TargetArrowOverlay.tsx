import React, { useEffect, useState } from 'react';
import { Check, Crosshair, X } from 'lucide-react';
import { getVisibleAnchorRect } from '../animations/anchorRegistry';

interface TargetArrowOverlayProps {
  mode: 'attack' | 'favor' | 'combo2' | 'combo3';
  origin: { x: number; y: number };
  pointer: { x: number; y: number } | null;
  snappedTargetId: string | null;
  lockedTargetId: string | null;
  lockedTargetName?: string;
  turnSecondsLeft: number | null;
  onConfirmLocked: () => void;
  onCancel: () => void;
}

export const TargetArrowOverlay: React.FC<TargetArrowOverlayProps> = ({
  mode,
  origin,
  pointer,
  snappedTargetId,
  lockedTargetId,
  lockedTargetName,
  turnSecondsLeft,
  onConfirmLocked,
  onCancel,
}) => {
  const [, setViewportTick] = useState(0);

  useEffect(() => {
    const onResize = () => setViewportTick((v) => v + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const snappedRect = snappedTargetId
    ? getVisibleAnchorRect(`opponent:${snappedTargetId}`)
    : null;

  let tipX = pointer?.x ?? origin.x;
  let tipY = pointer?.y ?? Math.max(120, origin.y - 180);
  let targetCenter: { x: number; y: number } | null = null;

  if (snappedRect) {
    targetCenter = { x: snappedRect.cx, y: snappedRect.cy };
    const dx = snappedRect.cx - origin.x;
    const dy = snappedRect.cy - origin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 36) {
      const stopOffset = 30;
      tipX = snappedRect.cx - (dx / dist) * stopOffset;
      tipY = snappedRect.cy - (dy / dist) * stopOffset;
    } else {
      tipX = snappedRect.cx;
      tipY = snappedRect.cy;
    }
  }

  // Smooth upward/perpendicular curve for comic arrow arc
  const dx = tipX - origin.x;
  const dy = tipY - origin.y;
  const dist = Math.hypot(dx, dy);
  const archLift = Math.min(95, Math.max(28, dist * 0.22));
  const ctrlX = (origin.x + tipX) / 2 + (Math.abs(dx) < 80 ? 36 : 0);
  const ctrlY = Math.min(origin.y, tipY) - archLift;

  const tangentX = tipX - ctrlX;
  const tangentY = tipY - ctrlY;
  const arrowAngleDeg = (Math.atan2(tangentY, tangentX) * 180) / Math.PI;

  const pathD = `M ${origin.x} ${origin.y} Q ${ctrlX} ${ctrlY} ${tipX} ${tipY}`;

  const modeLabel =
    mode === 'attack'
      ? 'Tấn Công (2x) — Chọn mục tiêu'
      : mode === 'favor'
        ? 'Xin Bài (Favor)'
        : mode === 'combo2'
          ? 'Combo 2x — Cướp 1 lá úp'
          : 'Combo 3x — Chọn người để đòi bài';

  const secsText =
    turnSecondsLeft !== null ? `${Math.max(0, Math.ceil(turnSecondsLeft))}s` : null;

  return (
    <>
      {/* Curved Glowing Comic Targeting Arrow SVG (pointer-events-none so seats receive clicks/taps!) */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 w-full h-full z-[35]"
      >
        <defs>
          <linearGradient id="comicTargetArrowGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFE066" />
            <stop offset="52%" stopColor="#F26419" />
            <stop offset="100%" stopColor="#E63946" />
          </linearGradient>
        </defs>

        {/* Origin Burst Node */}
        <circle
          cx={origin.x}
          cy={origin.y}
          r={11}
          fill="#FFB732"
          stroke="#1C0A0A"
          strokeWidth={3}
        />
        <circle cx={origin.x} cy={origin.y} r={5} fill="#FFF8F0" />

        {/* Soft Outer Amber Glow */}
        <path
          d={pathD}
          fill="none"
          stroke="rgba(255, 195, 60, 0.42)"
          strokeWidth={16}
          strokeLinecap="round"
        />

        {/* Bold Comic Dark Outline */}
        <path
          d={pathD}
          fill="none"
          stroke="#1C0A0A"
          strokeWidth={10}
          strokeLinecap="round"
        />

        {/* Vibrant Fiery Inner Core */}
        <path
          d={pathD}
          fill="none"
          stroke="url(#comicTargetArrowGrad)"
          strokeWidth={5.5}
          strokeLinecap="round"
        />

        {/* Animated Flowing Energy Dashes */}
        <path
          d={pathD}
          fill="none"
          stroke="#FFF3B0"
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray="10 14"
          className="animate-arrow-dash"
        />

        {/* Snapped Target Pulsing Reticle */}
        {targetCenter && (
          <g transform={`translate(${targetCenter.x}, ${targetCenter.y})`}>
            <circle
              r={42}
              fill="none"
              stroke="#FFB732"
              strokeWidth={3}
              strokeDasharray="8 6"
              opacity={0.95}
            />
            <circle
              r={48}
              fill="none"
              stroke="#E63946"
              strokeWidth={2}
              opacity={0.55}
            />
          </g>
        )}

        {/* Comic Arrowhead Tip */}
        <g transform={`translate(${tipX}, ${tipY}) rotate(${arrowAngleDeg})`}>
          <polygon
            points="16,0 -12,-12 -6,0 -12,12"
            fill={snappedTargetId ? '#FFE066' : '#F26419'}
            stroke="#1C0A0A"
            strokeWidth={3}
            strokeLinejoin="round"
          />
        </g>
      </svg>

      {/* Compact Floating Task & Confirm Pill */}
      <div className="fixed left-1/2 -translate-x-1/2 bottom-[clamp(192px,30vh,258px)] z-[36] max-w-[94vw] pointer-events-auto">
        <div className="flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-full bg-[#1C0A0A]/95 border-2 border-[#FFB732] shadow-[0_6px_24px_rgba(0,0,0,0.75),0_0_18px_rgba(242,100,25,0.45)] animate-card-pop">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#FFF8F0]">
            <Crosshair className="w-4 h-4 text-[#FFB732] shrink-0" />
            <span className="font-display uppercase tracking-wide text-[#FFB732]">
              {modeLabel}:
            </span>
            <span className="text-[#FFF8F0]/90">
              {lockedTargetId && lockedTargetName
                ? `Đã nhắm ${lockedTargetName}`
                : 'Chạm hoặc bấm vào đối thủ trên bàn'}
            </span>
            {secsText && (
              <span className="px-1.5 py-0.5 rounded bg-[#4B1E1E] border border-[#FFB732]/40 text-[#FFE066] text-[11px] font-extrabold">
                {secsText}
              </span>
            )}
          </div>

          {lockedTargetId && (
            <button
              type="button"
              onClick={onConfirmLocked}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#38B000] hover:brightness-110 text-white border border-[#1C0A0A] font-display font-extrabold uppercase tracking-wide text-xs sm:text-sm shadow cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Xác nhận
            </button>
          )}

          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#4B1E1E] hover:bg-[#E63946] text-[#FFF8F0] border border-[#FFB732]/30 text-xs font-bold cursor-pointer transition"
          >
            <X className="w-3.5 h-3.5" />
            Hủy
          </button>
        </div>
      </div>
    </>
  );
};
