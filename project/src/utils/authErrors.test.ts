import { describeAuthError } from './authErrors';

const http = (status: number, detail?: string, headers: Record<string, string> = {}) =>
  Object.assign(new Error(`status ${status}`), { response: { status, data: detail ? { detail } : {}, headers } });

describe('describeAuthError', () => {
  it('shows the server message for a wrong password', () => {
    expect(describeAuthError(http(401, 'Invalid email or password'))).toBe('Invalid email or password');
  });
  it('turns a throttle into a wait the person can act on', () => {
    expect(describeAuthError(http(429, 'x', { 'retry-after': '30' }))).toBe('Too many attempts. Try again in 30 seconds.');
    expect(describeAuthError(http(429, 'x', { 'retry-after': '1' }))).toBe('Too many attempts. Try again in 1 second.');
  });
  it('still says something useful when Retry-After is missing or odd', () => {
    expect(describeAuthError(http(429, 'x'))).toBe('Too many attempts. Wait a minute and try again.');
    expect(describeAuthError(http(429, 'x', { 'retry-after': 'soon' }))).toBe('Too many attempts. Wait a minute and try again.');
  });
  it('explains a refused origin', () => {
    expect(describeAuthError(http(403, 'Cross-site request refused'))).toMatch(/address/i);
  });
  it('explains a server that cannot be reached', () => {
    expect(describeAuthError(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))).toMatch(/reach the server/i);
  });
  it('falls back to the error message, then to a plain default', () => {
    expect(describeAuthError(new Error('boom'))).toBe('boom');
    expect(describeAuthError('weird')).toBe('Sign-in failed. Try again.');
  });
});
