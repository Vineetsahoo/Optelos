import { expect, test } from '@playwright/test';
import { openSection, SECTIONS, signIn, watchErrors } from './helpers';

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
  await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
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
  await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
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

  const reg = await request.post('http://localhost:8000/api/auth/register', { data: { email: `a${Date.now()}@e2e.test`, name: 'Viewer', password: 'password123' } });
  await signIn(page, (await reg.json()).email);
  await openSection(page, 'Settings');
  await expect(page.getByRole('tab', { name: 'Audit log' })).toHaveCount(0);
});
