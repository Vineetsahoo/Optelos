import React from 'react';
import { RING_PATH } from './mark';

// The logo's open ring used as a gauge: the filled part grows clockwise from the opening.
export const Ring: React.FC<{ value: number; label: string; className?: string }> = ({ value, label, className = 'h-14 w-14' }) => {
  const pct = Math.min(100, Math.max(0, value));
  return (
    <svg viewBox="0 0 32 32" className={`pop-in ${className}`} fill="none" role="img" aria-label={label}>
      <path d={RING_PATH} pathLength={100} stroke="currentColor" strokeOpacity={0.16} strokeWidth={4.5} strokeLinecap="round" />
      {pct > 0 && <path d={RING_PATH} pathLength={100} stroke="currentColor" strokeWidth={4.5} strokeLinecap="round" strokeDasharray={`${pct} 100`} style={{ filter: 'drop-shadow(0 0 5px currentColor)' }} />}
    </svg>
  );
};
