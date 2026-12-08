import { expect, test, type Page } from './test';
import bank from '../../src/data/questions.json' with { type: 'json' };

// Every question and card must show its own picture, wherever it appears. Many sign questions share
// their wording, so this goes by question id, never by text.
const pictureOf = new Map(bank.map((q) => [q.id, q.image ?? null]));

interface Seen {
  id: string;
  expected: string | null;
  src: string | null;
  shown: string | null;
}

/** Each item on screen with its id, the picture it should have, and the picture it has. */
async function itemsOnScreen(page: Page, selector: string): Promise<Seen[]> {
  const found = await page.locator(selector).evaluateAll((nodes) =>
    nodes.map((node) => {
      const img = node.querySelector('img');
      const path = (url: string | null | undefined) => (url ? new URL(url).pathname : null);
      return {
        id: (node as HTMLElement).dataset.questionId!,
        src: path(img?.src),
        shown: img && img.complete && img.naturalWidth > 0 ? path(img.currentSrc) : null,
      };
    }),
  );
  return found.map((item) => ({ ...item, expected: pictureOf.get(item.id) ?? null }));
}

function wrong(items: Seen[], needShown: boolean) {
  return items.filter(
    (item) =>
      item.src !== item.expected ||
      (needShown && item.expected !== null && item.shown !== item.expected),
  );
}

/** The question on screen: its picture is the right one and has finished loading. */
async function checkCurrent(page: Page, selector: string) {
  await expect
    .poll(async () => wrong(await itemsOnScreen(page, selector), true), { timeout: 5000 })
    .toEqual([]);
  const [item] = await itemsOnScreen(page, selector);
  return item!;
}

async function playThrough(page: Page, mode: string) {
  await page.goto(`/exam/?mode=${mode}`);
  await page.getByTestId('exam-question').waitFor();
  const seen = new Set<string>();
  for (let index = 0; index < 45; index += 1) {
    const confirm = page.getByRole('dialog', { name: 'Start road signs?' });
    if (await confirm.isVisible()) {
      await confirm.getByRole('button', { name: 'Start road signs', exact: true }).click();
      continue;
    }
    seen.add((await checkCurrent(page, 'article.exam-card')).id);
    // Pick a wrong answer on some questions so the results page has mistakes to check.
    await page
      .getByTestId('answer-option')
      .nth(index % 2)
      .click();
    // In practice the answer and why show; the picture must still be this question's.
    await checkCurrent(page, 'article.exam-card');
    const finish = page
      .getByTestId('exam-action-bar')
      .getByRole('button', { name: 'Finish', exact: true });
    if (await finish.isVisible()) {
      await finish.click();
      const sure = page.getByRole('dialog').getByRole('button', { name: 'Finish', exact: true });
      if (await sure.isVisible().catch(() => false)) await sure.click();
      break;
    }
    const count = await page.locator('.exam-top-bar__count').innerText();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect
      .poll(
        async () =>
          (await confirm.isVisible()) ||
          (await page.locator('.exam-top-bar__count').innerText()) !== count,
      )
      .toBe(true);
  }
  await expect(page).toHaveURL(/\/results/);
  await page.getByRole('heading', { level: 1 }).waitFor();
  // Every mistake on the results page carries its own picture.
  const mistakes = await itemsOnScreen(page, 'article.mistake');
  expect(mistakes.length, `mistakes listed after ${mode}`).toBeGreaterThan(0);
  expect(wrong(mistakes, false)).toEqual([]);
  return seen;
}

test('rounds, drills and the full test show each question with its own picture', async ({
  page,
}) => {
  test.setTimeout(240_000);
  let pictureQuestions = 0;
  for (const mode of ['signs-drill', 'rules-drill', 'assisted', 'full-test']) {
    const seen = await playThrough(page, mode);
    pictureQuestions += [...seen].filter((id) => pictureOf.get(id)).length;
  }
  expect(pictureQuestions, 'picture questions checked').toBeGreaterThanOrEqual(20);

  // Progress lists every mistake from those attempts, each with its own thumbnail.
  await page.goto('/progress/');
  await page.locator('.question-rows > li[data-question-id]').first().waitFor();
  const rows = await itemsOnScreen(page, '.question-rows > li[data-question-id]');
  expect(rows.length).toBeGreaterThan(0);
  expect(wrong(rows, false)).toEqual([]);
});

test('flashcards show each card with its own picture, front and back, and on the sheets', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/flashcards/');
  await page.getByRole('button', { name: /^Study/ }).click();
  const ids = new Set<string>();
  for (let step = 0; step < 20; step += 1) {
    const front = await checkCurrent(page, 'article.flashcard');
    ids.add(front.id);
    await page.getByRole('button', { name: 'Turn card' }).click();
    const back = await checkCurrent(page, 'article.flashcard');
    expect(back.id).toBe(front.id);
    await page.getByRole('button', { name: step % 3 ? 'Got it' : 'Not yet' }).click();
    if (!(await page.locator('article.flashcard').count())) break;
  }
  expect(ids.size, 'cards checked').toBeGreaterThanOrEqual(10);

  for (const sheet of ['signs', 'rules']) {
    await page.goto(`/flashcards/?sheet=${sheet}`);
    await page.locator('li.sheet-item').first().waitFor();
    const items = await itemsOnScreen(page, 'li.sheet-item');
    expect(items.length, `${sheet} sheet items`).toBeGreaterThan(20);
    expect(wrong(items, false)).toEqual([]);
  }
});
