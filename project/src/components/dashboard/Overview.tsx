import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService';
import { 
  TrendingDown, 
  Server, 
  Database, 
  HardDrive,
  DollarSign,
  Zap,
  AlertTriangle,
  CheckCircle,
  FileText
} from 'lucide-react';
import { MetricCard } from '../ui/MetricCard';
import { CloudProviderCard } from '../ui/CloudProviderCard';
import { RecommendationCard } from '../ui/RecommendationCard';

// shortcut: these quick actions have no backend endpoint yet; enable them once main.py implements them
const COMING_SOON = 'Coming soon: not connected to the backend yet';

export const Overview: React.FC = () => {
  const metrics = [
    {
      title: 'Monthly Cost',
      value: '$23,847',
      change: '-15.3%',
      icon: DollarSign,
      trend: 'down' as const
    },
    {
      title: 'Active Resources',
      value: '1,247',
      change: '+2.1%',
      icon: Server,
      trend: 'up' as const
    },
    {
      title: 'Potential Savings',
      value: '$8,923',
      change: '+12.4%',
      icon: TrendingDown,
      trend: 'up' as const
    },
    {
      title: 'Optimization Score',
      value: '87%',
      change: '+5.2%',
      icon: Zap,
      trend: 'up' as const
    }
  ];

  const cloudProviders = [
    { name: 'AWS', cost: '$12,347', resources: 647, utilization: 73, color: 'bg-orange-500' },
    { name: 'Azure', cost: '$7,892', resources: 389, utilization: 81, color: 'bg-blue-500' },
    { name: 'GCP', cost: '$3,608', resources: 211, utilization: 69, color: 'bg-green-500' }
  ];

  const [topRecommendations, setTopRecommendations] = useState<React.ComponentProps<typeof RecommendationCard>[]>([]);

  useEffect(() => {
    apiService.getRecommendations()
      .then((recs) => setTopRecommendations(recs
        .filter((r) => r.status === 'pending')
        .sort((x, y) => y.impact - x.impact)
        .slice(0, 3)
        .map((r) => ({
          id: r.id,
          title: r.title,
          impact: `$${r.impact.toLocaleString()}/month`,
          confidence: r.confidence,
          type: r.priority === 'low' || r.priority === 'medium' ? r.priority : 'high' as const,
          icon: r.category === 'storage' ? HardDrive : r.category === 'database' ? Database : Server,
        }))))
      .catch((error) => console.error('Failed to load recommendations:', error));
  }, []);

  return (
    <div className="space-y-8">
      <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-slate-800 via-blue-700 to-purple-600 dark:from-white dark:via-blue-300 dark:to-purple-300 bg-clip-text text-transparent mb-3">
              Cloud Cost Optimization Dashboard
            </h1>
            <p className="text-lg text-slate-600 dark:text-slate-300">AI-powered insights to optimize your cloud infrastructure costs</p>
          </div>
          <div className="hidden lg:block">
            <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-3xl flex items-center justify-center shadow-lg">
              <Zap className="w-12 h-12 text-white" />
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {metrics.map((metric, index) => (
          <MetricCard key={index} {...metric} />
        ))}
      </div>

      {/* Cloud Providers */}
      <div className="bg-white/60 dark:bg-slate-800/60 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-3">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-xl flex items-center justify-center">
            <Server className="w-4 h-4 text-white" />
          </div>
          Multi-Cloud Overview
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {cloudProviders.map((provider, index) => (
            <CloudProviderCard key={index} {...provider} />
          ))}
        </div>
      </div>

      {/* Top Recommendations */}
      <div className="bg-white/60 dark:bg-slate-800/60 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-purple-500 to-pink-500 rounded-xl flex items-center justify-center">
              <Zap className="w-4 h-4 text-white" />
            </div>
            Top AI Recommendations
          </h2>
          <button className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-2xl hover:from-blue-700 hover:to-purple-700 transition-all duration-300 font-semibold shadow-lg hover:shadow-xl transform hover:scale-105">
            View All Recommendations
          </button>
        </div>
        <div className="space-y-4">
          {topRecommendations.map((rec, index) => (
            <RecommendationCard key={rec.id ?? index} {...rec} />
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 dark:from-slate-800/60 dark:to-slate-900/60 backdrop-blur-lg rounded-3xl p-8 border border-slate-700/50 shadow-xl">
        <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-3">
          <div className="w-8 h-8 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-xl flex items-center justify-center">
            <CheckCircle className="w-4 h-4 text-white" />
          </div>
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <button 
            disabled
            title={COMING_SOON}
            className="group flex items-center space-x-3 p-6 bg-gradient-to-r from-emerald-600 to-green-600 rounded-2xl hover:from-emerald-700 hover:to-green-700 transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center group-hover:bg-white/30 transition-colors">
              <CheckCircle className="w-5 h-5 text-white" />
            </div>
            <span className="font-semibold text-white">Apply Safe Optimizations</span>
          </button>
          <button 
            disabled
            title={COMING_SOON}
            className="group flex items-center space-x-3 p-6 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center group-hover:bg-white/30 transition-colors">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <span className="font-semibold text-white">Generate Ansible Playbook</span>
          </button>
          <button 
            disabled
            title={COMING_SOON}
            className="group flex items-center space-x-3 p-6 bg-gradient-to-r from-orange-600 to-red-600 rounded-2xl hover:from-orange-700 hover:to-red-700 transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center group-hover:bg-white/30 transition-colors">
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>
            <span className="font-semibold text-white">Review High-Risk Changes</span>
          </button>
        </div>
      </div>
    </div>
  );
};