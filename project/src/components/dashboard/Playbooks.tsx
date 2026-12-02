import React, { useState } from 'react';
import { PageHeader } from '../ui/PageHeader';

// shortcut: playbook actions have no backend endpoint yet; enable them once main.py implements them
const COMING_SOON = 'Coming soon: not connected to the backend yet';

export const Playbooks: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState('all');

  const playbooks = [
    {
      id: 1,
      name: 'scale-down-underutilized-instances.yml',
      description: 'Automatically scales down EC2 instances with consistently low CPU utilization',
      category: 'compute',
      version: '2.1.3',
      lastModified: '2024-01-15',
      executions: 23,
      successRate: 96,
      avgSavings: '$2,340',
      riskLevel: 'low',
      tasks: [
        'Gather instance utilization metrics',
        'Identify instances with <30% CPU for 7+ days', 
        'Check for auto-scaling group membership',
        'Create instance backup if needed',
        'Scale down to smaller instance type',
        'Verify application functionality'
      ]
    },
    {
      id: 2,
      name: 'cleanup-unused-ebs-volumes.yml', 
      description: 'Identifies and removes EBS volumes that are unattached and unused',
      category: 'storage',
      version: '1.8.2',
      lastModified: '2024-01-12',
      executions: 45,
      successRate: 99,
      avgSavings: '$1,847',
      riskLevel: 'medium',
      tasks: [
        'Scan for unattached EBS volumes',
        'Check volume age (>90 days)',
        'Verify no backup dependencies',
        'Create final snapshot if needed',
        'Delete unused volumes',
        'Update cost tracking'
      ]
    },
    {
      id: 3,
      name: 'optimize-rds-instance-sizing.yml',
      description: 'Rightsizes RDS instances based on actual usage patterns',
      category: 'database',
      version: '3.0.1',
      lastModified: '2024-01-10',
      executions: 12,
      successRate: 87,
      avgSavings: '$1,234',
      riskLevel: 'high',
      tasks: [
        'Analyze RDS performance metrics',
        'Calculate optimal instance size',
        'Schedule maintenance window',
        'Create database snapshot',
        'Modify instance class',
        'Monitor post-change performance'
      ]
    },
    {
      id: 4,
      name: 'setup-dev-environment-scheduling.yml',
      description: 'Implements automated start/stop scheduling for development resources',
      category: 'automation',
      version: '1.5.4',
      lastModified: '2024-01-08',
      executions: 8,
      successRate: 91,
      avgSavings: '$892',
      riskLevel: 'low',
      tasks: [
        'Identify development environments',
        'Create Lambda scheduling functions',
        'Set up CloudWatch events',
        'Configure start/stop times',
        'Test scheduling functionality',
        'Enable monitoring alerts'
      ]
    }
  ];

  const categories = [
    { id: 'all', name: 'All', count: playbooks.length },
    { id: 'compute', name: 'Compute', count: playbooks.filter(p => p.category === 'compute').length },
    { id: 'storage', name: 'Storage', count: playbooks.filter(p => p.category === 'storage').length },
    { id: 'database', name: 'Database', count: playbooks.filter(p => p.category === 'database').length },
    { id: 'automation', name: 'Automation', count: playbooks.filter(p => p.category === 'automation').length }
  ];

  const filteredPlaybooks = selectedCategory === 'all' 
    ? playbooks 
    : playbooks.filter(p => p.category === selectedCategory);

  const riskStyle: Record<string, string> = {
    low: 'bg-mint/10 text-mint',
    medium: 'bg-warn/15 text-warn',
    high: 'bg-risk/15 text-risk',
  };

  const toNumber = (usd: string) => Number(usd.replace(/[^0-9.]/g, ''));
  const totalExecutions = playbooks.reduce((sum, p) => sum + p.executions, 0);
  const avgSuccess = Math.round(playbooks.reduce((sum, p) => sum + p.successRate, 0) / playbooks.length);
  const totalSavings = playbooks.reduce((sum, p) => sum + toNumber(p.avgSavings), 0);

  const summary = [
    { label: 'Playbooks', value: String(playbooks.length) },
    { label: 'Executions', value: String(totalExecutions) },
    { label: 'Average success rate', value: `${avgSuccess}%` },
    { label: 'Sum of average savings', value: `$${totalSavings.toLocaleString('en-US')}`, savings: true },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Playbooks" description="Auditable Ansible playbooks that carry out optimizations.">
        <span className="text-sm text-muted">Playbook figures are sample data</span>
      </PageHeader>

      <dl className="panel grid grid-cols-2 divide-line max-lg:[&>div:nth-child(n+3)]:border-t max-lg:[&>div:nth-child(even)]:border-l lg:grid-cols-4 lg:divide-x">
        {summary.map(m => (
          <div key={m.label} className="border-line px-5 py-4">
            <dt className="text-sm text-muted">{m.label}</dt>
            <dd className={`mt-1 text-3xl font-semibold tracking-tight ${m.savings ? 'text-mint' : ''}`}>{m.value}</dd>
          </div>
        ))}
      </dl>

      <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
        {categories.map(category => (
          <button
            key={category.id}
            onClick={() => setSelectedCategory(category.id)}
            aria-pressed={selectedCategory === category.id}
            className={`btn ${selectedCategory === category.id ? 'btn-primary' : 'btn-quiet'}`}
          >
            {category.name} ({category.count})
          </button>
        ))}
      </div>

      <section aria-labelledby="playbooks-h" className="panel">
        <div className="px-5 py-4">
          <h2 id="playbooks-h" className="text-base font-semibold">Playbook library</h2>
          <p className="text-sm text-muted">Run, view and download are not connected to the backend yet, so those buttons are disabled.</p>
        </div>
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[1180px]">
            <thead className="border-b border-line">
              <tr>
                <th className="th w-[28rem] pl-5" scope="col">Playbook</th>
                <th className="th" scope="col">Risk</th>
                <th className="th hidden 2xl:table-cell" scope="col">Version</th>
                <th className="th hidden 2xl:table-cell" scope="col">Modified</th>
                <th className="th text-right" scope="col">Executions</th>
                <th className="th w-44" scope="col">Success rate</th>
                <th className="th text-right whitespace-nowrap" scope="col">Avg savings</th>
                <th className="th pr-5" scope="col">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredPlaybooks.map(playbook => (
                <tr key={playbook.id} className="align-top">
                  <th scope="row" className="td pl-5 text-left font-normal">
                    <span className="block font-mono text-sm font-medium">{playbook.name}</span>
                    <span className="mt-0.5 block max-w-sm text-sm text-muted">
                      {playbook.description} · <span className="capitalize">{playbook.category}</span>
                    </span>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm text-ember">{playbook.tasks.length} tasks</summary>
                      <ol className="mt-2 max-w-sm list-decimal space-y-1 pl-5 text-sm text-muted">
                        {playbook.tasks.map(task => <li key={task}>{task}</li>)}
                      </ol>
                    </details>
                  </th>
                  <td className="td">
                    <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${riskStyle[playbook.riskLevel] ?? 'bg-raised text-muted'}`}>
                      {playbook.riskLevel[0].toUpperCase() + playbook.riskLevel.slice(1)} risk
                    </span>
                  </td>
                  <td className="td hidden 2xl:table-cell font-mono">{playbook.version}</td>
                  <td className="td hidden 2xl:table-cell whitespace-nowrap">{playbook.lastModified}</td>
                  <td className="td text-right">{playbook.executions}</td>
                  <td className="td">
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${playbook.successRate}%`}>
                        <div className="bar-fill h-full rounded-full bg-ember" style={{ width: `${playbook.successRate}%` }} />
                      </div>
                      <span className="w-9 text-right text-sm">{playbook.successRate}%</span>
                    </div>
                  </td>
                  <td className="td text-right font-medium text-mint">{playbook.avgSavings}</td>
                  <td className="td pr-5">
                    <div className="flex gap-2">
                      {['View code', 'Download', 'Execute'].map(label => (
                        <button key={label} disabled title={COMING_SOON} className="btn btn-quiet whitespace-nowrap">{label}</button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
