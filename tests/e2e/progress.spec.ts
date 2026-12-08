import { test, expect, type Page } from '@playwright/test';
import bank from '../../src/data/questions.json' with { type: 'json' };

const fixRows = (page: Page) =>
  page.locator('section[aria-labelledby="fix-title"] > .question-rows > li');
const savedRows = (page: Page) =>
  page.locator('section[aria-labelledby="saved-title"] .question-rows > li');

test('the old Review address sends people to Progress', async ({ page }) => {
  await page.goto('/review/');
  await expect(page).toHaveURL(/\/progress\/?$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Your progress' })).toBeVisible();
});

test('save a question during practice, find it on Progress, remove it and undo', async ({
  page,
}) => {
  await page.goto('/exam/?mode=rules-drill');
  await page.getByRole('button', { name: 'Save question', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved question' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const text = await page.getByTestId('exam-question').textContent();
  await page.goto('/progress/');
  await expect(savedRows(page)).toHaveCount(1);
  await expect(savedRows(page)).toContainText(text!);
  await savedRows(page).locator('summary').click();
  await page.getByRole('button', { name: 'Remove from saved' }).click();
  await expect(savedRows(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(savedRows(page)).toHaveCount(1);
  await page.reload();
  await expect(savedRows(page)).toHaveCount(1);
});

test('completed mistakes migrate once and can be marked known, with undo', async ({ page }) => {
  await page.goto('/exam/?mode=rules-drill');
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  await page.evaluate((bank) => {
    const session = JSON.parse(localStorage.getItem('nsLearner.currentSession')!);
    const question = bank.find((q) => q.id === session.questionIds[0])!;
    session.answers[question.id] = question.options.find((o) => o.id !== question.correctId)!.id;
    session.phase = 'complete';
    session.completedAt = Date.now();
    localStorage.setItem(
      'ns-learner-scores',
      JSON.stringify([
        {
          id: session.id,
          completedAt: session.completedAt,
          correct: 0,
          total: session.questionIds.length,
          percentage: 0,
          passed: null,
          source: session.source,
          mode: session.mode,
          session,
        },
      ]),
    );
  }, bank);
  await page.goto('/progress/');
  await expect(fixRows(page)).toHaveCount(1);
  await expect(fixRows(page)).toContainText('Missed once');
  await page.reload();
  await expect(fixRows(page)).toContainText('Missed once');
  await fixRows(page).locator('summary').click();
  await page.getByRole('button', { name: 'I know this now' }).click();
  await expect(fixRows(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(fixRows(page)).toHaveCount(1);
  await fixRows(page).locator('summary').click();
  await page.getByRole('button', { name: 'I know this now' }).click();
  await page.mouse.move(0, 0);
  await expect(fixRows(page)).toHaveCount(0);
  await page.reload();
  await expect(fixRows(page)).toHaveCount(0);
});

test('submitting records a wrong answer once, without duplicate counts', async ({ page }) => {
  await page.goto('/exam/?mode=rules-drill');
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  await page.evaluate((bank) => {
    const session = JSON.parse(localStorage.getItem('nsLearner.currentSession')!);
    session.questionIds = session.questionIds.slice(0, 1);
    session.optionOrder = { [session.questionIds[0]]: ['a', 'b', 'c', 'd'] };
    const question = bank.find((q) => q.id === session.questionIds[0])!;
    session.answers = {
      [question.id]: question.options.find((o) => o.id !== question.correctId)!.id,
    };
    session.phase = 'review';
    localStorage.setItem('ns-exam-session-rules-drill', JSON.stringify(session));
    localStorage.setItem('nsLearner.currentSession', JSON.stringify(session));
  }, bank);
  await page.reload();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Finish', exact: true });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect(page).toHaveURL(/results/);
  await page.goto('/progress/');
  await expect(fixRows(page)).toHaveCount(1);
  await expect(fixRows(page)).toContainText('Missed once');
  await page.reload();
  await expect(fixRows(page)).toContainText('Missed once');
});

test('questions to fix list the most-missed first', async ({ page }) => {
  await page.goto('/');
  const ids = await page.evaluate((bank) => {
    const rules = bank.filter((q) => q.category === 'rules');
    const sign = bank.find((q) => q.category === 'signs')!;
    localStorage.setItem(
      'nsLearner.review',
      JSON.stringify({
        countedAttempts: [],
        items: {
          [rules[0]!.id]: { wrongCount: 1, saved: false, updatedAt: 1 },
          [rules[1]!.id]: { wrongCount: 2, saved: false, updatedAt: 2 },
          [sign.id]: { wrongCount: 4, saved: true, updatedAt: 3 },
        },
      }),
    );
    return { most: sign.text };
  }, bank);
  await page.goto('/progress/');
  await expect(fixRows(page)).toHaveCount(3);
  await expect(fixRows(page).first()).toContainText(ids.most);
  await expect(fixRows(page).first()).toContainText('Missed 4 times');
  await expect(savedRows(page)).toHaveCount(1);
});

test('a failed save says so, stays unsaved, and works after a retry', async ({ page }) => {
  await page.goto('/exam/?mode=rules-drill');
  const save = page.getByRole('button', { name: 'Save question', exact: true });
  await expect(save).toBeEnabled();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'nsLearner.review') throw new Error('Full');
      original.call(this, key, value);
    };
  });
  await save.click();
  const dialog = page.getByRole('dialog', { name: "Couldn't save this question" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Back to question' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(save).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await save.click();
  await expect(page.getByRole('button', { name: 'Saved question', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('double-clicking a queued save does not remove the bookmark or show a false error', async ({
  page,
}) => {
  await page.goto('/exam/?mode=rules-drill');
  const save = page.getByRole('button', { name: 'Save question', exact: true });
  await expect(save).toBeEnabled();
  await page.evaluate(() => {
    const state = window as typeof window & { releaseReviewLock?: () => void };
    void navigator.locks.request(
      'nsLearner.review',
      () =>
        new Promise<void>((resolve) => {
          state.releaseReviewLock = resolve;
        }),
    );
  });
  await page.waitForFunction(() =>
    Boolean((window as typeof window & { releaseReviewLock?: () => void }).releaseReviewLock),
  );
  await save.dblclick();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.evaluate(() =>
    (window as typeof window & { releaseReviewLock?: () => void }).releaseReviewLock?.(),
  );
  await expect(page.getByRole('button', { name: 'Saved question', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`Progress fits a ${width}px screen with no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.evaluate((bank) => {
      const items: Record<string, unknown> = {};
      for (const q of bank.slice(0, 12)) items[q.id] = { wrongCount: 3, saved: true, updatedAt: 1 };
      localStorage.setItem('nsLearner.review', JSON.stringify({ countedAttempts: [], items }));
    }, bank);
    await page.goto('/progress/');
    await fixRows(page).first().locator('summary').click();
    await expect(page.getByRole('button', { name: 'I know this now' }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });
}
