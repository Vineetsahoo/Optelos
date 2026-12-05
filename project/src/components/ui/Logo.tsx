import React from 'react';
import { CENTER_DOT, GAP_DOT, RING_PATH, RING_STROKE } from './mark';

// Optelos mark: a lens ring (opt-) with a dot at its centre (telos, the goal)
// and a small dot entering the opening, like an optimization landing in place.
// Weight matches the heavy wordmark so the two read as one brand.
export const Logo: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
    <path d={RING_PATH} stroke="currentColor" strokeWidth={RING_STROKE} strokeLinecap="round" />
    <circle {...CENTER_DOT} fill="currentColor" />
    <circle {...GAP_DOT} fill="currentColor" />
  </svg>
);
