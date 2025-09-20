import React from 'react';
import { TrendingUp, TrendingDown, type LucideIcon as LucideIconType } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string;
  change: string;
  icon: LucideIconType;
  trend: 'up' | 'down';
}

export const MetricCard: React.FC<MetricCardProps> = ({ 
  title, 
  value, 
  change, 
  icon: Icon, 
  trend 
}) => {
  const isPositive = trend === 'up' && !change.includes('-') || 
                    trend === 'down' && change.includes('-');

  return (
    <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-2xl p-6 border border-slate-200/50 dark:border-slate-700/50 hover:border-slate-300/50 dark:hover:border-slate-600/50 transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-[1.02] group">
      <div className="flex items-center justify-between mb-6">
        <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow">
          <Icon className="w-7 h-7 text-white" />
        </div>
        <div className="flex items-center space-x-2 bg-slate-50/80 dark:bg-slate-700/50 rounded-full px-3 py-2">
          {trend === 'up' ? (
            <TrendingUp className={`w-4 h-4 ${isPositive ? 'text-emerald-500' : 'text-red-500'}`} />
          ) : (
            <TrendingDown className={`w-4 h-4 ${isPositive ? 'text-emerald-500' : 'text-red-500'}`} />
          )}
          <span className={`text-sm font-semibold ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
            {change}
          </span>
        </div>
      </div>
      <div>
        <h3 className="text-slate-600 dark:text-slate-400 text-sm font-medium uppercase tracking-wide mb-2">{title}</h3>
        <p className="text-3xl font-bold text-slate-800 dark:text-white">{value}</p>
      </div>
    </div>
  );
};