import { retryWhileWaking } from './coldStart';

const net = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });

describe('retryWhileWaking', () => {
  it('retries network failures until the server answers', async () => {
    let calls = 0;
    const out = await retryWhileWaking(async () => { if (++calls < 3) throw net(); return 'ok'; }, 5, 0);
    expect(out).toBe('ok');
    expect(calls).toBe(3);
  });
  it('does not retry a real HTTP error such as a wrong password', async () => {
    let calls = 0;
    await expect(retryWhileWaking(async () => { calls++; throw Object.assign(new Error('401'), { response: { status: 401 } }); }, 5, 0)).rejects.toThrow('401');
    expect(calls).toBe(1);
  });
  it.each([502, 503, 504])('retries a %i from the proxy, which is what a sleeping server looks like behind Vercel', async (status) => {
    let calls = 0;
    const out = await retryWhileWaking(async () => { if (++calls < 3) throw Object.assign(new Error('bad gateway'), { response: { status } }); return 'ok'; }, 5, 0);
    expect(out).toBe('ok');
    expect(calls).toBe(3);
  });
  it('does not retry a 500 or a 429', async () => {
    for (const status of [500, 429]) {
      let calls = 0;
      await expect(retryWhileWaking(async () => { calls++; throw Object.assign(new Error('x'), { response: { status } }); }, 5, 0)).rejects.toThrow('x');
      expect(calls).toBe(1);
    }
  });
  it('gives up after the last attempt', async () => {
    let calls = 0;
    await expect(retryWhileWaking(async () => { calls++; throw net(); }, 3, 0)).rejects.toThrow('Network Error');
    expect(calls).toBe(3);
  });
});
