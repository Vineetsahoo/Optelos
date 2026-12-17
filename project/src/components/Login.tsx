import { useState } from 'react';
import { Wordmark } from './ui/Wordmark';
import { login } from '../services/authService';
import { User } from '../types';
import { useBackendStatus, statusText } from '../hooks/useBackendStatus';

const demoAccounts = [
  { email: 'admin@company.com', role: 'Admin' },
  { email: 'analyst@company.com', role: 'Analyst' },
];

export function LoginScreen({ onLogin, onBack }: { onLogin: (user: User) => void; onBack: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const backend = useBackendStatus();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      onLogin(await login(email, password));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm placeholder:text-muted focus:border-ember';

  return (
    <div className="grid min-h-screen bg-void lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="grain relative isolate hidden flex-col justify-between overflow-hidden p-12 lg:flex">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-ember">
          <div className="drift-a absolute -bottom-1/4 -left-1/4 h-[80%] w-[110%] rounded-full bg-[radial-gradient(circle,#FFB454,rgba(255,180,84,0))] opacity-80" />
          <div className="drift-b absolute -right-1/4 -top-1/4 h-[70%] w-[90%] rounded-full bg-[radial-gradient(circle,#B8330A,rgba(184,51,10,0))] opacity-70" />
        </div>
        <button onClick={onBack} className="self-start text-void" aria-label="Back to home">
          <Wordmark className="h-7" />
        </button>
        <div className="text-void">
          <h1 className="max-w-md font-display text-6xl font-semibold leading-[0.95] tracking-[-0.03em]">
            Welcome <span className="serif-i">back.</span>
          </h1>
          <p className="mt-5 max-w-sm text-lg text-void/75">Your inventory, ranked savings and playbooks are waiting.</p>
        </div>
        <p className="text-sm text-void/70">Demo build: runs on sample data.</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-ember lg:hidden"><Wordmark className="h-5" /></div>
          <h2 className="font-display text-3xl font-semibold tracking-tight">Sign in</h2>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
              <input
                id="email" name="email" type="email" autoComplete="username" spellCheck={false}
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
            {error && (
              <p role="alert" className="rounded-md bg-risk/15 px-3 py-2 text-sm text-risk">{error}</p>
            )}

            <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-2.5">
              {isLoading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="mt-8 border-t border-line pt-5">
            <p className="mb-2 text-sm text-muted">Demo accounts (password: password123)</p>
            <ul className="space-y-1">
              {demoAccounts.map((a) => (
                <li key={a.email} className="flex items-center justify-between text-sm">
                  <span><span className="font-medium">{a.role}</span> <span className="font-mono text-xs text-muted">{a.email}</span></span>
                  <button
                    type="button"
                    onClick={() => { setEmail(a.email); setPassword('password123'); }}
                    className="btn btn-quiet px-2.5 py-1 text-xs"
                  >
                    Fill in
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

