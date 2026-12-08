import { test, expect, type Page } from '@playwright/test';
import bank from '../../src/data/questions.json' with { type: 'json' };

async function fitsWidth(page: Page, label: string) {
  const [scroll, inner] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    innerWidth,
  ]);
  expect(scroll, label).toBeLessThanOrEqual(inner);
}

const longest = [...bank].sort(
  (a, b) => b.explanation.length + b.text.length - (a.explanation.length + a.text.length),
)[0]!;

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: the longest flashcard and the home lists fit narrow and zoomed screens`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/');
    // Make the longest question the only card in "Your mistakes".
    await page.evaluate((id) => {
      localStorage.setItem(
        'nsLearner.review',
        JSON.stringify({
          countedAttempts: [],
          items: { [id]: { wrongCount: 1, saved: false, updatedAt: 1 } },
        }),
      );
    }, longest.id);
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [768, 1024],
      [844, 390],
      [1280, 720],
      [640, 360],
      [320, 256],
    ]) {
      const label = `${theme} ${width}x${height}`;
      await page.setViewportSize({ width: width!, height: height! });
      await page.goto('/');
      await fitsWidth(page, `${label} home`);
      await page.goto('/flashcards/');
      await page.getByLabel(/Your mistakes/).check();
      await page.getByRole('button', { name: 'Study 1 card' }).click();
      await expect(page.getByRole('heading', { level: 1 }), label).toHaveText(longest.text);
      await page.getByRole('button', { name: 'Turn card' }).click();
      await expect(page.locator('.flashcard__why')).toHaveText(longest.explanation);
      await fitsWidth(page, `${label} card back`);
      const gotIt = page.getByRole('button', { name: 'Got it' });
      await gotIt.scrollIntoViewIfNeeded();
      await gotIt.click({ trial: true });
    }
  });
}

test('the last question counter and offline controls fit a narrow screen', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/exam/?mode=rules-drill');
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('nsLearner.currentSession')!);
    session.currentIndex = session.questionIds.length - 1;
    localStorage.setItem('ns-exam-session-rules-drill', JSON.stringify(session));
  });
  await page.reload();
  await expect(page.getByTestId('exam-top-bar')).toContainText('10 of 10');
  for (const part of ['.exam-top-bar__mode', '.exam-top-bar__count']) {
    expect(
      await page.locator(part).evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      part,
    ).toBe(true);
  }
  await context.setOffline(true);
  await expect(page.locator('.offline-banner')).toBeVisible();
  const finish = page
    .getByTestId('exam-action-bar')
    .getByRole('button', { name: 'Finish', exact: true });
  await finish.click({ trial: true });
  const box = await finish.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(568);
  await context.setOffline(false);
});

test('keyboard focus follows "I know this now" and Undo on Progress', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((id) => {
    localStorage.setItem(
      'nsLearner.review',
      JSON.stringify({
        countedAttempts: [],
        items: { [id]: { wrongCount: 2, saved: false, updatedAt: 1 } },
      }),
    );
  }, bank[0]!.id);
  await page.goto('/progress/');
  const row = page.locator('section[aria-labelledby="fix-title"] > .question-rows > li');
  await row.locator('summary').click();
  await page.getByRole('button', { name: 'I know this now' }).focus();
  await page.keyboard.press('Enter');
  await expect(row).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Questions to fix' })).toBeFocused();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(row).toHaveCount(1);
  await expect(row.locator('summary')).toBeFocused();
});

test('a question both missed and saved stays saved after "I know this now"', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((id) => {
    localStorage.setItem(
      'nsLearner.review',
      JSON.stringify({
        countedAttempts: [],
        items: { [id]: { wrongCount: 1, saved: true, updatedAt: 1 } },
      }),
    );
  }, bank[0]!.id);
  await page.goto('/progress/');
  const fix = page.locator('section[aria-labelledby="fix-title"] > .question-rows > li');
  const saved = page.locator('section[aria-labelledby="saved-title"] .question-rows > li');
  await fix.locator('summary').click();
  await page.getByRole('button', { name: 'I know this now' }).click();
  await expect(fix).toHaveCount(0);
  await expect(saved).toHaveCount(1);
});
