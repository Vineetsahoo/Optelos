import React from 'react';

// Stepped line trending down: cost going down.
export const Logo: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M3 6h6v6h6v6h6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" />
  </svg>
);
