import { formatUsd } from './format';
import { apiUtils } from './index';

describe('formatUsd', () => {
  it('formats whole dollars with a thousands separator', () => {
    expect(formatUsd(8923)).toBe('$8,923');
  });
  it('rounds to whole dollars', () => {
    expect(formatUsd(125.5)).toBe('$126');
  });
});

describe('apiUtils.buildQueryString', () => {
  it('skips empty values and encodes the rest', () => {
    expect(apiUtils.buildQueryString({ provider: 'aws', q: 'a b', empty: '' })).toBe('?provider=aws&q=a%20b');
  });
  it('returns an empty string when nothing is set', () => {
    expect(apiUtils.buildQueryString({})).toBe('');
  });
});
