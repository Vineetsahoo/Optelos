import { usdPrecise } from './awsText';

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
    case 'recommendations.generate': return `Generated recommendations: ${e.detail?.found ?? 0} found, ${e.detail?.added ?? 0} new`;
    case 'recommendation.dry_run': return `Ran a dry run for recommendation ${e.target}${e.detail?.lint_ok === false ? ' (playbook check failed)' : ''}`;
    case 'recommendation.apply': return `Approved and applied recommendation ${e.target} (simulated)`;
    case 'execution.result': return `Execution ${e.target} ${e.detail?.status ?? 'finished'} (simulated), approved by ${e.detail?.approved_by ?? 'unknown'}`;
    case 'aws.connect': return e.target ? `Saved the AWS role for account ${e.target}` : 'Created the AWS connection';
    case 'aws.test': return `Tested the AWS connection: ${e.detail?.ok ? 'connected' : 'failed'} (account ${e.target})`;
    case 'aws.disconnect': return 'Removed the AWS connection';
    case 'aws.costs_refresh': return `Refreshed AWS costs: ${usdPrecise(Number(e.detail?.total ?? 0), String(e.detail?.currency ?? 'USD'))} over 30 days`;
    case 'aws.sync': {
      const d = e.detail ?? {};
      return `${d.scheduled ? 'Scheduled AWS sync of' : 'Synced AWS'} ${(d.regions as string[] | undefined)?.join(', ')}: ${d.added} added, ${d.updated} updated, ${d.removed} removed`;
    }
    case 'user.update': return `Changed user ${e.target}: ${changed(e.detail)}`;
    default: return e.action;
  }
}
