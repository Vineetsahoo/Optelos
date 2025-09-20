import React, { useState } from 'react';
import { TrendingUp, BarChart3, PieChart, Calendar } from 'lucide-react';

export const Analytics: React.FC = () => {
  const [timeRange, setTimeRange] = useState('30d');

  const costData = [
    { month: 'Jan', aws: 12000, azure: 8000, gcp: 4000 },
    { month: 'Feb', aws: 11500, azure: 7800, gcp: 3900 },
    { month: 'Mar', aws: 11200, azure: 7600, gcp: 3800 },
    { month: 'Apr', aws: 10800, azure: 7400, gcp: 3600 },
    { month: 'May', aws: 10500, azure: 7200, gcp: 3500 },
    { month: 'Jun', aws: 10200, azure: 7000, gcp: 3400 }
  ];

  const utilizationData = [
    { service: 'EC2 Instances', utilization: 65, cost: 8500 },
    { service: 'RDS Databases', utilization: 78, cost: 3200 },
    { service: 'EBS Volumes', utilization: 45, cost: 1800 },
    { service: 'Load Balancers', utilization: 89, cost: 1200 },
    { service: 'Lambda Functions', utilization: 12, cost: 800 }
  ];

  const savingsData = [
    { category: 'Rightsizing', amount: 3240, percentage: 36 },
    { category: 'Unused Resources', amount: 2850, percentage: 32 },
    { category: 'Storage Optimization', amount: 1890, percentage: 21 },
    { category: 'Reserved Instances', amount: 980, percentage: 11 }
  ];

  return (
    <div className="space-y-8">
      <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-16 h-16 bg-gradient-to-br from-green-500 to-emerald-600 rounded-3xl flex items-center justify-center shadow-lg">
                <TrendingUp className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-slate-800 via-green-600 to-emerald-600 dark:from-white dark:via-green-300 dark:to-emerald-300 bg-clip-text text-transparent">
                  Cost Analytics
                </h1>
                <p className="text-lg text-slate-600 dark:text-slate-300 mt-2">
                  Deep insights into your cloud spending patterns
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <div className="hidden lg:block">
              <div className="w-24 h-24 bg-gradient-to-br from-green-500 to-emerald-600 rounded-3xl flex items-center justify-center shadow-lg">
                <BarChart3 className="w-12 h-12 text-white" />
              </div>
            </div>
            <div className="flex items-center space-x-3 bg-white/60 dark:bg-slate-700/60 backdrop-blur-lg rounded-2xl p-4 border border-slate-200/50 dark:border-slate-600/50">
              <Calendar className="w-5 h-5 text-slate-600 dark:text-slate-400" />
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                className="bg-transparent border-none text-slate-800 dark:text-white focus:outline-none font-medium"
              >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 3 months</option>
              <option value="1y">Last year</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-400 text-sm">Total Spend</span>
            <BarChart3 className="w-5 h-5 text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-white">$142,847</p>
          <p className="text-green-400 text-sm">-12.3% vs last period</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-400 text-sm">Avg Daily Cost</span>
            <TrendingUp className="w-5 h-5 text-green-400" />
          </div>
          <p className="text-2xl font-bold text-white">$4,761</p>
          <p className="text-green-400 text-sm">-8.7% vs last period</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-400 text-sm">Total Savings</span>
            <div className="w-5 h-5 text-green-400 flex items-center justify-center font-bold">$</div>
          </div>
          <p className="text-2xl font-bold text-green-400">$8,960</p>
          <p className="text-green-400 text-sm">+24.1% vs last period</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-400 text-sm">Cost Per Resource</span>
            <PieChart className="w-5 h-5 text-purple-400" />
          </div>
          <p className="text-2xl font-bold text-white">$114</p>
          <p className="text-red-400 text-sm">+3.2% vs last period</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        {/* Cost Trends Chart */}
        <div className="bg-slate-800 rounded-xl p-6">
          <h2 className="text-xl font-semibold text-white mb-4">Multi-Cloud Cost Trends</h2>
          <div className="space-y-4">
            {/* Chart placeholder - simplified visualization */}
            <div className="h-64 bg-slate-700 rounded-lg p-4 flex items-end justify-between space-x-2">
              {costData.map((data, index) => (
                <div key={index} className="flex-1 flex flex-col items-center space-y-2">
                  <div className="flex flex-col space-y-1 w-full">
                    <div 
                      className="bg-orange-500 rounded-t-sm"
                      style={{ height: `${(data.aws / 15000) * 120}px` }}
                    ></div>
                    <div 
                      className="bg-blue-500"
                      style={{ height: `${(data.azure / 15000) * 120}px` }}
                    ></div>
                    <div 
                      className="bg-green-500 rounded-b-sm"
                      style={{ height: `${(data.gcp / 15000) * 120}px` }}
                    ></div>
                  </div>
                  <span className="text-slate-400 text-xs">{data.month}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-center space-x-6">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 bg-orange-500 rounded"></div>
                <span className="text-slate-400 text-sm">AWS</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 bg-blue-500 rounded"></div>
                <span className="text-slate-400 text-sm">Azure</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 bg-green-500 rounded"></div>
                <span className="text-slate-400 text-sm">GCP</span>
              </div>
            </div>
          </div>
        </div>

        {/* Service Utilization */}
        <div className="bg-slate-800 rounded-xl p-6">
          <h2 className="text-xl font-semibold text-white mb-4">Service Utilization vs Cost</h2>
          <div className="space-y-4">
            {utilizationData.map((service, index) => (
              <div key={index} className="flex items-center space-x-4">
                <div className="w-32">
                  <p className="text-white text-sm font-medium">{service.service}</p>
                  <p className="text-slate-400 text-xs">${service.cost}/month</p>
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-slate-400 text-xs">Utilization</span>
                    <span className="text-white text-xs">{service.utilization}%</span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        service.utilization >= 80 ? 'bg-green-400' :
                        service.utilization >= 50 ? 'bg-yellow-400' : 'bg-red-400'
                      }`}
                      style={{ width: `${service.utilization}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Savings Breakdown */}
      <div className="bg-slate-800 rounded-xl p-6 mb-8">
        <h2 className="text-xl font-semibold text-white mb-4">Savings Breakdown</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            {savingsData.map((item, index) => (
              <div key={index} className="flex items-center justify-between p-4 bg-slate-700 rounded-lg">
                <div>
                  <p className="text-white font-medium">{item.category}</p>
                  <p className="text-slate-400 text-sm">{item.percentage}% of total savings</p>
                </div>
                <div className="text-right">
                  <p className="text-green-400 font-bold">${item.amount}</p>
                  <p className="text-slate-400 text-sm">per month</p>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-center">
            <div className="relative w-48 h-48">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                {savingsData.map((item, index) => {
                  const startAngle = savingsData.slice(0, index).reduce((sum, prev) => sum + (prev.percentage / 100) * 360, 0);
                  const endAngle = startAngle + (item.percentage / 100) * 360;
                  const largeArcFlag = item.percentage > 50 ? 1 : 0;
                  
                  const x1 = 50 + 40 * Math.cos((startAngle * Math.PI) / 180);
                  const y1 = 50 + 40 * Math.sin((startAngle * Math.PI) / 180);
                  const x2 = 50 + 40 * Math.cos((endAngle * Math.PI) / 180);
                  const y2 = 50 + 40 * Math.sin((endAngle * Math.PI) / 180);

                  const colors = ['#F59E0B', '#3B82F6', '#10B981', '#8B5CF6'];
                  
                  return (
                    <path
                      key={index}
                      d={`M 50 50 L ${x1} ${y1} A 40 40 0 ${largeArcFlag} 1 ${x2} ${y2} Z`}
                      fill={colors[index]}
                      className="hover:opacity-80 transition-opacity"
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <p className="text-2xl font-bold text-green-400">$8,960</p>
                  <p className="text-slate-400 text-sm">Monthly</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Forecast */}
      <div className="bg-slate-800 rounded-xl p-6">
        <h2 className="text-xl font-semibold text-white mb-4">Cost Forecast</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="text-center p-4">
            <p className="text-slate-400 text-sm mb-2">Next 30 Days</p>
            <p className="text-2xl font-bold text-white">$22,350</p>
            <p className="text-green-400 text-sm">-6.3% projected savings</p>
          </div>
          <div className="text-center p-4">
            <p className="text-slate-400 text-sm mb-2">Next 90 Days</p>
            <p className="text-2xl font-bold text-white">$65,200</p>
            <p className="text-green-400 text-sm">-8.1% projected savings</p>
          </div>
          <div className="text-center p-4">
            <p className="text-slate-400 text-sm mb-2">Annual Projection</p>
            <p className="text-2xl font-bold text-white">$258,400</p>
            <p className="text-green-400 text-sm">-11.2% projected savings</p>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};