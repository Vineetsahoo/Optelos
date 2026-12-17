import { expect, Page, test } from '@playwright/test';
import { openSection, SECTIONS, signIn } from './helpers';

const WIDTHS = [320, 375, 768, 1024, 1440, 1920];
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const w of WIDTHS) {
  test(`no horizontal scroll at ${w}px: landing, login and every section`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await page.goto('/');
    await page.waitForTimeout(1200);
    expect(await overflow(page), 'landing').toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
    await page.waitForTimeout(900);
    expect(await overflow(page), 'login').toBeLessThanOrEqual(1);
    await page.locator('#email').fill('admin@company.com');
    await page.locator('#password').fill('password123');
    await page.locator('button[type=submit]').click();
    await expect(page.locator('aside')).toBeVisible();
    for (const s of SECTIONS) {
      await openSection(page, s);
      expect(await overflow(page), s).toBeLessThanOrEqual(1);
    }
  });
}

test('the 1280px sidebar keeps the user block at the bottom of the window while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page);
  await openSection(page, 'Analytics');
  for (const y of [0, 600, 5000]) {
    await page.evaluate((y) => scrollTo(0, y), y);
    const box = await page.getByRole('button', { name: /sign out/i }).last().boundingBox();
    expect(box!.y + box!.height).toBeGreaterThan(700);
    expect(box!.y + box!.height).toBeLessThanOrEqual(800);
  }
});

test('touch targets on a phone are at least 24px tall (WCAG 2.2 minimum)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await signIn(page);
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a, input, select')]
    .filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => ({ t: (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), h: e.getBoundingClientRect().height }))
    .filter((x) => x.h < 24));
  expect(small).toEqual([]);
});
