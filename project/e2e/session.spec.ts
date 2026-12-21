import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

const API = 'http://localhost:8000/api';

test('an ended session returns to sign-in with a reason, once', async ({ page }) => {
  await signIn(page);
  await page.route(`${API}/dashboard/overview`, (route) => route.fulfill({ status: 401, json: { detail: 'Invalid authentication credentials' } }));
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Cloud inventory', exact: true }).click();
  await page.getByRole('button', { name: 'Overview', exact: true }).first().click();
  await expect(page.locator('aside')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Your session ended' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Your session ended' })).toHaveCount(0);
});

test('a throttled sign-in says how long to wait', async ({ page }) => {
  await page.route(`${API}/auth/login`, (route) => route.fulfill({ status: 429, headers: { 'Retry-After': '30', 'Access-Control-Expose-Headers': 'Retry-After', 'Access-Control-Allow-Origin': '*' }, json: { detail: 'Too many attempts. Wait a minute and try again.' } }));
  await page.goto('/');
  await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
  await page.locator('#email').fill('admin@company.com');
  await page.locator('#password').fill('password123');
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('alert')).toHaveText('Too many attempts. Try again in 30 seconds.');
});

test('sign out on all devices ends every session of the account', async ({ page, request }) => {
  const other = (await (await request.post(`${API}/auth/login`, { data: { email: 'analyst@company.com', password: 'password123' } })).json()).access_token;
  await signIn(page, 'analyst@company.com');
  await page.getByRole('button', { name: 'Sign out on all devices' }).click();
  await page.waitForLoadState('load');
  await expect(page.locator('aside')).toHaveCount(0);
  expect((await request.get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${other}` } })).status()).toBe(401);
});
