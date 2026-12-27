import React from 'react';

interface PagerProps { page: number; pages: number; from: number; to: number; total: number; onPage: (page: number) => void; label: string }

const count = new Intl.NumberFormat('en-US');

/** Previous / next under a long list. Hidden when everything fits on one page. */
export const Pager: React.FC<PagerProps> = ({ page, pages, from, to, total, onPage, label }) => {
  if (pages <= 1) return null;
  // aria-disabled, not disabled: a disabled button drops keyboard focus on the last page
  const step = (to_: number, text: string) => {
    const off = to_ < 1 || to_ > pages;
    return (
      <button type="button" aria-disabled={off} onClick={() => !off && onPage(to_)} className={`btn btn-quiet ${off ? 'cursor-default opacity-50' : ''}`}>
        {text}
      </button>
    );
  };
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
      <p role="status" className="text-sm text-muted">
        {count.format(from)} to {count.format(to)} of {count.format(total)}, page {page} of {pages}
      </p>
      <div className="flex gap-2">
        {step(page - 1, 'Previous')}
        {step(page + 1, 'Next')}
      </div>
    </nav>
  );
};
