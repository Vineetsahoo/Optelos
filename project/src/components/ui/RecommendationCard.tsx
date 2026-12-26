import React from 'react';
import { formatUsd } from '../../utils/format';
import { Pill } from './Pill';
import { priorityTone } from './priorityTone';

export interface RecommendationCardProps {
  id?: string;
  title: string;
  impact: number;
  confidence: number;
  type: 'high' | 'medium' | 'low';
  // applying needs a reviewed dry run, so this only takes the person to where that happens
  onReview?: () => void;
}

export const RecommendationCard: React.FC<RecommendationCardProps> = ({ title, impact, confidence, type, onReview }) => {
  return (
    <li className="px-6 py-[18px]">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-display text-[17px] font-bold leading-snug">{title}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <Pill tone={priorityTone[type]}>{type[0].toUpperCase() + type.slice(1)} priority</Pill>
            <span>{confidence}% confidence</span>
          </div>
        </div>
        <p className="text-right">
          <span className="font-display text-2xl font-extrabold text-mint">{formatUsd(impact)}</span>
          <span className="block text-xs text-muted">saved per month</span>
        </p>
        <button onClick={onReview} aria-label={`Review ${title}`} className="btn btn-primary min-w-24">
          Review
        </button>
      </div>
    </li>
  );
};
