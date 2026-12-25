import { expect, Route, test } from '@playwright/test';
import { openSection, signIn } from './helpers';

// The AWS screen in its connected states. These run against a MOCKED API (a real account is needed for the real thing; the
// backend half is covered by the stubbed-AWS tests in backend/test_aws*.py). They check what the screen shows and sends.
const json = (r: Route, body: unknown, status = 200, headers: Record<string, string> = {}) =>
  r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Retry-After', ...headers }, body: JSON.stringify(body) });

const connection = {
  role_arn: 'arn:aws:iam::123456789012:role/OptelosReadOnly', external_id: 'x'.repeat(43), status: 'connected', account_id: '123456789012',
  last_checked_at: '2026-12-24T10:00:00', error: null, sync_regions: ['us-east-1'], last_sync_at: '2026-12-24T10:05:00', last_sync_status: 'ok', last_sync_error: null,
  last_sync_summary: { counts: { ec2_instance: 3, ebs_volume: 1, rds_instance: 0 }, added: 4, updated: 0, removed: 0, scheduled: true,
                       compute_optimizer: { status: 'not_enabled', message: 'Compute Optimizer is not turned on in this account or region, so there are no right-sizing findings.', regions: { 'us-east-1': 'not_enabled' }, recommendations: 0 } },
};
const cost = { period_start: '2026-11-24', period_end: '2026-12-24', total: 1234.5, currency: 'USD', fetched_at: '2026-12-24T09:00:00',
               by_service: [{ service: 'Amazon RDS', amount: 900 }, { service: 'Amazon EC2', amount: 334.5 }] };

test('the connected AWS screen shows status, sync result, optimizer note and costs, and sends what it should', async ({ page }) => {
  await signIn(page);
  const sent: { url: string; body: unknown }[] = [];
  await page.route(/\/api\/aws\//, (r) => {
    const url = new URL(r.request().url());
    const body = r.request().postDataJSON?.() ?? null;
    if (r.request().method() === 'OPTIONS') return json(r, {});
    if (r.request().method() !== 'GET') sent.push({ url: `${r.request().method()} ${url.pathname}`, body });
    if (url.pathname.endsWith('/aws/connection')) return json(r, { connection: connection, server_configured: true, template: 'AWSTemplateFormatVersion: "2010-09-09"\nResources: {}' });
    if (url.pathname.endsWith('/aws/costs')) return json(r, { cost });
    if (url.pathname.endsWith('/aws/sync')) return json(r, { regions: body && (body as { regions: string[] }).regions, counts: { ec2_instance: 3, ebs_volume: 1, rds_instance: 0 }, added: 0, updated: 4, removed: 0, compute_optimizer: connection.last_sync_summary.compute_optimizer });
    if (url.pathname.endsWith('/aws/costs/refresh')) return json(r, { detail: 'Cost data was refreshed recently. Cost Explorer bills per request, so try again later.' }, 429, { 'retry-after': '7200' });
    return json(r, {}, 404);
  });
  await openSection(page, 'Settings');
  await page.getByRole('tab', { name: 'AWS account' }).click();
  const panel = page.getByRole('tabpanel', { name: 'AWS account' });

  await expect(panel.getByText('Connected', { exact: true })).toBeVisible();
  await expect(panel.getByText('Account 123456789012')).toBeVisible();
  await expect(panel.getByLabel('Role ARN')).toHaveValue(connection.role_arn);
  await expect(panel.getByLabel(/^Regions/)).toHaveValue('us-east-1');
  await panel.getByText('Role template (CloudFormation)').click();
  await expect(panel.getByLabel('Role template')).toContainText('AWSTemplateFormatVersion');

  // the last sync, the optimizer note, and the cached costs are on screen without any click
  await expect(panel.getByText(/Last sync .*\(scheduled\): 3 instances, 1 volume, 0 databases found\. 4 added/)).toBeVisible();
  await expect(panel.getByText('Compute Optimizer is not turned on')).toBeVisible();
  await expect(panel.getByText('$1,234.50')).toBeVisible();
  await expect(panel.getByRole('row', { name: /Amazon RDS \$900\.00/ })).toBeVisible();

  // a bad region is refused before anything is sent; a good list is sent as typed, lower-cased
  await panel.getByLabel(/^Regions/).fill('us-east-1, mars-1');
  await panel.getByRole('button', { name: 'Sync now' }).click();
  await expect(panel.getByRole('alert')).toContainText('"mars-1" is not an AWS region name');
  expect(sent).toEqual([]);
  await panel.getByLabel(/^Regions/).fill('US-East-1, eu-west-1');
  await panel.getByRole('button', { name: 'Sync now' }).click();
  await expect(panel.getByRole('status')).toContainText('Sync finished. 3 instances, 1 volume, 0 databases found. 0 added, 4 updated, 0 removed.');
  expect(sent).toEqual([{ url: 'POST /api/aws/sync', body: { regions: ['us-east-1', 'eu-west-1'] } }]);

  // the cost refresh limit is explained in hours, not as a bare 429
  await panel.getByRole('button', { name: 'Refresh costs' }).click();
  await expect(panel.getByRole('alert')).toContainText('Try again in about 2 hours.');
  await expect(panel.getByText('$1,234.50')).toBeVisible(); // the old figure stays
});

test('a failed test and a failed sync show the saved reason', async ({ page }) => {
  await signIn(page);
  const failed = { ...connection, status: 'failed', error: 'AWS refused the role. Check the role ARN, and that its trust policy lists this external ID and the Optelos principal.', last_sync_status: 'failed', last_sync_error: 'AWS refused EC2 access. Check the role\'s policy.' };
  await page.route(/\/api\/aws\//, (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p.endsWith('/aws/connection')) return json(r, { connection: failed, server_configured: false, template: null });
    return json(r, { cost: null });
  });
  await openSection(page, 'Settings');
  await page.getByRole('tab', { name: 'AWS account' }).click();
  const panel = page.getByRole('tabpanel', { name: 'AWS account' });
  await expect(panel.getByText('Test failed')).toBeVisible();
  await expect(panel.getByRole('alert')).toContainText('trust policy lists this external ID');
  await expect(panel.getByText("AWS refused EC2 access. Check the role's policy.")).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Sync now' })).toBeDisabled();
  await expect(panel.getByText('No cost data yet.')).toBeVisible();
});
