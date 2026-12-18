import React from 'react';

interface MeoNoLogoProps {
  compact?: boolean;
}

export const MeoNoLogo: React.FC<MeoNoLogoProps> = ({ compact = false }) => {
  return (
    <div className="relative inline-flex flex-col items-center select-none pointer-events-none">
      {/* Explosive Flames + Mischievous Black Kitten SVG */}
      <div
        className={`relative flex items-center justify-center ${
          compact ? 'px-2 pt-3 pb-0.5' : 'px-4 pt-5 pb-1'
        }`}
      >
        {/* Fiery Comic Flames Behind Logo */}
        <svg
          viewBox="0 0 220 96"
          className="absolute inset-0 w-full h-full drop-shadow-[0_4px_14px_rgba(249,115,22,0.75)]"
          aria-hidden="true"
        >
          <path
            d="M25,75 C10,55 18,32 34,26 C32,42 42,46 46,24 C54,8 75,14 82,28 C92,8 128,8 138,28 C145,14 166,8 174,24 C178,46 188,42 186,26 C202,32 210,55 195,75 Z"
            fill="url(#logoFlameGrad)"
            stroke="#240705"
            strokeWidth="3"
          />
          <defs>
            <linearGradient id="logoFlameGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFE066" />
              <stop offset="55%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
          </defs>
        </svg>

        {/* Cartoon Black Kitten Face Peeking Over Top */}
        <svg
          viewBox="0 0 64 46"
          className={`relative z-10 -mb-2 ${
            compact ? 'w-8 h-6' : 'w-12 h-9 sm:w-14 sm:h-10'
          }`}
          aria-hidden="true"
        >
          <path
            d="M12,42 L10,16 L22,22 C28,19 36,19 42,22 L54,16 L52,42 Z"
            fill="#1D1A1A"
            stroke="#0D0606"
            strokeWidth="2.5"
          />
          <circle cx="24" cy="29" r="3.6" fill="#FFF8F0" />
          <circle cx="40" cy="29" r="3.6" fill="#FFF8F0" />
          <circle cx="24.5" cy="29" r="1.6" fill="#0D0606" />
          <circle cx="39.5" cy="29" r="1.6" fill="#0D0606" />
          <polygon points="30,33 34,33 32,36" fill="#FB7185" />
          <path
            d="M28,38 Q32,41 36,38"
            fill="none"
            stroke="#FFF8F0"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Main Comic Title */}
      <div
        className={`relative z-20 -mt-2 font-display font-extrabold uppercase tracking-wider leading-none text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3B0] via-[#FFB732] to-[#EA580C] drop-shadow-[0_3px_0_#240705] ${
          compact ? 'text-xl sm:text-2xl' : 'text-3xl xl:text-4xl'
        }`}
        style={{
          WebkitTextStroke: compact ? '1px #240705' : '1.4px #240705',
        }}
      >
        MÈO NỔ
      </div>
      <div
        className={`relative z-20 font-display font-bold uppercase tracking-[0.22em] text-[#FFD166] drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)] ${
          compact ? 'text-[8px]' : 'text-[10px] xl:text-xs -mt-0.5'
        }`}
      >
        EXPLODING KITTENS
      </div>
    </div>
  );
};
