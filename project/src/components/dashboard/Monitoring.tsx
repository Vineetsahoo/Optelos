import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiService } from '../../services/apiService';
import { PageHeader } from '../ui/PageHeader';
import { CountUp } from '../ui/CountUp';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';
import { Pager } from '../ui/Pager';
import { paginate, sortBy } from '../../utils/list';

interface Alert {
  id: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  resource_id: string | null;
  created_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
}

const dateTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const SEVERITY_TONE: Record<string, string> = {
  critical: 'text-risk', high: 'text-risk', error: 'text-risk', warning: 'text-warn', medium: 'text-warn', low: 'text-mint', info: 'text-muted',
};
const EDGE: Record<string, string> = {
  critical: 'bg-risk', high: 'bg-risk', error: 'bg-risk', warning: 'bg-warn', medium: 'bg-warn',
};
const selectClass = 'rounded-full border border-line bg-surface px-4 py-2.5 text-sm text-fg focus:border-ember focus:outline-none';

const PAGE_SIZE = 25;
const SEVERITY_RANK: Record<string, number> = { critical: 6, high: 5, error: 4, warning: 3, medium: 2, low: 1 };

export const Monitoring: React.FC = () => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [severity, setSeverity] = useState('all');
  const [state, setState] = useState('open');
  const [order, setOrder] = useState('newest');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState<{ id: string; text: string } | null>(null);

  const load = useCallback(
    () =>
      apiService
        .getAlerts()
        .then((a) => { setAlerts(a as Alert[]); setLoadError(''); })
        .catch(() => setLoadError("Couldn't load alerts. Check that the backend is running, then reload."))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => { load(); }, [load]);

  const act = async (a: Alert, kind: 'acknowledge' | 'resolve') => {
    setBusyId(a.id);
    setActionError(null);
    try {
      if (kind === 'acknowledge') await apiService.acknowledgeAlert(a.id);
      else await apiService.resolveAlert(a.id);
      await load();
    } catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status;
      setActionError({
        id: a.id,
        text: status === 403
          ? 'Your role can’t change alerts. Acknowledging and resolving needs the analyst role or higher.'
          : `Couldn't ${kind} this alert. Try again.`,
      });
    } finally {
      setBusyId('');
    }
  };

  const severities = useMemo(() => Array.from(new Set(alerts.map((a) => a.severity))).sort(), [alerts]);
  const rows = useMemo(() => {
    const found = alerts.filter((a) =>
      (severity === 'all' || a.severity === severity) &&
      (state === 'all' || (state === 'open' ? !a.resolved_at : !!a.resolved_at)));
    const byAge = sortBy(found, (a) => Date.parse(a.created_at), order === 'oldest' ? 'asc' : 'desc');
    // Sorting keeps ties in order, so equal severities stay newest first
    return order === 'severity' ? sortBy(byAge, (a) => SEVERITY_RANK[a.severity] ?? 0, 'desc') : byAge;
  }, [alerts, severity, state, order]);
  const shown = paginate(rows, page, PAGE_SIZE);
  const openCount = alerts.filter((a) => !a.resolved_at).length;
  const unackCount = alerts.filter((a) => !a.resolved_at && !a.acknowledged_at).length;

  return (
    <div className="stagger">
      <PageHeader title="Monitoring" description="Alerts raised by the backend. Acknowledge an alert to say you’re looking at it, resolve it once it’s dealt with." />

      <dl className="panel grid grid-cols-2 divide-x divide-line overflow-hidden">
        {[
          ['Open alerts', String(openCount), openCount ? 'text-warn' : ''],
          ['Not yet acknowledged', String(unackCount), unackCount ? 'text-risk' : ''],
        ].map(([label, value, tone]) => (
          <div key={label} className="px-5 py-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className={`mt-1 font-display text-4xl font-bold tracking-tight ${tone}`}>
              {loading ? <Skeleton className="mt-2 h-8 w-12" /> : <CountUp value={Number(value)} format={(n) => String(Math.round(n))} />}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-wrap gap-3">
        <label htmlFor="mon-severity" className="sr-only">Severity</label>
        <select id="mon-severity" value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1); }} className={selectClass}>
          <option value="all">All severities</option>
          {severities.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
        </select>
        <label htmlFor="mon-state" className="sr-only">Status</label>
        <select id="mon-state" value={state} onChange={(e) => { setState(e.target.value); setPage(1); }} className={selectClass}>
          <option value="open">Unresolved</option>
          <option value="resolved">Resolved</option>
          <option value="all">All alerts</option>
        </select>
        <label htmlFor="mon-order" className="sr-only">Sort alerts</label>
        <select id="mon-order" value={order} onChange={(e) => { setOrder(e.target.value); setPage(1); }} className={selectClass}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="severity">Most severe first</option>
        </select>
      </div>

      <section aria-label="Alerts" className="mt-4">
        {loadError ? (
          <p role="alert" className="panel px-5 py-6 text-sm text-risk">{loadError}</p>
        ) : loading ? (
          <div className="panel space-y-3 px-5 py-4">
            <span role="status" className="sr-only">Loading…</span>
            <Skeleton className="h-5 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-1/2" />
          </div>
        ) : rows.length === 0 ? (
          <div className="panel">
            <EmptyState
              title={alerts.length === 0 ? 'No alerts yet' : 'No alerts match these filters'}
              hint={alerts.length === 0 ? 'Alerts the backend raises will appear here.' : 'Change the severity or status filter.'}
            />
          </div>
        ) : (
          <ul className="space-y-3">
            {shown.items.map((a) => (
              <li key={a.id} className="panel relative overflow-hidden py-5 pl-7 pr-6">
                <span className={`absolute inset-y-0 left-0 w-1 ${EDGE[a.severity] ?? 'bg-muted'}`} aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <div className="min-w-0 flex-1 basis-72">
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className={`rounded-full bg-raised px-2.5 py-0.5 text-xs font-medium capitalize ${SEVERITY_TONE[a.severity] ?? 'text-muted'}`}>{a.severity}</span>
                      <span className="font-display text-lg font-bold">{a.title}</span>
                    </p>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed">{a.message}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted">
                      <span className="font-mono">{a.type}</span>
                      {a.resource_id && <span className="break-all font-mono">{a.resource_id}</span>}
                      <ol className="flex flex-wrap gap-x-5 gap-y-1">
                        {[['Raised', a.created_at], ['Acknowledged', a.acknowledged_at], ['Resolved', a.resolved_at]].map(([label, at]) => (
                          <li key={label} className={`flex items-center gap-1.5 ${at ? '' : 'text-muted/80'}`}>
                            <i className={`h-2 w-2 rounded-full border-2 ${at ? 'border-mint bg-mint' : 'border-muted/50'}`} aria-hidden="true" />
                            {label}{at && ` ${dateTime.format(new Date(at))}`}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                  {!a.resolved_at && (
                    <div className="flex gap-2">
                      <button onClick={() => act(a, 'acknowledge')} disabled={!!busyId || !!a.acknowledged_at} className="btn btn-quiet">
                        {a.acknowledged_at ? 'Acknowledged' : 'Acknowledge'}
                      </button>
                      <button onClick={() => act(a, 'resolve')} disabled={!!busyId} className="btn btn-primary">Resolve</button>
                    </div>
                  )}
                </div>
                {actionError?.id === a.id && <p role="alert" className="mt-3 text-sm text-risk">{actionError.text}</p>}
              </li>
            ))}
          </ul>
        )}
        {!loadError && !loading && <Pager {...shown} onPage={setPage} label="Alert pages" />}
      </section>
    </div>
  );
};
