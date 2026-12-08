import { expect, test, type Page } from './test';
import bank from '../../src/data/questions.json' with { type: 'json' };

// Pictures arrive late on a phone. Block the offline worker so the delay below applies to every
// picture request, the way a first visit on a slow connection behaves.
test.use({ serviceWorkers: 'block' });

const imageFor = new Map(bank.map((q) => [q.id, q.image ?? null]));
const DELAY_MS = 700;

interface Frame {
  text: string | null;
  img: { current: string; complete: boolean; opacity: number; visible: boolean } | null;
}

async function slowPictures(page: Page) {
  await page.route('**/signs/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
    await route.continue();
  });
}

/** Records the prompt and the picture on screen every frame, for about two seconds. */
async function recordFrames(page: Page, promptSelector: string) {
  await page.evaluate((selector) => {
    const w = window as unknown as { __frames: Frame[] };
    w.__frames = [];
    const tick = () => {
      const img = document.querySelector<HTMLImageElement>('[data-testid="sign-image"] img');
      const style = img ? getComputedStyle(img) : null;
      w.__frames.push({
        text: document.querySelector(selector)?.textContent ?? null,
        img:
          img && style
            ? {
                current: img.currentSrc,
                complete: img.complete && img.naturalWidth > 0,
                opacity: Number(style.opacity),
                visible: style.visibility === 'visible' && Number(style.opacity) > 0.05,
              }
            : null,
      });
      if (w.__frames.length < 150) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, promptSelector);
}

async function framesAfter(page: Page) {
  await page.waitForFunction(
    () => (window as unknown as { __frames: Frame[] }).__frames.length >= 150,
  );
  return page.evaluate(() => (window as unknown as { __frames: Frame[] }).__frames);
}

/**
 * Two promises a learner should be able to rely on when moving to the next picture question:
 * the old picture never sits beside the new question, and the new picture is already there.
 */
function judge(frames: Frame[], before: string, after: string, expected: string) {
  const newFrames = frames.filter((frame) => frame.text === after && after !== before);
  expect(newFrames.length, 'the next question appeared').toBeGreaterThan(0);
  const stale = newFrames.filter(
    (frame) => frame.img?.visible && !frame.img.current.endsWith(expected),
  );
  expect(stale.length, `frames showing the previous picture under "${after}"`).toBe(0);
  const first = newFrames[0]!;
  expect(
    first.img?.visible && first.img.complete && first.img.current.endsWith(expected),
    `picture ready in the first frame of "${after}"`,
  ).toBe(true);
}

test('practice: the next picture is ready when the next question shows', async ({ page }) => {
  await slowPictures(page);
  await page.goto('/exam/?mode=signs-drill');
  await page.getByTestId('exam-question').waitFor();
  // Sign questions often share their words, so the "N of 10" count tells one from the next,
  // and the saved round says which question (and so which picture) is on screen.
  const count = page.locator('.exam-top-bar__count');
  const pictureNow = () =>
    page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('ns-exam-session-signs-drill')!);
      return saved.questionIds[saved.currentIndex] as string;
    });
  let checked = 0;
  for (let step = 0; step < 6 && checked < 3; step += 1) {
    const before = (await count.textContent())!;
    const beforePicture = imageFor.get((await pictureNow())!);
    await page.getByTestId('answer-option').first().click();
    // Reading the answer takes longer than a picture takes to arrive.
    await page.waitForTimeout(DELAY_MS * 2);
    await recordFrames(page, '.exam-top-bar__count');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    const frames = await framesAfter(page);
    const afterPicture = imageFor.get((await pictureNow())!);
    if (!beforePicture || !afterPicture || afterPicture === beforePicture) continue;
    judge(frames, before, (await count.textContent())!, afterPicture);
    checked += 1;
  }
  expect(checked, 'picture-to-picture steps checked').toBeGreaterThan(0);
});

test('flashcards: the next card shows its own picture straight away', async ({ page }) => {
  await slowPictures(page);
  await page.goto('/flashcards/');
  await page.getByRole('button', { name: /^Study/ }).click();
  // Sign cards often ask the same words, so the "N of 20" count tells one card from the next.
  const count = page.locator('.cards-bar__count');
  const picture = page.locator('[data-testid="sign-image"] img');
  const pictureOf = async () => {
    if (!(await picture.count())) return null;
    return new URL((await picture.getAttribute('src'))!, 'http://x').pathname;
  };
  let checked = 0;
  for (let step = 0; step < 3; step += 1) {
    await page.getByRole('button', { name: 'Turn card' }).click();
    await page.waitForTimeout(DELAY_MS * 2);
    const before = (await count.textContent())!;
    const beforePicture = await pictureOf();
    await recordFrames(page, '.cards-bar__count');
    await page.getByRole('button', { name: 'Got it' }).click();
    const frames = await framesAfter(page);
    const afterPicture = await pictureOf();
    if (!beforePicture || !afterPicture || afterPicture === beforePicture) continue;
    judge(frames, before, (await count.textContent())!, afterPicture);
    checked += 1;
  }
  expect(checked, 'picture-to-picture cards checked').toBeGreaterThan(0);
});
