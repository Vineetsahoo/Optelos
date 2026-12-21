import { useEffect, useRef, useState } from 'react';
import { Lens, LensState } from './ui/Lens';
import { Wordmark } from './ui/Wordmark';
import { login } from '../services/authService';
import { session } from '../services/session';
import { describeAuthError } from '../utils/authErrors';
import { User } from '../types';
import { useBackendStatus, statusText } from '../hooks/useBackendStatus';

const demoAccounts = [
  { email: 'admin@company.com', role: 'Admin', note: 'Every action, including settings' },
  { email: 'analyst@company.com', role: 'Analyst', note: 'Reviews, approves, runs playbooks' },
];

export function LoginScreen({ onLogin, onBack }: { onLogin: (user: User) => void; onBack: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [ended] = useState(() => session.peekEndReason() === 'expired'); // the server ended the last session
  useEffect(() => { session.takeEndReason(); }, []); // show it once
  const backend = useBackendStatus();
  const [emailFocus, setEmailFocus] = useState(false);
  const poster = useRef<HTMLElement>(null);
  const lens: LensState = isLoading ? 'blink' : emailFocus ? 'open' : 'rest';

  // The pupil follows the pointer on devices that have one
  useEffect(() => {
    const el = poster.current;
    if (!el || !window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width * 0.7)) / r.width;
      const dy = (e.clientY - (r.top + r.height * 0.85)) / r.height;
      el.style.setProperty('--px', `${Math.max(-1, Math.min(1, dx * 2)) * 22}px`);
      el.style.setProperty('--py', `${Math.max(-1, Math.min(1, dy * 2)) * 22}px`);
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      onLogin(await login(email, password));
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass =
    'w-full rounded-[14px] border border-line bg-surface px-[18px] py-3.5 text-base placeholder:text-muted focus:border-ember focus:shadow-[0_0_0_4px_rgba(255,91,31,.16)]';

  return (
    <div className="grid min-h-screen bg-void lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section ref={poster} className="relative isolate hidden flex-col overflow-hidden bg-ember p-12 text-void lg:flex">
        <div aria-hidden="true" className="absolute -right-[300px] -top-[260px] -z-10 h-[760px] w-[760px] rounded-full bg-[radial-gradient(circle_at_40%_40%,rgba(255,140,60,.9),rgba(255,91,31,0)_68%)]" />
        <button onClick={onBack} className="self-start" aria-label="Back to home">
          <Wordmark className="h-7" />
        </button>
        <h1 className="mt-16 max-w-md font-display text-[84px] font-extrabold leading-[0.95] tracking-[-0.04em]">Welcome back.</h1>
        <p className="mt-5 max-w-sm text-lg text-void/75">Your inventory, ranked savings and playbooks are waiting.</p>
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-[250px] -right-[190px] w-[680px]">
          <Lens state={lens} className="w-full" />
        </div>
        <p className="relative mt-auto inline-flex items-center gap-2.5 self-start rounded-full bg-void px-4 py-2 font-mono text-[13px] text-fg">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-mint" />
          Sample workspace: 4 resources, 3 providers
        </p>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-[480px]">
          <div className="mb-8 text-ember lg:hidden"><Wordmark className="h-5" /></div>
          <h2 className="font-display text-4xl font-extrabold tracking-[-0.025em]">Sign in</h2>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
              <input
                id="email" name="email" onFocus={() => setEmailFocus(true)} onBlur={() => setEmailFocus(false)} type="email" autoComplete="username" spellCheck={false}
                value={email} onChange={(e) => setEmail(e.target.value)}
                className={inputClass} placeholder="you@company.com…" required
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label>
              <input
                id="password" name="password" type="password" autoComplete="current-password"
                value={password} onChange={(e) => setPassword(e.target.value)}
                className={inputClass} required
              />
            </div>

            {(backend.state === 'waking' || backend.state === 'down' || (isLoading && backend.state !== 'up')) && (
              <p role="status" className="rounded-md bg-warn/15 px-3 py-2 text-sm text-warn">{statusText(backend)}</p>
            )}
            {ended && !error && (
              <p role="status" className="rounded-md bg-warn/15 px-3 py-2 text-sm text-warn">Your session ended. Sign in again to continue.</p>
            )}
            {error && (
              <p role="alert" className="rounded-md bg-risk/15 px-3 py-2 text-sm text-risk">{error}</p>
            )}

            <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-3.5 text-base">
              {isLoading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="mt-8 border-t border-line pt-5">
            <p className="mb-3 text-sm text-muted">Demo accounts, password: <span className="font-mono text-fg">password123</span></p>
            <ul className="space-y-2.5">
              {demoAccounts.map((a) => {
                const on = email === a.email;
                return (
                  <li key={a.email} className={`grid grid-cols-[44px_1fr_auto] items-center gap-3.5 rounded-2xl border p-3.5 ${on ? 'border-ember bg-ember/10' : 'border-line bg-surface'}`}>
                    <span aria-hidden="true" className={`grid h-11 w-11 place-items-center rounded-full font-display text-lg font-extrabold ${on ? 'bg-ember text-void' : 'bg-raised text-fg'}`}>{a.role[0]}</span>
                    <span className="min-w-0">
                      <span className="font-semibold">{a.role}</span> <span className="ml-1 font-mono text-xs text-muted">{a.email}</span>
                      <span className="mt-0.5 block text-[13px] text-muted">{a.note}</span>
                    </span>
                    <button type="button" aria-label={`Use ${a.role} account`} onClick={() => { setEmail(a.email); setPassword('password123'); }} className="btn btn-quiet px-3.5 py-1.5 text-[13px]">
                      Use
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

