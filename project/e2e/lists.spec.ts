import { expect, Page, test } from '@playwright/test';
import { openSection, signIn, watchErrors } from './helpers';

// 1,000 rows of each list (copies of the sample data with their own ids): filter, sort and page through them
async function thousand(page: Page, path: string, make: (row: Record<string, unknown>, i: number) => object) {
  await page.route(new RegExp(`/api/${path}(\\?.*)?$`), async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const real = await (await route.fetch()).json();
    await route.fulfill({ json: Array.from({ length: 1000 }, (_, i) => make(real[i % real.length], i)) });
  });
}

test('inventory: 1,000 resources are paged, sorted by cost and filtered', async ({ page }) => {
  const errors = watchErrors(page);
  await thousand(page, 'resources', (r, i) => ({ ...r, id: `r${i}`, name: `resource-${i}`, cost: i, status: i % 100 === 0 ? 'stopped' : 'running' }));
  await signIn(page);
  await openSection(page, 'Cloud inventory');
  const rows = page.locator('main tbody tr');
  const pager = page.getByRole('navigation', { name: 'Resource pages' });
  await expect(rows).toHaveCount(50);
  await expect(pager).toContainText('1 to 50 of 1,000, page 1 of 20');

  await pager.getByRole('button', { name: 'Next' }).click();
  await expect(pager).toContainText('51 to 100 of 1,000');
  await expect(rows.first()).toContainText('resource-50');

  const cost = page.getByRole('columnheader', { name: 'Cost / month' });
  await cost.getByRole('button').click();
  await expect(cost).toHaveAttribute('aria-sort', 'descending');
  await expect(rows.first()).toContainText('resource-999'); // and sorting goes back to page 1
  await cost.getByRole('button').click();
  await expect(cost).toHaveAttribute('aria-sort', 'ascending');
  await expect(rows.first()).toContainText('resource-0');

  await page.getByLabel('Status').selectOption('stopped');
  await expect(rows).toHaveCount(10);
  await expect(pager).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('recommendations: ranks carry across pages and the sort can change', async ({ page }) => {
  await thousand(page, 'recommendations', (r, i) => ({ ...r, id: `rec${i}`, title: `Saving ${i}`, impact: i, confidence: 100 - (i % 101), status: 'pending' }));
  await signIn(page);
  await openSection(page, 'Recommendations');
  const cards = page.locator('main li.panel');
  const pager = page.getByRole('navigation', { name: 'Recommendation pages' });
  await expect(cards).toHaveCount(20);
  await expect(cards.first()).toContainText('Saving 999');
  await pager.getByRole('button', { name: 'Next' }).click();
  await expect(cards.first()).toContainText('21');
  await expect(cards.first()).toContainText('Saving 979');

  await page.getByLabel('Sort recommendations').selectOption('confidence');
  await expect(pager).toContainText('page 1 of 50');
  await expect(cards.first()).toContainText('100% sure');
});

test('monitoring: 1,000 alerts are paged and can be ordered by age or severity', async ({ page }) => {
  const levels = ['low', 'medium', 'critical'];
  await thousand(page, 'alerts', (a, i) => ({
    ...a, id: `al${i}`, title: `Alert ${i}`, severity: levels[i % 3], resolved_at: null, acknowledged_at: null,
    created_at: new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString(),
  }));
  await signIn(page);
  await openSection(page, 'Monitoring');
  const items = page.locator('main li.panel');
  const pager = page.getByRole('navigation', { name: 'Alert pages' });
  await expect(items).toHaveCount(25);
  await expect(pager).toContainText('1 to 25 of 1,000, page 1 of 40');
  await expect(items.first()).toContainText('Alert 999');

  await page.getByLabel('Sort alerts').selectOption('oldest');
  await expect(items.first()).toContainText('Alert 0');
  await page.getByLabel('Sort alerts').selectOption('severity');
  await expect(items.first()).toContainText('Alert 998'); // the newest critical one
});

test('a recommendation shows the measurements behind it, or says there are none', async ({ page }) => {
  await thousand(page, 'recommendations', (r, i) => ({
    ...r, id: `rec${i}`, title: `Saving ${i}`, impact: 1000 - i, status: 'pending',
    evidence: i === 0 ? { metric: 'Average CPU', value: '2.0%', rule: 'Idle: under 5%', window: '14 days', price_source: 'Monthly cost reported for this resource', monthly_before: 80, monthly_after: 0 } : null,
  }));
  await signIn(page);
  await openSection(page, 'Recommendations');
  const cards = page.locator('main li.panel');
  await cards.nth(0).getByRole('button', { name: /Saving 0/ }).click();
  for (const text of ['Average CPU', '2.0%', 'Idle: under 5%', '14 days', 'Monthly cost reported for this resource', '$80.00 now, $0.00 after']) {
    await expect(cards.nth(0)).toContainText(text);
  }
  await cards.nth(1).getByRole('button', { name: /Saving 1/ }).click();
  await expect(cards.nth(1)).toContainText('No measurements are recorded for this one');
});
