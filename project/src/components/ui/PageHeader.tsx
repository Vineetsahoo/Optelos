import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  children?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, children }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line pb-5">
    <div className="min-w-0">
      <span aria-hidden="true" className="mb-3 block h-1 w-8 rounded-full bg-ember shadow-[0_0_14px_2px_rgba(255,91,31,0.55)]" />
      <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
      {description && <p className="mt-1.5 max-w-prose text-sm text-muted">{description}</p>}
    </div>
    {children && <div className="flex items-center gap-2">{children}</div>}
  </header>
);
