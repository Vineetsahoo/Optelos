import { expect, Page } from '@playwright/test';

export const SECTIONS = ['Overview', 'Cloud inventory', 'Recommendations', 'Optimizations', 'Playbooks', 'Monitoring', 'Analytics', 'Settings'];

export async function signIn(page: Page, email = 'admin@company.com') {
  await page.goto('/');
  await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('password123');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('aside')).toBeVisible();
}

// The sidebar turns into a top bar on phones, where the nav stays a row of buttons
export async function openSection(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true }).click();
  await page.waitForTimeout(400);
}

/** Collect uncaught errors and console errors so a test can assert there were none */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/API Error|Failed to load resource/.test(m.text()) && errors.push(`console: ${m.text()}`));
  return errors;
}
