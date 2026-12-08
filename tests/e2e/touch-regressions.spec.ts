import { expect, test, type Locator, type Page } from '@playwright/test';

async function activate(control: Locator, touch: boolean) {
  if (touch) await control.tap();
  else await control.click();
}

test('every home row opens its own destination with one tap or click', async ({
  page,
  hasTouch,
}) => {
  const rows: Array<[RegExp, RegExp]> = [
    [/^Road rules/, /mode=rules-drill/],
    [/^Road signs/, /mode=signs-drill/],
    [/^Mixed/, /mode=assisted/],
    [/^Full practice test/, /mode=full-test/],
    [/^Road rules part/, /mode=rules-test/],
    [/^Road signs part/, /mode=signs-test/],
    [/^Your progress/, /\/progress/],
    [/^Flashcards/, /\/flashcards/],
    [/^Handbook/, /\/handbooks/],
  ];
  for (const [name, url] of rows) {
    await page.goto('/');
    const link = page.locator('main').getByRole('link', { name }).first();
    await activate(link, hasTouch);
    await expect(page).toHaveURL(url);
    if (/mode=/.test(url.source)) {
      await expect(page.getByTestId('exam-shell')).toBeVisible();
      const mode = url.source.split('=')[1];
      expect(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem('nsLearner.currentSession')!).mode,
        ),
      ).toBe(mode);
      // Leave without keeping it, so the next row starts clean.
      await page.evaluate(() => localStorage.clear());
    }
  }
});

test('home rows are reachable with Tab and open with Enter', async ({ page, browserName }) => {
  // Safari's Tab skips every link on every site unless "Press Tab to highlight each item" is on,
  // and Playwright's WebKit on Windows has no Option-Tab, so this runs where Tab reaches links.
  test.skip(browserName === 'webkit', "Safari's Tab skips links by default");
  await page.goto('/');
  const first = page
    .locator('main')
    .getByRole('link', { name: /^Road rules/ })
    .first();
  await first.focus();
  await page.keyboard.press('Tab');
  await expect(
    page
      .locator('main')
      .getByRole('link', { name: /^Road signs/ })
      .first(),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/mode=signs-drill/);
});

for (const theme of ['light', 'dark']) {
  test(`${theme} hover belongs to a mouse; touch keeps only real selection`, async ({
    page,
    hasTouch,
  }) => {
    await page.goto('/');
    await page.evaluate((theme) => {
      localStorage.setItem('nsLearner.theme', theme);
      document.documentElement.dataset.theme = theme;
    }, theme);
    await page.addStyleTag({ content: '* { transition: none !important; }' });
    const look = (el: Locator) =>
      el.evaluate((node) => {
        const css = getComputedStyle(node);
        return [css.backgroundColor, css.borderTopColor, css.color, css.transform];
      });
    if (!hasTouch) {
      const nav = page.locator('.site-nav').getByRole('link', { name: 'Flashcards', exact: true });
      const rest = await look(nav);
      await nav.hover();
      expect(await look(nav)).not.toEqual(rest);
      await page.mouse.move(0, 0);
      await page.keyboard.press('Tab');
      await expect(page.locator(':focus-visible')).toHaveCount(1);
      return;
    }
    // No :hover rule may apply on a touch-first device, even if :hover sticks after a tap.
    expect(
      await page.evaluate(() => {
        const activeHover: string[] = [];
        const inspect = (rules: CSSRuleList) => {
          for (const rule of Array.from(rules)) {
            if (rule instanceof CSSMediaRule && !matchMedia(rule.conditionText).matches) continue;
            if (rule instanceof CSSStyleRule && rule.selectorText.includes(':hover'))
              activeHover.push(rule.selectorText);
            if ('cssRules' in rule) inspect((rule as CSSGroupingRule).cssRules);
          }
        };
        for (const sheet of Array.from(document.styleSheets)) inspect(sheet.cssRules);
        return activeHover;
      }),
    ).toEqual([]);
    // Phones have the tab bar ("Cards"); a tablet is wide enough for the top nav ("Flashcards").
    const tab = page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: /^(Cards|Flashcards)$/ })
      .filter({ visible: true });
    await tab.tap();
    await expect(page).toHaveURL(/flashcards/);
    await expect(tab).toHaveAttribute('aria-current', 'page');
    const selectedTab = await look(tab);
    await page.getByRole('heading', { level: 1 }).tap();
    expect(await look(tab)).toEqual(selectedTab);
    await page.goto('/exam/?mode=rules-drill');
    await expect(page.getByTestId('exam-shell')).toBeVisible();
    await page.addStyleTag({ content: '* { transition: none !important; }' });
    const answer = page.getByRole('radio').first();
    await answer.tap();
    await expect(answer).toHaveAttribute('aria-checked', 'true');
    const selectedAnswer = await look(answer);
    await page.getByTestId('exam-question').tap();
    expect(await look(answer)).toEqual(selectedAnswer);
    const save = page.getByRole('button', { name: 'Save question', exact: true });
    await save.tap();
    const saved = page.getByRole('button', { name: 'Saved question', exact: true });
    await expect(saved).toHaveAttribute('aria-pressed', 'true');
    const savedLook = await look(saved);
    await page.getByTestId('exam-question').tap();
    expect(await look(saved)).toEqual(savedLook);
  });
}

async function openQuestionSettings(page: Page, touch: boolean) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/exam/?mode=rules-drill');
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  await activate(page.getByRole('button', { name: 'Question settings', exact: true }), touch);
  await expect(page.getByRole('dialog', { name: 'Question settings', exact: true })).toBeVisible();
}

for (const target of ['track', 'label']) {
  test(`question settings: tapping the ${target} flips each switch once and it persists`, async ({
    page,
    hasTouch,
  }) => {
    await openQuestionSettings(page, hasTouch);
    for (const id of ['instant-feedback-toggle', 'auto-advance-toggle']) {
      const control = page.locator(`#${id}`);
      for (let i = 0; i < 3; i++) {
        const before = await control.getAttribute('aria-checked');
        const hit =
          target === 'track' ? control : control.locator('..').locator('.toggle-switch__label');
        await activate(hit, hasTouch);
        await expect(control).toHaveAttribute('aria-checked', String(before !== 'true'));
        await expect(
          page.getByRole('dialog', { name: 'Question settings', exact: true }),
        ).toBeVisible();
      }
    }
    const beforeReload = await page.evaluate(() => {
      const session = JSON.parse(localStorage.getItem('nsLearner.currentSession')!);
      return [session.instantFeedback, session.autoAdvance];
    });
    await page.reload();
    await activate(page.getByRole('button', { name: 'Question settings', exact: true }), hasTouch);
    await expect(page.locator('#instant-feedback-toggle')).toHaveAttribute(
      'aria-checked',
      String(beforeReload[0]),
    );
    await expect(page.locator('#auto-advance-toggle')).toHaveAttribute(
      'aria-checked',
      String(beforeReload[1]),
    );
  });
}

test('question settings survives a blur to nothing and closes with Escape or an outside tap', async ({
  page,
  hasTouch,
}) => {
  await openQuestionSettings(page, hasTouch);
  const dialog = page.getByRole('dialog', { name: 'Question settings', exact: true });
  const first = dialog.getByRole('switch').first();
  // The panel holds focus itself, so no switch shows a focus ring after a tap.
  await expect(dialog).toBeFocused();
  await expect(dialog.locator(':focus-visible')).toHaveCount(0);
  await first.evaluate((el) => (el as HTMLElement).blur());
  await expect(dialog).toBeVisible();
  await first.focus();
  const initial = await first.getAttribute('aria-checked');
  await page.keyboard.press('Space');
  await expect(first).toHaveAttribute('aria-checked', String(initial !== 'true'));
  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('aria-checked', initial!);
  const opener = page.getByRole('button', { name: 'Question settings', exact: true });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await activate(opener, hasTouch);
  await expect(dialog).toBeVisible();
  await activate(page.getByTestId('exam-question'), hasTouch);
  await expect(dialog).toBeHidden();
});

test('with question settings open, Flag and Next still work in one tap', async ({
  page,
  hasTouch,
}) => {
  await openQuestionSettings(page, hasTouch);
  await activate(page.getByRole('button', { name: 'Flag for later', exact: true }), hasTouch);
  await expect(page.getByRole('dialog', { name: 'Question settings', exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Flagged', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await activate(page.getByRole('button', { name: 'Question settings', exact: true }), hasTouch);
  await activate(page.getByRole('button', { name: 'Next', exact: true }), hasTouch);
  await expect(page.getByTestId('exam-top-bar')).toContainText('2 of 10');
  await expect(page.getByRole('dialog', { name: 'Question settings', exact: true })).toBeHidden();
});

test('the theme buttons in Settings work by tap and stick', async ({ page, hasTouch }) => {
  await page.goto('/');
  await activate(page.getByRole('button', { name: 'Settings', exact: true }), hasTouch);
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await activate(settings.getByRole('button', { name: 'Dark', exact: true }), hasTouch);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(settings.getByRole('button', { name: 'Dark', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await activate(settings.getByRole('button', { name: 'Light', exact: true }), hasTouch);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await activate(page.getByRole('button', { name: 'Settings', exact: true }), hasTouch);
  await activate(settings.getByRole('button', { name: 'Device', exact: true }), hasTouch);
  expect(await page.evaluate(() => localStorage.getItem('nsLearner.theme'))).toBeNull();
});

test('opening question settings stops a pending move-on, and moving on works after', async ({
  page,
  hasTouch,
}) => {
  await page.clock.install();
  await openQuestionSettings(page, hasTouch);
  // Answers at the end, move on after answering.
  await activate(page.locator('#instant-feedback-toggle'), hasTouch);
  await expect(page.locator('#auto-advance-toggle')).toBeEnabled();
  if ((await page.locator('#auto-advance-toggle').getAttribute('aria-checked')) !== 'true')
    await activate(page.locator('#auto-advance-toggle'), hasTouch);
  await page.keyboard.press('Escape');
  await activate(page.getByRole('radio').first(), hasTouch);
  await activate(page.getByRole('button', { name: 'Question settings', exact: true }), hasTouch);
  await page.clock.runFor(9000);
  await expect(page.getByTestId('exam-top-bar')).toContainText('1 of 10');
  await page.keyboard.press('Escape');
  await activate(page.getByRole('button', { name: 'Next', exact: true }), hasTouch);
  await expect(page.getByTestId('exam-top-bar')).toContainText('2 of 10');
  await activate(page.getByRole('radio').first(), hasTouch);
  await page.clock.runFor(9000);
  await expect(page.getByTestId('exam-top-bar')).toContainText('3 of 10');
});

for (const theme of ['light', 'dark']) {
  test(`${theme} question settings fit and work at every width`, async ({ page, hasTouch }) => {
    await openQuestionSettings(page, hasTouch);
    await page.keyboard.press('Escape');
    await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
    for (const [width, height] of [
      [320, 740],
      [480, 800],
      [768, 900],
      [1440, 900],
      [740, 320],
    ]) {
      await page.setViewportSize({ width: width!, height: height! });
      const opener = page.getByRole('button', { name: 'Question settings', exact: true });
      await activate(opener, hasTouch);
      const control = page.locator('#instant-feedback-toggle');
      const label = control.locator('..').locator('.toggle-switch__label');
      const before = await control.getAttribute('aria-checked');
      await activate(label, hasTouch);
      await expect(control).toHaveAttribute('aria-checked', String(before !== 'true'));
      await activate(control, hasTouch);
      await expect(control).toHaveAttribute('aria-checked', before!);
      const box = (await page.getByRole('dialog', { name: 'Question settings' }).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width!);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width!,
      );
      await page.keyboard.press('Escape');
    }
  });
}

test('swipes on settings labels do nothing; a swipe on the question moves on', async ({
  page,
  hasTouch,
}) => {
  await openQuestionSettings(page, hasTouch);
  const swipe = async (target: Locator) => {
    await target.dispatchEvent('pointerdown', { pointerType: 'touch', clientX: 280, clientY: 150 });
    await target.dispatchEvent('pointerup', { pointerType: 'touch', clientX: 80, clientY: 150 });
  };
  await swipe(page.locator('.exam-action-popover .toggle-switch__label').first());
  await expect(page.getByTestId('exam-top-bar')).toContainText('1 of 10');
  await page.keyboard.press('Escape');
  await swipe(page.getByTestId('exam-question'));
  await expect(page.getByTestId('exam-top-bar')).toContainText('2 of 10');
});

test('save a question, then remove it and undo on Progress, all by tap', async ({
  page,
  hasTouch,
}) => {
  await page.goto('/exam/?mode=rules-drill');
  await activate(page.getByRole('button', { name: 'Save question', exact: true }), hasTouch);
  await expect(page.getByRole('button', { name: 'Saved question', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goto('/progress/');
  const row = page.locator('section[aria-labelledby="saved-title"] .question-rows > li');
  await expect(row).toHaveCount(1);
  await activate(row.locator('summary'), hasTouch);
  await expect(row.locator('details')).toHaveJSProperty('open', true);
  await activate(page.getByRole('button', { name: 'Remove from saved' }), hasTouch);
  await expect(row).toHaveCount(0);
  await activate(page.getByRole('button', { name: 'Undo', exact: true }), hasTouch);
  await expect(row).toHaveCount(1);
});

test('save and leave, resume, then discard stay distinct', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/exam/?mode=rules-drill');
  await activate(page.getByRole('radio').first(), hasTouch);
  await activate(page.getByRole('button', { name: 'Exit', exact: true }), hasTouch);
  await activate(page.getByRole('button', { name: 'Save and leave', exact: true }), hasTouch);
  await expect(page).toHaveURL(/\/$/);
  await activate(
    page.locator('.resume__row').getByRole('link', { name: 'Resume', exact: true }),
    hasTouch,
  );
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  await activate(page.getByRole('button', { name: 'Exit', exact: true }), hasTouch);
  await activate(page.getByRole('button', { name: 'Discard this attempt', exact: true }), hasTouch);
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => localStorage.getItem('ns-exam-session-rules-drill'))).toBeNull();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ns-learner-scores') || '[]')),
  ).toEqual([]);
});

test('the navigator and Finish work while question settings is open', async ({
  page,
  hasTouch,
}) => {
  await openQuestionSettings(page, hasTouch);
  await activate(page.getByRole('button', { name: /^All questions/ }), hasTouch);
  await expect(page.getByRole('dialog', { name: 'Question settings', exact: true })).toBeHidden();
  // The panel holds focus itself, so no button in it shows a focus ring after a tap.
  await expect(page.getByTestId('navigator-drawer')).toBeFocused();
  await expect(page.getByTestId('navigator-drawer').locator(':focus-visible')).toHaveCount(0);
  await activate(page.getByRole('button', { name: /^Question 10, unanswered/ }), hasTouch);
  await expect(page.getByTestId('exam-top-bar')).toContainText('10 of 10');
  await activate(page.getByRole('button', { name: 'Question settings', exact: true }), hasTouch);
  await activate(
    page.getByTestId('exam-action-bar').getByRole('button', { name: 'Finish', exact: true }),
    hasTouch,
  );
  const dialog = page.getByRole('dialog', { name: 'Finish now?' });
  await expect(dialog).toBeVisible();
  await activate(dialog.getByRole('button', { name: 'Finish', exact: true }), hasTouch);
  await expect(page).toHaveURL(/results/);
  await expect(page.locator('.results-head__eyebrow')).toContainText('Road rules practice');
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ns-learner-scores')!).length),
  ).toBe(1);
});

test('one tap on a flashcard button counts once', async ({ page, hasTouch }) => {
  await page.goto('/flashcards/');
  await activate(page.getByRole('button', { name: /^Study/ }), hasTouch);
  await expect(page.getByText('1 of 20', { exact: true })).toBeVisible();
  await activate(page.getByRole('button', { name: 'Turn card' }), hasTouch);
  await activate(page.getByRole('button', { name: 'Got it' }), hasTouch);
  await expect(page.getByText('2 of 20', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Turn card' })).toBeVisible();
  expect(
    await page.evaluate(
      () => Object.keys(JSON.parse(localStorage.getItem('nsLearner.cards.v1')!).cards).length,
    ),
  ).toBe(1);
});

test('flashcard buttons stay in one place across card sides and cards', async ({
  page,
  hasTouch,
}, testInfo) => {
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
      [1280, 800],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width: width!, height: height! });
      await page.goto('/flashcards/');
      await page.evaluate(() => localStorage.removeItem('nsLearner.cards.v1'));
      await page.reload();
      await activate(page.getByRole('button', { name: /^Study/ }), hasTouch);
      const actions = page.locator('.cards-actions');
      const where = async () => {
        const box = (await actions.boundingBox())!;
        return Math.round(box.y);
      };
      const positions: number[] = [];
      for (let i = 0; i < 3; i++) {
        positions.push(await where());
        await activate(page.getByRole('button', { name: 'Turn card' }), hasTouch);
        positions.push(await where());
        if (i === 0)
          await page.screenshot({
            path: testInfo.outputPath(`cards-${theme}-${width}x${height}.png`),
          });
        await activate(page.getByRole('button', { name: 'Got it' }), hasTouch);
      }
      expect(new Set(positions).size, `${theme} ${width}x${height}: ${positions.join(', ')}`).toBe(
        1,
      );
      const box = (await actions.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(height!);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
});
