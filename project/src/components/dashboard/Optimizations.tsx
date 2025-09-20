import React, { useState } from 'react';
import { Zap, Play, CheckCircle, XCircle, AlertTriangle, Clock, Loader2 } from 'lucide-react';
import { apiService } from '../../services/apiService';

export const Optimizations: React.FC = () => {
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});

  const handleExecuteAllSafe = async () => {
    setLoadingStates(prev => ({ ...prev, executeAllSafe: true }));
    try {
      await apiService.post('/api/optimizations/execute-all-safe');
      console.log('All safe optimizations executed successfully');
    } catch (error) {
      console.error('Failed to execute safe optimizations:', error);
    } finally {
      setLoadingStates(prev => ({ ...prev, executeAllSafe: false }));
    }
  };

  const handleApprovePending = async () => {
    setLoadingStates(prev => ({ ...prev, approvePending: true }));
    try {
      await apiService.post('/api/optimizations/approve-pending');
      console.log('Pending actions approved successfully');
    } catch (error) {
      console.error('Failed to approve pending actions:', error);
    } finally {
      setLoadingStates(prev => ({ ...prev, approvePending: false }));
    }
  };

  const handleReviewFailed = async () => {
    setLoadingStates(prev => ({ ...prev, reviewFailed: true }));
    try {
      await apiService.get('/api/optimizations/failed-executions');
      console.log('Failed executions reviewed successfully');
    } catch (error) {
      console.error('Failed to review failed executions:', error);
    } finally {
      setLoadingStates(prev => ({ ...prev, reviewFailed: false }));
    }
  };

  const handleExecuteOptimization = async (id: string) => {
    const key = `execute-${id}`;
    setLoadingStates(prev => ({ ...prev, [key]: true }));
    try {
      await apiService.post(`/api/optimizations/${id}/execute`);
      console.log(`Optimization ${id} executed successfully`);
    } catch (error) {
      console.error(`Failed to execute optimization ${id}:`, error);
    } finally {
      setLoadingStates(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleRetryOptimization = async (id: string) => {
    const key = `retry-${id}`;
    setLoadingStates(prev => ({ ...prev, [key]: true }));
    try {
      await apiService.post(`/api/optimizations/${id}/retry`);
      console.log(`Optimization ${id} retried successfully`);
    } catch (error) {
      console.error(`Failed to retry optimization ${id}:`, error);
    } finally {
      setLoadingStates(prev => ({ ...prev, [key]: false }));
    }
  };
  const optimizations = [
    {
      id: 1,
      name: 'Scale Down Development Instances',
      status: 'completed',
      startedAt: '2024-01-15 14:30',
      completedAt: '2024-01-15 14:45',
      savings: '$892',
      playbook: 'scale-down-dev-instances.yml',
      resources: 12,
      duration: '15 minutes'
    },
    {
      id: 2,
      name: 'Cleanup Unused EBS Volumes',
      status: 'running',
      startedAt: '2024-01-15 15:00',
      completedAt: null,
      savings: '$1,247',
      playbook: 'cleanup-unused-volumes.yml',
      resources: 47,
      duration: '8 minutes'
    },
    {
      id: 3,
      name: 'Optimize RDS Instance Sizing',
      status: 'pending',
      startedAt: null,
      completedAt: null,
      savings: '$1,234',
      playbook: 'optimize-rds-sizing.yml',
      resources: 5,
      duration: '25 minutes'
    },
    {
      id: 4,
      name: 'Remove Orphaned Load Balancers',
      status: 'failed',
      startedAt: '2024-01-15 13:15',
      completedAt: '2024-01-15 13:20',
      savings: '$156',
      playbook: 'remove-orphaned-elb.yml',
      resources: 3,
      duration: '5 minutes',
      error: 'Dependency check failed: Load balancer still has active targets'
    }
  ];

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle className="w-5 h-5 text-green-400" />;
      case 'running': return <Play className="w-5 h-5 text-blue-400 animate-pulse" />;
      case 'pending': return <Clock className="w-5 h-5 text-yellow-400" />;
      case 'failed': return <XCircle className="w-5 h-5 text-red-400" />;
      default: return <Clock className="w-5 h-5 text-slate-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-green-400 bg-green-400/10';
      case 'running': return 'text-blue-400 bg-blue-400/10';
      case 'pending': return 'text-yellow-400 bg-yellow-400/10';
      case 'failed': return 'text-red-400 bg-red-400/10';
      default: return 'text-slate-400 bg-slate-400/10';
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-16 h-16 bg-gradient-to-br from-yellow-500 to-orange-600 rounded-3xl flex items-center justify-center shadow-lg">
                <Zap className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-slate-800 via-yellow-600 to-orange-600 dark:from-white dark:via-yellow-300 dark:to-orange-300 bg-clip-text text-transparent">
                  Optimization Executions
                </h1>
                <p className="text-lg text-slate-600 dark:text-slate-300 mt-2">
                  Track automated cost optimization playbooks
                </p>
              </div>
            </div>
          </div>
          <div className="hidden lg:block">
            <div className="w-24 h-24 bg-gradient-to-br from-yellow-500 to-orange-600 rounded-3xl flex items-center justify-center shadow-lg">
              <Play className="w-12 h-12 text-white" />
            </div>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Total Executions</p>
              <p className="text-2xl font-bold text-white">{optimizations.length}</p>
            </div>
            <Zap className="w-8 h-8 text-yellow-400" />
          </div>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Completed</p>
              <p className="text-2xl font-bold text-green-400">
                {optimizations.filter(o => o.status === 'completed').length}
              </p>
            </div>
            <CheckCircle className="w-8 h-8 text-green-400" />
          </div>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Running</p>
              <p className="text-2xl font-bold text-blue-400">
                {optimizations.filter(o => o.status === 'running').length}
              </p>
            </div>
            <Play className="w-8 h-8 text-blue-400" />
          </div>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Total Savings</p>
              <p className="text-2xl font-bold text-green-400">$3,529</p>
            </div>
            <div className="w-8 h-8 text-green-400 flex items-center justify-center font-bold text-xl">$</div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-slate-800 rounded-xl p-6 mb-8">
        <h2 className="text-xl font-semibold text-white mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button 
            onClick={handleExecuteAllSafe}
            disabled={loadingStates.executeAllSafe}
            className="flex items-center space-x-3 p-4 bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loadingStates.executeAllSafe ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
            <span>Execute All Safe Optimizations</span>
          </button>
          <button 
            onClick={handleApprovePending}
            disabled={loadingStates.approvePending}
            className="flex items-center space-x-3 p-4 bg-green-600 rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loadingStates.approvePending ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle className="w-5 h-5" />}
            <span>Approve Pending Actions</span>
          </button>
          <button 
            onClick={handleReviewFailed}
            disabled={loadingStates.reviewFailed}
            className="flex items-center space-x-3 p-4 bg-orange-600 rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loadingStates.reviewFailed ? <Loader2 className="w-5 h-5 animate-spin" /> : <AlertTriangle className="w-5 h-5" />}
            <span>Review Failed Executions</span>
          </button>
        </div>
      </div>

      {/* Optimizations List */}
      <div className="space-y-4">
        {optimizations.map(optimization => (
          <div key={optimization.id} className="bg-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-4">
                {getStatusIcon(optimization.status)}
                <div>
                  <h3 className="text-xl font-semibold text-white">{optimization.name}</h3>
                  <p className="text-slate-400">
                    {optimization.resources} resources • Est. savings: ${optimization.savings}/month
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-4">
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(optimization.status)}`}>
                  {optimization.status.toUpperCase()}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div>
                <p className="text-slate-400 text-sm">Playbook</p>
                <code className="text-blue-400 font-mono text-sm">{optimization.playbook}</code>
              </div>
              <div>
                <p className="text-slate-400 text-sm">Duration</p>
                <p className="text-white">{optimization.duration}</p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">
                  {optimization.status === 'completed' ? 'Completed' : optimization.status === 'running' ? 'Started' : 'Scheduled'}
                </p>
                <p className="text-white">
                  {optimization.status === 'completed' && optimization.completedAt
                    ? optimization.completedAt
                    : optimization.startedAt || 'Pending'}
                </p>
              </div>
            </div>

            {optimization.error && (
              <div className="bg-red-900/20 border border-red-500/30 rounded-lg p-4 mb-4">
                <div className="flex items-center space-x-2 mb-2">
                  <XCircle className="w-5 h-5 text-red-400" />
                  <span className="text-red-400 font-medium">Execution Failed</span>
                </div>
                <p className="text-red-300 text-sm">{optimization.error}</p>
              </div>
            )}

            {optimization.status === 'running' && (
              <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Play className="w-5 h-5 text-blue-400 animate-pulse" />
                    <span className="text-blue-400 font-medium">Execution in Progress</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="w-32 bg-slate-700 rounded-full h-2">
                      <div className="bg-blue-400 h-2 rounded-full w-2/3"></div>
                    </div>
                    <span className="text-blue-400 text-sm">67%</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                {optimization.status === 'completed' && (
                  <div className="flex items-center space-x-2 text-green-400">
                    <CheckCircle className="w-4 h-4" />
                    <span className="text-sm">Savings achieved: ${optimization.savings}/month</span>
                  </div>
                )}
              </div>
              <div className="flex items-center space-x-2">
                <button className="px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors">
                  View Details
                </button>
                {optimization.status === 'pending' && (
                  <button 
                    onClick={() => handleExecuteOptimization(optimization.id.toString())}
                    disabled={loadingStates[`execute-${optimization.id}`]}
                    className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loadingStates[`execute-${optimization.id}`] && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Execute Now</span>
                  </button>
                )}
                {optimization.status === 'failed' && (
                  <button 
                    onClick={() => handleRetryOptimization(optimization.id.toString())}
                    disabled={loadingStates[`retry-${optimization.id}`]}
                    className="flex items-center space-x-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loadingStates[`retry-${optimization.id}`] && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Retry</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};