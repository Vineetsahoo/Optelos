import React, { useEffect, useState } from 'react';
import { EmptyState } from '../ui/EmptyState';
import { apiService } from '../../services/apiService';
import { PageHeader } from '../ui/PageHeader';

interface Playbook {
  id: string;
  name: string;
  description: string;
  content: string;
  created_at: string;
  updated_at: string;
  created_by: string;
}

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

const download = (p: Playbook) => {
  const url = URL.createObjectURL(new Blob([p.content], { type: 'text/yaml' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${p.id}.yml` });
  a.click();
  URL.revokeObjectURL(url);
};

export const Playbooks: React.FC = () => {
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState('');

  useEffect(() => {
    apiService.getPlaybooks()
      .then((p) => setPlaybooks(p as Playbook[]))
      .catch(() => setError("Couldn't load playbooks. Check that the backend is running, then reload."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader title="Playbooks" description="Ansible playbooks that carry out each optimization. Generate more from a recommendation." />

      {error && <p role="alert" className="mb-4 text-sm text-risk">{error}</p>}
      {loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : playbooks.length === 0 && !error ? (
        <div className="panel"><EmptyState title="No playbooks yet" hint="Open a recommendation and choose “Generate playbook”." /></div>
      ) : (
        <ul className="space-y-3">
          {playbooks.map((p) => (
            <li key={p.id} className="panel overflow-hidden">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                <div className="min-w-0 flex-1 basis-72">
                  <p className="font-medium">{p.name}</p>
                  <p className="mt-0.5 text-sm text-muted">{p.description}</p>
                  <p className="mt-2 text-xs text-muted">
                    <span className="font-mono">{p.id}</span> · by {p.created_by} · updated {date.format(new Date(p.updated_at))}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setOpenId(openId === p.id ? '' : p.id)} aria-expanded={openId === p.id} className="btn btn-quiet">
                    {openId === p.id ? 'Hide code' : 'View code'}
                  </button>
                  <button onClick={() => download(p)} className="btn btn-quiet">Download</button>
                </div>
              </div>
              {openId === p.id && (
                <pre className="page-in max-h-96 overflow-auto border-t border-line bg-void p-5 font-mono text-xs leading-relaxed text-fg/80"><code>{p.content}</code></pre>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-muted">Running a playbook from here isn’t built yet; applying a recommendation records an execution.</p>
    </div>
  );
};
