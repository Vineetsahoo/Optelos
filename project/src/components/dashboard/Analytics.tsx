import React, { useEffect, useMemo, useState } from 'react';
import { apiService } from '../../services/apiService';
import { PageHeader } from '../ui/PageHeader';

interface CostMetric { timestamp: string; provider: string; service: string; cost: number; utilization: number; resource_count: number }
interface BreakdownItem { provider: string; service: string; cost: number; percentage: number }
interface Impact {
  total_savings: number; monthly_savings: number; optimizations_completed: number; optimizations_pending: number;
  success_rate: number; top_categories: { category: string; savings: number; count: number }[];
}
interface ForecastPoint { month: number; projected_savings: number; confidence: number }

const PROVIDER_LABEL: Record<string, string> = { aws: 'AWS', azure: 'Azure', gcp: 'Google Cloud' };
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const selectClass = 'rounded-full border border-line bg-surface px-4 py-2.5 text-sm text-fg focus:border-ember focus:outline-none';
const DEMO = <p className="mt-3 text-xs text-muted">Demo data: the backend generates these numbers.</p>;

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section aria-label={title} className="panel mt-6 min-w-0 px-6 py-5">
    <h2 className="font-display text-lg font-bold">{title}</h2>
    <div className="mt-4">{children}</div>
  </section>
);

const CostChart: React.FC<{ points: { date: Date; cost: number }[] }> = ({ points }) => {
  const W = 640, H = 220, L = 56, B = 24, T = 10, R = 8;
  const max = Math.max(...points.map((p) => p.cost)) * 1.05;
  const x = (i: number) => L + (points.length === 1 ? 0 : (i / (points.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.cost).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${H - B} L${x(0).toFixed(1)} ${H - B} Z`;
  const first = points[0], last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full"
      aria-label={`Daily cost from ${shortDate.format(first.date)} to ${shortDate.format(last.date)}, rising from ${money.format(first.cost)} to ${money.format(last.cost)}.`}>
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(max * t)} y2={y(max * t)} stroke="currentColor" className="text-line" />
          <text x={L - 8} y={y(max * t) + 4} textAnchor="end" className="fill-muted" fontSize="11">{money.format(max * t)}</text>
        </g>
      ))}
      <defs>
        <linearGradient id="cost-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#FF5B1F" stopOpacity="0.35" />
          <stop offset="1" stopColor="#FF5B1F" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#cost-fill)" />
      <path d={line} fill="none" stroke="#FF5B1F" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(last.cost)} r="5" fill="#F3EBB5" />
      <text x={L} y={H - 6} className="fill-muted" fontSize="11">{shortDate.format(first.date)}</text>
      <text x={W - R} y={H - 6} textAnchor="end" className="fill-muted" fontSize="11">{shortDate.format(last.date)}</text>
    </svg>
  );
};

const Bar: React.FC<{ label: string; sub?: string; value: string; pct: number; color?: string }> = ({ label, sub, value, pct, color = 'bg-ember' }) => (
  <li>
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <span className="min-w-0 truncate">{label}{sub && <span className="ml-2 text-xs text-muted">{sub}</span>}</span>
      <span className="shrink-0 font-mono text-xs text-muted">{value}</span>
    </div>
    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  </li>
);

export const Analytics: React.FC = () => {
  const [provider, setProvider] = useState('all');
  const [days, setDays] = useState(30);
  const [metrics, setMetrics] = useState<CostMetric[]>([]);
  const [breakdown, setBreakdown] = useState<BreakdownItem[]>([]);
  const [impact, setImpact] = useState<Impact | null>(null);
  const [forecast, setForecast] = useState<ForecastPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    Promise.all([
      apiService.getCostMetrics(provider, days),
      apiService.getCostBreakdown(provider),
      apiService.getOptimizationImpact(),
      apiService.getSavingsForecast(12),
    ])
      .then(([m, b, i, f]) => {
        if (!live) return;
        setMetrics(m as CostMetric[]); setBreakdown(b as BreakdownItem[]); setImpact(i as Impact); setForecast(f as ForecastPoint[]);
        setError('');
      })
      .catch(() => live && setError("Couldn't load analytics. Check that the backend is running, then reload."))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [provider, days]);

  const daily = useMemo(() => {
    const byDay = new Map<string, number>();
    metrics.forEach((m) => { const k = m.timestamp.slice(0, 10); byDay.set(k, (byDay.get(k) ?? 0) + m.cost); });
    return Array.from(byDay, ([k, cost]) => ({ date: new Date(`${k}T00:00:00`), cost })).sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [metrics]);

  const totalSpend = daily.reduce((s, d) => s + d.cost, 0);
  const sortedBreakdown = useMemo(() => [...breakdown].sort((a, b) => b.cost - a.cost), [breakdown]);
  const maxBreakdown = sortedBreakdown[0]?.cost ?? 1;
  const maxForecast = Math.max(1, ...forecast.map((f) => f.projected_savings));
  const forecastTotal = forecast.reduce((s, f) => s + f.projected_savings, 0);

  return (
    <div>
      <PageHeader title="Analytics" description="Spend over time, where it goes, and what optimizations are saving.">
        <label htmlFor="an-provider" className="sr-only">Provider</label>
        <select id="an-provider" value={provider} onChange={(e) => { setLoading(true); setProvider(e.target.value); }} className={selectClass}>
          <option value="all">All providers</option>
          {Object.entries(PROVIDER_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <label htmlFor="an-days" className="sr-only">Time range</label>
        <select id="an-days" value={days} onChange={(e) => { setLoading(true); setDays(Number(e.target.value)); }} className={selectClass}>
          {[7, 30, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}
        </select>
      </PageHeader>

      <p role="status" aria-live="polite" className="mb-4 min-h-5 text-sm text-muted">{loading ? 'Loading…' : ''}</p>
      {error && <p role="alert" className="panel px-5 py-6 text-sm text-risk">{error}</p>}

      {!error && !loading && (
        <>
          {impact && (
            <dl className="panel grid grid-cols-2 divide-x divide-line overflow-hidden lg:grid-cols-4">
              {[
                ['Total savings', money.format(impact.total_savings)],
                ['Monthly savings', money.format(impact.monthly_savings)],
                ['Optimizations done', `${impact.optimizations_completed} (${impact.optimizations_pending} pending)`],
                ['Success rate', `${impact.success_rate}%`],
              ].map(([label, value]) => (
                <div key={label} className="px-5 py-4">
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="mt-1 font-display text-3xl font-bold tracking-tight">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {impact && DEMO}

          <Section title="Cost over time">
            {daily.length === 0 ? (
              <p className="text-sm text-muted">No cost data for this selection.</p>
            ) : (
              <>
                <p className="mb-3 text-sm text-muted">Daily cost, {provider === 'all' ? 'all providers' : PROVIDER_LABEL[provider]}. Total for the period: <span className="text-fg">{money.format(totalSpend)}</span>.</p>
                <CostChart points={daily} />
              </>
            )}
            {DEMO}
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Cost breakdown">
              {sortedBreakdown.length === 0 ? <p className="text-sm text-muted">No breakdown available.</p> : (
                <ul className="space-y-3">
                  {sortedBreakdown.map((b) => (
                    <Bar key={`${b.provider}-${b.service}`} label={b.service} sub={PROVIDER_LABEL[b.provider] ?? b.provider}
                      value={`${money2.format(b.cost)} · ${b.percentage}%`} pct={(b.cost / maxBreakdown) * 100} />
                  ))}
                </ul>
              )}
              {DEMO}
            </Section>

            {impact && (
              <Section title="Savings by category">
                <ul className="space-y-3">
                  {impact.top_categories.map((c) => (
                    <Bar key={c.category} label={c.category.charAt(0).toUpperCase() + c.category.slice(1)} sub={`${c.count} optimizations`}
                      value={money.format(c.savings)} pct={(c.savings / Math.max(1, impact.top_categories[0]?.savings ?? 1)) * 100} color="bg-mint" />
                  ))}
                </ul>
                {DEMO}
              </Section>
            )}
          </div>

          <Section title="Savings forecast">
            {forecast.length === 0 ? <p className="text-sm text-muted">No forecast available.</p> : (
              <>
                <p className="mb-4 text-sm text-muted">Projected savings over the next {forecast.length} months: <span className="text-fg">{money.format(forecastTotal)}</span>. Confidence falls as the forecast reaches further out.</p>
                <div className="overflow-x-auto">
                  <ol className="flex h-44 min-w-[420px] items-end gap-2">
                    {forecast.map((f) => (
                      <li key={f.month} className="flex h-full flex-1 flex-col justify-end">
                        <div className="rounded-t-md bg-mint" style={{ height: `${(f.projected_savings / maxForecast) * 100}%`, opacity: Math.max(0.3, Math.min(1, f.confidence / 100)) }}
                          title={`Month ${f.month}: ${money.format(f.projected_savings)}, ${f.confidence}% confidence`} />
                        <span className="mt-1 text-center text-xs text-muted">{f.month}</span>
                      </li>
                    ))}
                  </ol>
                </div>
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-muted">Show values</summary>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[320px]">
                      <thead className="border-b border-line"><tr>
                        <th className="th" scope="col">Month</th><th className="th text-right" scope="col">Projected savings</th><th className="th text-right" scope="col">Confidence</th>
                      </tr></thead>
                      <tbody className="divide-y divide-line">
                        {forecast.map((f) => (
                          <tr key={f.month}>
                            <th scope="row" className="td text-left font-normal">{f.month}</th>
                            <td className="td text-right">{money2.format(f.projected_savings)}</td>
                            <td className="td text-right">{f.confidence}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
            {DEMO}
          </Section>
        </>
      )}
    </div>
  );
};
