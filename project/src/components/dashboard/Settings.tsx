import React, { useEffect, useState } from 'react';
import { apiService } from '../../services/apiService';
import { PageHeader } from '../ui/PageHeader';

// shortcut: these actions have no backend endpoint (or credentials form) yet; enable them once main.py implements them
const COMING_SOON = 'Coming soon: not connected to the backend yet';

const NOT_CONNECTED_NOTE = 'These controls are not connected to the backend yet, so changes are not saved.';

const badge = 'rounded px-1.5 py-0.5 text-xs font-medium';

const PROVIDERS = [
  { id: 'aws', label: 'AWS', region: 'us-east-1' },
  { id: 'azure', label: 'Azure', region: 'eastus' },
  { id: 'gcp', label: 'Google Cloud', region: 'us-central1' },
  { id: 'digitalocean', label: 'DigitalOcean', region: 'nyc3' },
];

export const Settings: React.FC = () => {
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
  const tabs = [
    { id: 'providers', name: 'Cloud providers' },
    { id: 'security', name: 'Security' },
    { id: 'notifications', name: 'Notifications' },
    { id: 'database', name: 'Database' },
    { id: 'api', name: 'API keys' }
  ];

  const notificationOptions = ['Cost alerts', 'Optimization recommendations', 'Security alerts'];

  const inputClass = 'w-full max-w-md rounded-md border border-line bg-surface px-3 py-2 text-sm text-fg placeholder:text-muted';

  return (
    <div className="stagger space-y-6">
      <PageHeader title="Settings" description="Provider connections, security, notifications and access for this workspace." />

      <div role="tablist" aria-label="Settings sections" className="-mt-2 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map(tab => (
          <button
            key={tab.id}
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${
              activeTab === tab.id
                ? 'border-ember text-fg'
                : 'border-transparent text-muted hover:text-fg'
            }`}
          >
            {tab.name}
          </button>
        ))}
      </div>

      {activeTab === 'providers' && (
        <section role="tabpanel" id="panel-providers" aria-labelledby="tab-providers" className="panel">
          <div className="px-5 py-4">
            <h2 className="font-display text-base font-semibold">Cloud provider connections</h2>
            <p className="mt-1 text-sm text-muted">
              Connecting records the provider in the backend. Credentials are not validated or used yet, because the demo has no real cloud SDKs.
            </p>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {PROVIDERS.map(({ id, label }) => {
              const on = connected.includes(id);
              return (
                <li key={id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                  <p className="flex min-w-0 flex-1 basis-40 items-center gap-2.5 font-medium">
                    <span className={`h-2 w-2 rounded-full ${on ? 'bg-mint' : 'bg-muted/50'}`} aria-hidden="true" />
                    {label}
                  </p>
                  <span className={`${badge} ${on ? 'bg-mint/10 text-mint' : 'bg-raised text-muted'}`}>{on ? 'Connected' : 'Not connected'}</span>
                  <button onClick={() => toggle(id, on)} disabled={busy === id} className={`btn ${on ? 'btn-quiet' : 'btn-primary'}`}>
                    {busy === id ? 'Saving…' : on ? 'Disconnect' : 'Connect'}
                  </button>
                </li>
              );
            })}
          </ul>
          {providerError && <p role="alert" className="border-t border-line px-5 py-3 text-sm text-risk">{providerError}</p>}
        </section>
      )}

      {activeTab === 'security' && (
        <section role="tabpanel" id="panel-security" aria-labelledby="tab-security" className="panel">
          <div className="px-5 py-4">
            <h2 className="font-display text-base font-semibold">Security</h2>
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
          <p className="border-t border-line px-5 py-3 text-sm text-muted">Enable is not connected to the backend yet.</p>
        </section>
      )}

      {activeTab === 'notifications' && (
        <section role="tabpanel" id="panel-notifications" aria-labelledby="tab-notifications" className="panel">
          <div className="px-5 py-4">
            <h2 className="font-display text-base font-semibold">Notification preferences</h2>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {notificationOptions.map((label) => (
              <li key={label}>
                <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 text-sm font-medium">
                  {label}
                  <input type="checkbox" className="h-4 w-4 rounded border-line accent-ember" defaultChecked />
                </label>
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-5 py-3 text-sm text-muted">{NOT_CONNECTED_NOTE}</p>
        </section>
      )}

      {activeTab === 'database' && (
        <section role="tabpanel" id="panel-database" aria-labelledby="tab-database" className="panel">
          <div className="px-5 py-4">
            <h2 className="font-display text-base font-semibold">Database configuration</h2>
          </div>
          <div className="space-y-5 border-t border-line px-5 py-4">
            <div>
              <label htmlFor="db-conn" className="mb-1.5 block text-sm font-medium">Connection string</label>
              <input
                id="db-conn"
                type="text"
                className={`${inputClass} font-mono`}
                placeholder="postgresql://user:pass@host:port/db"
              />
            </div>
            <div>
              <label htmlFor="db-backup" className="mb-1.5 block text-sm font-medium">Backup frequency</label>
              <select id="db-backup" className={inputClass}>
                <option>Daily</option>
                <option>Weekly</option>
                <option>Monthly</option>
              </select>
            </div>
          </div>
          <p className="border-t border-line px-5 py-3 text-sm text-muted">{NOT_CONNECTED_NOTE}</p>
        </section>
      )}

      {activeTab === 'api' && (
        <section role="tabpanel" id="panel-api" aria-labelledby="tab-api" className="panel">
          <div className="px-5 py-4">
            <h2 className="font-display text-base font-semibold">API keys</h2>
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
          <p className="border-t border-line px-5 py-3 text-sm text-muted">Regenerate and revoke are not connected to the backend yet.</p>
        </section>
      )}
    </div>
  );
};
