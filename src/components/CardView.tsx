import React, { useEffect, useState } from 'react';
import { CARD_CATALOG, CardType } from '../engine';
import {
  CARD_BACK_IMAGE,
  CARD_VISUAL_ASSETS,
  getCardImageUrl,
} from '../config/cardAssets';

export interface CardViewProps {
  type?: CardType;
  cardId?: string;
  faceDown?: boolean;
  backLabel?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  highlighted?: boolean;
  disabled?: boolean;
  badgeText?: string;
  onClick?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

const SIZE_CLASSES: Record<NonNullable<CardViewProps['size']>, string> = {
  xs: 'w-14 h-20 rounded-[10px] text-[9px]',
  sm: 'w-20 h-28 rounded-[12px] text-[10px]',
  md: 'w-[94px] h-[132px] sm:w-[114px] sm:h-[160px] rounded-[13px] text-xs',
  lg: 'w-32 h-46 sm:w-40 sm:h-56 rounded-[14px] text-sm',
};

export const CardView: React.FC<CardViewProps> = ({
  type,
  cardId,
  faceDown = false,
  backLabel,
  size = 'md',
  selected = false,
  highlighted = false,
  disabled = false,
  badgeText,
  onClick,
  className = '',
  style,
}) => {
  const imageUrl =
    faceDown || !type ? CARD_BACK_IMAGE : getCardImageUrl(type, cardId);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  if (faceDown || !type) {
    return (
      <div
        onClick={disabled ? undefined : onClick}
        style={style}
        className={`relative select-none border-[2px] border-[#1A0808] bg-[#240B0B] comic-card-shadow flex flex-col items-center justify-center overflow-hidden ${SIZE_CLASSES[size]} ${
          onClick && !disabled
            ? 'cursor-pointer hover:-translate-y-1 transition-transform'
            : ''
        } ${className}`}
      >
        {!imgError ? (
          <>
            <img
              src={CARD_BACK_IMAGE}
              alt="Mặt sau lá bài Mèo Nổ"
              onError={() => setImgError(true)}
              draggable={false}
              className="w-full h-full object-cover pointer-events-none select-none"
            />
            {backLabel && size !== 'xs' && (
              <div className="absolute bottom-3 left-1 right-1 z-10 px-1 py-0.5 rounded-md bg-[#1C0A0A]/92 border border-[#FFB732]/65 text-center shadow-md">
                <span className="font-display font-extrabold uppercase tracking-tight sm:tracking-wider text-[#FFB732] text-[9px] sm:text-[10px] leading-tight block whitespace-nowrap">
                  {backLabel}
                </span>
              </div>
            )}
          </>
        ) : (
          <>
            <div
              className="absolute inset-1.5 rounded-[9px] border border-[#FFB732]/35 pointer-events-none"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 2px 2px, rgba(255, 183, 50, 0.16) 1px, transparent 0)',
                backgroundSize: '10px 10px',
              }}
            />
            <div className="relative z-10 flex flex-col items-center justify-center text-center px-1">
              <span
                className={
                  size === 'xs'
                    ? 'text-xl'
                    : size === 'sm'
                      ? 'text-2xl'
                      : 'text-3xl sm:text-4xl drop-shadow'
                }
              >
                💣
              </span>
              {size !== 'xs' && (
                <span className="font-display font-extrabold uppercase tracking-wider text-[#FFB732] mt-1 text-[11px] sm:text-xs leading-tight">
                  {backLabel ?? 'MÈO NỔ'}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  const meta = CARD_CATALOG[type];
  const asset = CARD_VISUAL_ASSETS[type];

  const emojiSize =
    size === 'xs'
      ? 'text-xl'
      : size === 'sm'
        ? 'text-2xl'
        : size === 'md'
          ? 'text-3xl sm:text-4xl'
          : 'text-4xl sm:text-5xl';

  const interactiveClasses = `${
    selected
      ? '-translate-y-4 ring-[3px] ring-[#FFB732] shadow-[0_0_18px_rgba(255,183,50,0.75)] z-30'
      : highlighted
        ? '-translate-y-2 ring-2 ring-[#FFB732]/90 shadow-[0_0_12px_rgba(255,183,50,0.5)] z-20'
        : onClick && !disabled
          ? 'hover:-translate-y-3 hover:shadow-[0_10px_18px_rgba(0,0,0,0.5)] hover:z-20 cursor-pointer'
          : ''
  } ${disabled ? 'opacity-50 cursor-not-allowed grayscale-[35%]' : ''}`;

  if (!imgError) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        style={style}
        aria-label={meta.nameVi}
        title={`${meta.nameVi} (${meta.nameEn})`}
        className={`group relative select-none text-left bg-white border-[2px] border-[#1F0C0C] ${SIZE_CLASSES[size]} comic-card-shadow overflow-hidden transition-all duration-150 ${interactiveClasses} ${className}`}
      >
        <img
          src={imageUrl}
          alt={meta.nameVi}
          onError={() => setImgError(true)}
          draggable={false}
          className="w-full h-full object-cover pointer-events-none select-none"
        />
        {badgeText && (
          <span className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded bg-[#FFB732] text-[#1F0C0C] font-extrabold text-[9px] leading-none border border-[#1F0C0C] shadow">
            {badgeText}
          </span>
        )}
      </button>
    );
  }

  // Fallback vector/emoji card layout if image fails to load
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={style}
      className={`group relative select-none text-left bg-white border-[2.5px] border-[#1F0C0C] ${SIZE_CLASSES[size]} comic-card-shadow flex flex-col justify-between p-1.5 sm:p-2 overflow-hidden transition-all duration-150 ${interactiveClasses} ${className}`}
    >
      <div
        className="absolute top-0 left-0 right-0 h-1.5"
        style={{ backgroundColor: asset.accentBarColor }}
      />

      <div className="relative z-10 flex items-center justify-between gap-1 w-full pt-0.5">
        <div className="flex items-center gap-1 min-w-0">
          <span className={size === 'xs' ? 'text-[10px]' : 'text-xs sm:text-sm'}>
            {asset.emoji}
          </span>
          <span
            className={`font-display font-extrabold uppercase tracking-tight leading-none truncate ${
              size === 'xs'
                ? 'text-[9px]'
                : size === 'sm'
                  ? 'text-[11px]'
                  : 'text-xs sm:text-[14px]'
            }`}
            style={{ color: asset.headerTextColor }}
          >
            {meta.shortNameVi}
          </span>
        </div>
        {badgeText && (
          <span className="px-1 py-0.5 rounded bg-[#FFB732] text-[#1F0C0C] font-extrabold text-[9px] leading-none border border-[#1F0C0C] shrink-0">
            {badgeText}
          </span>
        )}
      </div>

      <div
        className="relative z-10 flex-1 w-full rounded-[8px] border-[1.5px] border-[#1F0C0C]/85 flex items-center justify-center my-1 overflow-hidden"
        style={{ backgroundColor: asset.artBgColor }}
      >
        <div className="relative flex items-center justify-center">
          <span
            className={`${emojiSize} drop-shadow-sm transition-transform group-hover:scale-110`}
          >
            {asset.emoji}
          </span>
          {size !== 'xs' && (
            <span className="absolute -bottom-1 -right-2 text-xs sm:text-sm drop-shadow">
              {asset.accentEmoji}
            </span>
          )}
        </div>
      </div>

      <div className="relative z-10 w-full text-center">
        {meta.isCat ? (
          <div className="inline-block px-1.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#1F0C0C]/40 text-[#92400E] font-display font-bold uppercase text-[9px] sm:text-[10px] leading-none tracking-wide">
            MÈO COMBO 2x/3x
          </div>
        ) : (
          <div className="text-[9px] sm:text-[10px] font-semibold text-[#3E1818]/85 truncate leading-tight">
            {meta.nameEn}
          </div>
        )}
      </div>
    </button>
  );
};
