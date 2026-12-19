import { expect, Page, Route, test } from '@playwright/test';
import { openSection, SECTIONS, signIn, watchErrors } from './helpers';

// What the user sees when the backend misbehaves. The API is intercepted after sign-in.
const MODES = {
  'server error 500': (r: Route) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"Internal server error (id deadbeef)."}' }),
  'network down': (r: Route) => r.abort('failed'),
  'html instead of json': (r: Route) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>Bad gateway</body></html>' }),
  'empty list / object': (r: Route) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  'null body': (r: Route) => r.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  'wrong shape (number)': (r: Route) => r.fulfill({ status: 200, contentType: 'application/json', body: '42' }),
} as const;

async function broken(page: Page, mode: keyof typeof MODES) {
  await page.route(/\/api\/(?!auth)/, (r) => MODES[mode](r));
}

for (const mode of Object.keys(MODES) as (keyof typeof MODES)[]) {
  for (const section of SECTIONS) {
    test(`${section}: ${mode} never leaves a blank page or an uncaught error`, async ({ page }) => {
      const errors = watchErrors(page);
      await signIn(page);
      await broken(page, mode);
      await openSection(page, section);
      await page.waitForTimeout(600);
      expect((await page.locator('main').innerText()).trim().length, 'page is blank').toBeGreaterThan(10);
      await expect(page.locator('#root')).not.toBeEmpty();
      // A render crash on a wrong-shaped body is allowed only if the error boundary caught it and the sidebar still works
      if (errors.some((e) => e.startsWith('pageerror'))) await expect(page.getByRole('alert')).toContainText('hit a problem');
      await expect(page.locator('aside')).toBeVisible();
    });
  }
}

for (const section of ['Cloud inventory', 'Recommendations', 'Optimizations', 'Monitoring', 'Analytics']) {
  test(`${section}: a failed load tells the user what to do`, async ({ page }) => {
    await signIn(page);
    await broken(page, 'server error 500');
    await openSection(page, section);
    await expect(page.locator('main')).toContainText(/Couldn't load/);
  });
}

test('a slow backend shows a loading state, then the data', async ({ page }) => {
  await signIn(page);
  await page.route(/\/api\/resources/, async (r) => { await new Promise((f) => setTimeout(f, 2500)); await r.continue(); });
  await openSection(page, 'Cloud inventory');
  await expect(page.locator('main')).toContainText(/loading/i);
  await expect(page.locator('main table, main ul > li').first()).toBeVisible({ timeout: 10_000 });
});

test('an expired session (401) signs the user out cleanly', async ({ page }) => {
  await signIn(page);
  await page.route(/\/api\/(?!auth)/, (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"detail":"Invalid authentication credentials"}' }));
  await openSection(page, 'Cloud inventory');
  await page.waitForLoadState('load');
  await expect(page.locator('aside')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('auth_token'))).toBeNull();
});

test('a huge inventory (3,000 resources) still renders', async ({ page, request }) => {
  await signIn(page);
  const tok = await page.evaluate(() => localStorage.getItem('auth_token'));
  const real = await (await request.get('http://localhost:8000/api/resources', { headers: { Authorization: `Bearer ${tok}` } })).json();
  const many = Array.from({ length: 3000 }, (_, i) => ({ ...real[i % real.length], id: `big-${i}`, name: `resource-${i}` }));
  await page.route(/\/api\/resources(\?.*)?$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(many) }));
  const t = Date.now();
  await openSection(page, 'Cloud inventory');
  await expect(page.locator('main')).toContainText('resource-0');
  expect(Date.now() - t, 'took longer than 5s to render').toBeLessThan(5000);
});

test('the backend returning very long and empty text does not break the layout', async ({ page, request }) => {
  await signIn(page);
  const tok = await page.evaluate(() => localStorage.getItem('auth_token'));
  const real = await (await request.get('http://localhost:8000/api/resources', { headers: { Authorization: `Bearer ${tok}` } })).json();
  const odd = real.map((r: object, i: number) => ({ ...r, name: i % 2 ? 'W'.repeat(400) : '' }));
  await page.route(/\/api\/resources(\?.*)?$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(odd) }));
  await openSection(page, 'Cloud inventory');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('sign-in waits out a sleeping server instead of failing', async ({ page }) => {
  // A free-tier server that is still booting gives the browser a network error, then answers
  let calls = 0;
  await page.route(/\/api\/auth\/login/, (r) => (++calls <= 2 ? r.abort('failed') : r.continue()));
  await page.goto('/');
  await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
  await page.locator('#email').fill('admin@company.com');
  await page.locator('#password').fill('password123');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('aside')).toBeVisible({ timeout: 30_000 });
  expect(calls).toBeGreaterThan(2);
  await expect(page.getByText(/not available|not reachable/i)).toHaveCount(0);
});
