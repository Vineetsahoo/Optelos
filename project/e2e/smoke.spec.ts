import { expect, test } from '@playwright/test';
import { openLogin, openSection, SECTIONS, signIn, watchErrors } from './helpers';

test('landing page, sign in with a demo account and every section loads without errors', async ({ page }) => {
  const errors = watchErrors(page);
  const bad: string[] = [];
  page.on('response', (r) => r.url().includes('/api/') && r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Audit the bill');
  await signIn(page);
  for (const s of SECTIONS) {
    await openSection(page, s);
    await expect(page.locator('main')).not.toBeEmpty();
    await expect(page.locator('main')).not.toContainText("Couldn't load");
  }
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});

test('wrong password shows an error and stays on the form', async ({ page }) => {
  await page.goto('/');
  await openLogin(page);
  await page.locator('#email').fill('admin@company.com');
  await page.locator('#password').fill('wrong-password');
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('aside')).toHaveCount(0);
});

test('sign out returns to the public site and the session is gone after a reload', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: /sign out/i }).first().click();
  await page.waitForLoadState('load');
  await expect(page.locator('aside')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('auth_token'))).toBeNull();
});

test('a viewer sees the app but is refused write actions by the server', async ({ page, request }) => {
  const reg = await request.post('http://localhost:8000/api/auth/register', { data: { email: `v${Date.now()}@e2e.test`, name: 'Viewer', password: 'password123' } });
  const email = (await reg.json()).email;
  await page.goto('/');
  await openLogin(page);
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('password123');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('aside')).toBeVisible();
  const r = await page.evaluate(async () => {
    const res = await fetch('http://localhost:8000/api/resources/sync', { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` } });
    return res.status;
  });
  expect(r).toBe(403);
});

test('overview figures match the API', async ({ page }) => {
  await page.goto('/');
  await signIn(page);
  const token = await page.evaluate(() => localStorage.getItem('auth_token'));
  const res = await page.request.get('http://localhost:8000/api/dashboard/overview', { headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok()).toBeTruthy();
  const api = await res.json();
  // CountUp animates, so rely on auto-retrying assertions
  await expect(page.locator('main')).toContainText(Math.round(api.total_resources).toLocaleString());
  await expect(page.locator('main')).toContainText(`${Math.round(api.optimization_score)}%`);
});

test('an admin reads the audit log and a viewer is not offered it', async ({ page, request }) => {
  await signIn(page);
  await openSection(page, 'Settings');
  await page.getByRole('tab', { name: 'Audit log' }).click();
  const panel = page.getByRole('tabpanel', { name: 'Audit log' });
  await expect(panel.getByRole('table')).toBeVisible();
  await expect(panel.getByRole('cell', { name: 'Signed in', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await expect(page.getByRole('button', { name: /^Sign in to the demo/ })).toBeVisible(); // sign-out reloads the page

  const reg = await request.post('http://localhost:8000/api/auth/register', { data: { email: `a${Date.now()}@e2e.test`, name: 'Viewer', password: 'password123' } });
  await signIn(page, (await reg.json()).email);
  await openSection(page, 'Settings');
  await expect(page.getByRole('tab', { name: 'Audit log' })).toHaveCount(0);
});

test('an admin sets up the AWS connection step by step, and a viewer is not offered the tab', async ({ page, request }) => {
  await signIn(page);
  await openSection(page, 'Settings');
  await page.getByRole('tab', { name: 'AWS account' }).click();
  const panel = page.getByRole('tabpanel', { name: 'AWS account' });
  await panel.getByRole('button', { name: 'Create connection' }).click();

  // the external ID comes from the server; this test server has no AWS identity, so there is no template and no way to test
  await expect(panel.locator('dd code')).toHaveText(/^[\w-]{32,}$/);
  await expect(panel.getByText("can't be generated")).toBeVisible();
  await expect(panel.getByText('Not tested yet')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Sync now' })).toBeDisabled();

  await panel.getByLabel('Role ARN').fill('not-an-arn');
  await panel.getByRole('button', { name: 'Save role' }).click();
  await expect(panel.getByRole('alert')).toContainText('Enter an IAM role ARN');

  await panel.getByLabel('Role ARN').fill('arn:aws:iam::123456789012:role/OptelosReadOnly');
  await panel.getByRole('button', { name: 'Save role' }).click();
  await expect(panel.getByRole('status')).toContainText('Role saved');
  await panel.getByRole('button', { name: 'Test connection' }).click();
  await expect(panel.getByRole('alert')).toContainText('AWS access is not configured on this server');
  await expect(panel.getByText('Not tested yet')).toBeVisible();

  await panel.getByRole('button', { name: 'Remove connection' }).click();
  await panel.getByRole('button', { name: 'Yes, remove it' }).click();
  await expect(panel.getByRole('status')).toContainText('AWS connection removed');
  await expect(panel.getByRole('button', { name: 'Create connection' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await expect(page.getByRole('button', { name: /^Sign in to the demo/ })).toBeVisible(); // sign-out reloads the page

  const reg = await request.post('http://localhost:8000/api/auth/register', { data: { email: `b${Date.now()}@e2e.test`, name: 'Viewer', password: 'password123' } });
  await signIn(page, (await reg.json()).email);
  await openSection(page, 'Settings');
  await expect(page.getByRole('tab', { name: 'AWS account' })).toHaveCount(0);
});

test('an admin reviews a dry run before approving, and the audit log names who approved', async ({ page }) => {
  await signIn(page, 'admin@company.com');
  await openSection(page, 'Recommendations');
  const card = page.locator('main li.panel').first();
  await expect(card).toBeVisible();
  // there is no one-click apply: the only action on a pending card is to review a dry run
  await expect(card.getByRole('button', { name: 'Apply', exact: true })).toHaveCount(0);
  await card.getByRole('button', { name: 'Review dry run' }).click();
  await expect(card.getByRole('heading', { name: 'Dry run' })).toBeVisible();
  await expect(card.getByText('Playbook check passed.')).toBeVisible();
  await expect(card.getByText(/no cloud account was contacted/)).toBeVisible();
  await card.getByRole('button', { name: 'Approve and apply' }).click();
  await expect(card.getByText('applied', { exact: true })).toBeVisible();
  await openSection(page, 'Settings');
  await page.getByRole('tab', { name: /audit/i }).click();
  await expect(page.getByText(/Approved and applied recommendation/).first()).toBeVisible();
  await expect(page.getByText(/Ran a dry run for recommendation/).first()).toBeVisible();
});

test('the overview sends a saving to review and never applies it directly', async ({ page }) => {
  const applied: string[] = [];
  page.on('request', (r) => r.url().endsWith('/apply') && applied.push(r.url()));
  await signIn(page, 'admin@company.com');
  const savings = page.getByRole('region', { name: 'Biggest open savings' });
  await expect(savings.getByRole('listitem').first()).toBeVisible();
  await expect(savings.getByRole('button', { name: 'Apply', exact: true })).toHaveCount(0);
  await savings.getByRole('button', { name: /^Review / }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Recommendations' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review dry run' }).first()).toBeVisible();
  expect(applied).toEqual([]);
});

test('a name and notification choices survive signing out', async ({ page, request }) => {
  const email = `s${Date.now()}@e2e.test`;
  await request.post('http://localhost:8000/api/auth/register', { data: { email, name: 'Before', password: 'password123' } });
  await signIn(page, email);
  await openSection(page, 'Settings');
  await page.getByRole('tab', { name: 'Profile' }).click();
  await page.getByLabel('Name').fill('After Rename');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Name saved.')).toBeVisible();
  await expect(page.locator('aside')).toContainText('After Rename');

  await page.getByRole('tab', { name: 'Notifications' }).click();
  const costs = page.getByRole('checkbox', { name: 'Cost alerts' });
  await costs.uncheck();
  await expect(page.getByText('Preferences saved.')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await expect(page.getByRole('button', { name: /^Sign in to the demo/ })).toBeVisible(); // sign-out reloads the page
  await signIn(page, email);
  await expect(page.locator('aside')).toContainText('After Rename');
  await openSection(page, 'Settings');
  await page.getByRole('tab', { name: 'Notifications' }).click();
  await expect(costs).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Security alerts' })).toBeChecked();
});
