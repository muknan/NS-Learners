import { test, expect, type Page } from './test';
import bank from '../../src/data/questions.json' with { type: 'json' };
import type { ExamSession, ModeId } from '../../src/types/exam';

function fixture(mode: ModeId = 'all-questions', count = 3): ExamSession {
  const pool =
    mode === 'full-test' && count === 40
      ? [
          ...bank.filter((q) => q.category === 'rules').slice(0, 20),
          ...bank.filter((q) => q.category === 'signs').slice(0, 20),
        ]
      : bank.slice(0, count);
  const ids = pool.map((q) => q.id);
  return {
    id: `test-${mode}`,
    mode,
    source: 'full',
    phase: 'in-progress',
    questionIds: ids,
    optionOrder: Object.fromEntries(ids.map((id) => [id, ['a', 'b', 'c', 'd']])),
    currentIndex: 0,
    answers: {},
    flaggedIds: [],
    instantFeedback: false,
    autoAdvance: false,
    previousAutoAdvance: false,
    autoAdvanceDurationMs: 2000,
    autoAdvancedIds: [],
    shouldAutoAdvance: false,
    settings: {
      instantFeedback: false,
      questionCount: null,
      timerMinutes: null,
      autoAdvance: false,
      autoAdvanceDurationMs: 2000,
    },
    startedAt: Date.now(),
    expiresAt: null,
    completedAt: null,
  };
}
async function seed(page: Page, records: Record<string, unknown>) {
  await page.goto('/');
  await page.evaluate((records) => {
    localStorage.clear();
    for (const [key, value] of Object.entries(records))
      localStorage.setItem(key, JSON.stringify(value));
  }, records);
}
async function start(page: Page, session = fixture()) {
  await seed(page, { [`ns-exam-session-${session.mode}`]: session });
  await page.goto(`/exam/?mode=${session.mode}`);
  await expect(page.getByTestId('exam-shell')).toBeVisible();
}
async function finish(page: Page) {
  await page
    .getByTestId('exam-action-bar')
    .getByRole('button', { name: 'Finish', exact: true })
    .click();
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Finish', exact: true });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
}
async function current(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('nsLearner.currentSession')!));
}

test('full test uses real ordered sections', async ({ page }) => {
  await seed(page, {});
  await page.goto('/exam/?mode=full-test');
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  const session = await current(page);
  expect(session.questionIds.map((id: string) => bank.find((q) => q.id === id)?.category)).toEqual([
    ...Array(20).fill('rules'),
    ...Array(20).fill('signs'),
  ]);
});

test('practising mistakes keeps its own slot, answers and the saved full test across reload', async ({
  page,
}) => {
  const done = {
    ...fixture('assisted'),
    phase: 'complete',
    completedAt: Date.now(),
    answers: { 'q-001': 'a' },
  };
  await seed(page, {
    'nsLearner.completedSession': done,
    'ns-exam-session-full-test': fixture('full-test', 40),
  });
  await page.goto('/results/');
  await page.getByRole('button', { name: /^Practise your \d+ mistakes?$/ }).click();
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  expect((await current(page)).mode).toBe('retake');
  await page.getByRole('radio').first().click();
  const before = await current(page);
  await page.reload();
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  expect((await current(page)).answers).toEqual(before.answers);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('ns-exam-session-full-test')!).questionIds.length,
    ),
  ).toBe(40);
});

test('a result link opens that attempt, even when another result is the latest', async ({
  page,
}) => {
  const answers = Object.fromEntries(bank.slice(0, 2).map((q) => [q.id, q.correctId]));
  const old = {
    ...fixture('assisted', 2),
    id: 'older',
    phase: 'complete',
    expiresAt: Date.now() - 60000,
    completedAt: Date.now(),
    answers,
  };
  await seed(page, {
    'nsLearner.completedSession': { ...fixture(), phase: 'complete', completedAt: Date.now() },
    'ns-learner-scores': [
      {
        id: 'older',
        completedAt: Date.now(),
        correct: 2,
        total: 2,
        percentage: 100,
        passed: null,
        session: old,
      },
    ],
  });
  await page.goto('/results/?historyId=older');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All 2 right');
  await expect(page.getByText('Time ran out before you finished.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No mistakes' })).toBeVisible();
  await page.getByText('Questions you got right (2)').click();
  await expect(page.locator('.results-all .mistake')).toHaveCount(2);
});

test('a failed settings save keeps the previous choice and says what to check', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'ns-learner-advance-duration')
        throw new DOMException('Full', 'QuotaExceededError');
      original.call(this, key, value);
    };
  });
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: '8 s', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Could not save that');
  await expect(dialog.getByRole('button', { name: '3 s', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('old "known" sign cards carry over and the deck fits a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  const oldCards = (await import('../../src/data/flashcards.json', { with: { type: 'json' } }))
    .default as Array<{
    id: string;
    image?: string;
  }>;
  const known = oldCards
    .filter((card) => card.image)
    .slice(0, 5)
    .map((card) => card.id);
  await seed(page, { 'ns-learners.flashcards.v2': { knownIds: known } });
  await page.goto('/flashcards/');
  await page.getByLabel(/Road signs/).check();
  await expect(page.locator('.deck.is-selected .deck__meta')).toContainText('75 new');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('keyboard radio activation selects and arrow changes option', async ({ page }) => {
  await start(page);
  const radios = page.getByRole('radio');
  await radios.first().focus();
  await page.keyboard.press('Enter');
  await expect(radios.first()).toHaveAttribute('aria-checked', 'true');
  expect((await current(page)).currentIndex).toBe(0);
  await page.keyboard.press('ArrowRight');
  await expect(radios.nth(1)).toHaveAttribute('aria-checked', 'true');
  expect((await current(page)).currentIndex).toBe(0);
});

test('question navigation focuses the new question', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByTestId('exam-question')).toBeFocused();
});

test('leave dialog blocks answer shortcuts', async ({ page }) => {
  await start(page);
  await page.evaluate(() => history.back());
  await expect(page.getByRole('dialog', { name: 'Leave this attempt?' })).toBeVisible();
  await page.keyboard.press('1');
  expect((await current(page)).answers).toEqual({});
});

test('opening navigator cancels pending auto-advance', async ({ page }) => {
  await start(page, { ...fixture(), autoAdvance: true });
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: /^All questions/ }).click();
  await page.waitForTimeout(2400);
  expect((await current(page)).currentIndex).toBe(0);
});

test('quota failure keeps attempt and permits retry', async ({ page }) => {
  await start(page, {
    ...fixture(),
    currentIndex: 2,
    answers: { 'q-001': 'a', 'q-002': 'a', 'q-003': 'a' },
  } as ReturnType<typeof fixture>);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Object.assign(window, {
      restoreStorage: () => {
        Storage.prototype.setItem = original;
      },
    });
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await finish(page);
  await expect(page.getByText(/Your result could not be saved/)).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem('ns-exam-session-all-questions')),
  ).not.toBeNull();
  await page.evaluate(() => (window as unknown as { restoreStorage: () => void }).restoreStorage());
  await page.getByRole('button', { name: 'Try saving again' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/3 of 3|All 3 right/);
});

test('a second tab cannot overwrite the active mode', async ({ page, context }) => {
  await start(page);
  const second = await context.newPage();
  await second.goto('/exam/?mode=all-questions');
  await expect(
    second.getByRole('heading', { name: 'This is already open in another tab' }),
  ).toBeVisible();
  await page.getByRole('radio').first().click();
  await page.waitForTimeout(300);
  expect(Object.keys((await current(page)).answers)).toHaveLength(1);
});

test('backward wall clock does not add time', async ({ page }) => {
  await start(page, { ...fixture('full-test', 40), expiresAt: Date.now() + 600000 } as ReturnType<
    typeof fixture
  >);
  // Wait until the countdown is running (it has ticked once): on a slow phone the first paint
  // comes before the countdown starts, and a clock moved in that gap is the clock it starts from.
  const timer = page.getByRole('timer');
  const shown = await timer.getAttribute('aria-label');
  await expect(timer).not.toHaveAttribute('aria-label', shown!);
  await page.evaluate(() => {
    const now = Date.now.bind(Date);
    Date.now = () => now() - 3600000;
  });
  await page.waitForTimeout(500);
  const label = await page.getByRole('timer').getAttribute('aria-label');
  expect(Number(label!.split(':')[0])).toBeLessThanOrEqual(10);
});

test('subjects with no right answers still show under what to work on', async ({ page }) => {
  await seed(page, {
    'nsLearner.completedSession': {
      ...fixture('assisted', 7),
      phase: 'complete',
      completedAt: Date.now(),
      answers: { 'q-001': 'a' },
    },
  });
  await page.goto('/results/');
  const rows = page.locator('.area-row');
  await expect(rows.first()).toBeVisible();
  // Ordered by number of mistakes; a subject with none right must still be listed.
  await expect(
    rows
      .locator('.area-row__score')
      .filter({ hasText: /^0 of \d+ right$/ })
      .first(),
  ).toBeVisible();
});

test('a theme picked in one tab applies in another', async ({ page, context }) => {
  await seed(page, {});
  const second = await context.newPage();
  await second.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Settings' })
    .getByRole('button', { name: 'Dark', exact: true })
    .click();
  await expect(second.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('clearing past scores in Settings updates home without a reload', async ({ page }) => {
  const session = { ...fixture('assisted'), phase: 'complete', completedAt: Date.now() };
  await seed(page, {
    'ns-learner-scores': [
      {
        id: session.id,
        completedAt: Date.now(),
        correct: 0,
        total: 3,
        percentage: 0,
        passed: null,
        mode: 'assisted',
        session,
      },
    ],
  });
  await page.reload();
  const recent = page.locator('section[aria-labelledby="recent-title"] li');
  await expect(recent).toHaveCount(1);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Clear past scores', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Clear past scores?' })
    .getByRole('button', { name: 'Clear scores', exact: true })
    .click();
  await expect(page.getByRole('dialog', { name: 'Settings' }).getByRole('status')).toHaveText(
    'Past scores cleared.',
  );
  await page.keyboard.press('Escape');
  await expect(recent).toHaveCount(0);
});

test('a confirm inside Settings owns Escape and gives focus back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Clear past scores', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Clear past scores?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Clear past scores?' })).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear past scores', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
});

test('first-section expiry advances once and locks earlier questions', async ({ page }) => {
  await start(page, {
    ...fixture('full-test', 40),
    startedAt: Date.now() - 31 * 60000,
    expiresAt: Date.now() - 60000,
  });
  await expect(page.getByText('Part 1 done')).toBeVisible();
  await page.getByRole('button', { name: 'Start road signs', exact: true }).click();
  expect((await current(page)).currentIndex).toBe(20);
  await page.keyboard.press('p');
  expect((await current(page)).currentIndex).toBe(20);
  await page.reload();
  await expect(page.getByTestId('exam-question')).toBeVisible();
  expect((await current(page)).sectionBreakSeen).toBe(true);
});

test('expired final section submits once without resurrecting the active attempt', async ({
  page,
}) => {
  const session = {
    ...fixture('full-test', 40),
    currentIndex: 39,
    startedAt: Date.now() - 60 * 60000,
    sectionTwoStartedAt: Date.now() - 31 * 60000,
    expiresAt: Date.now() - 60000,
  };
  await seed(page, { 'ns-exam-session-full-test': session });
  await page.goto('/exam/?mode=full-test');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Not a pass yet');
  expect(await page.evaluate(() => localStorage.getItem('ns-exam-session-full-test'))).toBeNull();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ns-learner-scores')!).length),
  ).toBe(1);
});

test('flashcard keys do nothing while Settings is open', async ({ page }) => {
  await page.goto('/flashcards/');
  await page.getByRole('button', { name: /^Study/ }).click();
  await expect(page.getByText('1 of 20', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Turn card' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('2');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Got it' })).toBeVisible();
  await expect(page.getByText('1 of 20', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('nsLearner.cards.v1'))).toBeNull();
});

test('primary and muted text tokens meet AA in both themes', async ({ page }) => {
  await page.goto('/');
  for (const theme of ['light', 'dark']) {
    const ratios = await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
      const style = getComputedStyle(document.documentElement);
      const channels = (name: string): number[] => {
        const value = style.getPropertyValue(name).trim();
        if (value.startsWith('#'))
          return value
            .slice(1)
            .match(/../g)!
            .map((v) => parseInt(v, 16));
        // rgb(r g b / a): a tint, drawn over the surface it sits on.
        const [r, g, b, a] = value.match(/[\d.]+/g)!.map(Number);
        const under = channels('--surface');
        return [r!, g!, b!].map((c, i) => c * a! + under[i]! * (1 - a!));
      };
      const lum = (name: string) => {
        const rgb = channels(name)
          .map((v) => v / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722;
      };
      return [
        ['--on-accent', '--accent'],
        ['--text', '--bg'],
        ['--text-2', '--surface-2'],
        ['--muted', '--surface'],
        ['--muted', '--bg'],
        ['--muted', '--surface-2'],
        ['--accent', '--surface'],
        ['--accent', '--accent-soft'],
        ['--success', '--surface'],
        ['--error', '--surface'],
        ['--warning', '--surface'],
      ].map(([a, b]) => (Math.max(lum(a!), lum(b!)) + 0.05) / (Math.min(lum(a!), lum(b!)) + 0.05));
    }, theme);
    expect(
      ratios.every((ratio) => ratio >= 4.5),
      `${theme}: ${ratios}`,
    ).toBe(true);
  }
});

test('starting a new focused practice asks before replacing an unfinished one', async ({
  page,
}) => {
  const saved = { ...fixture('retake'), id: 'saved-retake', answers: { 'q-001': 'a' } };
  await seed(page, {
    'ns-exam-session-retake': saved,
    'nsLearner.completedSession': {
      ...fixture('assisted'),
      phase: 'complete',
      completedAt: Date.now(),
    },
  });
  await page.goto('/results/');
  const practise = page.getByRole('button', { name: /^Practise your \d+ mistakes$/ });
  await practise.click();
  const dialog = page.getByRole('dialog', { name: 'Replace your unfinished practice?' });
  await expect(dialog).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ns-exam-session-retake')!).id),
  ).toBe(saved.id);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await practise.click();
  await dialog.getByRole('button', { name: /^Start “/ }).click();
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  expect((await current(page)).id).not.toBe(saved.id);
});

test('jumping to road signs keeps rules editable until confirmed', async ({ page }) => {
  await start(page, { ...fixture('full-test', 40), expiresAt: Date.now() + 30 * 60000 });
  await page.getByRole('button', { name: /^All questions/ }).click();
  await page.getByRole('button', { name: /^Part 2, Question 5,/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Start road signs?' });
  await expect(dialog).toBeVisible();
  expect((await current(page)).currentIndex).toBe(0);
  await dialog.getByRole('button', { name: 'Stay on road rules' }).click();
  expect((await current(page)).sectionTwoStartedAt ?? null).toBeNull();
  await page.getByRole('button', { name: /^All questions/ }).click();
  await page.getByRole('button', { name: /^Part 2, Question 5,/ }).click();
  await dialog.getByRole('button', { name: 'Start road signs', exact: true }).click();
  await expect(page.getByTestId('exam-question')).toBeVisible();
  expect((await current(page)).currentIndex).toBe(24);
  await page.getByRole('button', { name: /^All questions/ }).click();
  await expect(page.getByRole('button', { name: /^Part 1, Question 1,/ })).toBeDisabled();
});

test('resuming after both deadlines saves an expired result', async ({ page }) => {
  await seed(page, {
    'ns-exam-session-full-test': {
      ...fixture('full-test', 40),
      startedAt: Date.now() - 2 * 3600000,
      expiresAt: Date.now() - 90 * 60000,
    },
  });
  await page.goto('/exam/?mode=full-test');
  await expect(page).toHaveURL(/historyId=.*expired=1/);
  await expect(page.getByText('Time ran out before you finished.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('ns-exam-session-full-test'))).toBeNull();
});

test('result URL keeps its attempt when another result replaces the latest slot', async ({
  page,
}) => {
  const session = {
    ...fixture(),
    currentIndex: 2,
    answers: Object.fromEntries(bank.slice(0, 3).map((q) => [q.id, q.correctId])),
  } as ExamSession;
  await start(page, session);
  await finish(page);
  await expect(page).toHaveURL(/historyId=/);
  await page.evaluate(() => {
    const result = JSON.parse(localStorage.getItem('nsLearner.completedSession')!);
    localStorage.setItem(
      'nsLearner.completedSession',
      JSON.stringify({ ...result, id: 'another-result', answers: {} }),
    );
  });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All 3 right');
  await expect(page.getByRole('heading', { name: 'No mistakes' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('clearing an open attempt in another tab cannot resurrect its answers', async ({
  page,
  context,
}) => {
  await start(page);
  const other = await context.newPage();
  await other.goto('/');
  await other.evaluate(() => localStorage.removeItem('ns-exam-session-all-questions'));
  await expect(
    page.getByRole('heading', { name: 'This attempt was cleared in another tab' }),
  ).toBeVisible();
  await page.keyboard.press('1');
  expect(
    await other.evaluate(() => localStorage.getItem('ns-exam-session-all-questions')),
  ).toBeNull();
  await other.close();
});

test('failed result save keeps a visible retry action and succeeds after recovery', async ({
  page,
}) => {
  const session = {
    ...fixture(),
    currentIndex: 2,
    answers: Object.fromEntries(bank.slice(0, 3).map((q) => [q.id, q.correctId])),
  } as ExamSession;
  await start(page, session);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'nsLearner.completedSession')
        throw new DOMException('Full', 'QuotaExceededError');
      original.call(this, key, value);
    };
    (window as unknown as { restoreStorage: () => void }).restoreStorage = () => {
      Storage.prototype.setItem = original;
    };
  });
  await finish(page);
  await expect(page.getByRole('button', { name: 'Try saving again' })).toBeVisible();
  await page.evaluate(() => (window as unknown as { restoreStorage: () => void }).restoreStorage());
  await page.getByRole('button', { name: 'Try saving again' }).click();
  await expect(page).toHaveURL(/historyId=/);
});

test('question settings has unique ids and gives focus back on Escape', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await start(page);
  const opener = page.getByRole('button', { name: 'Question settings', exact: true });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Question settings' });
  await expect(dialog).toBeVisible();
  expect(
    await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
      return ids.length === new Set(ids).size;
    }),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect(dialog).toBeHidden();
});

test('flashcard grades from two tabs both count, and a failed save is shown', async ({
  page,
  context,
}) => {
  await page.goto('/flashcards/');
  const other = await context.newPage();
  await other.goto('/flashcards/');
  for (const tab of [page, other]) {
    await tab.getByLabel(/Road rules/).check();
    await tab.getByRole('button', { name: /^Study/ }).click();
  }
  await page.getByRole('button', { name: 'Turn card' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  // The other tab's first card may be the same one; move past it.
  await other.getByRole('button', { name: 'Turn card' }).click();
  await other.getByRole('button', { name: 'Got it' }).click();
  await other.getByRole('button', { name: 'Turn card' }).click();
  await other.getByRole('button', { name: 'Got it' }).click();
  await expect
    .poll(() =>
      other.evaluate(
        () => Object.keys(JSON.parse(localStorage.getItem('nsLearner.cards.v1')!).cards).length,
      ),
    )
    .toBeGreaterThanOrEqual(2);
  const before = await other.evaluate(() => localStorage.getItem('nsLearner.cards.v1'));
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: 'Turn card' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  // (Next's route announcer is also an alert, so name this one.)
  await expect(page.getByRole('alert').filter({ hasText: /^Not saved\./ })).toBeVisible();
  expect(await other.evaluate(() => localStorage.getItem('nsLearner.cards.v1'))).toBe(before);
  await other.close();
});
