import { formatUsd } from './format';

describe('formatUsd', () => {
  it('formats whole dollars with a thousands separator', () => {
    expect(formatUsd(8923)).toBe('$8,923');
  });
  it('rounds to whole dollars', () => {
    expect(formatUsd(125.5)).toBe('$126');
  });
});
