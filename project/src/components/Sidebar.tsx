import React from 'react';
import { 
  BarChart3, 
  Cloud, 
  Settings, 
  Zap, 
  Monitor, 
  FileText,
  Brain,
  TrendingUp,
  User,
  LogOut
} from 'lucide-react';
import { User as UserType } from '../types';
import { apiService } from '../services/apiService';

interface SidebarProps {
  activeSection: string;
  onSectionChange: (section: string) => void;
  currentUser?: UserType;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeSection, onSectionChange, currentUser }) => {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'inventory', label: 'Cloud Inventory', icon: Cloud },
    { id: 'recommendations', label: 'AI Recommendations', icon: Brain },
    { id: 'optimizations', label: 'Optimizations', icon: Zap },
    { id: 'monitoring', label: 'Monitoring', icon: Monitor },
    { id: 'analytics', label: 'Analytics', icon: TrendingUp },
    { id: 'playbooks', label: 'Playbooks', icon: FileText },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="w-72 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border-r border-slate-200/50 dark:border-slate-700/50 flex flex-col shadow-xl">
      <div className="p-6 border-b border-slate-200/50 dark:border-slate-700/50">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-600 via-purple-600 to-indigo-600 rounded-2xl flex items-center justify-center shadow-lg">
            <Cloud className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-xl text-slate-800 dark:text-white">CloudOptimize</h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm font-medium">AI-Powered Analytics</p>
          </div>
        </div>
      </div>
      
      <nav className="flex-1 p-6">
        <ul className="space-y-3">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <li key={item.id}>
                <button
                  onClick={() => onSectionChange(item.id)}
                  className={`w-full flex items-center space-x-4 px-4 py-3.5 rounded-xl transition-all duration-300 group ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg shadow-blue-500/25 scale-105'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/50 hover:text-slate-800 dark:hover:text-white hover:scale-102'
                  }`}
                >
                  <div className={`p-2 rounded-lg transition-colors ${
                    isActive 
                      ? 'bg-white/20' 
                      : 'bg-slate-100 dark:bg-slate-800 group-hover:bg-slate-200 dark:group-hover:bg-slate-700'
                  }`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-medium">{item.label}</span>
                  {isActive && (
                    <div className="ml-auto w-2 h-2 bg-white rounded-full animate-pulse"></div>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      
      <div className="p-6 space-y-4 border-t border-slate-200/50 dark:border-slate-700/50">
        {currentUser && (
          <div className="bg-gradient-to-r from-slate-50 to-blue-50 dark:from-slate-800 dark:to-slate-700 rounded-2xl p-4 border border-slate-200/50 dark:border-slate-600/50">
            <div className="flex items-center space-x-3 mb-4">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg">
                <User className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="font-semibold text-slate-800 dark:text-white">{currentUser.name}</p>
                <p className="text-sm text-slate-600 dark:text-slate-400 capitalize">{currentUser.role}</p>
              </div>
            </div>
            <button
              onClick={async () => {
                try {
                  await apiService.logout();
                  localStorage.removeItem('auth_token');
                  localStorage.removeItem('current_user');
                  window.location.reload();
                } catch (error) {
                  console.error('Logout error:', error);
                  // Force logout even if API call fails
                  localStorage.removeItem('auth_token');
                  localStorage.removeItem('current_user');
                  window.location.reload();
                }
              }}
              className="flex items-center space-x-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors text-sm font-medium px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
        
        <div className="bg-gradient-to-br from-emerald-50 to-green-100 dark:from-emerald-900/20 dark:to-green-900/20 rounded-2xl p-5 border border-emerald-200/50 dark:border-emerald-700/50">
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="text-sm font-medium text-emerald-700 dark:text-emerald-300">Monthly Savings</span>
              <div className="text-2xl font-bold text-emerald-800 dark:text-emerald-200">$12,847</div>
            </div>
            <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-green-600 rounded-xl flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-white" />
            </div>
          </div>
          <div className="w-full bg-emerald-100 dark:bg-emerald-800/30 rounded-full h-3 mb-3">
            <div className="bg-gradient-to-r from-emerald-500 to-green-500 h-3 rounded-full w-3/4 shadow-sm"></div>
          </div>
          <div className="flex justify-between items-center text-xs">
            <span className="text-emerald-600 dark:text-emerald-400">Target: $15,000</span>
            <span className="text-emerald-700 dark:text-emerald-300 font-medium">85.6%</span>
          </div>
        </div>
      </div>
    </div>
  );
};