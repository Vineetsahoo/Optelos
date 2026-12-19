import React from 'react';

export type LensState = 'rest' | 'open' | 'blink';

const TICKS = Array.from({ length: 60 }, (_, k) => k);
const BLADES = Array.from({ length: 8 }, (_, k) => k);

/** The logo's lens drawn large. State is driven by the login form; the pupil position by the pointer (set through --px/--py). */
export const Lens: React.FC<{ state?: LensState; className?: string }> = ({ state = 'rest', className = '' }) => (
  <svg viewBox="-200 -200 400 400" className={`lens ${className}`} data-state={state} aria-hidden="true" focusable="false">
    <defs>
      <clipPath id="lens-clip"><circle r="112" /></clipPath>
    </defs>
    <g className="lens-ticks">
      {TICKS.map((k) => (
        <line key={k} x1="0" y1="-196" x2="0" y2={k % 5 ? -186 : -178} stroke="#0B0B0C" strokeWidth={k % 5 ? 2 : 3} transform={`rotate(${k * 6})`} />
      ))}
    </g>
    <circle r="164" fill="none" stroke="#F3EEE0" strokeWidth="14" strokeDasharray="560 470" strokeLinecap="round" transform="rotate(-70)" />
    <circle r="136" fill="none" stroke="#0B0B0C" strokeWidth="3" />
    <g className="lens-blades">
      {BLADES.map((k) => (
        <path key={k} d="M0 -112 L58 -34 L0 -20Z" fill={k % 2 ? '#1A0D07' : '#2A140A'} stroke="#0B0B0C" strokeWidth="1.5" transform={`rotate(${k * 45})`} />
      ))}
    </g>
    <circle r="112" fill="none" stroke="#0B0B0C" strokeWidth="5" />
    <g className="lens-pupil">
      <circle r="44" fill="#F3EBB5" />
      <circle cx="-14" cy="-16" r="11" fill="#FFFDF2" opacity=".9" />
    </g>
    <g className="lens-lid" clipPath="url(#lens-clip)">
      <rect x="-120" y="-120" width="240" height="132" fill="#FF5B1F" />
      <line className="lens-scan" x1="-120" y1="12" x2="120" y2="12" stroke="#0B0B0C" strokeWidth="4" />
    </g>
  </svg>
);
