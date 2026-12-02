import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService';
import { RecommendationCard, RecommendationCardProps } from '../ui/RecommendationCard';
import { PageHeader } from '../ui/PageHeader';
import { formatUsd } from '../../utils/format';

// shortcut: these bulk actions have no backend endpoint yet; enable them once main.py implements them
const COMING_SOON = 'Coming soon: not connected to the backend yet';

// shortcut: sample figures, not from the backend; replace when real billing data is connected
const metrics = [
  { label: 'Monthly cost', value: '$23,847', change: -15.3, goodWhen: 'down' },
  { label: 'Active resources', value: '1,247', change: 2.1, goodWhen: 'neutral' },
  { label: 'Potential savings', value: '$8,923', change: 12.4, goodWhen: 'up', savings: true },
  { label: 'Optimization score', value: '87%', change: 5.2, goodWhen: 'up' },
] as const;

const providers = [
  { name: 'AWS', cost: 12347, resources: 647, utilization: 73, marker: 'bg-[#B7791F]' },
  { name: 'Azure', cost: 7892, resources: 389, utilization: 81, marker: 'bg-[#2F6FB5]' },
  { name: 'Google Cloud', cost: 3608, resources: 211, utilization: 69, marker: 'bg-[#1B8A8F]' },
];
const totalCost = providers.reduce((sum, p) => sum + p.cost, 0);

const deltaColor = (change: number, goodWhen: string) =>
  goodWhen === 'neutral' ? 'text-muted' : (change < 0) === (goodWhen === 'down') ? 'text-mint' : 'text-risk';

export const Overview: React.FC<{ onNavigate: (section: string) => void }> = ({ onNavigate }) => {
  const [topRecommendations, setTopRecommendations] = useState<RecommendationCardProps[]>([]);

  useEffect(() => {
    apiService.getRecommendations()
      .then((recs) => setTopRecommendations(recs
        .filter((r) => r.status === 'pending')
        .sort((x, y) => y.impact - x.impact)
        .slice(0, 3)
        .map((r) => ({
          id: r.id,
          title: r.title,
          impact: r.impact,
          confidence: r.confidence,
          type: r.priority === 'low' || r.priority === 'medium' ? r.priority : 'high',
        }))))
      .catch((error) => console.error('Failed to load recommendations:', error));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" description="What you spend, how well it's used, and the savings still open.">
        <span className="text-sm text-muted">Spend figures are sample data</span>
      </PageHeader>

      <dl className="panel grid grid-cols-2 divide-line max-lg:[&>div:nth-child(n+3)]:border-t max-lg:[&>div:nth-child(even)]:border-l lg:grid-cols-4 lg:divide-x">
        {metrics.map((m) => (
          <div key={m.label} className="border-line px-5 py-4">
            <dt className="text-sm text-muted">{m.label}</dt>
            <dd className={`mt-1 text-3xl font-semibold tracking-tight ${'savings' in m ? 'text-mint' : ''}`}>{m.value}</dd>
            <dd className={`mt-1 text-sm ${deltaColor(m.change, m.goodWhen)}`}>
              {m.change > 0 ? '+' : '−'}{Math.abs(m.change)}% vs last month
            </dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="providers-h" className="panel overflow-hidden">
        <h2 id="providers-h" className="px-5 pt-4 text-base font-semibold">Spend by provider</h2>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[640px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th pl-5" scope="col">Provider</th>
                <th className="th text-right" scope="col">Monthly cost</th>
                <th className="th w-56" scope="col">Share of spend</th>
                <th className="th text-right" scope="col">Resources</th>
                <th className="th w-56 pr-5" scope="col">Utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {providers.map((p) => {
                const share = Math.round((p.cost / totalCost) * 100);
                return (
                  <tr key={p.name}>
                    <th scope="row" className="td pl-5 text-left font-medium">
                      <span className="flex items-center gap-2.5">
                        <span className={`h-2.5 w-2.5 rounded-sm ${p.marker}`} aria-hidden="true" />
                        {p.name}
                      </span>
                    </th>
                    <td className="td text-right">{formatUsd(p.cost)}</td>
                    <td className="td"><Bar value={share} /></td>
                    <td className="td text-right">{p.resources.toLocaleString()}</td>
                    <td className="td pr-5"><Bar value={p.utilization} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="recs-h" className="panel">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 id="recs-h" className="text-base font-semibold">Biggest open savings</h2>
          <button onClick={() => onNavigate('recommendations')} className="btn btn-quiet">View all recommendations</button>
        </div>
        {topRecommendations.length > 0 ? (
          <ul className="divide-y divide-line border-t border-line">
            {topRecommendations.map((rec) => <RecommendationCard key={rec.id} {...rec} />)}
          </ul>
        ) : (
          <p className="border-t border-line px-5 py-6 text-sm text-muted">
            No open recommendations. Generate new ones from the Recommendations page.
          </p>
        )}
      </section>

      <section aria-labelledby="bulk-h" className="panel flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="bulk-h" className="text-base font-semibold">Bulk actions</h2>
          <p className="text-sm text-muted">{COMING_SOON}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {['Apply safe optimizations', 'Generate playbook', 'Review high-risk changes'].map((label) => (
            <button key={label} disabled title={COMING_SOON} className="btn btn-quiet">{label}</button>
          ))}
        </div>
      </section>
    </div>
  );
};

const Bar: React.FC<{ value: number }> = ({ value }) => (
  <div className="flex items-center gap-3">
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${value}%`}>
      <div className="bar-fill h-full rounded-full bg-ember" style={{ width: `${value}%` }} />
    </div>
    <span className="w-9 text-right text-sm">{value}%</span>
  </div>
);
