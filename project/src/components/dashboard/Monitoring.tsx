import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { PageHeader } from '../ui/PageHeader';

// shortcut: these sample alerts are static and have no backend action yet
const COMING_SOON = 'Coming soon: not connected to the backend yet';

const alertBadge: Record<string, { label: string; cls: string }> = {
  warning: { label: 'Warning', cls: 'bg-warn/15 text-warn' },
  info: { label: 'Info', cls: 'bg-ember/10 text-ember' },
  success: { label: 'Resolved', cls: 'bg-mint/10 text-mint' },
};

const MiniChart: React.FC<{ data: number[] }> = ({ data }) => {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const points = data
    .map((value, index) => `${(index / (data.length - 1)) * 100},${48 - ((value - min) / range) * 44}`)
    .join(' ');
  return (
    <svg className="h-10 w-24 shrink-0" viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} stroke="#22384F" strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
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

export const Monitoring: React.FC = () => {
  const metrics = [
    {
      title: 'Cost trend (30 days)',
      value: '$23,847',
      change: '-12.3%',
      trend: 'down',
      good: true,
      data: [28000, 27500, 26800, 25900, 25200, 24800, 24200, 23847]
    },
    {
      title: 'Resource utilization',
      value: '67%',
      change: '+4.2%',
      trend: 'up',
      good: true,
      data: [65, 63, 68, 70, 72, 69, 66, 67]
    },
    {
      title: 'Optimization score',
      value: '87',
      change: '+5.1%',
      trend: 'up',
      good: true,
      data: [82, 83, 85, 84, 86, 87, 86, 87]
    },
    {
      title: 'Monthly savings',
      value: '$8,923',
      change: '+15.7%',
      trend: 'up',
      good: true,
      data: [7200, 7800, 8100, 8400, 8600, 8750, 8850, 8923]
    }
  ];

  const alerts = [
    {
      id: 1,
      type: 'warning',
      message: 'EC2 instance i-0x8f9a2b1c showing high costs with low utilization',
      timestamp: '2 minutes ago',
      action: 'Review recommendation'
    },
    {
      id: 2,
      type: 'info',
      message: 'New optimization opportunity detected: Azure VM rightsizing',
      timestamp: '15 minutes ago',
      action: 'View details'
    },
    {
      id: 3,
      type: 'success',
      message: 'Successfully applied optimization to 12 development instances',
      timestamp: '1 hour ago',
      action: 'View report'
    }
  ];

  const recentActivity = [
    {
      id: 1,
      action: 'Applied optimization',
      target: 'Scale down dev instances',
      savings: '$892',
      timestamp: '2 hours ago',
      user: 'AI System'
    },
    {
      id: 2,
      action: 'Generated recommendation',
      target: 'RDS instance optimization',
      savings: '$1,234',
      timestamp: '4 hours ago',
      user: 'AI System'
    },
    {
      id: 3,
      action: 'Manual review completed',
      target: 'High-risk optimization',
      savings: '$2,340',
      timestamp: '6 hours ago',
      user: 'John Doe'
    }
  ];


  const performance = [
    { label: 'Optimization score', note: 'Overall efficiency rating', value: 87 },
    { label: 'Avg. utilization', note: 'Resource usage efficiency', value: 67 },
    { label: 'AI confidence', note: 'Recommendation accuracy', value: 92 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Monitoring" description="Cost, utilization and optimization progress over time.">
        <span className="text-sm text-muted">Figures, alerts and activity are sample data</span>
      </PageHeader>

      <dl className="panel grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-y-0 sm:[&>div:nth-child(n+3)]:border-t sm:[&>div:nth-child(even)]:border-l lg:grid-cols-4 lg:[&>div]:border-t-0 lg:[&>div:nth-child(n+2)]:border-l">
        {metrics.map((metric) => (
          <div key={metric.title} className="border-line px-5 py-4">
            <dt className="text-sm text-muted">{metric.title}</dt>
            <div className="mt-1 flex items-center justify-between gap-3">
              <dd className="text-3xl font-semibold tracking-tight">{metric.value}</dd>
              <MiniChart data={metric.data} />
            </div>
            <dd className="mt-1 flex items-center gap-1.5 text-sm text-mint">
              {metric.trend === 'up' ? <TrendingUp className="h-4 w-4" aria-hidden="true" /> : <TrendingDown className="h-4 w-4" aria-hidden="true" />}
              {metric.change} <span className="text-muted">vs last month</span>
            </dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="alerts-h" className="panel">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-4">
          <h2 id="alerts-h" className="text-base font-semibold">Alerts</h2>
          <p className="text-sm text-muted">Alert actions are not connected yet.</p>
        </div>
        <ul className="divide-y divide-line border-t border-line">
          {alerts.map((alert) => {
            const badge = alertBadge[alert.type];
            return (
              <li key={alert.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                <span className={`w-[4.5rem] rounded px-1.5 py-0.5 text-center text-xs font-medium ${badge.cls}`}>{badge.label}</span>
                <div className="min-w-0 flex-1 basis-64">
                  <p className="text-sm">{alert.message}</p>
                  <p className="text-sm text-muted">{alert.timestamp}</p>
                </div>
                <button disabled title={COMING_SOON} className="btn btn-quiet">{alert.action}</button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="activity-h" className="panel overflow-hidden">
        <h2 id="activity-h" className="px-5 pt-4 text-base font-semibold">Recent activity</h2>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[640px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th pl-5" scope="col">Action</th>
                <th className="th" scope="col">Target</th>
                <th className="th" scope="col">By</th>
                <th className="th" scope="col">When</th>
                <th className="th pr-5 text-right" scope="col">Savings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {recentActivity.map((activity) => (
                <tr key={activity.id}>
                  <th scope="row" className="td pl-5 text-left font-medium">{activity.action}</th>
                  <td className="td">{activity.target}</td>
                  <td className="td">{activity.user}</td>
                  <td className="td text-muted">{activity.timestamp}</td>
                  <td className="td pr-5 text-right font-medium text-mint">{activity.savings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="perf-h" className="panel">
        <h2 id="perf-h" className="px-5 py-4 text-base font-semibold">Performance overview</h2>
        <ul className="divide-y divide-line border-t border-line">
          {performance.map((p) => (
            <li key={p.label} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
              <div className="min-w-0 basis-56">
                <p className="text-sm font-medium">{p.label}</p>
                <p className="text-sm text-muted">{p.note}</p>
              </div>
              <div className="min-w-0 flex-1 basis-56"><Bar value={p.value} /></div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
