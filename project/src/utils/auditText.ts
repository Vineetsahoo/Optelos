export interface AuditEvent {
  id: number;
  at: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  target: string | null;
  detail: Record<string, unknown> | null;
  address: string | null;
}

const changed = (detail: Record<string, unknown> | null) =>
  Object.entries(detail ?? {})
    .map(([k, v]) => {
      const c = v as { before?: unknown; after?: unknown };
      return `${k} ${c.before} → ${c.after}`;
    })
    .join(', ');

export function describeAudit(e: AuditEvent): string {
  switch (e.action) {
    case 'auth.login': return 'Signed in';
    case 'auth.login_failed': return 'Failed sign-in attempt';
    case 'auth.logout': return 'Signed out';
    case 'auth.logout_all': return 'Signed out on all devices';
    case 'provider.connect': return `Connected ${e.target}${e.detail?.region ? ` (${e.detail.region})` : ''}`;
    case 'provider.disconnect': return `Disconnected ${e.target}`;
    case 'recommendation.apply': return `Applied recommendation ${e.target}`;
    case 'user.update': return `Changed user ${e.target}: ${changed(e.detail)}`;
    default: return e.action;
  }
}
