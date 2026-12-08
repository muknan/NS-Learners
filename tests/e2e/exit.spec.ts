import { expect, test } from '@playwright/test';

test('save and leave keeps an attempt for resume without creating a score', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/exam/?mode=rules-drill');
  await page.getByRole('radio').first().click();
  const before = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('ns-exam-session-rules-drill')!),
  );
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await page.getByRole('button', { name: 'Save and leave', exact: true }).click();
  await expect(
    page.getByText('Saved. Pick up where you left off at the top of this page.'),
  ).toBeVisible();
  await expect(page.locator('section[aria-labelledby="recent-title"]')).toHaveCount(0);
  const row = page.locator('.resume__row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Road rules practice not finished');
  await row.getByRole('link', { name: 'Resume', exact: true }).click();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(1);
  const after = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('ns-exam-session-rules-drill')!),
  );
  expect(after.id).toBe(before.id);
  expect(after.answers).toEqual(before.answers);
  expect(errors).toEqual([]);
});

test('a notice steps aside while Settings is open and keeps its time', async ({ page }) => {
  await page.goto('/exam/?mode=rules-drill');
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await page.getByRole('button', { name: 'Save and leave', exact: true }).click();
  const notice = page.getByText('Saved. Pick up where you left off at the top of this page.');
  await expect(notice).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  // Under the dimmed backdrop it showed as a grey strip below the sheet.
  // A short wait: the notice expiring on its own after 4 s must not pass this.
  await expect(notice).toBeHidden({ timeout: 600 });
  // Longer than a notice lasts: it must still be there when Settings closes.
  await page.waitForTimeout(4500);
  await page.keyboard.press('Escape');
  await expect(notice).toBeVisible();
});

test('keep going stays; discard removes the attempt without a score or a saved notice', async ({
  page,
}) => {
  await page.goto('/exam/?mode=rules-drill');
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await page.getByRole('button', { name: 'Keep going', exact: true }).click();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await page.getByRole('button', { name: 'Discard this attempt', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.resume__row')).toHaveCount(0);
  await expect(page.locator('section[aria-labelledby="recent-title"]')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('ns-exam-session-rules-drill'))).toBeNull();
  await expect(page.getByText(/^Saved\./)).toHaveCount(0);
});

test('a failed save keeps the exit dialog open and the answers in place', async ({ page }) => {
  await page.goto('/exam/?mode=rules-drill');
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: 'Save and leave', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'Your progress could not be saved',
  );
  await page.getByRole('button', { name: 'Keep going', exact: true }).click();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(1);
});

test('leaving a timed test says the clock keeps running and resume keeps the deadline', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/exam/?mode=full-test');
  await expect(page.getByRole('radio')).toHaveCount(4);
  const deadline = await page.evaluate(
    () => JSON.parse(localStorage.getItem('ns-exam-session-full-test')!).expiresAt,
  );
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('timer keeps running');
  await page.getByRole('button', { name: 'Save and leave', exact: true }).click();
  const row = page.locator('.resume__row');
  await expect(row).toContainText('minutes left');
  await row.getByRole('link', { name: 'Resume', exact: true }).click();
  await expect(page.getByRole('radio')).toHaveCount(4);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('ns-exam-session-full-test')!).expiresAt,
    ),
  ).toBe(deadline);
});
