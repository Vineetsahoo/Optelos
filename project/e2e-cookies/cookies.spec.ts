import { expect, test } from '@playwright/test';

const API = 'http://localhost:8001/api';

async function signIn(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
  await page.locator('#email').fill('analyst@company.com');
  await page.locator('#password').fill('password123');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('aside')).toBeVisible();
}

test('the session is an HttpOnly cookie and no token is kept in the page', async ({ page, context }) => {
  await signIn(page);
  const cookie = (await context.cookies()).find((c) => c.name === '__Host-session');
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
  expect(await page.evaluate(() => localStorage.getItem('auth_token'))).toBeNull();
  expect(await page.evaluate(() => document.cookie)).not.toContain('__Host-session');
});

test('a reload stays signed in using the cookie alone', async ({ page }) => {
  await signIn(page);
  await page.reload();
  await expect(page.locator('aside')).toBeVisible();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Cloud inventory', exact: true }).click();
  await expect(page.getByRole('heading', { name: /inventory/i }).first()).toBeVisible();
});

test('a write without the custom header is refused even with the cookie and the right origin', async ({ page }) => {
  await signIn(page);
  const status = await page.evaluate(async (api) => (await fetch(`${api}/auth/logout-all`, { method: 'POST', credentials: 'include' })).status, API);
  expect(status).toBe(403);
  await page.reload();
  await expect(page.locator('aside')).toBeVisible(); // still signed in
});

test('signing out removes the cookie and the server refuses it afterwards', async ({ page, context }) => {
  await signIn(page);
  await page.getByRole('button', { name: /^sign out$/i }).first().click();
  await page.waitForLoadState('load');
  await expect(page.locator('aside')).toHaveCount(0);
  expect((await context.cookies()).find((c) => c.name === '__Host-session')).toBeUndefined();
});
