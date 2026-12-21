/**
 * True when the server looks asleep: no HTTP answer at all (called directly), or a 502/503/504 from a proxy
 * such as Vercel standing in front of a sleeping server. A 500 or 429 comes from the app itself and is not retried.
 */
export const serverWaking = (e: unknown) => {
  const res = (e as { response?: { status?: number } })?.response;
  return !res || [502, 503, 504].includes(res.status as number);
};

/**
 * Retries `fn` while the server is waking (cold start). Any other HTTP answer, including 401 and 500,
 * is returned or thrown at once. shortcut: fixed delay, no backoff; fine for a ~1 minute wake.
 */
export async function retryWhileWaking<T>(fn: () => Promise<T>, attempts = 14, delayMs = 4000): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= attempts || !serverWaking(e)) throw e;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}
