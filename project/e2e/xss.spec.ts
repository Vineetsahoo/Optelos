import { expect, test } from '@playwright/test';
import { openSection, signIn } from './helpers';

// Hostile text in every user-facing string the API returns must be shown as text, never run.
const PAYLOAD = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';
const TEXT_KEYS = new Set(['name', 'title', 'message', 'description', 'reason', 'resource_name', 'email', 'region', 'type', 'recommendation', 'action', 'category']);

function poison(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(poison);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, typeof x === 'string' && TEXT_KEYS.has(k) ? PAYLOAD : poison(x)]));
  return v;
}

test('hostile strings from the API are rendered as text on every page', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', async (d) => { dialogs++; await d.dismiss(); });
  await signIn(page);
  await page.route(/\/api\/(?!auth)/, async (route) => {
    const res = await route.fetch();
    let body = await res.text();
    try { body = JSON.stringify(poison(JSON.parse(body))); } catch { /* not json */ }
    await route.fulfill({ response: res, body });
  });
  for (const s of ['Overview', 'Cloud inventory', 'Recommendations', 'Optimizations', 'Playbooks', 'Monitoring', 'Analytics', 'Settings']) {
    await openSection(page, s);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss), `script ran on ${s}`).toBeUndefined();
    expect(await page.locator('main img[src="x"], main script').count(), `markup injected on ${s}`).toBe(0);
  }
  expect(dialogs).toBe(0);
});

test('a name saved with markup is shown as text in the sidebar', async ({ page, request }) => {
  const email = `x${Date.now()}@e2e.test`;
  await request.post('http://localhost:8000/api/auth/register', { data: { email, name: PAYLOAD, password: 'password123' } });
  await page.goto('/');
  await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('password123');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('aside')).toContainText('<img src=x');
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
});

test('the login form and URL cannot be used to inject script', async ({ page }) => {
  await page.goto('/?q=%3Cscript%3Ewindow.__xss%3D1%3C%2Fscript%3E#<img src=x onerror=window.__xss=1>');
  await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
  await page.locator('#email').fill('"><img src=x onerror=window.__xss=1>@x.com');
  await page.locator('#password').fill("' OR 1=1 --");
  await page.locator('button[type=submit]').click();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
});
