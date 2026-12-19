/** True when the request never got an HTTP answer: what a sleeping free-tier server looks like to the browser. */
export const noResponse = (e: unknown) => !(e as { response?: unknown })?.response;

/**
 * Retries `fn` while the server is unreachable (cold start). Any real HTTP answer, including 401 and 500,
 * is returned or thrown at once. shortcut: fixed delay, no backoff; fine for a ~1 minute wake.
 */
export async function retryWhileWaking<T>(fn: () => Promise<T>, attempts = 14, delayMs = 4000): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= attempts || !noResponse(e)) throw e;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}
