import React from 'react';

// Optelos mark: a lens ring (opt-) with a dot at its centre (telos, the goal)
// and a small dot entering the opening, like an optimization landing in place.
export const Logo: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
    <path d="M26.34 12.24A11 11 0 1 1 19.76 5.66" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
    <circle cx="16" cy="16" r="3" fill="currentColor" />
    <circle cx="23.8" cy="8.2" r="2.5" fill="currentColor" />
  </svg>
);
