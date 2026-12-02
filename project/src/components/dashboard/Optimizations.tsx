import React from 'react';
import { PageHeader } from '../ui/PageHeader';

// shortcut: these actions have no backend endpoint yet; enable them once main.py implements them
const COMING_SOON = 'Coming soon: not connected to the backend yet';

export const Optimizations: React.FC = () => {
  const optimizations = [
    {
      id: 1,
      name: 'Scale Down Development Instances',
      status: 'completed',
      startedAt: '2024-01-15 14:30',
      completedAt: '2024-01-15 14:45',
      savings: '$892',
      playbook: 'scale-down-dev-instances.yml',
      resources: 12,
      duration: '15 minutes'
    },
    {
      id: 2,
      name: 'Cleanup Unused EBS Volumes',
      status: 'running',
      startedAt: '2024-01-15 15:00',
      completedAt: null,
      savings: '$1,247',
      playbook: 'cleanup-unused-volumes.yml',
      resources: 47,
      duration: '8 minutes'
    },
    {
      id: 3,
      name: 'Optimize RDS Instance Sizing',
      status: 'pending',
      startedAt: null,
      completedAt: null,
      savings: '$1,234',
      playbook: 'optimize-rds-sizing.yml',
      resources: 5,
      duration: '25 minutes'
    },
    {
      id: 4,
      name: 'Remove Orphaned Load Balancers',
      status: 'failed',
      startedAt: '2024-01-15 13:15',
      completedAt: '2024-01-15 13:20',
      savings: '$156',
      playbook: 'remove-orphaned-elb.yml',
      resources: 3,
      duration: '5 minutes',
      error: 'Dependency check failed: Load balancer still has active targets'
    }
  ];

  const statusStyle: Record<string, string> = {
    completed: 'bg-mint/10 text-mint',
    running: 'bg-ember/10 text-ember',
    pending: 'bg-warn/15 text-warn',
    failed: 'bg-risk/15 text-risk',
  };
  const statusLabel = (status: string) => status[0].toUpperCase() + status.slice(1);

  const timeLabel = (o: (typeof optimizations)[number]) =>
    o.status === 'completed' ? 'Completed' : o.status === 'running' ? 'Started' : o.status === 'failed' ? 'Failed' : 'Scheduled';
  const timeValue = (o: (typeof optimizations)[number]) =>
    o.status === 'completed' || o.status === 'failed' ? o.completedAt ?? '' : o.startedAt || 'Not started';

  const count = (s: string) => optimizations.filter(o => o.status === s).length;
  const stats = [
    { label: 'Executions', value: String(optimizations.length) },
    { label: 'Completed', value: String(count('completed')) },
    { label: 'Running', value: String(count('running')) },
    { label: 'Failed', value: String(count('failed')) },
    { label: 'Est. monthly savings, all', value: '$3,529', savings: true },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Optimization executions" description="Track automated cost optimization playbooks.">
        <span className="text-sm text-muted">Execution data is sample data</span>
      </PageHeader>

      <dl className="panel grid grid-cols-2 divide-line max-lg:[&>div:nth-child(n+3)]:border-t max-lg:[&>div:nth-child(even)]:border-l lg:grid-cols-5 lg:divide-x">
        {stats.map(m => (
          <div key={m.label} className="border-line px-5 py-4">
            <dt className="text-sm text-muted">{m.label}</dt>
            <dd className={`mt-1 text-2xl font-semibold tracking-tight ${m.savings ? 'text-mint' : ''}`}>{m.value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="exec-h" className="panel">
        <h2 id="exec-h" className="px-5 pt-4 text-base font-semibold">Executions</h2>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[880px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th w-72 pl-5" scope="col">Optimization and playbook</th>
                <th className="th" scope="col">Status</th>
                <th className="th text-right" scope="col">Resources</th>
                <th className="th whitespace-nowrap text-right" scope="col">Est. savings/month</th>
                <th className="th" scope="col">Duration</th>
                <th className="th" scope="col">Time</th>
                <th className="th pr-5 text-right" scope="col">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {optimizations.map(o => (
                <tr key={o.id} className="align-top">
                  <th scope="row" className="td pl-5 text-left font-medium">
                    {o.name}
                    <span className="mt-0.5 block font-mono text-xs font-normal text-muted">{o.playbook}</span>
                    {o.error && <p className="mt-1 max-w-xs text-sm font-normal text-risk">{o.error}</p>}
                    {o.status === 'running' && (
                      <div className="mt-2 flex max-w-xs items-center gap-3 font-normal">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" role="img" aria-label="Progress 67%, sample value">
                          <div className="bar-fill h-full rounded-full bg-ember" style={{ width: '67%' }} />
                        </div>
                        <span className="text-sm text-muted">67%</span>
                      </div>
                    )}
                  </th>
                  <td className="td">
                    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${statusStyle[o.status]}`}>{statusLabel(o.status)}</span>
                  </td>
                  <td className="td text-right">{o.resources}</td>
                  <td className={`td text-right ${o.status === 'completed' ? 'font-medium text-mint' : ''}`}>{o.savings}</td>
                  <td className="td whitespace-nowrap">{o.duration}</td>
                  <td className="td whitespace-nowrap">
                    <span className="block text-xs text-muted">{timeLabel(o)}</span>
                    {timeValue(o)}
                  </td>
                  <td className="td pr-5">
                    <div className="flex justify-end gap-2 whitespace-nowrap">
                      <button className="btn btn-quiet">View details</button>
                      {o.status === 'pending' && (
                        <button disabled title={COMING_SOON} className="btn btn-primary">Execute now</button>
                      )}
                      {o.status === 'failed' && (
                        <button disabled title={COMING_SOON} className="btn btn-quiet">Retry</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-sm text-muted">Execute and retry are not connected to the backend yet.</p>
      </section>

      <section aria-labelledby="bulk-h" className="panel flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="bulk-h" className="text-base font-semibold">Bulk actions</h2>
          <p className="text-sm text-muted">{COMING_SOON}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {['Execute all safe optimizations', 'Approve pending actions', 'Review failed executions'].map(label => (
            <button key={label} disabled title={COMING_SOON} className="btn btn-quiet">{label}</button>
          ))}
        </div>
      </section>
    </div>
  );
};
