import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiService } from '../../services/apiService';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';
import { PageHeader } from '../ui/PageHeader';
import { StatStrip } from '../ui/StatStrip';

interface Execution {
  id: string;
  playbook_id: string;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  duration: number | null;
  resources_affected: string[];
  actual_savings: number | null;
  triggered_by: string;
  approved_by: string | null;
  error: string | null;
}

const POLL_MS = 3000;
const dateTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'medium' });
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const STATUS_TONE: Record<string, string> = { running: 'text-ember', completed: 'text-mint', failed: 'text-risk' };

// Stages come straight from the execution's own fields; nothing is estimated.
function RunSteps({ e }: { e: Execution }) {
  const failed = e.status === 'failed';
  const stages = [
    { label: 'Approved', done: !!e.approved_by || !!e.started_at, active: false },
    { label: 'Running', done: !!e.completed_at || failed, active: e.status === 'running' },
    { label: failed ? 'Failed' : 'Completed', done: e.status === 'completed' || failed, active: false },
  ];
  return (
    <ol className="flex items-center gap-2" aria-label="Progress">
      {stages.map((st, i) => {
        const bad = failed && i === 2;
        const tone = bad ? 'border-risk text-risk' : st.active ? 'border-ember text-ember' : st.done ? 'border-mint text-mint' : 'border-white/20 text-muted';
        const fill = bad ? 'bg-risk' : st.done ? 'bg-mint' : '';
        return (
          <li key={st.label} className="flex items-center gap-2 text-xs">
            <span aria-hidden="true" className={`relative h-[11px] w-[11px] shrink-0 rounded-full border-2 ${tone} ${fill} ${st.active ? 'step-pulse' : ''}`} />
            <span className={tone.split(' ')[1]}>{st.label}</span>
            {i < stages.length - 1 && <span aria-hidden="true" className={`h-0.5 w-6 ${stages[i + 1].done || stages[i + 1].active ? 'bg-mint' : 'bg-white/10'}`} />}
          </li>
        );
      })}
    </ol>
  );
}

const formatDuration = (s: number) => {
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${Math.round(s % 60)} s`;
};

const durationOf = (e: Execution) => {
  if (e.duration != null) return formatDuration(e.duration);
  if (e.started_at && e.completed_at) return formatDuration((new Date(e.completed_at).getTime() - new Date(e.started_at).getTime()) / 1000);
  return '—';
};

const when = (v: string | null) => (v ? dateTime.format(new Date(v)) : '—');

export const Optimizations: React.FC = () => {
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  const load = useCallback(
    () =>
      apiService
        .getExecutions()
        .then((x) => { setExecutions(x as Execution[]); setError(''); })
        .catch(() => setError("Couldn't load executions. Check that the backend is running, then reload."))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => { load(); }, [load]);

  const anyRunning = executions.some((e) => e.status === 'running');
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [anyRunning, load]);

  const rows = useMemo(() => executions.filter((e) => filter === 'all' || e.status === filter), [executions, filter]);
  const count = (s: string) => executions.filter((e) => e.status === s).length;

  return (
    <div className="stagger">
      <PageHeader title="Optimizations" description="Executions created when a recommendation is applied. In this demo a running execution finishes on a timer after a few seconds; no cloud account is touched." />

      <StatStrip
        className="grid-cols-3 lg:grid-cols-3"
        stats={[
          { label: 'Running', value: count('running'), sub: 'in progress', tone: count('running') ? 'text-ember' : '' },
          { label: 'Completed', value: count('completed'), sub: 'finished', tone: count('completed') ? 'text-mint' : '' },
          { label: 'Failed', value: count('failed'), sub: 'need a look', tone: count('failed') ? 'text-risk' : '' },
        ]}
      />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label htmlFor="exec-status" className="sr-only">Status</label>
        <select
          id="exec-status" value={filter} onChange={(e) => setFilter(e.target.value)}
          className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm text-fg focus:border-ember focus:outline-none"
        >
          <option value="all">All statuses</option>
          <option value="running">Running</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
        </select>
        <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted">
          {anyRunning && <><span aria-hidden="true" className="h-2 w-2 rounded-full bg-ember" />Refreshing every 3 seconds while an execution is running…</>}
        </p>
      </div>

      <section aria-label="Executions" className="panel mt-4 overflow-hidden">
        <h2 className="border-b border-line px-5 py-3.5 font-display text-lg font-bold">Executions</h2>
        {error ? (
          <p role="alert" className="px-5 py-6 text-sm text-risk">{error}</p>
        ) : loading ? (
          <div className="space-y-3 px-5 py-4">
            <span role="status" className="sr-only">Loading…</span>
            <Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-2/3" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={executions.length === 0 ? 'No executions yet' : 'No executions with this status'}
            hint={executions.length === 0 ? 'Apply a recommendation to start one.' : 'Pick another status.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px]">
              <thead className="border-b border-line">
                <tr>
                  <th className="th pl-5" scope="col">Playbook</th>
                  <th className="th" scope="col">Status</th>
                  <th className="th" scope="col">Started</th>
                  <th className="th" scope="col">Completed</th>
                  <th className="th" scope="col">Duration</th>
                  <th className="th" scope="col">Resources</th>
                  <th className="th" scope="col">Approved by</th>
                  <th className="th pr-5 text-right" scope="col">Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((e) => (
                  <tr key={e.id}>
                    <th scope="row" className="td pl-5 text-left font-normal">
                      <p className="font-mono text-xs">{e.playbook_id}</p>
                      <p className="font-mono text-xs text-muted">{e.id}</p>
                    </th>
                    <td className="td">
                      <span className={`mb-1.5 block font-medium ${STATUS_TONE[e.status] ?? ''}`}>{e.status}</span>
                      <RunSteps e={e} />
                      {e.error && <p className="mt-1 max-w-xs text-xs text-risk">{e.error}</p>}
                    </td>
                    <td className="td whitespace-nowrap text-muted">{when(e.started_at)}</td>
                    <td className="td whitespace-nowrap text-muted">{when(e.completed_at)}</td>
                    <td className="td whitespace-nowrap">{durationOf(e)}</td>
                    <td className="td">{e.resources_affected.length}</td>
                    <td className="td text-muted">{e.approved_by ?? '—'}</td>
                    <td className="td pr-5 text-right font-medium text-mint">{e.actual_savings != null ? money.format(e.actual_savings) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
