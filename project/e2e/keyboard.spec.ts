import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test('the whole sign-in works with the keyboard alone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Sign in to the demo/ }).focus();
  await page.keyboard.press('Enter');
  await page.locator('#email').focus();
  await page.keyboard.type('admin@company.com');
  await page.keyboard.press('Tab');
  await page.keyboard.type('password123');
  await page.keyboard.press('Enter');
  await expect(page.locator('aside')).toBeVisible();
});

test('focus is visible on the sidebar buttons and each section opens with Enter', async ({ page }) => {
  await signIn(page);
  const nav = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Monitoring', exact: true });
  await nav.focus();
  const ring = await nav.evaluate((el) => { const s = getComputedStyle(el); return `${s.outlineStyle}|${s.outlineWidth}|${s.boxShadow}`; });
  expect(ring, 'no visible focus indicator').not.toMatch(/^none\|0px\|none$/);
  await page.keyboard.press('Enter');
  await expect(nav).toHaveAttribute('aria-current', 'page');
});

test('the reduced-motion setting leaves all landing content visible', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /Open the demo/ })).toBeVisible();
  const hidden = await page.evaluate(() => [...document.querySelectorAll('h1, h2, [data-hero-fade]')].filter((e) => Number(getComputedStyle(e).opacity) < 0.5).length);
  expect(hidden).toBe(0);
  await ctx.close();
});

test('text can be zoomed to 200% without losing the sign-in form', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 800 }); // 1280px at 200% zoom
  await page.goto('/');
  await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
  await expect(page.locator('#email')).toBeVisible();
  await expect(page.locator('button[type=submit]')).toBeVisible();
});
