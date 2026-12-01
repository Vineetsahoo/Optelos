import React, { useState } from 'react';
import { ArrowRight, type LucideIcon, Loader2, CheckCircle } from 'lucide-react';
import { apiService } from '../../services/apiService';

interface RecommendationCardProps {
  id?: string;
  title: string;
  impact: string;
  confidence: number;
  type: 'high' | 'medium' | 'low';
  icon: LucideIcon;
  onApply?: (id: string) => void;
}

export const RecommendationCard: React.FC<RecommendationCardProps> = ({
  id,
  title,
  impact,
  confidence,
  type,
  icon: Icon,
  onApply
}) => {
  const [isApplying, setIsApplying] = useState(false);
  const [isApplied, setIsApplied] = useState(false);

  const getTypeColor = () => {
    switch (type) {
      case 'high': return 'border-red-500 bg-red-500/10';
      case 'medium': return 'border-yellow-500 bg-yellow-500/10';
      case 'low': return 'border-green-500 bg-green-500/10';
    }
  };

  const getTypeText = () => {
    switch (type) {
      case 'high': return 'text-red-400';
      case 'medium': return 'text-yellow-400';
      case 'low': return 'text-green-400';
    }
  };

  const handleApply = async () => {
    if (!id || isApplying || isApplied) return;

    try {
      setIsApplying(true);
      await apiService.applyRecommendation(id);
      setIsApplied(true);
      onApply?.(id);
      
      // Show success feedback for 3 seconds then reset
      setTimeout(() => {
        setIsApplied(false);
        setIsApplying(false);
      }, 3000);
    } catch (error) {
      console.error('Failed to apply recommendation:', error);
      setIsApplying(false);
      alert('Failed to apply recommendation. You may not have permission, or it was already applied.');
    }
  };

  return (
    <div className={`bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-2xl p-6 border-l-4 ${getTypeColor()} hover:bg-white/90 dark:hover:bg-slate-800/90 transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-[1.01] group`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4 flex-1">
          <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow">
            <Icon className="w-7 h-7 text-white" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-2">{title}</h3>
            <div className="flex flex-wrap items-center gap-3">
              <span className="bg-gradient-to-r from-emerald-600 to-green-600 bg-clip-text text-transparent font-bold text-lg">
                {impact}
              </span>
              <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${getTypeText()} bg-current bg-opacity-10`}>
                {type} Priority
              </span>
              <div className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-700 rounded-full px-3 py-1">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <span className="text-slate-600 dark:text-slate-400 text-sm font-medium">
                  {confidence}% confidence
                </span>
              </div>
            </div>
          </div>
        </div>
        <button 
          onClick={handleApply}
          disabled={isApplying || isApplied}
          className={`flex items-center space-x-2 px-6 py-3 rounded-2xl transition-all duration-300 font-semibold shadow-lg hover:shadow-xl transform hover:scale-105 group-hover:translate-x-1 ${
            isApplied 
              ? 'bg-gradient-to-r from-green-600 to-emerald-600 text-white'
              : isApplying
              ? 'bg-gradient-to-r from-gray-400 to-gray-500 text-white cursor-not-allowed'
              : 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700'
          }`}
        >
          {isApplying && <Loader2 className="w-4 h-4 animate-spin" />}
          {isApplied && <CheckCircle className="w-4 h-4" />}
          <span>
            {isApplied ? 'Applied' : isApplying ? 'Applying...' : 'Apply'}
          </span>
          {!isApplying && !isApplied && (
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          )}
        </button>
      </div>
    </div>
  );
};