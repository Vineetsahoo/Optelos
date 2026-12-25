import React, { useEffect, useState } from 'react';
import { apiService } from '../../services/apiService';
import { PageHeader } from '../ui/PageHeader';
import { Icon, IconName } from '../ui/Icon';
import { User } from '../../types';
import { AuditLog } from './AuditLog';
import { AwsConnection } from './AwsConnection';

// shortcut: these actions have no backend endpoint (or credentials form) yet; enable them once main.py implements them
const COMING_SOON = 'Coming soon: not connected to the backend yet';

const DEMO_NOTICE = 'This tab shows how the screen will look. Its controls are off until they save to the server.';
const humanise = (p: string) => p.replace(/_/g, ' ');
const dateFmt = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

const badge = 'rounded-full px-2.5 py-0.5 text-xs font-medium';

const PROVIDERS = [
  { id: 'aws', label: 'AWS', region: 'us-east-1' },
  { id: 'azure', label: 'Azure', region: 'eastus' },
  { id: 'gcp', label: 'Google Cloud', region: 'us-central1' },
  { id: 'digitalocean', label: 'DigitalOcean', region: 'nyc3' },
];

export const Settings: React.FC<{ currentUser?: User | null }> = ({ currentUser }) => {
  const [activeTab, setActiveTab] = useState('providers');
  const [connected, setConnected] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [providerError, setProviderError] = useState('');

  useEffect(() => {
    apiService.getProviders()
      .then((r) => setConnected((r as { connected_providers: string[] }).connected_providers))
      .catch(() => setProviderError("Couldn't load provider status."));
  }, []);

  const toggle = async (id: string, isOn: boolean) => {
    setBusy(id);
    setProviderError('');
    try {
      if (isOn) await apiService.disconnectProvider(id);
      else await apiService.connectProvider(id, { provider: id, region: PROVIDERS.find((p) => p.id === id)!.region });
      setConnected((c) => (isOn ? c.filter((x) => x !== id) : [...c, id]));
    } catch {
      setProviderError("Couldn't change that connection. Your role may not allow it (managers and admins can).");
    } finally {
      setBusy('');
    }
  };
  const tabs: { id: string; name: string; icon: IconName; demo?: boolean }[] = [
    { id: 'providers', name: 'Cloud providers', icon: 'inventory' },
    { id: 'security', name: 'Security', icon: 'shield', demo: true },
    { id: 'notifications', name: 'Notifications', icon: 'bell', demo: true },
    { id: 'database', name: 'Database', icon: 'db', demo: true },
    { id: 'api', name: 'API keys', icon: 'cloud-key', demo: true },
  ];

  if (currentUser?.permissions.includes('manage_settings')) tabs.splice(1, 0, { id: 'aws', name: 'AWS account', icon: 'cloud-key' });
  if (currentUser?.permissions.includes('view_audit_logs')) tabs.push({ id: 'audit', name: 'Audit log', icon: 'shield' });

  const notificationOptions = ['Cost alerts', 'Optimization recommendations', 'Security alerts'];

  const inputClass = 'w-full max-w-md rounded-md border border-line bg-surface px-3 py-2 text-sm text-fg placeholder:text-muted disabled:opacity-50';

  return (
    <div className="stagger space-y-6">
      <PageHeader title="Settings" description="Provider connections, security, notifications and access for this workspace." />

      <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8">
      <div role="tablist" aria-label="Settings sections" aria-orientation="vertical" className="flex gap-1 self-start overflow-x-auto lg:flex-col">
        {tabs.map(tab => (
          <button
            key={tab.id}
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
              activeTab === tab.id ? 'bg-raised text-fg' : 'text-muted [@media(hover:hover)_and_(pointer:fine)]:hover:text-fg'
            }`}
          >
            <Icon name={tab.icon} className="h-5 w-5 shrink-0" />
            {tab.name}
            {tab.demo && <span className="ml-auto rounded-full border border-line px-2 py-px text-[11px] font-normal text-muted">demo</span>}
          </button>
        ))}
      </div>

      <div className="min-w-0 space-y-6">
      {activeTab === 'providers' && (
        <>
          <section role="tabpanel" id="panel-providers" aria-labelledby="tab-providers">
            <h2 className="font-display text-xl font-bold">Cloud provider connections</h2>
            <p className="mt-1 text-sm text-muted">
              Connecting records the provider in the backend. Credentials are not validated or used yet. AWS has a real connection of its own in the AWS account tab, for admins and managers.
            </p>
            <ul className="mt-4 grid gap-3.5 xl:grid-cols-2">
              {PROVIDERS.map(({ id, label }) => {
                const on = connected.includes(id);
                return (
                  <li key={id} className="panel flex items-center gap-4 px-5 py-4">
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-raised font-display text-lg font-extrabold ${on ? 'text-ember' : 'text-muted'}`} aria-hidden="true">{label[0]}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{label}</p>
                      <span className={`mt-1 inline-block ${badge} ${on ? 'bg-mint/10 text-mint' : 'bg-raised text-muted'}`}>{on ? 'Connected' : 'Not connected'}</span>
                    </div>
                    <button onClick={() => toggle(id, on)} disabled={busy === id} className={`btn ${on ? 'btn-quiet' : 'btn-primary'}`}>
                      {busy === id ? 'Saving…' : on ? 'Disconnect' : 'Connect'}
                    </button>
                  </li>
                );
              })}
            </ul>
            {providerError && <p role="alert" className="mt-3 text-sm text-risk">{providerError}</p>}
          </section>

          {currentUser && (
            <section aria-label="Your access" className="panel">
              <div className="flex items-center justify-between gap-4 px-6 py-4">
                <h2 className="font-display text-lg font-bold">Your access</h2>
                <span className={`${badge} bg-ember/15 capitalize text-ember-300`}>{currentUser.role}</span>
              </div>
              {currentUser.permissions.length > 0 && (
                <ul className="flex flex-wrap gap-2.5 border-t border-line px-6 py-5">
                  {currentUser.permissions.map((p) => <li key={p} className={`${badge} bg-mint/10 text-mint`}>{humanise(p)}</li>)}
                </ul>
              )}
              <p className="border-t border-line px-6 py-4 font-mono text-xs text-muted">
                {currentUser.email}
                {currentUser.lastLoginAt && <>, last sign-in {dateFmt.format(new Date(currentUser.lastLoginAt))}</>}
              </p>
            </section>
          )}
        </>
      )}

      {activeTab === 'aws' && <AwsConnection />}
      {activeTab === 'audit' && <AuditLog />}

      {activeTab === 'security' && (
        <section role="tabpanel" id="panel-security" aria-labelledby="tab-security" className="panel">
          <div className="px-5 py-4">
            <h2 className="font-display text-base font-semibold">Security</h2>
            <p className="mt-1 text-sm text-muted">{DEMO_NOTICE}</p>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4">
              <div>
                <h3 className="text-sm font-medium">Two-factor authentication</h3>
                <p className="text-sm text-muted">Add an extra layer of security to your account.</p>
              </div>
              <button disabled title={COMING_SOON} className="btn btn-primary">Enable</button>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4">
              <div>
                <h3 className="text-sm font-medium">API rate limiting</h3>
                <p className="text-sm text-muted">Control API access frequency.</p>
              </div>
              <span className={`${badge} bg-mint/10 text-mint`}>Enabled</span>
            </li>
          </ul>
        </section>
      )}

      {activeTab === 'notifications' && (
        <section role="tabpanel" id="panel-notifications" aria-labelledby="tab-notifications" className="panel">
          <div className="px-5 py-4">
            <h2 className="font-display text-base font-semibold">Notification preferences</h2>
            <p className="mt-1 text-sm text-muted">{DEMO_NOTICE}</p>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {notificationOptions.map((label) => (
              <li key={label}>
                <label className="flex items-center justify-between gap-4 px-5 py-4 text-sm font-medium">
                  {label}
                  <input type="checkbox" className="h-4 w-4 rounded border-line accent-ember disabled:opacity-50" defaultChecked disabled />
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      {activeTab === 'database' && (
        <section role="tabpanel" id="panel-database" aria-labelledby="tab-database" className="panel">
          <div className="px-5 py-4">
            <h2 className="font-display text-base font-semibold">Database configuration</h2>
            <p className="mt-1 text-sm text-muted">{DEMO_NOTICE}</p>
          </div>
          <div className="space-y-5 border-t border-line px-5 py-4">
            <div>
              <label htmlFor="db-conn" className="mb-1.5 block text-sm font-medium">Connection string</label>
              <input
                id="db-conn"
                type="text"
                className={`${inputClass} font-mono`}
                placeholder="postgresql://user:pass@host:port/db"
                disabled
              />
            </div>
            <div>
              <label htmlFor="db-backup" className="mb-1.5 block text-sm font-medium">Backup frequency</label>
              <select id="db-backup" className={inputClass} disabled>
                <option>Daily</option>
                <option>Weekly</option>
                <option>Monthly</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'api' && (
        <section role="tabpanel" id="panel-api" aria-labelledby="tab-api" className="panel">
          <div className="px-5 py-4">
            <h2 className="font-display text-base font-semibold">API keys</h2>
            <p className="mt-1 text-sm text-muted">{DEMO_NOTICE}</p>
          </div>
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[640px]">
              <thead className="border-b border-line">
                <tr>
                  <th scope="col" className="th pl-5">Name</th>
                  <th scope="col" className="th">Key</th>
                  <th scope="col" className="th">Status</th>
                  <th scope="col" className="th pr-5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="td pl-5 text-left font-medium">Production API key</th>
                  <td className="td font-mono text-muted">sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx</td>
                  <td className="td"><span className={`${badge} bg-mint/10 text-mint`}>Active</span></td>
                  <td className="td pr-5">
                    <div className="flex justify-end gap-2">
                      <button disabled title={COMING_SOON} className="btn btn-quiet">Regenerate</button>
                      <button disabled title={COMING_SOON} className="btn btn-quiet text-risk">Revoke</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
      </div>
      </div>
    </div>
  );
};
