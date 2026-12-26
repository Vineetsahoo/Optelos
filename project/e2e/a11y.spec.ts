import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { openLogin, openSection, SECTIONS, signIn } from './helpers';

// WCAG 2.1 A/AA rules; serious and critical findings fail the test
// waitMs: the landing page stamps APPROVED at 3.4 s (0.45 s animation); measuring contrast mid-animation flakes
async function audit(page: Page, waitMs = 1500) {
  await page.waitForTimeout(waitMs);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} nodes, e.g. ${v.nodes[0].target.join(' ')}`)).toEqual([]);
}

test('landing page', async ({ page }) => { await page.goto('/'); await audit(page, 4500); });
test('login page', async ({ page }) => {
  await page.goto('/');
  await openLogin(page);
  await audit(page);
});
for (const s of SECTIONS) {
  test(`dashboard: ${s}`, async ({ page }) => { await signIn(page); await openSection(page, s); await audit(page); });
}

test('dashboard: Settings, AWS account tab with a connection', async ({ page }) => {
  await signIn(page);
  await openSection(page, 'Settings');
  await page.getByRole('tab', { name: 'AWS account' }).click();
  const panel = page.getByRole('tabpanel', { name: 'AWS account' });
  await audit(page);
  await panel.getByRole('button', { name: 'Create connection' }).click();
  await expect(panel.getByRole('button', { name: 'Test connection' })).toBeVisible();
  await audit(page);
  await panel.getByRole('button', { name: 'Remove connection' }).click();
  await panel.getByRole('button', { name: 'Yes, remove it' }).click();
  await expect(panel.getByRole('button', { name: 'Create connection' })).toBeVisible();
});

test('dashboard: Settings, Profile and Notifications tabs', async ({ page }) => {
  await signIn(page);
  await openSection(page, 'Settings');
  await page.getByRole('tab', { name: 'Profile' }).click();
  await expect(page.getByLabel('Name')).toBeVisible();
  await audit(page);
  await page.getByRole('tab', { name: 'Notifications' }).click();
  await expect(page.getByRole('checkbox', { name: 'Cost alerts' })).toBeVisible();
  await audit(page);
});
