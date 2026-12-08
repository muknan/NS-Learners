import { expect, test, type Page } from '@playwright/test';

const viewportMatrix = [
  { name: 'iPhone SE', width: 375, height: 667 },
  { name: 'iPhone 14', width: 390, height: 844 },
  { name: 'Pixel 7', width: 412, height: 915 },
  { name: 'iPhone landscape', width: 844, height: 390 },
  { name: 'iPad portrait', width: 768, height: 1024 },
  { name: 'iPad landscape', width: 1024, height: 768 },
  { name: 'Laptop', width: 1280, height: 720 },
  { name: 'Desktop', width: 1440, height: 900 },
  { name: 'Desktop large', width: 1920, height: 1080 },
] as const;

async function clearAttempts(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      for (const key of Object.keys(storage)) {
        if (
          key.startsWith('ns-exam-session-') ||
          key === 'nsLearner.currentSession' ||
          key === 'nsLearner.completedSession'
        ) {
          storage.removeItem(key);
        }
      }
    }
  });
}

test('from home: take the full practice test through both parts and see the result', async ({
  page,
}) => {
  await clearAttempts(page);
  await page.getByRole('link', { name: /^Full practice test/ }).click();
  await expect(page.getByTestId('exam-top-bar')).toContainText('Part 1 · 1 of 20');

  for (let index = 0; index < 45; index += 1) {
    // Next on question 20 of part 1 asks before moving on (the "Part 1 done" score screen
    // shows only when part 1's time runs out; hardening.spec covers that).
    const confirm = page.getByRole('dialog', { name: 'Start road signs?' });
    if (await confirm.isVisible()) {
      await confirm.getByRole('button', { name: 'Start road signs', exact: true }).click();
      await expect(page.getByTestId('exam-top-bar')).toContainText('Part 2 · 1 of 20');
      continue;
    }
    await page.getByTestId('answer-option').first().click();
    const finish = page
      .getByTestId('exam-action-bar')
      .getByRole('button', { name: 'Finish', exact: true });
    if (await finish.isVisible()) {
      await finish.click();
      const confirm = page.getByRole('dialog').getByRole('button', { name: 'Finish', exact: true });
      if (await confirm.isVisible().catch(() => false)) await confirm.click();
      break;
    }
    const count = await page.locator('.exam-top-bar__count').innerText();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    // Either the next question or the "Start road signs?" question has come up.
    await expect
      .poll(
        async () =>
          (await confirm.isVisible()) ||
          (await page.locator('.exam-top-bar__count').innerText()) !== count,
      )
      .toBe(true);
  }

  await expect(page).toHaveURL(/\/results/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Road rules', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Road signs', { exact: true }).first()).toBeVisible();
});

test('a practice round has 10 questions and shows the answer and why, with a tip when wrong', async ({
  page,
}) => {
  await clearAttempts(page);
  await page
    .getByRole('link', { name: /^Road rules/ })
    .first()
    .click();
  await expect(page.getByTestId('exam-top-bar')).toContainText('1 of 10');
  await expect(page.locator('.exam-card__reason')).toHaveText('New to you');
  // The question must not shift when the answer shows. On a phone the question area scrolls to
  // bring the answer into view, so measure against the page, not the screen.
  const question = page.getByTestId('exam-question');
  const top = () =>
    question.evaluate((el) => {
      const scroller = el.closest('.exam-main');
      return el.getBoundingClientRect().top + (scroller?.scrollTop ?? 0) + window.scrollY;
    });
  const before = await top();
  await page.getByTestId('answer-option').first().click();
  await expect(page.locator('.answer-feedback')).toBeVisible();
  expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1);
  const feedback = page.locator('.answer-feedback');
  await expect(feedback).toBeVisible();
  const verdict = (await feedback.locator('.answer-feedback__verdict').innerText()).trim();
  expect(verdict).toMatch(/^(Correct|Not quite\. The answer is: .+)$/);
  await expect(feedback.locator('.answer-feedback__why')).not.toBeEmpty();
  await expect(feedback.locator('.answer-feedback__tip')).toHaveCount(
    verdict === 'Correct' ? 0 : 1,
  );
});

test('home renders at phone, tablet and laptop widths', async ({ page }) => {
  for (const viewport of [
    { width: 320, height: 640 },
    { width: 375, height: 780 },
    { width: 768, height: 900 },
    { width: 1280, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Full practice test/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      viewport.width,
    );
  }
});

test('a retake link with nothing saved explains itself and offers a round', async ({ page }) => {
  await clearAttempts(page);
  await page.evaluate(() => localStorage.removeItem('ns-retake-questions'));
  await page.goto('/exam?mode=retake');
  await expect(page.getByRole('heading', { name: 'Nothing to practise here' })).toBeVisible();
  await page.getByRole('link', { name: 'Start mixed practice' }).click();
  await expect(page).toHaveURL(/\/exam.*mode=assisted/);
  await expect(page.getByTestId('exam-question')).toBeVisible();
});

test('browser Back during an attempt asks before leaving', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await clearAttempts(page);
  await page.getByRole('link', { name: /^Full practice test/ }).click();
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  await page.waitForTimeout(300);
  await page.evaluate(() => window.history.back());

  const dialog = page.getByRole('dialog', { name: 'Leave this attempt?' });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/exam/);
  await dialog.getByRole('button', { name: 'Stay' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/exam/);
});

test('with "Move on after answering" on, the next question comes after the countdown', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await clearAttempts(page);
  await page.evaluate(() => localStorage.setItem('ns-learner-advance-duration', '2'));
  await page.goto('/exam?mode=full-test');
  await expect(page.getByTestId('exam-top-bar')).toContainText('1 of 20');
  await page.getByRole('button', { name: 'Question settings' }).click();
  await page.getByText('Move on after answering').click();
  await page.keyboard.press('Escape');
  await page.getByTestId('answer-option').first().click();

  const nextButton = page
    .getByTestId('exam-action-bar')
    .getByRole('button', { name: 'Next', exact: true });
  await expect(nextButton).toHaveClass(/is-counting/);
  await expect(page.getByTestId('exam-top-bar')).toContainText('2 of 20', { timeout: 4500 });
});

test.describe('exam viewport fit', () => {
  test.setTimeout(180_000);

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`keeps the question, answers and actions on screen in ${colorScheme} mode`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });

      for (const viewport of viewportMatrix) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await clearAttempts(page);
        await page.goto('/exam?mode=full-test');
        await expect(page.getByTestId('answer-option').first()).toBeVisible();
        await assertExamFit(page, `${viewport.name} ${colorScheme} first question`);

        await page.getByRole('button', { name: /^All questions/ }).click();
        await page.getByRole('button', { name: /^Part 2, Question 1,/ }).click();
        await page
          .getByRole('dialog', { name: 'Start road signs?' })
          .getByRole('button', { name: 'Start road signs' })
          .click();
        await expect(page.getByTestId('sign-image')).toBeVisible();
        await assertExamFit(page, `${viewport.name} ${colorScheme} sign question`);

        await page.getByRole('button', { name: /^All questions/ }).click();
        await expect(page.getByTestId('navigator-drawer')).toBeVisible();
        await expectNoPageScroll(page, `${viewport.name} ${colorScheme} navigator`);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('navigator-drawer')).toBeHidden();
      }
    });
  }
});

async function assertExamFit(page: Page, label: string) {
  await expectNoPageScroll(page, label);
  const viewportHeight = await page.evaluate(() => window.innerHeight);
  for (const locator of [
    page.getByTestId('exam-top-bar'),
    page.getByTestId('exam-question'),
    page.getByRole('button', { name: /^Flag/ }),
    page.getByTestId('exam-action-bar').getByRole('button', { name: /^(Next|Finish)$/ }),
  ]) {
    const box = await locator.boundingBox();
    expect(box, `${label}: visible`).not.toBeNull();
    expect(box!.y, `${label}: top`).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height, `${label}: bottom`).toBeLessThanOrEqual(viewportHeight + 1);
  }
  await expect(page.getByTestId('answer-option')).toHaveCount(4);
}

async function expectNoPageScroll(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollY: window.scrollY,
    documentScrollHeight: document.documentElement.scrollHeight,
    windowHeight: window.innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    windowWidth: window.innerWidth,
  }));
  expect(metrics.scrollY, `${label}: scrollY`).toBe(0);
  expect(metrics.documentScrollHeight, `${label}: page height`).toBeLessThanOrEqual(
    metrics.windowHeight + 1,
  );
  expect(metrics.scrollWidth, `${label}: page width`).toBeLessThanOrEqual(metrics.windowWidth);
}
