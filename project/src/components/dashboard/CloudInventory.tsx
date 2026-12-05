import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, RefreshCw } from 'lucide-react';
import { apiService } from '../../services/apiService';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';
import { PageHeader } from '../ui/PageHeader';

interface Resource {
  id: string;
  name: string;
  type: string;
  provider: string;
  region: string;
  size: string;
  cost: number;
  utilization: number;
  status: string;
}

const PROVIDER_LABEL: Record<string, string> = { aws: 'AWS', azure: 'Azure', gcp: 'Google Cloud' };
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
// Under 30% is where the backend starts flagging a resource as underused
const LOW_UTILIZATION = 30;

const utilizationColor = (u: number) => (u >= 70 ? 'text-mint' : u >= LOW_UTILIZATION ? 'text-warn' : 'text-risk');

export const CloudInventory: React.FC = () => {
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [provider, setProvider] = useState('all');
  const [syncing, setSyncing] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(
    () =>
      apiService
        .getResources()
        .then((r) => { setResources(r as Resource[]); setLoadError(''); })
        .catch(() => setLoadError("Couldn't load resources. Check that the backend is running, then reload."))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => { load(); }, [load]);

  const sync = async () => {
    setSyncing(true);
    setNote('');
    try {
      const res = (await apiService.syncResources(provider === 'all' ? undefined : provider)) as { resources_added: number };
      await load();
      setNote(res.resources_added ? `Sync finished: ${res.resources_added} new resource found.` : 'Sync finished: nothing new for this provider.');
    } catch {
      setNote("Sync failed. Your role may not allow syncing, or the backend isn't reachable.");
    } finally {
      setSyncing(false);
    }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter(
      (r) => (provider === 'all' || r.provider === provider) && (!q || r.name.toLowerCase().includes(q) || r.type.toLowerCase().includes(q))
    );
  }, [resources, search, provider]);

  const totalCost = rows.reduce((s, r) => s + r.cost, 0);
  const avgUtil = rows.length ? Math.round(rows.reduce((s, r) => s + r.utilization, 0) / rows.length) : 0;
  const underused = rows.filter((r) => r.utilization < LOW_UTILIZATION).length;

  return (
    <div>
      <PageHeader title="Cloud inventory" description="Every resource the backend knows about, across providers. Resources are demo data until real cloud accounts are connected.">
        <button onClick={sync} disabled={syncing} className="btn btn-primary">
          <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
          {syncing ? 'Syncing…' : 'Sync resources'}
        </button>
      </PageHeader>

      <p role="status" aria-live="polite" className="mb-4 min-h-5 text-sm text-muted">{note}</p>

      <dl className="panel grid grid-cols-2 divide-x divide-line overflow-hidden lg:grid-cols-4">
        {[
          ['Resources', rows.length.toLocaleString(), ''],
          ['Monthly cost', money.format(totalCost), ''],
          ['Average utilization', `${avgUtil}%`, ''],
          [`Under ${LOW_UTILIZATION}% utilized`, String(underused), underused ? 'text-warn' : ''],
        ].map(([label, value, tone]) => (
          <div key={label} className="px-5 py-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className={`mt-1 font-display text-3xl font-semibold tracking-tight ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-wrap gap-3">
        <div className="relative min-w-0 flex-1 basis-64">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <label htmlFor="inv-search" className="sr-only">Search resources</label>
          <input
            id="inv-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or type…" autoComplete="off" spellCheck={false}
            className="w-full rounded-full border border-line bg-surface py-2.5 pl-11 pr-4 text-sm placeholder:text-muted focus:border-ember focus:outline-none"
          />
        </div>
        <label htmlFor="inv-provider" className="sr-only">Provider</label>
        <select
          id="inv-provider" value={provider} onChange={(e) => setProvider(e.target.value)}
          className="rounded-full border border-line bg-surface px-4 py-2.5 text-sm text-fg focus:border-ember focus:outline-none"
        >
          <option value="all">All providers</option>
          {Object.entries(PROVIDER_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <section aria-label="Resources" className="panel mt-4 overflow-hidden">
        {loadError ? (
          <p role="alert" className="px-5 py-6 text-sm text-risk">{loadError}</p>
        ) : loading ? (
          <div className="space-y-3 px-5 py-4">
            <span role="status" className="sr-only">Loading…</span>
            <Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-2/3" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title="No resources match" hint="Clear the search or pick another provider." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-line">
                <tr>
                  <th className="th pl-5" scope="col">Resource</th>
                  <th className="th" scope="col">Provider</th>
                  <th className="th" scope="col">Region</th>
                  <th className="th" scope="col">Size</th>
                  <th className="th text-right" scope="col">Cost / month</th>
                  <th className="th" scope="col">Utilization</th>
                  <th className="th pr-5" scope="col">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" className="td pl-5 text-left font-normal">
                      <p className="font-medium">{r.name}</p>
                      <p className="font-mono text-xs text-muted">{r.type}</p>
                    </th>
                    <td className="td">{PROVIDER_LABEL[r.provider] ?? r.provider}</td>
                    <td className="td text-muted">{r.region}</td>
                    <td className="td font-mono text-xs">{r.size}</td>
                    <td className="td text-right">{money.format(r.cost)}</td>
                    <td className={`td font-medium ${utilizationColor(r.utilization)}`}>{Math.round(r.utilization)}%</td>
                    <td className="td pr-5"><span className="rounded-full bg-raised px-2.5 py-0.5 text-xs">{r.status}</span></td>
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
