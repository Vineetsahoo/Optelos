import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { apiService } from '../../services/apiService';
import { formatUsd } from '../../utils/format';

export interface RecommendationCardProps {
  id?: string;
  title: string;
  impact: number;
  confidence: number;
  type: 'high' | 'medium' | 'low';
  onApply?: (id: string) => void;
}

const priorityStyle = {
  high: 'bg-risk/15 text-risk',
  medium: 'bg-warn/15 text-warn',
  low: 'bg-mint/10 text-mint',
};

export const RecommendationCard: React.FC<RecommendationCardProps> = ({ id, title, impact, confidence, type, onApply }) => {
  const [status, setStatus] = useState<'idle' | 'applying' | 'applied'>('idle');
  const [error, setError] = useState('');

  const handleApply = async () => {
    if (!id || status !== 'idle') return;
    setStatus('applying');
    setError('');
    try {
      await apiService.applyRecommendation(id);
      setStatus('applied');
      onApply?.(id);
    } catch (err) {
      console.error('Failed to apply recommendation:', err);
      setStatus('idle');
      setError("Couldn't apply. Your role may not allow this, or it was already applied.");
    }
  };

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="font-medium">{title}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${priorityStyle[type]}`}>
              {type[0].toUpperCase() + type.slice(1)} priority
            </span>
            <span>{confidence}% confidence</span>
          </div>
        </div>
        <p className="text-right">
          <span className="text-lg font-semibold text-mint">{formatUsd(impact)}</span>
          <span className="block text-xs text-muted">saved per month</span>
        </p>
        <button onClick={handleApply} disabled={status !== 'idle'} className="btn btn-primary min-w-24">
          {status === 'applied' && <Check className="h-4 w-4" aria-hidden="true" />}
          {status === 'applied' ? 'Applied' : status === 'applying' ? 'Applying…' : 'Apply'}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-risk">{error}</p>}
    </li>
  );
};
