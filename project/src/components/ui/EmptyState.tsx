import React from 'react';
import { Logo } from './Logo';

export const EmptyState: React.FC<{ title: string; hint?: string; children?: React.ReactNode }> = ({ title, hint, children }) => (
  <div className="flex flex-col items-center px-6 py-10 text-center">
    <Logo className="h-10 w-10 text-fg/20" />
    <p className="mt-3 font-display text-base font-semibold">{title}</p>
    {hint && <p className="mt-1 max-w-sm text-sm text-muted">{hint}</p>}
    {children && <div className="mt-4">{children}</div>}
  </div>
);
