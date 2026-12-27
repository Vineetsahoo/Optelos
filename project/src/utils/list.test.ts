import { paginate, sortBy } from './list';

const rows = [{ n: 'b', c: 2 }, { n: 'a10', c: 2 }, { n: 'a9', c: 1 }];

describe('sortBy', () => {
  it('sorts numbers both ways without changing the input', () => {
    expect(sortBy(rows, (r) => r.c, 'asc').map((r) => r.n)).toEqual(['a9', 'b', 'a10']);
    expect(sortBy(rows, (r) => r.c, 'desc').map((r) => r.n)).toEqual(['b', 'a10', 'a9']);
    expect(rows[0].n).toBe('b');
  });
  it('sorts text the way people read it, so a9 comes before a10', () => {
    expect(sortBy(rows, (r) => r.n, 'asc').map((r) => r.n)).toEqual(['a9', 'a10', 'b']);
  });
});

describe('paginate', () => {
  const many = Array.from({ length: 1000 }, (_, i) => i);
  it('returns one page and says which rows it is', () => {
    const p = paginate(many, 2, 50);
    expect([p.items[0], p.items.length, p.page, p.pages, p.from, p.to, p.total]).toEqual([50, 50, 2, 20, 51, 100, 1000]);
  });
  it('pulls an out-of-range page back into range, as happens when rows disappear', () => {
    expect(paginate(many, 99, 50).page).toBe(20);
    expect(paginate(many, 0, 50).page).toBe(1);
  });
  it('handles an empty list', () => {
    const p = paginate([], 3, 50);
    expect([p.items.length, p.page, p.pages, p.from, p.to]).toEqual([0, 1, 1, 0, 0]);
  });
});
