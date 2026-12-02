import React, { useState } from 'react';
import { PageHeader } from '../ui/PageHeader';
import { formatUsd } from '../../utils/format';

// shortcut: all figures on this page are sample data, not from the backend; replace when real billing data is connected
const summary = [
  { label: 'Total spend', value: '$142,847', change: '−12.3%', tone: 'good' },
  { label: 'Average daily cost', value: '$4,761', change: '−8.7%', tone: 'good' },
  { label: 'Total savings', value: '$8,960', change: '+24.1%', tone: 'good', savings: true },
  { label: 'Cost per resource', value: '$114', change: '+3.2%', tone: 'bad' },
] as const;

const forecast = [
  { label: 'Next 30 days', value: '$22,350', change: '−6.3%' },
  { label: 'Next 90 days', value: '$65,200', change: '−8.1%' },
  { label: 'Annual projection', value: '$258,400', change: '−11.2%' },
];

const providerColors = { aws: 'bg-[#B7791F]', azure: 'bg-[#2F6FB5]', gcp: 'bg-[#1B8A8F]' };

const utilizationStatus = (u: number) =>
  u >= 80 ? { label: 'Well used', cls: 'bg-mint/10 text-mint' }
  : u >= 50 ? { label: 'Moderate', cls: 'bg-warn/15 text-warn' }
  : { label: 'Underused', cls: 'bg-risk/15 text-risk' };

const Bar: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <div className="flex items-center gap-3">
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${label}: ${value}%`}>
      <div className="bar-fill h-full rounded-full bg-ember" style={{ width: `${value}%` }} />
    </div>
    <span className="w-9 text-right text-sm">{value}%</span>
  </div>
);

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
    { service: 'EC2 instances', utilization: 65, cost: 8500 },
    { service: 'RDS databases', utilization: 78, cost: 3200 },
    { service: 'EBS volumes', utilization: 45, cost: 1800 },
    { service: 'Load balancers', utilization: 89, cost: 1200 },
    { service: 'Lambda functions', utilization: 12, cost: 800 }
  ];

  const savingsData = [
    { category: 'Rightsizing', amount: 3240, percentage: 36 },
    { category: 'Unused resources', amount: 2850, percentage: 32 },
    { category: 'Storage optimization', amount: 1890, percentage: 21 },
    { category: 'Reserved instances', amount: 980, percentage: 11 }
  ];

  const maxTotal = Math.max(...costData.map((d) => d.aws + d.azure + d.gcp));

  return (
    <div className="space-y-6">
      <PageHeader title="Cost analytics" description="Spend trends, utilization and savings by category. Figures are sample data.">
        <label className="flex items-center gap-2 text-sm text-muted">
          Time range
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="rounded-md border border-line bg-surface px-2.5 py-2 text-sm text-fg"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 3 months</option>
            <option value="1y">Last year</option>
          </select>
        </label>
      </PageHeader>

      <dl className="panel grid grid-cols-2 divide-line max-lg:[&>div:nth-child(n+3)]:border-t max-lg:[&>div:nth-child(even)]:border-l lg:grid-cols-4 lg:divide-x">
        {summary.map((m) => (
          <div key={m.label} className="border-line px-5 py-4">
            <dt className="text-sm text-muted">{m.label}</dt>
            <dd className={`mt-1 text-3xl font-semibold tracking-tight ${'savings' in m ? 'text-mint' : ''}`}>{m.value}</dd>
            <dd className={`mt-1 text-sm ${m.tone === 'good' ? 'text-mint' : 'text-risk'}`}>{m.change} vs last period</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="trend-h" className="panel overflow-hidden">
        <h2 id="trend-h" className="px-5 pt-4 text-base font-semibold">Monthly spend by provider</h2>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[640px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th pl-5" scope="col">Month</th>
                <th className="th text-right" scope="col">AWS</th>
                <th className="th text-right" scope="col">Azure</th>
                <th className="th text-right" scope="col">Google Cloud</th>
                <th className="th text-right" scope="col">Total</th>
                <th className="th w-64 pr-5" scope="col">Composition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {costData.map((d) => {
                const total = d.aws + d.azure + d.gcp;
                return (
                  <tr key={d.month}>
                    <th scope="row" className="td pl-5 text-left font-medium">{d.month}</th>
                    <td className="td text-right">{formatUsd(d.aws)}</td>
                    <td className="td text-right">{formatUsd(d.azure)}</td>
                    <td className="td text-right">{formatUsd(d.gcp)}</td>
                    <td className="td text-right font-medium">{formatUsd(total)}</td>
                    <td className="td pr-5">
                      <div
                        className="flex h-2.5 overflow-hidden rounded-sm bg-raised"
                        style={{ width: `${(total / maxTotal) * 100}%` }}
                        role="img"
                        aria-label={`${d.month}: AWS ${formatUsd(d.aws)}, Azure ${formatUsd(d.azure)}, Google Cloud ${formatUsd(d.gcp)}`}
                      >
                        <div className={`bar-fill ${providerColors.aws}`} style={{ width: `${(d.aws / total) * 100}%` }} />
                        <div className={`bar-fill ${providerColors.azure}`} style={{ width: `${(d.azure / total) * 100}%` }} />
                        <div className={`bar-fill ${providerColors.gcp}`} style={{ width: `${(d.gcp / total) * 100}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line px-5 py-3 text-sm text-muted">
          {([['AWS', 'aws'], ['Azure', 'azure'], ['Google Cloud', 'gcp']] as const).map(([name, key]) => (
            <li key={key} className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-sm ${providerColors[key]}`} aria-hidden="true" />
              {name}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="util-h" className="panel overflow-hidden">
        <h2 id="util-h" className="px-5 pt-4 text-base font-semibold">Service utilization and cost</h2>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[640px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th pl-5" scope="col">Service</th>
                <th className="th text-right" scope="col">Monthly cost</th>
                <th className="th w-64" scope="col">Utilization</th>
                <th className="th pr-5" scope="col">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {utilizationData.map((s) => {
                const st = utilizationStatus(s.utilization);
                return (
                  <tr key={s.service}>
                    <th scope="row" className="td pl-5 text-left font-medium">{s.service}</th>
                    <td className="td text-right">{formatUsd(s.cost)}</td>
                    <td className="td"><Bar value={s.utilization} label={s.service} /></td>
                    <td className="td pr-5">
                      <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="sav-h" className="panel overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-5 pt-4">
          <h2 id="sav-h" className="text-base font-semibold">Savings by category</h2>
          <p className="text-sm text-muted">
            Total <span className="font-semibold text-mint">{formatUsd(savingsData.reduce((a, i) => a + i.amount, 0))}</span> per month
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[560px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th pl-5" scope="col">Category</th>
                <th className="th text-right" scope="col">Savings per month</th>
                <th className="th w-64 pr-5" scope="col">Share of total savings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {savingsData.map((i) => (
                <tr key={i.category}>
                  <th scope="row" className="td pl-5 text-left font-medium">{i.category}</th>
                  <td className="td text-right font-medium text-mint">{formatUsd(i.amount)}</td>
                  <td className="td pr-5"><Bar value={i.percentage} label={i.category} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="fc-h" className="panel">
        <h2 id="fc-h" className="px-5 pt-4 text-base font-semibold">Cost forecast</h2>
        <dl className="mt-2 grid grid-cols-1 divide-y divide-line border-t border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {forecast.map((f) => (
            <div key={f.label} className="px-5 py-4">
              <dt className="text-sm text-muted">{f.label}</dt>
              <dd className="mt-1 text-2xl font-semibold tracking-tight">{f.value}</dd>
              <dd className="mt-1 text-sm text-mint">{f.change} projected</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
};
