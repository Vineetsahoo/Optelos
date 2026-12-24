import { expect, Page } from '@playwright/test';

export const SECTIONS = ['Overview', 'Cloud inventory', 'Recommendations', 'Optimizations', 'Playbooks', 'Monitoring', 'Analytics', 'Settings'];

/** Opens the sign-in form from the landing page. One CI run lost this click (the form never appeared in 45 s, 1 of 92 tests,
 *  not reproducible in 40 local repeats), so a click that has had 5 s and shown nothing is made once more. */
export async function openLogin(page: Page) {
  const form = page.locator('#email');
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByRole('button', { name: /^Sign in to the demo/ }).click();
    try {
      await form.waitFor({ state: 'visible', timeout: 5_000 });
      return;
    } catch {
      /* click again */
    }
  }
  await expect(form).toBeVisible();
}

export async function signIn(page: Page, email = 'admin@company.com') {
  await page.goto('/');
  await openLogin(page);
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
