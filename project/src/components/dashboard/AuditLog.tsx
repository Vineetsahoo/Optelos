import React, { useEffect, useState } from 'react';
import { apiService } from '../../services/apiService';
import { AuditEvent, describeAudit } from '../../utils/auditText';

const dateFmt = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'medium' });
const PAGE = 50;

export const AuditLog: React.FC = () => {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const show = (page: AuditEvent[], append: boolean) => {
    setEvents((e) => (append ? [...e, ...page] : page));
    setMore(page.length === PAGE);
    setLoading(false);
  };
  const failed = () => { setError("Couldn't load the audit log."); setLoading(false); };

  useEffect(() => {
    apiService.getAudit().then((page) => show(page, false)).catch(failed);
  }, []);

  const loadOlder = () => {
    setLoading(true);
    apiService.getAudit(events[events.length - 1].at).then((page) => show(page, true)).catch(failed);
  };

  return (
    <section role="tabpanel" id="panel-audit" aria-labelledby="tab-audit" className="panel">
      <div className="px-5 py-4">
        <h2 className="font-display text-xl font-bold">Audit log</h2>
        <p className="mt-1 text-sm text-muted">Sign-ins, role changes, provider connections and applied recommendations for this workspace, newest first. Events cannot be edited or removed.</p>
      </div>
      {error && <p role="alert" className="border-t border-line px-5 py-4 text-sm text-risk">{error}</p>}
      {!error && !loading && events.length === 0 && <p className="border-t border-line px-5 py-4 text-sm text-muted">No events yet.</p>}
      {events.length > 0 && (
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Audit events, newest first</caption>
            <thead className="text-xs text-muted">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-medium">Time</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Who</th>
                <th scope="col" className="px-3 py-2.5 font-medium">What</th>
                <th scope="col" className="px-5 py-2.5 font-medium">Address</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-t border-line align-top">
                  <td className="whitespace-nowrap px-5 py-2.5 font-mono text-xs tabular-nums text-muted">{dateFmt.format(new Date(e.at))}</td>
                  <td className="px-3 py-2.5">{e.actor_email ?? <span className="text-muted">Unknown</span>}</td>
                  <td className="px-3 py-2.5">{describeAudit(e)}</td>
                  <td className="whitespace-nowrap px-5 py-2.5 font-mono text-xs text-muted">{e.address ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center gap-3 border-t border-line px-5 py-4">
        {loading && <span className="text-sm text-muted" role="status">Loading…</span>}
        {more && !loading && <button className="btn btn-quiet" onClick={loadOlder}>Load older events</button>}
      </div>
    </section>
  );
};
