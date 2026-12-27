/** Sorting and paging for lists that are already loaded in the browser.
 *  shortcut: the API sends every row; move filtering and paging to the server when an account holds tens of thousands. */

export type SortDir = 'asc' | 'desc';

const collator = new Intl.Collator('en-US', { numeric: true, sensitivity: 'base' });

/** A sorted copy. Rows with equal keys keep the order they came in, in both directions. */
export function sortBy<T>(rows: readonly T[], key: (row: T) => string | number, dir: SortDir): T[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = key(a);
    const y = key(b);
    return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y)));
  });
}

export function paginate<T>(rows: readonly T[], page: number, size: number) {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  const items = rows.slice(start, start + size);
  return { items, page: current, pages, total, from: total ? start + 1 : 0, to: start + items.length };
}
