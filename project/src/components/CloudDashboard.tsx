import React from 'react';
import { Overview } from './dashboard/Overview';
import { CloudInventory } from './dashboard/CloudInventory';
import { AIRecommendations } from './dashboard/AIRecommendations';
import { Optimizations } from './dashboard/Optimizations';
import { Monitoring } from './dashboard/Monitoring';
import { Analytics } from './dashboard/Analytics';
import { Playbooks } from './dashboard/Playbooks';
import { Settings } from './dashboard/Settings';
import { User } from '../types';

interface CloudDashboardProps {
  activeSection: string;
  onSectionChange: (section: string) => void;
  currentUser?: User | null;
  onUserChange: (user: User) => void;
}

export const CloudDashboard: React.FC<CloudDashboardProps> = ({ activeSection, onSectionChange, currentUser, onUserChange }) => {
  switch (activeSection) {
    case 'inventory': return <CloudInventory />;
    case 'recommendations': return <AIRecommendations />;
    case 'optimizations': return <Optimizations />;
    case 'monitoring': return <Monitoring />;
    case 'analytics': return <Analytics />;
    case 'playbooks': return <Playbooks />;
    case 'settings': return <Settings currentUser={currentUser} onUserChange={onUserChange} />;
    default: return <Overview onNavigate={onSectionChange} />;
  }
};
