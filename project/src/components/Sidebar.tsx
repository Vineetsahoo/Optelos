import React from 'react';
import { User as UserType } from '../types';
import { apiService } from '../services/apiService';
import { Wordmark } from './ui/Wordmark';
import { Icon, IconName, IconSprite } from './ui/Icon';
import { useBackendStatus, statusText } from '../hooks/useBackendStatus';

interface SidebarProps {
  activeSection: string;
  onSectionChange: (section: string) => void;
  currentUser?: UserType;
}

// Order follows the life of a change: find, run, watch, then settings
const menuItems: { id: string; label: string; icon: IconName; group: number }[] = [
  { id: 'dashboard', label: 'Overview', icon: 'overview', group: 0 },
  { id: 'inventory', label: 'Cloud inventory', icon: 'inventory', group: 0 },
  { id: 'recommendations', label: 'Recommendations', icon: 'recs', group: 0 },
  { id: 'playbooks', label: 'Playbooks', icon: 'playbook', group: 1 },
  { id: 'optimizations', label: 'Optimizations', icon: 'opt', group: 1 },
  { id: 'monitoring', label: 'Monitoring', icon: 'monitor', group: 2 },
  { id: 'analytics', label: 'Analytics', icon: 'analytics', group: 2 },
  { id: 'settings', label: 'Settings', icon: 'settings', group: 3 },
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
  <aside className="shrink-0 border-line bg-void text-fg md:w-[264px] md:border-r">
  <IconSprite />
  <div className="flex flex-col md:sticky md:top-0 md:h-dvh">
    <div className="flex items-center justify-between px-5 py-4 md:py-6">
      <div className="text-ember"><Wordmark className="h-6" /></div>
      <button onClick={signOut} className="btn text-muted hover:text-fg md:hidden" aria-label="Sign out">
        <Icon name="out" className="h-5 w-5" />
      </button>
    </div>

    <nav aria-label="Main" className="flex-1 overflow-x-auto px-3 pb-3 md:overflow-y-auto">
      <ul className="flex gap-1 md:flex-col">
        {menuItems.map(({ id, label, icon, group }, i) => {
          const isActive = activeSection === id;
          const newGroup = i > 0 && menuItems[i - 1].group !== group;
          return (
            <li key={id} className={`shrink-0 ${newGroup ? 'md:mt-2.5 md:border-t md:border-line md:pt-2.5' : ''}`}>
              <button
                onClick={() => onSectionChange(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors duration-150 ${
                  isActive ? 'bg-raised font-medium text-fg' : 'text-muted hover:bg-raised hover:text-fg'
                }`}
              >
                {isActive && <span aria-hidden="true" className="absolute -left-3 bottom-2.5 top-2.5 hidden w-[3px] rounded-r bg-ember md:block" />}
                <Icon name={icon} className="h-[22px] w-[22px] shrink-0" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>

    {currentUser && (
      <div className="mt-auto hidden border-t border-line p-4 md:block">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-ember font-display text-base font-extrabold text-void">{currentUser.name.charAt(0).toUpperCase()}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{currentUser.name}</p>
            <p className="text-[13px] capitalize text-muted">{currentUser.role}</p>
          </div>
        </div>
        <p role="status" className="mb-3 mt-3.5 flex items-start gap-2 text-[13px] text-muted">
          <span aria-hidden="true" className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${backend.state === 'up' ? 'bg-mint' : backend.state === 'down' ? 'bg-risk' : 'bg-warn'}`} />
          {statusText(backend)}
        </p>
        <button onClick={signOut} className="btn -ml-3 text-muted hover:bg-raised hover:text-fg">
          <Icon name="out" className="h-5 w-5" />
          Sign out
        </button>
      </div>
    )}
  </div>
  </aside>
);
};
