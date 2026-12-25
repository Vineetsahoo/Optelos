/** Text and small checks for the AWS settings screen. */

const REGION = /^[a-z]{2}(-[a-z]+)+-\d$/; // the same shape the server accepts

export function parseRegions(text: string): { regions: string[]; error?: string } {
  const regions = [...new Set(text.toLowerCase().split(/[\s,]+/).filter(Boolean))];
  if (regions.length === 0) return { regions, error: 'Enter at least one region, such as us-east-1.' };
  const bad = regions.find((r) => !REGION.test(r));
  if (bad) return { regions, error: `"${bad}" is not an AWS region name such as us-east-1.` };
  if (regions.length > 5) return { regions, error: 'Sync at most 5 regions at a time.' };
  return { regions };
}

/** What to tell a person when an AWS call fails. The server's own sentence is kept; a validation list gives its first message. */
export function apiMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { status?: number; data?: { detail?: unknown }; headers?: Record<string, string> } } | undefined;
  const status = e?.response?.status;
  const detail = e?.response?.data?.detail;
  if (status === 403) return 'You are not allowed to do that. Admins and managers can change AWS settings.';
  let text = '';
  if (typeof detail === 'string') text = detail;
  else if (Array.isArray(detail) && typeof detail[0]?.msg === 'string') text = detail[0].msg.replace(/^Value error, /, '');
  if (!text) return fallback;
  const seconds = Number(e?.response?.headers?.['retry-after']);
  if (status === 429 && Number.isFinite(seconds) && seconds > 0) {
    const hours = Math.round(seconds / 3600);
    const when = seconds >= 5400 ? `${hours} hours` : seconds >= 90 ? `${Math.round(seconds / 60)} minutes` : `${seconds} seconds`;
    return `${text} Try again in about ${when}.`;
  }
  return text;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface SyncSummary {
  counts: { ec2_instance: number; ebs_volume: number; rds_instance: number };
  added: number;
  updated: number;
  removed: number;
}

export interface OptimizerSummary {
  status: 'ok' | 'not_enabled' | 'no_access' | 'error';
  message: string | null;
  regions: Record<string, string>;
  recommendations: number;
}

export const describeSync = (s: SyncSummary) =>
  `${plural(s.counts.ec2_instance, 'instance', 'instances')}, ${plural(s.counts.ebs_volume, 'volume', 'volumes')}, ${plural(s.counts.rds_instance, 'database', 'databases')} found. ` +
  `${s.added} added, ${s.updated} updated, ${s.removed} removed.`;

export const optimizerNote = (o?: OptimizerSummary | null) => (o && o.status !== 'ok' ? o.message : null);

export function usdPrecise(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
