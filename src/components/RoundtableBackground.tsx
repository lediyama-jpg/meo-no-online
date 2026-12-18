import React from 'react';

const EMBERS = [
  { left: '6%', bottom: '18%', delay: '0s', size: 5 },
  { left: '12%', bottom: '74%', delay: '1.1s', size: 4 },
  { left: '89%', bottom: '22%', delay: '0.6s', size: 5 },
  { left: '93%', bottom: '70%', delay: '1.9s', size: 4 },
  { left: '22%', bottom: '8%', delay: '2.4s', size: 4 },
  { left: '78%', bottom: '9%', delay: '1.5s', size: 5 },
  { left: '3%', bottom: '46%', delay: '2.8s', size: 3 },
  { left: '96%', bottom: '44%', delay: '0.9s', size: 4 },
];

export const RoundtableBackground: React.FC<{
  children?: React.ReactNode;
}> = ({ children }) => {
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {/* Subtle Ambient Floating Fire Sparks Around Dark Room */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-[1]"
      >
        {EMBERS.map((e, idx) => (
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

      {/* 3D Tilted Circular Wooden-Rimmed Gaming Table */}
      <div className="relative z-[2] w-full h-full rounded-[50%] p-3 sm:p-4 lg:p-5 wooden-table-rim flex items-center justify-center">
        {/* Warm Inner Wood Highlight Ring + Fiery Felt */}
        <div className="w-full h-full rounded-[50%] fiery-felt border-[2.5px] border-[#FFB732]/35 relative overflow-visible flex items-center justify-center">
          {/* Clipped Felt Motifs Layer */}
          <div className="pointer-events-none absolute inset-0 rounded-[50%] overflow-hidden">
            <svg
              viewBox="0 0 1000 560"
              className="w-full h-full opacity-[0.24]"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {/* Inner Trim Ring */}
              <ellipse
                cx="500"
                cy="280"
                rx="474"
                ry="258"
                fill="none"
                stroke="#FFD166"
                strokeWidth="2.5"
                strokeDasharray="16 10"
                opacity="0.45"
              />

              {/* Cat Paw Prints */}
              {[
                { x: 175, y: 120, r: -24 },
                { x: 825, y: 125, r: 24 },
                { x: 180, y: 438, r: 28 },
                { x: 820, y: 430, r: -26 },
                { x: 500, y: 82, r: 0 },
              ].map((paw, idx) => (
                <g
                  key={idx}
                  transform={`translate(${paw.x},${paw.y}) rotate(${paw.r})`}
                  fill="#2E0604"
                >
                  <ellipse cx="0" cy="6" rx="14" ry="11" />
                  <circle cx="-13" cy="-9" r="5" />
                  <circle cx="-4" cy="-14" r="5" />
                  <circle cx="5" cy="-14" r="5" />
                  <circle cx="14" cy="-9" r="5" />
                </g>
              ))}

              {/* Dynamite Sticks & Lit Sparking Fuses */}
              {[
                { x: 280, y: 436, r: -18 },
                { x: 735, y: 428, r: 20 },
                { x: 735, y: 138, r: -22 },
                { x: 230, y: 170, r: 16 },
              ].map((dyn, idx) => (
                <g
                  key={idx}
                  transform={`translate(${dyn.x},${dyn.y}) rotate(${dyn.r})`}
                >
                  <rect
                    x="-22"
                    y="-7"
                    width="44"
                    height="14"
                    rx="4"
                    fill="#2E0604"
                  />
                  <path
                    d="M22,0 Q34,-8 38,-16"
                    fill="none"
                    stroke="#FFD166"
                    strokeWidth="2.5"
                  />
                  <circle cx="39" cy="-17" r="4.2" fill="#FFE066" />
                </g>
              ))}

              {/* Round Cartoon Bombs */}
              {[
                { x: 112, y: 286 },
                { x: 888, y: 286 },
              ].map((b, idx) => (
                <g key={idx} transform={`translate(${b.x},${b.y})`}>
                  <circle cx="0" cy="4" r="18" fill="#2E0604" />
                  <rect x="-5" y="-17" width="10" height="6" fill="#2E0604" />
                  <path
                    d="M0,-17 Q6,-28 15,-27"
                    fill="none"
                    stroke="#FFD166"
                    strokeWidth="2.5"
                  />
                  <circle cx="16" cy="-27" r="4.2" fill="#FFE066" />
                </g>
              ))}
            </svg>

            {/* Large Glowing Yellow-Orange Circular Turn-Order Rotation Arrows */}
            <svg
              viewBox="0 0 460 280"
              className="pointer-events-none absolute left-1/2 top-[47%] -translate-x-1/2 -translate-y-1/2 w-[56%] h-[64%] animate-arrow-orbit z-[4]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="turnArrowGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FFF8C4" />
                  <stop offset="50%" stopColor="#FFB732" />
                  <stop offset="100%" stopColor="#F97316" />
                </linearGradient>
                <marker
                  id="turnArrowHead"
                  viewBox="0 0 12 12"
                  refX="7"
                  refY="6"
                  markerWidth="5.5"
                  markerHeight="5.5"
                  orient="auto"
                >
                  <path d="M 0 1 L 11 6 L 0 11 L 2.5 6 z" fill="#FFE066" />
                </marker>
              </defs>

              <path
                d="M 85,120 A 155,96 0 0,1 375,120"
                fill="none"
                stroke="url(#turnArrowGrad)"
                strokeWidth="10"
                strokeLinecap="round"
                markerEnd="url(#turnArrowHead)"
              />
              <path
                d="M 375,160 A 155,96 0 0,1 85,160"
                fill="none"
                stroke="url(#turnArrowGrad)"
                strokeWidth="10"
                strokeLinecap="round"
                markerEnd="url(#turnArrowHead)"
              />
            </svg>
          </div>

          {/* Tabletop Interactive Contents */}
          {children}
        </div>
      </div>
    </div>
  );
};
