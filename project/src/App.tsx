import { useState, useEffect, useRef } from 'react';
import { Logo } from './components/ui/Logo';
import { CloudDashboard } from './components/CloudDashboard';
import { Sidebar } from './components/Sidebar';
import { Landing } from './components/Landing';
import { LoginScreen } from './components/Login';
import gsap from 'gsap';
import { useAppStore } from './stores';
import { AuthService } from './services';
import { User } from './types';

function App() {
  const [activeSection, setActiveSection] = useState('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [view, setView] = useState<'landing' | 'login'>('landing');
  const curtain = useRef<HTMLDivElement>(null);

  // Ember curtain wipes between landing and sign-in
  const go = (next: 'landing' | 'login') => {
    const el = curtain.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setView(next);
    gsap.timeline()
      .set(el, { yPercent: 100, display: 'block' })
      .to(el, { yPercent: 0, duration: 0.55, ease: 'expo.inOut' })
      .add(() => { setView(next); window.scrollTo(0, 0); })
      .to(el, { yPercent: -100, duration: 0.55, ease: 'expo.inOut' })
      .set(el, { display: 'none' });
  };
  const { setUser } = useAppStore();

  useEffect(() => {
    // Restore the session if a valid token is stored
    new AuthService()
      .getCurrentUser()
      .then((user) => {
        if (user) {
          setCurrentUser(user);
          setUser(user);
        }
      })
      .catch((error) => console.error('Failed to restore session:', error))
      .finally(() => setIsLoading(false));
  }, [setUser]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-void text-fg" role="status">
        <div className="flex items-center gap-3">
          <Logo className="h-5 w-5" />
          <span className="text-sm text-muted">Loading…</span>
        </div>
      </div>
    );
  }

  // Show login screen if user is not authenticated
  if (!currentUser) {
    return (
      <>
        {view === 'landing' ? <Landing onEnter={() => go('login')} /> : <LoginScreen onLogin={setCurrentUser} onBack={() => go('landing')} />}
        <div ref={curtain} aria-hidden="true" className="fixed inset-0 z-[100] hidden bg-ember" />
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar
        activeSection={activeSection}
        onSectionChange={setActiveSection}
        currentUser={currentUser}
      />
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1200px] px-5 py-6 md:px-8 md:py-8">
          <div key={activeSection} className="page-in"><CloudDashboard activeSection={activeSection} onSectionChange={setActiveSection} /></div>
        </div>
      </main>
    </div>
  );
}

export default App;
