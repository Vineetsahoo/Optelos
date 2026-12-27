import React, { useEffect, useState } from 'react';
import { apiService } from '../../services/apiService';
import type { NotificationPrefs } from '../../services/apiTypes';
import { session } from '../../services/session';
import { apiMessage } from '../../utils/awsText';
import { User } from '../../types';

export const ProfileSettings: React.FC<{ currentUser: User; onUserChange: (user: User) => void }> = ({ currentUser, onUserChange }) => {
  const [name, setName] = useState(currentUser.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaved(false);
    if (!name.trim()) return setError('Enter your name.');
    setBusy(true);
    try {
      const stored = await apiService.updateName(currentUser.id, name.trim());
      setName(stored.name);
      onUserChange(session.rename(stored.name) ?? { ...currentUser, name: stored.name });
      setSaved(true);
    } catch (err) {
      setError(apiMessage(err, "Couldn't save your name. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section role="tabpanel" id="panel-profile" aria-labelledby="tab-profile" className="panel">
      <div className="px-5 py-4">
        <h2 className="font-display text-base font-semibold">Profile</h2>
        <p className="mt-1 text-sm text-muted">Signed in as {currentUser.email}.</p>
      </div>
      <form onSubmit={submit} noValidate className="space-y-4 border-t border-line px-5 py-4">
        <div>
          <label htmlFor="profile-name" className="mb-1.5 block text-sm font-medium">Name</label>
          <input
            id="profile-name"
            name="name"
            autoComplete="name"
            maxLength={100}
            value={name}
            onChange={(e) => { setName(e.target.value); setSaved(false); setError(''); }}
            aria-invalid={!!error}
            className="w-full max-w-md rounded-md border border-line bg-surface px-3 py-2 text-sm text-fg"
          />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save name'}</button>
          <p role="status" className="text-sm text-mint">{saved ? 'Name saved.' : ''}</p>
        </div>
        {error && <p role="alert" className="text-sm text-risk">{error}</p>}
      </form>
    </section>
  );
};

const OPTIONS: { key: keyof NotificationPrefs; label: string }[] = [
  { key: 'cost_alerts', label: 'Cost alerts' },
  { key: 'recommendations', label: 'Optimization recommendations' },
  { key: 'security_alerts', label: 'Security alerts' },
];

export const NotificationSettings: React.FC = () => {
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiService.getNotificationPrefs()
      .then(setPrefs)
      .catch(() => setError("Couldn't load your preferences."));
  }, []);

  // Saves on each change; the boxes are locked meanwhile so two saves cannot cross
  const change = async (key: keyof NotificationPrefs, value: boolean) => {
    if (!prefs) return;
    setPrefs({ ...prefs, [key]: value });
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      setPrefs(await apiService.saveNotificationPrefs({ ...prefs, [key]: value }));
      setSaved(true);
    } catch (err) {
      setPrefs(prefs);
      setError(apiMessage(err, "Couldn't save that change. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section role="tabpanel" id="panel-notifications" aria-labelledby="tab-notifications" className="panel">
      <div className="px-5 py-4">
        <h2 className="font-display text-base font-semibold">Notification preferences</h2>
        <p className="mt-1 text-sm text-muted">Your choices are saved to your account. Optelos does not send notifications yet.</p>
      </div>
      {prefs && (
        <ul className="divide-y divide-line border-t border-line">
          {OPTIONS.map(({ key, label }) => (
            <li key={key}>
              <label className="flex items-center justify-between gap-4 px-5 py-4 text-sm font-medium">
                {label}
                <input type="checkbox" checked={prefs[key]} aria-disabled={busy} onChange={(e) => { if (!busy) change(key, e.target.checked); }} className="h-4 w-4 rounded border-line accent-ember" />
              </label>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="px-5 text-sm text-mint">{saved ? <span className="block py-3">Preferences saved.</span> : null}</p>
      {!prefs && !error && <p className="border-t border-line px-5 py-4 text-sm text-muted">Loading…</p>}
      {error && <p role="alert" className="border-t border-line px-5 py-4 text-sm text-risk">{error}</p>}
    </section>
  );
};
