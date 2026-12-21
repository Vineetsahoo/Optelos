import { useEffect, useState } from 'react';

export type BackendStatus =
  | { state: 'checking' }
  | { state: 'waking' }
  | { state: 'up'; ms: number }
  | { state: 'down' };

// The API base ends in /api; the health check lives one level up.
// Behind the Vercel proxy the base is "/api" and /health is proxied too, so the result is "/health" on the same site.
const healthUrl = () => `${(import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api').replace(/\/api\/?$/, '')}/health`;

const WAKING_AFTER_MS = 3500; // free hosting sleeps when idle; the first request can take about a minute
const GIVE_UP_MS = 120000;
const RETRY_MS = 3000;

/** Pings the backend once on mount. Doubles as a warm-up, so the sign-in that follows is fast. */
export function useBackendStatus(): BackendStatus {
  const [status, setStatus] = useState<BackendStatus>({ state: 'checking' });

  useEffect(() => {
    const ctrl = new AbortController();
    const started = performance.now();
    const wake = window.setTimeout(() => setStatus((s) => (s.state === 'checking' ? { state: 'waking' } : s)), WAKING_AFTER_MS);
    const giveUp = window.setTimeout(() => ctrl.abort(), GIVE_UP_MS);
    // While the server boots, Render can answer with a 502 that has no CORS headers, so the browser sees a
    // network error instead of a slow reply. Keep asking until it is up or the time budget is spent.
    const ping = (): Promise<Response> =>
      fetch(healthUrl(), { signal: ctrl.signal, cache: 'no-store' })
        .then((r) => { if ([502, 503, 504].includes(r.status)) throw new Error('waking'); return r; }) // a proxy in front of a sleeping server
        .catch((e) => {
          if (ctrl.signal.aborted) throw e;
          return new Promise<Response>((res) => setTimeout(res, RETRY_MS)).then(ping);
        });
    ping()
      .then((r) => setStatus(r.ok ? { state: 'up', ms: Math.round(performance.now() - started) } : { state: 'down' }))
      .catch(() => { if (performance.now() - started >= GIVE_UP_MS) setStatus({ state: 'down' }); })
      .finally(() => { window.clearTimeout(wake); window.clearTimeout(giveUp); });
    return () => { ctrl.abort(); window.clearTimeout(wake); window.clearTimeout(giveUp); };
  }, []);

  return status;
}

export const statusText = (s: BackendStatus) =>
  s.state === 'up' ? `Demo server online (${s.ms} ms)`
  : s.state === 'waking' ? 'Waking the demo server. Free hosting sleeps when idle, so this can take up to a minute.'
  : s.state === 'down' ? 'Demo server not reachable right now'
  : 'Checking the demo server…';
