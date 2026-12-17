import React from 'react';
import { BarChart3, Cloud, Settings, Zap, Monitor, FileText, Brain, TrendingUp, LogOut } from 'lucide-react';
import { User as UserType } from '../types';
import { apiService } from '../services/apiService';
import { Wordmark } from './ui/Wordmark';
import { useBackendStatus, statusText } from '../hooks/useBackendStatus';

interface SidebarProps {
  activeSection: string;
  onSectionChange: (section: string) => void;
  currentUser?: UserType;
}

const menuItems = [
  { id: 'dashboard', label: 'Overview', icon: BarChart3 },
  { id: 'inventory', label: 'Cloud inventory', icon: Cloud },
  { id: 'recommendations', label: 'Recommendations', icon: Brain },
  { id: 'optimizations', label: 'Optimizations', icon: Zap },
  { id: 'playbooks', label: 'Playbooks', icon: FileText },
  { id: 'monitoring', label: 'Monitoring', icon: Monitor },
  { id: 'analytics', label: 'Analytics', icon: TrendingUp },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const signOut = async () => {
  try {
    await apiService.logout();
  } catch (error) {
    console.error('Logout error:', error);
  } finally {
    // Sign out locally even if the server call fails
    localStorage.removeItem('auth_token');
    localStorage.removeItem('current_user');
    window.location.reload();
  }
};

export const Sidebar: React.FC<SidebarProps> = ({ activeSection, onSectionChange, currentUser }) => {
  const backend = useBackendStatus();
  return (
  <aside className="shrink-0 border-line bg-void text-fg md:w-60 md:border-r">
  <div className="flex flex-col md:sticky md:top-0 md:h-dvh">
    <div className="flex items-center justify-between px-5 py-4 md:py-6">
      <div className="text-ember"><Wordmark className="h-5" /></div>
      <button onClick={signOut} className="btn text-muted hover:text-fg md:hidden" aria-label="Sign out">
        <LogOut className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    <nav aria-label="Main" className="flex-1 overflow-x-auto px-3 pb-3 md:overflow-y-auto">
      <ul className="flex gap-1 md:flex-col">
        {menuItems.map(({ id, label, icon: Icon }) => {
          const isActive = activeSection === id;
          return (
            <li key={id} className={`shrink-0 ${id === 'settings' ? 'md:mt-4 md:border-t border-line md:pt-4' : ''}`}>
              <button
                onClick={() => onSectionChange(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors duration-150 ${
                  isActive ? 'bg-raised font-medium text-fg' : 'text-muted hover:bg-raised hover:text-fg'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-ember' : ''}`} aria-hidden="true" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>

    {currentUser && (
      <div className="mt-auto hidden border-t border-line p-4 md:block">
        <p className="truncate text-sm font-medium">{currentUser.name}</p>
        <p className="text-xs capitalize text-muted">{currentUser.role}</p>
        <p role="status" className="mb-3 mt-2 flex items-start gap-2 text-xs text-muted">
          <span aria-hidden="true" className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${backend.state === 'up' ? 'bg-mint' : backend.state === 'down' ? 'bg-risk' : 'bg-warn'}`} />
          {statusText(backend)}
        </p>
        <button onClick={signOut} className="btn -ml-3 text-muted hover:bg-raised hover:text-fg">
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </button>
      </div>
    )}
  </div>
  </aside>
);
};
