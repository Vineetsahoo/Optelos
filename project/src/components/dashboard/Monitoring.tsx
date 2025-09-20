import React, { useState } from 'react';
import { Monitor, TrendingUp, TrendingDown, Activity, Loader2 } from 'lucide-react';
import { apiService } from '../../services/apiService';

export const Monitoring: React.FC = () => {
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});

  const handleAlertAction = async (alertId: number, action: string) => {
    const key = `alert-${alertId}`;
    setLoadingStates(prev => ({ ...prev, [key]: true }));
    try {
      await apiService.post(`/api/alerts/${alertId}/action`, { action });
      console.log(`Alert ${alertId} action completed:`, action);
    } catch (error) {
      console.error(`Failed to handle alert action:`, error);
    } finally {
      setLoadingStates(prev => ({ ...prev, [key]: false }));
    }
  };
  const metrics = [
    {
      title: 'Cost Trend (30 days)',
      value: '$23,847',
      change: '-12.3%',
      trend: 'down',
      data: [28000, 27500, 26800, 25900, 25200, 24800, 24200, 23847]
    },
    {
      title: 'Resource Utilization',
      value: '67%',
      change: '+4.2%',
      trend: 'up',
      data: [65, 63, 68, 70, 72, 69, 66, 67]
    },
    {
      title: 'Optimization Score',
      value: '87',
      change: '+5.1%',
      trend: 'up',
      data: [82, 83, 85, 84, 86, 87, 86, 87]
    },
    {
      title: 'Monthly Savings',
      value: '$8,923',
      change: '+15.7%',
      trend: 'up',
      data: [7200, 7800, 8100, 8400, 8600, 8750, 8850, 8923]
    }
  ];

  const alerts = [
    {
      id: 1,
      type: 'warning',
      message: 'EC2 instance i-0x8f9a2b1c showing high costs with low utilization',
      timestamp: '2 minutes ago',
      action: 'Review Recommendation'
    },
    {
      id: 2,
      type: 'info',
      message: 'New optimization opportunity detected: Azure VM rightsizing',
      timestamp: '15 minutes ago',
      action: 'View Details'
    },
    {
      id: 3,
      type: 'success',
      message: 'Successfully applied optimization to 12 development instances',
      timestamp: '1 hour ago',
      action: 'View Report'
    }
  ];

  const recentActivity = [
    {
      id: 1,
      action: 'Applied optimization',
      target: 'Scale down dev instances',
      savings: '$892',
      timestamp: '2 hours ago',
      user: 'AI System'
    },
    {
      id: 2,
      action: 'Generated recommendation',
      target: 'RDS instance optimization',
      savings: '$1,234',
      timestamp: '4 hours ago',
      user: 'AI System'
    },
    {
      id: 3,
      action: 'Manual review completed',
      target: 'High-risk optimization',
      savings: '$2,340',
      timestamp: '6 hours ago',
      user: 'John Doe'
    }
  ];

  const MiniChart: React.FC<{ data: number[]; color: string }> = ({ data, color }) => {
    const max = Math.max(...data);
    const min = Math.min(...data);
    const range = max - min;
    
    return (
      <div className="w-24 h-12 relative">
        <svg className="w-full h-full" viewBox="0 0 100 50">
          <polyline
            points={data
              .map((value, index) => {
                const x = (index / (data.length - 1)) * 100;
                const y = 50 - ((value - min) / range) * 40;
                return `${x},${y}`;
              })
              .join(' ')}
            stroke={color}
            strokeWidth="2"
            fill="none"
            className="drop-shadow-sm"
          />
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-cyan-600 rounded-3xl flex items-center justify-center shadow-lg">
                <Monitor className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-slate-800 via-blue-600 to-cyan-600 dark:from-white dark:via-blue-300 dark:to-cyan-300 bg-clip-text text-transparent">
                  Continuous Monitoring
                </h1>
                <p className="text-lg text-slate-600 dark:text-slate-300 mt-2">
                  Real-time insights into your cloud cost optimization progress
                </p>
              </div>
            </div>
          </div>
          <div className="hidden lg:block">
            <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-cyan-600 rounded-3xl flex items-center justify-center shadow-lg">
              <Activity className="w-12 h-12 text-white" />
            </div>
          </div>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {metrics.map((metric, index) => (
          <div key={index} className="bg-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-slate-400 text-sm">{metric.title}</p>
                <p className="text-2xl font-bold text-white">{metric.value}</p>
              </div>
              <MiniChart 
                data={metric.data} 
                color={metric.trend === 'up' ? '#10B981' : '#3B82F6'} 
              />
            </div>
            <div className="flex items-center space-x-2">
              {metric.trend === 'up' ? (
                <TrendingUp className="w-4 h-4 text-green-400" />
              ) : (
                <TrendingDown className="w-4 h-4 text-green-400" />
              )}
              <span className={`text-sm font-medium ${metric.trend === 'up' ? 'text-green-400' : 'text-green-400'}`}>
                {metric.change}
              </span>
              <span className="text-slate-400 text-sm">vs last month</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Alerts */}
        <div className="bg-slate-800 rounded-xl p-6">
          <h2 className="text-xl font-semibold text-white mb-4">Smart Alerts</h2>
          <div className="space-y-4">
            {alerts.map(alert => (
              <div key={alert.id} className="flex items-start space-x-4 p-4 bg-slate-700 rounded-lg">
                <div className={`w-2 h-2 rounded-full mt-2 ${
                  alert.type === 'warning' ? 'bg-yellow-400' :
                  alert.type === 'info' ? 'bg-blue-400' : 'bg-green-400'
                }`}></div>
                <div className="flex-1">
                  <p className="text-white text-sm">{alert.message}</p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-slate-400 text-xs">{alert.timestamp}</span>
                    <button 
                      onClick={() => handleAlertAction(alert.id, alert.action)}
                      disabled={loadingStates[`alert-${alert.id}`]}
                      className="flex items-center space-x-1 text-blue-400 text-xs hover:text-blue-300 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loadingStates[`alert-${alert.id}`] && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>{alert.action}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-slate-800 rounded-xl p-6">
          <h2 className="text-xl font-semibold text-white mb-4">Recent Activity</h2>
          <div className="space-y-4">
            {recentActivity.map(activity => (
              <div key={activity.id} className="flex items-center space-x-4 p-4 bg-slate-700 rounded-lg">
                <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
                  <Activity className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-white text-sm font-medium">{activity.action}</p>
                    <span className="text-green-400 text-sm font-medium">{activity.savings}</span>
                  </div>
                  <p className="text-slate-400 text-xs">{activity.target}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-slate-500 text-xs">by {activity.user}</span>
                    <span className="text-slate-500 text-xs">{activity.timestamp}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Performance Overview */}
      <div className="mt-8 bg-slate-800 rounded-xl p-6">
        <h2 className="text-xl font-semibold text-white mb-4">Performance Overview</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="text-center p-4">
            <div className="w-24 h-24 mx-auto mb-4 relative">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="10"
                  fill="none"
                  className="text-slate-700"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="10"
                  fill="none"
                  strokeDasharray={`${87 * 2.51} ${100 * 2.51}`}
                  className="text-green-400"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-2xl font-bold text-white">87%</span>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-white mb-1">Optimization Score</h3>
            <p className="text-slate-400 text-sm">Overall efficiency rating</p>
          </div>

          <div className="text-center p-4">
            <div className="w-24 h-24 mx-auto mb-4 relative">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="10"
                  fill="none"
                  className="text-slate-700"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="10"
                  fill="none"
                  strokeDasharray={`${67 * 2.51} ${100 * 2.51}`}
                  className="text-blue-400"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-2xl font-bold text-white">67%</span>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-white mb-1">Avg. Utilization</h3>
            <p className="text-slate-400 text-sm">Resource usage efficiency</p>
          </div>

          <div className="text-center p-4">
            <div className="w-24 h-24 mx-auto mb-4 relative">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="10"
                  fill="none"
                  className="text-slate-700"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="10"
                  fill="none"
                  strokeDasharray={`${92 * 2.51} ${100 * 2.51}`}
                  className="text-purple-400"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-2xl font-bold text-white">92%</span>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-white mb-1">AI Confidence</h3>
            <p className="text-slate-400 text-sm">Recommendation accuracy</p>
          </div>
        </div>
      </div>
    </div>
  );
};