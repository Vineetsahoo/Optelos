import React from 'react';

interface CloudProviderCardProps {
  name: string;
  cost: string;
  resources: number;
  utilization: number;
  color: string;
}

export const CloudProviderCard: React.FC<CloudProviderCardProps> = ({
  name,
  cost,
  resources,
  utilization,
  color
}) => {
  return (
    <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-2xl p-6 border border-slate-200/50 dark:border-slate-700/50 hover:border-slate-300/50 dark:hover:border-slate-600/50 transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-[1.02] group">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-3">
          <div className={`w-6 h-6 rounded-2xl ${color} shadow-lg group-hover:shadow-xl transition-shadow`}></div>
          <h3 className="text-xl font-bold text-slate-800 dark:text-white">{name}</h3>
        </div>
        <div className="text-right">
          <span className="text-2xl font-bold bg-gradient-to-r from-emerald-600 to-green-600 bg-clip-text text-transparent">{cost}</span>
          <p className="text-xs text-slate-500 dark:text-slate-400">monthly</p>
        </div>
      </div>
      
      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 bg-slate-50/80 dark:bg-slate-700/50 rounded-xl">
          <span className="text-slate-600 dark:text-slate-400 font-medium">Resources</span>
          <span className="text-slate-800 dark:text-white font-bold">{resources.toLocaleString()}</span>
        </div>
        
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-slate-600 dark:text-slate-400 font-medium">Utilization</span>
            <span className="text-slate-800 dark:text-white font-bold">{utilization}%</span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-3 overflow-hidden">
            <div 
              className={`h-3 rounded-full ${color} shadow-sm transition-all duration-500 ease-out`}
              style={{ width: `${utilization}%` }}
            ></div>
          </div>
        </div>
      </div>
    </div>
  );
};