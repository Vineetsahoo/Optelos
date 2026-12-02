import React, { useState } from 'react';
import { PageHeader } from '../ui/PageHeader';

// shortcut: these actions have no backend endpoint (or credentials form) yet; enable them once main.py implements them
const COMING_SOON = 'Coming soon: not connected to the backend yet';

const NOT_CONNECTED_NOTE = 'These controls are not connected to the backend yet, so changes are not saved.';

const badge = 'rounded px-1.5 py-0.5 text-xs font-medium';

export const Settings: React.FC = () => {
  const [activeTab, setActiveTab] = useState('providers');
  const tabs = [
    { id: 'providers', name: 'Cloud providers' },
    { id: 'security', name: 'Security' },
    { id: 'notifications', name: 'Notifications' },
    { id: 'database', name: 'Database' },
    { id: 'api', name: 'API keys' }
  ];

  // shortcut: sample connection data, not from the backend
  const cloudProviders = [
    { name: 'AWS', connected: true, regions: 3, resources: 647, lastSync: '2 minutes ago' },
    { name: 'Azure', connected: true, regions: 2, resources: 389, lastSync: '5 minutes ago' },
    { name: 'GCP', connected: true, regions: 1, resources: 211, lastSync: '8 minutes ago' },
    { name: 'Digital Ocean', connected: false, regions: 0, resources: 0, lastSync: 'Never' }
  ];

  const notificationOptions = ['Cost alerts', 'Optimization recommendations', 'Security alerts'];

  const inputClass = 'w-full max-w-md rounded-md border border-line bg-surface px-3 py-2 text-sm text-fg placeholder:text-muted';

  return (
    <div className="space-y-6">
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
            <h2 className="text-base font-semibold">Cloud provider connections</h2>
            <p className="mt-1 text-sm text-muted">Connect and configure buttons are not connected to the backend yet. Figures shown are sample data.</p>
          </div>
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[640px]">
              <thead className="border-b border-line">
                <tr>
                  <th scope="col" className="th pl-5">Provider</th>
                  <th scope="col" className="th">Status</th>
                  <th scope="col" className="th text-right">Regions</th>
                  <th scope="col" className="th text-right">Resources</th>
                  <th scope="col" className="th">Last sync</th>
                  <th scope="col" className="th pr-5"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {cloudProviders.map((provider) => (
                  <tr key={provider.name}>
                    <th scope="row" className="td pl-5 text-left font-medium">{provider.name}</th>
                    <td className="td">
                      <span className={`${badge} ${provider.connected ? 'bg-mint/10 text-mint' : 'bg-risk/15 text-risk'}`}>
                        {provider.connected ? 'Connected' : 'Not connected'}
                      </span>
                    </td>
                    <td className="td text-right">{provider.connected ? provider.regions : '–'}</td>
                    <td className="td text-right">{provider.connected ? provider.resources.toLocaleString() : '–'}</td>
                    <td className="td text-muted">{provider.lastSync}</td>
                    <td className="td pr-5 text-right">
                      <button
                        disabled
                        title={COMING_SOON}
                        className={`btn ${provider.connected ? 'btn-quiet' : 'btn-primary'}`}
                      >
                        {provider.connected ? 'Configure' : 'Connect'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'security' && (
        <section role="tabpanel" id="panel-security" aria-labelledby="tab-security" className="panel">
          <div className="px-5 py-4">
            <h2 className="text-base font-semibold">Security</h2>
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
            <h2 className="text-base font-semibold">Notification preferences</h2>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {notificationOptions.map((label) => (
              <li key={label}>
                <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 text-sm font-medium">
                  {label}
                  <input type="checkbox" className="h-4 w-4 rounded border-line accent-brand" defaultChecked />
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
            <h2 className="text-base font-semibold">Database configuration</h2>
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
            <h2 className="text-base font-semibold">API keys</h2>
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
