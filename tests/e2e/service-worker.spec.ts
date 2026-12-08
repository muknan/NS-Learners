import { expect, test } from '@playwright/test';

// The worker claims the page on a first visit. That must not reload the page under the visitor.
test('a first visit is not reloaded when the offline worker takes over', async ({ page }) => {
  await page.goto('/exam/?mode=rules-drill');
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));
  await page.getByRole('radio').first().click();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 15000,
  });
  // Give a reload, if one were coming, time to happen.
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
  await expect(page.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true');
});
