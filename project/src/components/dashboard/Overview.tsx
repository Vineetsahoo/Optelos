import React, { useState } from 'react';
import { 
  TrendingDown, 
  Server, 
  Database, 
  HardDrive,
  DollarSign,
  Zap,
  AlertTriangle,
  CheckCircle,
  Loader2,
  FileText
} from 'lucide-react';
import { MetricCard } from '../ui/MetricCard';
import { CloudProviderCard } from '../ui/CloudProviderCard';
import { RecommendationCard } from '../ui/RecommendationCard';
import { apiService } from '../../services/apiService';

interface OverviewProps {
  onSectionChange?: (section: string) => void;
}

export const Overview: React.FC<OverviewProps> = ({ onSectionChange }) => {
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});

  const handleApplySafeOptimizations = async () => {
    setLoadingStates(prev => ({ ...prev, applySafe: true }));
    try {
      const response = await apiService.post('/optimizations/apply-safe');
      console.log('Safe optimizations applied successfully:', response);
      // Optional: Add success notification or navigate to another section
      if (onSectionChange) {
        onSectionChange('optimizations');
      }
    } catch (error) {
      console.error('Error applying safe optimizations:', error);
    } finally {
      setLoadingStates(prev => ({ ...prev, applySafe: false }));
    }
  };

  const handleGeneratePlaybook = async () => {
    setLoadingStates(prev => ({ ...prev, generatePlaybook: true }));
    try {
      const response = await apiService.post('/api/playbooks/generate');
      console.log('Playbook generated successfully:', response);
      // Optional: Navigate to playbooks section
      if (onSectionChange) {
        onSectionChange('playbooks');
      }
    } catch (error) {
      console.error('Error generating playbook:', error);
    } finally {
      setLoadingStates(prev => ({ ...prev, generatePlaybook: false }));
    }
  };

  const handleReviewHighRisk = async () => {
    setLoadingStates(prev => ({ ...prev, reviewHighRisk: true }));
    try {
      const response = await apiService.get('/api/analytics/high-risk-resources');
      console.log('High-risk analysis completed:', response);
      // Optional: Navigate to analytics section
      if (onSectionChange) {
        onSectionChange('analytics');
      }
    } catch (error) {
      console.error('Error reviewing high-risk resources:', error);
    } finally {
      setLoadingStates(prev => ({ ...prev, reviewHighRisk: false }));
    }
  };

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

  const topRecommendations = [
    {
      title: 'Scale Down Underutilized EC2 Instances',
      impact: '$2,340/month',
      confidence: 94,
      type: 'high' as const,
      icon: Server
    },
    {
      title: 'Delete Unused Storage Volumes',
      impact: '$1,847/month',
      confidence: 98,
      type: 'high' as const,
      icon: HardDrive
    },
    {
      title: 'Optimize Database Instance Sizing',
      impact: '$1,234/month',
      confidence: 87,
      type: 'medium' as const,
      icon: Database
    }
  ];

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
            <RecommendationCard key={index} {...rec} />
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
            onClick={handleApplySafeOptimizations}
            disabled={loadingStates.applySafe}
            className="group flex items-center space-x-3 p-6 bg-gradient-to-r from-emerald-600 to-green-600 rounded-2xl hover:from-emerald-700 hover:to-green-700 transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center group-hover:bg-white/30 transition-colors">
              {loadingStates.applySafe ? (
                <Loader2 className="w-5 h-5 text-white animate-spin" />
              ) : (
                <CheckCircle className="w-5 h-5 text-white" />
              )}
            </div>
            <span className="font-semibold text-white">Apply Safe Optimizations</span>
          </button>
          <button 
            onClick={handleGeneratePlaybook}
            disabled={loadingStates.generatePlaybook}
            className="group flex items-center space-x-3 p-6 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center group-hover:bg-white/30 transition-colors">
              {loadingStates.generatePlaybook ? (
                <Loader2 className="w-5 h-5 text-white animate-spin" />
              ) : (
                <FileText className="w-5 h-5 text-white" />
              )}
            </div>
            <span className="font-semibold text-white">Generate Ansible Playbook</span>
          </button>
          <button 
            onClick={handleReviewHighRisk}
            disabled={loadingStates.reviewHighRisk}
            className="group flex items-center space-x-3 p-6 bg-gradient-to-r from-orange-600 to-red-600 rounded-2xl hover:from-orange-700 hover:to-red-700 transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center group-hover:bg-white/30 transition-colors">
              {loadingStates.reviewHighRisk ? (
                <Loader2 className="w-5 h-5 text-white animate-spin" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-white" />
              )}
            </div>
            <span className="font-semibold text-white">Review High-Risk Changes</span>
          </button>
        </div>
      </div>
    </div>
  );
};