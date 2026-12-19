import React from 'react';

export interface Stat { label: string; value: string | number; sub: string; tone?: string }

/** Stat tiles joined in one bordered strip. */
export const StatStrip: React.FC<{ stats: Stat[]; className?: string }> = ({ stats, className = 'lg:grid-cols-4' }) => (
  <dl className={`panel grid grid-cols-2 divide-x divide-line overflow-hidden ${className}`}>
    {stats.map((s) => (
      <div key={s.label} className="px-5 py-4">
        <dt className="text-sm text-muted">{s.label}</dt>
        <dd className={`mt-1 font-display text-3xl font-extrabold tracking-tight ${s.tone ?? ''}`}>{s.value}</dd>
        <dd className="mt-1 text-xs text-muted">{s.sub}</dd>
      </div>
    ))}
  </dl>
);
