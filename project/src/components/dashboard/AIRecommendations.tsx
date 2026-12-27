import React, { useCallback, useEffect, useState } from 'react';
import { apiService } from '../../services/apiService';
import type { DryRun, Recommendation } from '../../services/apiTypes';
import { PageHeader } from '../ui/PageHeader';
import { CountUp } from '../ui/CountUp';
import { EmptyState } from '../ui/EmptyState';
import { Skeleton } from '../ui/Skeleton';
import { Icon } from '../ui/Icon';
import { Pill } from '../ui/Pill';
import { priorityTone } from '../ui/priorityTone';
import { apiMessage } from '../../utils/awsText';
import { Pager } from '../ui/Pager';
import { paginate, sortBy } from '../../utils/list';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const CATEGORIES = ['all', 'compute', 'storage', 'database'];
const PAGE_SIZE = 20;
// Cents in the evidence, so that now minus after visibly equals the saving
const exact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const PRIORITY_RANK: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
const ORDERS: Record<string, { label: string; key: (r: Recommendation) => number }> = {
  impact: { label: 'Largest saving first', key: (r) => r.impact },
  confidence: { label: 'Most certain first', key: (r) => r.confidence },
  priority: { label: 'Highest priority first', key: (r) => PRIORITY_RANK[r.priority] ?? 0 },
};
const selectClass = 'rounded-full border border-line bg-surface px-4 py-2.5 text-sm text-fg focus:border-ember focus:outline-none';
const confidenceColor = (c: number) => (c >= 90 ? 'text-mint' : c >= 70 ? 'text-warn' : 'text-risk');

interface CardState { open: boolean; busy: '' | 'dry' | 'apply'; plan: DryRun | null; error: string }
const blank: CardState = { open: false, busy: '', plan: null, error: '' };
const NOT_ALLOWED = 'Your role does not allow this.';

export const AIRecommendations: React.FC = () => {
  const [recs, setRecs] = useState<Recommendation[]>([]);
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [order, setOrder] = useState('impact');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');
  const [cards, setCards] = useState<Record<string, CardState>>({});

  const patch = (id: string, p: Partial<CardState>) =>
    setCards((c) => ({ ...c, [id]: { ...blank, ...c[id], ...p } }));

  // Promise callbacks (not async/await) so the effect below doesn't set state synchronously
  const load = useCallback(
    () =>
      apiService
        .getRecommendations()
        .then((r) => { setRecs(r); setPageError(''); })
        .catch(() => setPageError("Couldn't load recommendations. Check that the backend is running, then reload."))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => { load(); }, [load]);

  const generate = async () => {
    setGenerating(true);
    setPageError('');
    setNotice('');
    try {
      const res = await apiService.generateRecommendations();
      await load();
      setNotice(res?.count ? `Found ${res.count} ${res.count === 1 ? 'saving' : 'savings'} in your resources.` : 'No savings found. Instances need CPU data from a sync, and volumes must be unattached for 7 days.');
    } catch {
      setPageError("Couldn't generate recommendations. Your role may not allow this.");
    } finally {
      setGenerating(false);
    }
  };

  const review = async (id: string) => {
    patch(id, { open: true, busy: 'dry', error: '', plan: null });
    try {
      patch(id, { busy: '', plan: await apiService.dryRunRecommendation(id) });
    } catch (e) {
      patch(id, { busy: '', error: (e as { response?: { status?: number } }).response?.status === 403 ? NOT_ALLOWED : apiMessage(e, "Couldn't run the dry run.") });
    }
  };

  const apply = async (id: string) => {
    const plan = cards[id]?.plan;
    if (!plan) return;
    patch(id, { busy: 'apply', error: '' });
    try {
      await apiService.applyRecommendation(id, plan.id);
      setRecs((r) => r.map((x) => (x.id === id ? { ...x, status: 'applied' } : x)));
      patch(id, { busy: '', plan: null });
    } catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status;
      patch(id, { busy: '', error: status === 403 ? NOT_ALLOWED : apiMessage(e, "Couldn't apply."), plan: status === 409 ? null : plan });
    }
  };

  const statuses = [...new Set(recs.map((r) => r.status))].sort();
  const found = recs.filter((r) => (category === 'all' || r.category === category) && (status === 'all' || r.status === status));
  const shown = paginate(sortBy(found, ORDERS[order].key, 'desc'), page, PAGE_SIZE);
  const open = recs.filter((r) => r.status === 'pending');
  const potential = open.reduce((s, r) => s + r.impact, 0);

  return (
    <div className="stagger">
      <PageHeader title="Recommendations" description="Ranked changes that would lower the bill, with the reasoning and risks for each.">
        <button onClick={generate} disabled={generating} className="btn btn-primary">
          <Icon name="spark" className="h-4 w-4" />
          {generating ? 'Generating…' : 'Generate new'}
        </button>
      </PageHeader>

      <div className="mb-6">
        <div className="font-display text-6xl font-extrabold tracking-tight text-mint">
          {loading ? <Skeleton className="h-12 w-40" /> : <CountUp value={potential} format={(n) => usd.format(n)} />}
        </div>
        <p className="mt-1 text-sm text-muted">
          per month across {open.length} open {open.length === 1 ? 'recommendation' : 'recommendations'}
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        {CATEGORIES.map((c) => (
          <button
            key={c} onClick={() => { setCategory(c); setPage(1); }} aria-pressed={category === c}
            className={`btn capitalize ${category === c ? 'btn-primary' : 'btn-quiet'}`}
          >
            {c === 'all' ? 'All' : c} ({c === 'all' ? recs.length : recs.filter((r) => r.category === c).length})
          </button>
        ))}
        <div className="ml-auto flex flex-wrap gap-2">
          <label htmlFor="rec-status" className="sr-only">Status</label>
          <select id="rec-status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={`${selectClass} capitalize`}>
            <option value="all">All statuses</option>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <label htmlFor="rec-order" className="sr-only">Sort recommendations</label>
          <select id="rec-order" value={order} onChange={(e) => { setOrder(e.target.value); setPage(1); }} className={selectClass}>
            {Object.entries(ORDERS).map(([v, o]) => <option key={v} value={v}>{o.label}</option>)}
          </select>
        </div>
      </div>

      {notice && <p role="status" className="mb-4 text-sm text-muted">{notice}</p>}
      {pageError && <p role="alert" className="mb-4 text-sm text-risk">{pageError}</p>}
      {loading ? (
        <div className="panel space-y-3 px-5 py-4">
          <span role="status" className="sr-only">Loading…</span>
          <Skeleton className="h-5 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-5 w-1/2" />
        </div>
      ) : found.length === 0 ? (
        <div className="panel">
          <EmptyState
            title={recs.length === 0 ? 'No recommendations yet' : 'No recommendations match these filters'}
            hint={recs.length === 0 ? 'Generate new ones to see ranked savings.' : 'Change the category or status.'}
          />
        </div>
      ) : (
        <ul className="space-y-3">
          {shown.items.map((r, i) => {
            const rank = shown.from + i;
            const s = cards[r.id] ?? blank;
            const applied = r.status !== 'pending';
            return (
              <li key={r.id} className="panel overflow-hidden">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                  <button
                    onClick={() => patch(r.id, { open: !s.open })} aria-expanded={s.open} aria-controls={`rec-${r.id}`}
                    className="flex min-w-0 flex-1 basis-56 items-start gap-3 text-left"
                  >
                    <span className={`mt-0.5 min-w-7 shrink-0 font-display text-2xl font-extrabold leading-none ${rank === 1 ? 'text-ember' : 'text-muted'}`} aria-hidden="true">{rank}</span>
                    <span className="min-w-0">
                      <span className="block font-display text-[17px] font-bold leading-snug">{r.title}</span>
                      <span className="mt-0.5 block text-sm text-muted">{r.description}</span>
                    </span>
                    <Icon name="chev" className={`ml-auto mt-1 h-5 w-5 shrink-0 transition-transform duration-200 ease-out ${s.open ? 'rotate-180' : ''}`} />
                  </button>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <Pill tone={priorityTone[r.priority] ?? 'plain'} className="capitalize">{r.priority}</Pill>
                    <span className={confidenceColor(r.confidence)}>{r.confidence}% sure</span>
                    <span className="font-display text-2xl font-extrabold text-mint">{usd.format(r.impact)}<span className="text-sm font-normal text-muted">/mo</span></span>
                  </div>
                  {applied ? (
                    <span className="rounded-full bg-mint/10 px-4 py-2 text-sm font-medium capitalize text-mint">{r.status}</span>
                  ) : (
                    <button onClick={() => review(r.id)} disabled={s.busy !== ''} className="btn btn-primary">
                      {s.busy === 'dry' ? 'Checking…' : 'Review dry run'}
                    </button>
                  )}
                </div>

                {s.open && (
                  <div id={`rec-${r.id}`} className="page-in space-y-5 border-t border-line px-5 py-5 text-sm">
                    <div>
                      <h3 className="font-medium">Why</h3>
                      <p className="mt-1 text-muted">{r.reasoning}</p>
                    </div>
                    <div>
                      <h3 className="font-medium">Evidence</h3>
                      {r.evidence ? (
                        <dl className="mt-1 grid gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
                          {[
                            [r.evidence.metric, r.evidence.value],
                            ['Rule', r.evidence.rule],
                            ['Time window', r.evidence.window],
                            ['Price source', r.evidence.price_source],
                            ['Cost each month', `${exact.format(r.evidence.monthly_before)} now, ${exact.format(r.evidence.monthly_after)} after`],
                          ].map(([term, detail]) => (
                            <React.Fragment key={term}>
                              <dt className="text-muted">{term}</dt>
                              <dd className="max-sm:mb-2">{detail}</dd>
                            </React.Fragment>
                          ))}
                        </dl>
                      ) : (
                        <p className="mt-1 text-muted">No measurements are recorded for this one. Recommendations generated from synced resources include them.</p>
                      )}
                    </div>
                    <div className="grid gap-5 sm:grid-cols-2">
                      <div>
                        <h3 className="font-medium">Risks</h3>
                        <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">{r.risks.map((x) => <li key={x}>{x}</li>)}</ul>
                      </div>
                      <div>
                        <h3 className="font-medium">Affects</h3>
                        <p className="mt-1 break-all font-mono text-xs text-muted">{r.resource_ids.join(', ')}</p>
                        <p className="mt-2 text-muted">About {r.estimated_time_hours} {r.estimated_time_hours === 1 ? "hour" : "hours"} of work · template <span className="font-mono text-xs">{r.playbook_template}</span></p>
                      </div>
                    </div>
                    {s.plan && (
                      <div className="rounded-xl border border-line p-4">
                        <h3 className="font-medium">Dry run</h3>
                        <ol className="mt-2 list-decimal space-y-1 pl-5">
                          {s.plan.steps.map((st, n) => (
                            <li key={n}>{st.action}: <span className="font-medium">{st.resource}</span>{st.from !== '-' && <span className="text-muted"> ({st.from} to {st.to})</span>}</li>
                          ))}
                        </ol>
                        {s.plan.lint.length === 0
                          ? <p className="mt-3 text-mint">Playbook check passed.</p>
                          : <ul role="alert" className="mt-3 list-disc pl-5 text-risk">{s.plan.lint.map((x) => <li key={x}>{x}</li>)}</ul>}
                        <p className="mt-2 text-muted">Nothing was changed and no cloud account was contacted. Optelos does not run playbooks yet, so approving records your approval and runs a simulated execution.</p>
                        <details className="mt-3">
                          <summary className="cursor-pointer text-muted">Playbook</summary>
                          <pre className="mt-2 max-h-80 overflow-auto rounded-xl bg-void p-4 font-mono text-xs leading-relaxed text-fg/80"><code>{s.plan.playbook}</code></pre>
                        </details>
                        <button onClick={() => apply(r.id)} disabled={s.busy !== '' || s.plan.lint.length > 0} className="btn btn-primary mt-4">
                          {s.busy === 'apply' ? 'Applying…' : 'Approve and apply'}
                        </button>
                      </div>
                    )}
                    {s.error && <p role="alert" className="text-risk">{s.error}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!loading && <Pager {...shown} onPage={setPage} label="Recommendation pages" />}
    </div>
  );
};
