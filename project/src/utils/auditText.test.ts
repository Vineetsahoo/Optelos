import { describeAudit } from './auditText';

const ev = (action: string, target: string | null = null, detail: Record<string, unknown> | null = null) => ({ id: 1, at: '2026-12-23T10:00:00', actor_id: 'u1', actor_email: 'a@b.c', action, target, detail, address: '1.2.3.4' });

describe('describeAudit', () => {
  it('words the known actions in plain language', () => {
    expect(describeAudit(ev('auth.login'))).toBe('Signed in');
    expect(describeAudit(ev('auth.login_failed'))).toBe('Failed sign-in attempt');
    expect(describeAudit(ev('auth.logout_all'))).toBe('Signed out on all devices');
    expect(describeAudit(ev('provider.connect', 'aws', { region: 'us-east-1' }))).toBe('Connected aws (us-east-1)');
    expect(describeAudit(ev('provider.disconnect', 'aws'))).toBe('Disconnected aws');
    expect(describeAudit(ev('recommendation.apply', 'rec-1'))).toBe('Approved and applied recommendation rec-1 (simulated)');
    expect(describeAudit(ev('recommendation.dry_run', 'rec-1', { lint_ok: false }))).toBe('Ran a dry run for recommendation rec-1 (playbook check failed)');
    expect(describeAudit(ev('execution.result', 'exec-1', { status: 'completed', approved_by: 'a@b.c' }))).toBe('Execution exec-1 completed (simulated), approved by a@b.c');
    expect(describeAudit(ev('recommendations.generate', undefined, { found: 3, added: 2 }))).toBe('Generated recommendations: 3 found, 2 new');
  });
  it('shows what changed on a user update', () => {
    expect(describeAudit(ev('user.update', 'u2', { role: { before: 'viewer', after: 'analyst' } }))).toBe('Changed user u2: role viewer → analyst');
  });
  it('falls back to the raw action for one it does not know', () => {
    expect(describeAudit(ev('something.new'))).toBe('something.new');
  });
});
