import { expect, test } from '@playwright/test';
import { openSection, SECTIONS, signIn, watchErrors } from '../e2e/helpers';

test('the production build works under its Content-Security-Policy, with nothing blocked', async ({ page }) => {
  const errors = watchErrors(page);
  const blocked: string[] = [];
  await page.exposeFunction('reportBlocked', (what: string) => blocked.push(what));
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) =>
    (window as unknown as { reportBlocked(s: string): void }).reportBlocked(`${e.violatedDirective} ${e.blockedURI} ${e.sample}`)));

  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
  await signIn(page);
  for (const s of SECTIONS) {
    await openSection(page, s);
    await expect(page.locator('main')).not.toContainText("Couldn't load");
  }
  expect(blocked).toEqual([]);
  expect(errors).toEqual([]);
});

test('the policy does stop an injected script', async ({ page }) => {
  await page.goto('/');
  const ran = await page.evaluate(() => {
    const s = document.createElement('script');
    s.textContent = 'window.__injected = true';
    document.body.appendChild(s);
    return (window as unknown as { __injected?: boolean }).__injected === true;
  });
  expect(ran).toBe(false);
});
