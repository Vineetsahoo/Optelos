import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService';
import { RecommendationCard, RecommendationCardProps } from '../ui/RecommendationCard';
import { PageHeader } from '../ui/PageHeader';
import { CountUp } from '../ui/CountUp';
import { EmptyState } from '../ui/EmptyState';
import { Ring } from '../ui/Ring';
import { Skeleton } from '../ui/Skeleton';
import { formatUsd } from '../../utils/format';

// shortcut: these bulk actions have no backend endpoint yet; enable them once main.py implements them
const COMING_SOON = 'Coming soon: not connected to the backend yet';

interface OverviewData {
  total_monthly_cost: number;
  total_resources: number;
  pending_recommendations: number;
  potential_monthly_savings: number;
  optimization_score: number;
  recent_alerts: number;
  provider_breakdown: Record<string, { count: number; cost: number; utilization: number }>;
}

const providerLabel: Record<string, string> = { aws: 'AWS', azure: 'Azure', gcp: 'Google Cloud' };
const providerMarker: Record<string, string> = { aws: 'bg-[#B7791F]', azure: 'bg-[#2F6FB5]', gcp: 'bg-[#1B8A8F]' };

export const Overview: React.FC<{ onNavigate: (section: string) => void }> = ({ onNavigate }) => {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState('');
  const [topRecommendations, setTopRecommendations] = useState<RecommendationCardProps[]>([]);

  useEffect(() => {
    apiService.getDashboardOverview()
      .then((d) => setData(d as OverviewData))
      .catch(() => setError("Couldn't load the overview. Check that the backend is running, then reload."));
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

  const providers = Object.entries(data?.provider_breakdown ?? {}).sort(([, a], [, b]) => b.cost - a.cost);
  const totalCost = data?.total_monthly_cost || 1;

  return (
    <div className="stagger space-y-6">
      <PageHeader title="Overview" description="What you spend, how well it's used, and the savings still open.">
        <span className="text-sm text-muted">Sample data from the demo backend</span>
      </PageHeader>

      {error && <p role="alert" className="rounded-md bg-risk/15 px-3 py-2 text-sm text-risk">{error}</p>}

      <div className="panel grid grid-cols-2 divide-line max-lg:[&>div:nth-child(n+3)]:border-t max-lg:[&>div:nth-child(even)]:border-l lg:grid-cols-4 lg:divide-x">
        {!data ? (
          [0, 1, 2, 3].map((i) => (
            <div key={i} className="border-line px-5 py-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-3 h-8 w-28" />
              <Skeleton className="mt-3 h-4 w-32" />
              {i === 0 && <span role="status" className="sr-only">Loading…</span>}
            </div>
          ))
        ) : (
          <>
            <Tile label="Monthly cost" note={`across ${providers.length} provider${providers.length === 1 ? '' : 's'}`}>
              <CountUp value={data.total_monthly_cost} format={formatUsd} />
            </Tile>
            <Tile label="Active resources" note={`${data.recent_alerts} open alert${data.recent_alerts === 1 ? '' : 's'}`}>
              <CountUp value={data.total_resources} format={(n) => Math.round(n).toLocaleString()} />
            </Tile>
            <Tile label="Potential savings" accent="text-mint" note={`${data.pending_recommendations} recommendation${data.pending_recommendations === 1 ? '' : 's'} waiting`}>
              <CountUp value={data.potential_monthly_savings} format={formatUsd} />
            </Tile>
            <Tile
              label="Optimization score"
              note="of identified savings applied"
              icon={<Ring value={data.optimization_score} label={`${Math.round(data.optimization_score)} percent of identified savings applied`} className="h-12 w-12 text-ember" />}
            >
              <CountUp value={data.optimization_score} format={(n) => `${Math.round(n)}%`} />
            </Tile>
          </>
        )}
      </div>

      <section aria-labelledby="providers-h" className="panel overflow-hidden">
        <h2 id="providers-h" className="px-5 pt-4 font-display text-base font-semibold">Spend by provider</h2>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[640px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th pl-5" scope="col">Provider</th>
                <th className="th text-right" scope="col">Monthly cost</th>
                <th className="th w-56" scope="col">Share of spend</th>
                <th className="th text-right" scope="col">Resources</th>
                <th className="th w-56 pr-5" scope="col">Average utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {!data && [0, 1, 2].map((i) => (
                <tr key={i}><td colSpan={5} className="px-5 py-3"><Skeleton className="h-5 w-full" /></td></tr>
              ))}
              {providers.map(([key, p]) => (
                <tr key={key}>
                  <th scope="row" className="td pl-5 text-left font-medium">
                    <span className="flex items-center gap-2.5">
                      <span className={`h-2.5 w-2.5 rounded-sm ${providerMarker[key] ?? 'bg-muted'}`} aria-hidden="true" />
                      {providerLabel[key] ?? key}
                    </span>
                  </th>
                  <td className="td text-right">{formatUsd(p.cost)}</td>
                  <td className="td"><Bar value={Math.round((p.cost / totalCost) * 100)} /></td>
                  <td className="td text-right">{p.count.toLocaleString()}</td>
                  <td className="td pr-5"><Bar value={Math.round(p.utilization)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="recs-h" className="panel">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 id="recs-h" className="font-display text-base font-semibold">Biggest open savings</h2>
          <button onClick={() => onNavigate('recommendations')} className="btn btn-quiet">View all recommendations</button>
        </div>
        {topRecommendations.length > 0 ? (
          <ul className="divide-y divide-line border-t border-line">
            {topRecommendations.map((rec) => <RecommendationCard key={rec.id} {...rec} />)}
          </ul>
        ) : (
          <div className="border-t border-line">
            <EmptyState title="No open recommendations" hint="Generate new ones from the Recommendations page." />
          </div>
        )}
      </section>

      <section aria-labelledby="bulk-h" className="panel flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="bulk-h" className="font-display text-base font-semibold">Bulk actions</h2>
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

const Tile: React.FC<{ label: string; note: string; accent?: string; icon?: React.ReactNode; children: React.ReactNode }> = ({ label, note, accent = '', icon, children }) => (
  <dl className="border-line px-5 py-4">
    <dt className="text-sm text-muted">{label}</dt>
    <dd className="mt-1 flex items-center gap-3">
      <span className={`font-display text-4xl font-bold tracking-tight ${accent}`}>{children}</span>
      {icon}
    </dd>
    <dd className="mt-1 text-sm text-muted">{note}</dd>
  </dl>
);

const Bar: React.FC<{ value: number }> = ({ value }) => (
  <div className="flex items-center gap-3">
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${value}%`}>
      <div className="bar-fill h-full rounded-full bg-ember" style={{ width: `${value}%` }} />
    </div>
    <span className="w-9 text-right text-sm">{value}%</span>
  </div>
);
