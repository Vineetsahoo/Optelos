import React from 'react';
import { Overview } from './dashboard/Overview';
import { CloudInventory } from './dashboard/CloudInventory';
import { AIRecommendations } from './dashboard/AIRecommendations';
import { Optimizations } from './dashboard/Optimizations';
import { Monitoring } from './dashboard/Monitoring';
import { Analytics } from './dashboard/Analytics';
import { Playbooks } from './dashboard/Playbooks';
import { Settings } from './dashboard/Settings';

interface CloudDashboardProps {
  activeSection: string;
}

export const CloudDashboard: React.FC<CloudDashboardProps> = ({ activeSection }) => {
  const renderContent = () => {
    switch (activeSection) {
      case 'dashboard':
        return <Overview />;
      case 'inventory':
        return <CloudInventory />;
      case 'recommendations':
        return <AIRecommendations />;
      case 'optimizations':
        return <Optimizations />;
      case 'monitoring':
        return <Monitoring />;
      case 'analytics':
        return <Analytics />;
      case 'playbooks':
        return <Playbooks />;
      case 'settings':
        return <Settings />;
      default:
        return <Overview />;
    }
  };

  return (
    <div className="h-screen overflow-y-auto bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900">
      <div className="min-h-full p-6">
        {renderContent()}
      </div>
    </div>
  );
};