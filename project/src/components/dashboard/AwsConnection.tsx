import React, { useEffect, useState } from 'react';
import { apiService, AwsConnectionView, AwsCost, AwsSyncResult } from '../../services/apiService';
import { apiMessage, describeSync, optimizerNote, parseRegions, usdPrecise } from '../../utils/awsText';

const dateFmt = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const badge = 'rounded-full px-2.5 py-0.5 text-xs font-medium';
const input = 'w-full max-w-xl rounded-md border border-line bg-surface px-3 py-2 font-mono text-sm text-fg placeholder:text-muted disabled:opacity-50';
const STATUS = {
  pending: { text: 'Not tested yet', cls: 'bg-raised text-muted' },
  connected: { text: 'Connected', cls: 'bg-mint/10 text-mint' },
  failed: { text: 'Test failed', cls: 'bg-risk/10 text-risk' },
} as const;

const CopyButton: React.FC<{ text: string; label: string }> = ({ text, label }) => {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      setDone(false); // blocked clipboard: the text is on screen to select
    }
  };
  return <button type="button" className="btn btn-quiet" onClick={copy}>{done ? 'Copied' : label}</button>;
};

export const AwsConnection: React.FC = () => {
  const [view, setView] = useState<AwsConnectionView | null>(null);
  const [loadError, setLoadError] = useState('');
  const [cost, setCost] = useState<AwsCost | null>(null);
  const [roleArn, setRoleArn] = useState('');
  const [regionText, setRegionText] = useState('us-east-1');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [syncResult, setSyncResult] = useState<AwsSyncResult | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const adopt = (v: AwsConnectionView) => {
    setView(v);
    setRoleArn((cur) => cur || v.connection?.role_arn || '');
    if (v.connection?.sync_regions) setRegionText(v.connection.sync_regions.join(', '));
  };

  useEffect(() => {
    apiService.getAwsConnection().then(adopt).catch(() => setLoadError("Couldn't load the AWS connection."));
    apiService.getAwsCosts().then((r) => setCost(r.cost)).catch(() => undefined); // costs are optional; the rest still works
  }, []);

  const run = async (name: string, action: () => Promise<string | void>, fallback: string) => {
    setBusy(name);
    setMessage(null);
    try {
      const ok = await action();
      if (ok) setMessage({ kind: 'ok', text: ok });
    } catch (e) {
      setMessage({ kind: 'error', text: apiMessage(e, fallback) });
    } finally {
      setBusy('');
    }
  };

  const create = () => run('create', async () => { adopt(await apiService.saveAwsConnection()); }, "Couldn't create the connection.");
  const saveRole = () => run('save', async () => { adopt(await apiService.saveAwsConnection(roleArn.trim())); return 'Role saved. Test the connection next.'; }, "Couldn't save the role.");
  const test = () => run('test', async () => {
    const v = await apiService.testAwsConnection();
    adopt(v);
    return v.connection?.status === 'connected' ? `Connected to AWS account ${v.connection.account_id}.` : undefined;
  }, "Couldn't test the connection.");
  const sync = () => {
    const parsed = parseRegions(regionText);
    if (parsed.error) return setMessage({ kind: 'error', text: parsed.error });
    return run('sync', async () => {
      const r = await apiService.syncAws(parsed.regions);
      setSyncResult(r);
      adopt(await apiService.getAwsConnection());
      return `Sync finished. ${describeSync(r)}`;
    }, "Couldn't sync the inventory.");
  };
  const refreshCosts = () => run('costs', async () => { setCost((await apiService.refreshAwsCosts()).cost); return 'Costs refreshed.'; }, "Couldn't refresh the costs.");
  const remove = () => run('remove', async () => {
    await apiService.deleteAwsConnection();
    setView((v) => (v ? { ...v, connection: null, template: null } : v));
    setRoleArn(''); setCost(null); setSyncResult(null); setConfirmRemove(false);
    return 'AWS connection removed.';
  }, "Couldn't remove the connection.");

  const c = view?.connection ?? null;
  const optimizer = syncResult?.compute_optimizer ?? c?.last_sync_summary?.compute_optimizer;
  const note = optimizerNote(optimizer);

  return (
    <section role="tabpanel" id="panel-aws" aria-labelledby="tab-aws" className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold">AWS account</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Optelos reads your account through a read-only role that you create in AWS. It never asks for access keys, and the role cannot change or delete anything.
        </p>
      </div>

      {loadError && <p role="alert" className="text-sm text-risk">{loadError}</p>}
      {!view && !loadError && <p role="status" className="text-sm text-muted">Loading…</p>}

      {view && !c && (
        <div className="panel px-5 py-5">
          <p className="text-sm text-muted">No AWS account is connected yet. Creating the connection gives you an external ID and a role template to use in AWS.</p>
          <button className="btn btn-primary mt-4" onClick={create} disabled={busy === 'create'}>{busy === 'create' ? 'Creating…' : 'Create connection'}</button>
        </div>
      )}

      {view && c && (
        <>
          <div className="panel flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
            <span className={`${badge} ${STATUS[c.status].cls}`}>{STATUS[c.status].text}</span>
            {c.account_id && <span className="font-mono text-sm">Account {c.account_id}</span>}
            {c.last_checked_at && <span className="text-sm text-muted">Tested {dateFmt.format(new Date(c.last_checked_at))}</span>}
            {c.error && <p role="alert" className="basis-full text-sm text-risk">{c.error}</p>}
          </div>

          <div className="panel px-5 py-5">
            <h3 className="font-display text-base font-semibold">1. Create the role in AWS</h3>
            <p className="mt-1 text-sm text-muted">Deploy the template in the AWS account you want to read. It asks for no input: the external ID is already in it.</p>
            <dl className="mt-4 text-sm">
              <dt className="text-muted">External ID</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-3"><code className="break-all font-mono">{c.external_id}</code><CopyButton text={c.external_id} label="Copy ID" /></dd>
            </dl>
            {view.server_configured && view.template ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium">Role template (CloudFormation)</summary>
                <pre tabIndex={0} aria-label="Role template" className="mt-3 max-h-80 overflow-auto rounded-md border border-line bg-surface p-4 font-mono text-xs">{view.template}</pre>
                <div className="mt-3"><CopyButton text={view.template} label="Copy template" /></div>
              </details>
            ) : (
              <p className="mt-4 text-sm text-muted">This server has no AWS identity set up yet, so the template can't be generated. The person who runs the server sets <code className="font-mono">OPTELOS_AWS_PRINCIPAL_ARN</code>.</p>
            )}
          </div>

          <div className="panel px-5 py-5">
            <h3 className="font-display text-base font-semibold">2. Save the role and test it</h3>
            <label htmlFor="aws-role-arn" className="mt-3 block text-sm text-muted">Role ARN</label>
            <input id="aws-role-arn" className={`${input} mt-1`} value={roleArn} onChange={(e) => setRoleArn(e.target.value)}
              placeholder="arn:aws:iam::123456789012:role/OptelosReadOnly…" autoComplete="off" spellCheck={false} />
            <div className="mt-3 flex flex-wrap gap-3">
              <button className="btn btn-primary" onClick={saveRole} disabled={!roleArn.trim() || busy === 'save'}>{busy === 'save' ? 'Saving…' : 'Save role'}</button>
              <button className="btn btn-quiet" onClick={test} disabled={!c.role_arn || busy === 'test'}>{busy === 'test' ? 'Testing…' : 'Test connection'}</button>
            </div>
          </div>

          <div className="panel px-5 py-5">
            <h3 className="font-display text-base font-semibold">3. Sync the inventory</h3>
            <p className="mt-1 text-sm text-muted">Reads EC2 instances, EBS volumes and RDS databases, their 14-day CPU average and any Compute Optimizer finding.</p>
            <label htmlFor="aws-regions" className="mt-3 block text-sm text-muted">Regions (up to 5, separated by commas)</label>
            <input id="aws-regions" className={`${input} mt-1`} value={regionText} onChange={(e) => setRegionText(e.target.value)} autoComplete="off" spellCheck={false} />
            <div className="mt-3">
              <button className="btn btn-primary" onClick={sync} disabled={c.status !== 'connected' || busy === 'sync'}>{busy === 'sync' ? 'Syncing…' : 'Sync now'}</button>
              {c.status !== 'connected' && <span className="ml-3 text-sm text-muted">Test the connection first.</span>}
            </div>
            {c.last_sync_at && (
              <p className="mt-4 text-sm text-muted">
                Last sync {dateFmt.format(new Date(c.last_sync_at))}{c.last_sync_summary?.scheduled ? ' (scheduled)' : ''}:{' '}
                {c.last_sync_status === 'ok' && c.last_sync_summary ? describeSync(c.last_sync_summary) : <span className="text-risk">{c.last_sync_error ?? 'failed'}</span>}
              </p>
            )}
            {note && <p className="mt-2 text-sm text-muted">{note}</p>}
          </div>

          <div className="panel px-5 py-5">
            <h3 className="font-display text-base font-semibold">4. Costs</h3>
            <p className="mt-1 text-sm text-muted">The last 30 days from Cost Explorer. AWS charges about $0.01 per request, so a refresh is limited to once every few hours.</p>
            {cost ? (
              <>
                <p className="mt-4 font-display text-2xl font-bold tabular-nums">{usdPrecise(cost.total, cost.currency)}</p>
                <p className="text-sm text-muted">{cost.period_start} to {cost.period_end}, fetched {dateFmt.format(new Date(cost.fetched_at))}</p>
                {cost.by_service.length > 0 && (
                  <table className="mt-3 w-full max-w-xl text-left text-sm">
                    <caption className="sr-only">Cost by AWS service, largest first</caption>
                    <thead className="text-xs text-muted"><tr><th scope="col" className="py-1.5 font-medium">Service</th><th scope="col" className="py-1.5 text-right font-medium">Cost</th></tr></thead>
                    <tbody>
                      {cost.by_service.slice(0, 8).map((s) => (
                        <tr key={s.service} className="border-t border-line"><td className="py-1.5">{s.service}</td><td className="py-1.5 text-right font-mono tabular-nums">{usdPrecise(s.amount, cost.currency)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            ) : (
              <p className="mt-4 text-sm text-muted">No cost data yet.</p>
            )}
            <div className="mt-4"><button className="btn btn-quiet" onClick={refreshCosts} disabled={c.status !== 'connected' || busy === 'costs'}>{busy === 'costs' ? 'Refreshing…' : 'Refresh costs'}</button></div>
          </div>

          <div className="panel px-5 py-5">
            <h3 className="font-display text-base font-semibold">Remove the connection</h3>
            <p className="mt-1 text-sm text-muted">Deletes the saved role, external ID and cached costs. Resources already discovered stay in the inventory. Delete the role in AWS separately.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              {confirmRemove ? (
                <>
                  <button className="btn btn-primary" onClick={remove} disabled={busy === 'remove'}>{busy === 'remove' ? 'Removing…' : 'Yes, remove it'}</button>
                  <button className="btn btn-quiet" onClick={() => setConfirmRemove(false)}>Keep it</button>
                </>
              ) : (
                <button className="btn btn-quiet" onClick={() => setConfirmRemove(true)}>Remove connection</button>
              )}
            </div>
          </div>
        </>
      )}

      {message && <p role={message.kind === 'error' ? 'alert' : 'status'} className={`text-sm ${message.kind === 'error' ? 'text-risk' : 'text-mint'}`}>{message.text}</p>}
    </section>
  );
};
