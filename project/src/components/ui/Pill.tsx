import React from 'react';

const tones = {
  plain: 'border-white/15 text-fg/80',
  mint: 'border-mint/35 bg-mint/5 text-mint',
  warn: 'border-warn/35 bg-warn/5 text-warn',
  risk: 'border-risk/40 bg-risk/5 text-risk',
  ember: 'border-ember/45 bg-ember/10 text-ember',
};
export type PillTone = keyof typeof tones;

export const Pill: React.FC<{ tone?: PillTone; className?: string; children: React.ReactNode }> = ({ tone = 'plain', className = '', children }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}>{children}</span>
);
