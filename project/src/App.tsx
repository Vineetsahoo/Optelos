import { useState, useEffect } from 'react';
import { Cloud } from 'lucide-react';
import { CloudDashboard } from './components/CloudDashboard';
import { Sidebar } from './components/Sidebar';
import { useAppStore } from './stores';
import { AuthService, configService, encryptionService } from './services';
import { User } from './types';

function App() {
  const [activeSection, setActiveSection] = useState('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const { setUser, setTheme } = useAppStore();

  useEffect(() => {
    const initializeApp = async () => {
      try {
        console.log('🚀 Initializing AI Cloud Cost Optimizer...');
        
        // Initialize encryption service
        await encryptionService.initialize();
        
        // Initialize authentication service
        const authService = new AuthService();
        
        // Check for existing authentication
        const user = await authService.getCurrentUser();
        if (user) {
          setCurrentUser(user);
          setUser(user);
          console.log(`👤 Authenticated user: ${user.name} (${user.role})`);
        }
        
        // Apply theme from configuration
        const config = configService.getConfig();
        setTheme(config.ui.theme);
        
        console.log('✅ Application initialized successfully');
        
      } catch (error) {
        console.error('❌ Failed to initialize application:', error);
      } finally {
        setIsLoading(false);
      }
    };

    initializeApp();
  }, [setUser, setTheme]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500 mb-4 mx-auto"></div>
          <h2 className="text-xl font-semibold mb-2">AI Cloud Cost Optimizer</h2>
          <p className="text-slate-400">Initializing services...</p>
        </div>
      </div>
    );
  }

  // Show login screen if user is not authenticated
  if (!currentUser) {
    return <LoginScreen onLogin={setCurrentUser} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 text-slate-900 dark:text-white flex">
      <Sidebar 
        activeSection={activeSection} 
        onSectionChange={setActiveSection}
        currentUser={currentUser}
      />
      <main className="flex-1 overflow-hidden bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm">
        <CloudDashboard activeSection={activeSection} />
      </main>
    </div>
  );
}

// Simple login screen component
function LoginScreen({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const authService = new AuthService();
      const { user } = await authService.login(email, password);
      
      // Update stores
      useAppStore.getState().setUser(user);
      onLogin(user);
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-800 flex items-center justify-center p-4">
      <div className="absolute inset-0 opacity-20"></div>
      
      <div className="relative bg-white/10 backdrop-blur-lg border border-white/20 p-8 rounded-2xl shadow-2xl w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl mb-4">
            <Cloud className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">
            AI Cloud Cost Optimizer
          </h1>
          <p className="text-blue-100">
            Intelligent Cloud Management Platform
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-blue-100 mb-2">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent backdrop-blur-sm transition-all"
              placeholder="admin@company.com"
              required
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-blue-100 mb-2">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent backdrop-blur-sm transition-all"
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <div className="bg-red-500/20 border border-red-400/30 rounded-xl p-4 backdrop-blur-sm">
              <p className="text-red-200 text-sm">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-[1.02]"
          >
            {isLoading ? (
              <span className="flex items-center justify-center">
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Signing in...
              </span>
            ) : (
              'Sign In to Dashboard'
            )}
          </button>
        </form>

        <div className="mt-8 p-4 bg-white/5 rounded-xl backdrop-blur-sm border border-white/10">
          <p className="text-blue-100 text-sm font-medium mb-3">Demo Credentials:</p>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-blue-200">Admin:</span>
              <span className="text-white font-mono">admin@company.com</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-blue-200">Manager:</span>
              <span className="text-white font-mono">manager@company.com</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-blue-200">Analyst:</span>
              <span className="text-white font-mono">analyst@company.com</span>
            </div>
            <div className="mt-2 pt-2 border-t border-white/20">
              <span className="text-blue-200">Password: </span>
              <span className="text-white font-mono">password</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;