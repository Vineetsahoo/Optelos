import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  children?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, children }) => (
  <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line pb-6">
    <div className="min-w-0">
      <h1 className="font-display text-3xl font-extrabold sm:text-4xl leading-none tracking-[-0.025em]">{title}</h1>
      {description && <p className="mt-2.5 max-w-[640px] text-[15px] leading-relaxed text-muted">{description}</p>}
    </div>
    {children && <div className="flex items-center gap-2">{children}</div>}
  </header>
);
