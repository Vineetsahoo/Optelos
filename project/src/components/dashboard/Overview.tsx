import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService';
import { RecommendationCard, RecommendationCardProps } from '../ui/RecommendationCard';
import { PageHeader } from '../ui/PageHeader';
import { CountUp } from '../ui/CountUp';
import { EmptyState } from '../ui/EmptyState';
import { Ring } from '../ui/Ring';
import { Pill } from '../ui/Pill';
import { Skeleton } from '../ui/Skeleton';
import { formatUsd } from '../../utils/format';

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

  const names = providers.map(([k]) => providerLabel[k] ?? k);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
  const waiting = data?.pending_recommendations ?? 0;
  const savings = data?.potential_monthly_savings ?? 0;

  return (
    <div className="stagger space-y-6">
      <PageHeader title="Overview" description="What you spend, how well it's used, and the savings still open.">
        <span className="text-sm text-muted">Sample data from the demo backend</span>
      </PageHeader>

      {error && <p role="alert" className="rounded-md bg-risk/15 px-3 py-2 text-sm text-risk">{error}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
        <section aria-label="Monthly bill" className="relative rounded-2xl bg-[#F3EEE0] px-6 pb-7 pt-7 text-[#141210] sm:px-8">
          {!data ? (
            <div className="space-y-4">
              <span role="status" className="sr-only">Loading…</span>
              <Skeleton className="h-4 w-40 !bg-black/10" />
              <Skeleton className="h-24 w-64 !bg-black/10" />
              <Skeleton className="h-24 w-full !bg-black/10" />
            </div>
          ) : (
            <>
              <div className="flex justify-between font-mono text-xs text-[#5E584B]">
                <span>Monthly bill</span>
                <span>{providers.length} provider{providers.length === 1 ? '' : 's'}</span>
              </div>
              <div className="mb-1.5 mt-4 flex flex-wrap items-end gap-x-7">
                <div className="font-display text-7xl font-extrabold leading-none tracking-[-0.045em] sm:text-[104px]">
                  <CountUp value={data.total_monthly_cost} format={formatUsd} />
                </div>
                {list && <p className="max-w-[190px] pb-3 text-[15px] leading-snug text-[#5E584B]">spent this month across {list}.</p>}
              </div>
              {waiting > 0 && (
                <div className="mt-3 inline-block -rotate-[8deg] rounded-lg border-[3px] border-ember px-3.5 py-1.5 text-center font-display text-[15px] font-extrabold leading-tight tracking-wide text-[#A82F08] sm:absolute sm:right-8 sm:top-[78px] sm:mt-0">
                  {waiting} WAITING<br />FOR A PERSON
                </div>
              )}
              <dl className="mt-3.5 border-t-2 border-[#141210] pt-2">
                {providers.map(([key, p]) => (
                  <div key={key} className="flex items-baseline gap-2.5 py-[7px] text-[17px]">
                    <dt>{providerLabel[key] ?? key}</dt>
                    <span className="flex-1 -translate-y-1 border-b-2 border-dotted border-[#141210]/30" aria-hidden="true" />
                    <dd className="font-mono font-semibold">{formatUsd(p.cost)}</dd>
                  </div>
                ))}
                <div className="mt-2.5 flex items-baseline justify-between border-t border-dashed border-[#141210]/40 pt-3.5 text-[17px]">
                  <dt><s className="decoration-ember decoration-2">Open savings found</s></dt>
                  <dd className="font-mono font-semibold text-[#C23A0A]">-{formatUsd(savings)}</dd>
                </div>
                <div className="mt-2 flex items-baseline justify-between border-t-2 border-[#141210] pt-3">
                  <dt className="font-display text-xl font-extrabold">If all approved</dt>
                  <dd className="font-display text-[34px] font-extrabold leading-none">{formatUsd(Math.max(0, data.total_monthly_cost - savings))}</dd>
                </div>
              </dl>
            </>
          )}
        </section>

        <div className="grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
          {!data ? (
            [0, 1].map((i) => <div key={i} className="panel px-6 py-5"><Skeleton className="h-4 w-28" /><Skeleton className="mt-3 h-10 w-24" /></div>)
          ) : (
            <>
              <div className="panel flex items-center gap-5 px-6 py-5">
                <Ring value={data.optimization_score} label={`${Math.round(data.optimization_score)} percent of identified savings applied`} className="h-24 w-24 shrink-0 text-ember" />
                <div>
                  <p className="text-sm text-muted">Optimization score</p>
                  <p className="mt-1 font-display text-[44px] font-extrabold leading-none tracking-tight"><CountUp value={data.optimization_score} format={(n) => `${Math.round(n)}%`} /></p>
                  <p className="mt-1 text-[13px] text-muted">of identified savings applied</p>
                </div>
              </div>
              <div className="panel px-6 py-5">
                <p className="text-sm text-muted">Potential savings</p>
                <p className="my-1.5 font-display text-[44px] font-extrabold leading-none tracking-tight text-mint"><CountUp value={savings} format={formatUsd} /></p>
                <p className="text-[13px] text-muted">{waiting} recommendation{waiting === 1 ? '' : 's'} waiting</p>
              </div>
              <dl className="panel grid grid-cols-2 divide-x divide-line sm:max-lg:col-span-2">
                <div className="px-6 py-4">
                  <dt className="text-sm text-muted">Resources</dt>
                  <dd className="mt-1.5 font-display text-4xl font-extrabold leading-none"><CountUp value={data.total_resources} format={(n) => Math.round(n).toLocaleString()} /></dd>
                </div>
                <div className="px-6 py-4">
                  <dt className="text-sm text-muted">Open alerts</dt>
                  <dd className="mt-1.5 font-display text-4xl font-extrabold leading-none text-warn">{data.recent_alerts}</dd>
                </div>
              </dl>
            </>
          )}
        </div>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section aria-labelledby="providers-h" className="panel overflow-hidden">
          <h2 id="providers-h" className="border-b border-line px-6 py-5 font-display text-[19px] font-bold">Spend by provider</h2>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Spend by provider table">
            <table className="w-full min-w-[480px]">
              <thead>
                <tr>
                  <th className="th pl-6" scope="col">Provider</th>
                  <th className="th text-right" scope="col">Monthly cost</th>
                  <th className="th" scope="col">Share of spend</th>
                  <th className="th text-right" scope="col">Resources</th>
                  <th className="th pr-6" scope="col">Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line border-t border-line">
                {!data && [0, 1, 2].map((i) => (
                  <tr key={i}><td colSpan={5} className="px-6 py-3"><Skeleton className="h-5 w-full" /></td></tr>
                ))}
                {providers.map(([key, p]) => (
                  <tr key={key}>
                    <th scope="row" className="td pl-6 text-left font-semibold">
                      <span className="flex items-center gap-2.5 whitespace-nowrap">
                        <span className={`h-2.5 w-2.5 rounded-[3px] ${providerMarker[key] ?? 'bg-muted'}`} aria-hidden="true" />
                        {providerLabel[key] ?? key}
                      </span>
                    </th>
                    <td className="td text-right font-medium">{formatUsd(p.cost)}</td>
                    <td className="td"><Bar value={Math.round((p.cost / totalCost) * 100)} /></td>
                    <td className="td text-right">{p.count.toLocaleString()}</td>
                    <td className="td pr-6"><Bar value={Math.round(p.utilization)} tone={utilTone(p.utilization)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="recs-h" className="panel overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4">
            <h2 id="recs-h" className="font-display text-[19px] font-bold">Biggest open savings</h2>
            <button onClick={() => onNavigate('recommendations')} className="btn btn-quiet">View all recommendations</button>
          </div>
          {topRecommendations.length > 0 ? (
            <ul className="divide-y divide-line border-t border-line">
              {topRecommendations.map((rec) => <RecommendationCard key={rec.id} {...rec} onReview={() => onNavigate('recommendations')} />)}
            </ul>
          ) : (
            <div className="border-t border-line">
              <EmptyState title="No open recommendations" hint="Generate new ones from the Recommendations page." />
            </div>
          )}
        </section>
      </div>

      <section aria-labelledby="bulk-h" className="panel flex flex-wrap items-center gap-x-5 gap-y-2 px-6 py-4">
        <h2 id="bulk-h" className="font-display text-base font-bold">Not built yet</h2>
        <p className="min-w-0 flex-1 basis-64 text-sm text-muted">Apply safe optimizations in bulk, generate a playbook from the overview, review high-risk changes.</p>
        <Pill>Planned</Pill>
      </section>
    </div>
  );
};

const utilTone = (u: number) => (u > 70 ? 'bg-mint' : u > 30 ? 'bg-warn' : 'bg-risk');

const Bar: React.FC<{ value: number; tone?: string }> = ({ value, tone = 'bg-ember' }) => (
  <div className="flex min-w-20 items-center gap-2">
    <div className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${value}%`}>
      <div className={`bar-fill h-full rounded-full ${tone}`} style={{ width: `${value}%` }} />
    </div>
    <span className="w-9 text-right font-mono text-[13px] text-muted">{value}%</span>
  </div>
);
