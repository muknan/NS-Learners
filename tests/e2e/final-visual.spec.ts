import { expect, test, type Locator } from './test';

/** Every scrolling or clipping box that cuts off part of this control's outline. */
async function expectUnclippedFocus(control: Locator, { focus = true } = {}) {
  if (focus) await control.focus();
  const clippedBy = await control.evaluate((el) => {
    const style = getComputedStyle(el);
    const spread = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    const box = el.getBoundingClientRect();
    const failures: string[] = [];
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      const css = getComputedStyle(parent);
      const bounds = parent.getBoundingClientRect();
      if (
        (/(hidden|auto|scroll|clip)/.test(css.overflowX) &&
          (box.left - spread < bounds.left - 0.5 || box.right + spread > bounds.right + 0.5)) ||
        (/(hidden|auto|scroll|clip)/.test(css.overflowY) &&
          (box.top - spread < bounds.top - 0.5 || box.bottom + spread > bounds.bottom + 0.5))
      ) {
        failures.push(parent.className || parent.tagName);
      }
    }
    return failures;
  });
  expect.soft(clippedBy).toEqual([]);
}

test('keyboard outlines fit the clipped exam content and answer list', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/exam/?mode=rules-drill');
  await expect(page.getByTestId('exam-shell')).toBeVisible();
  await page.keyboard.press('Tab');
  for (const [name, control] of [
    ['save', page.getByRole('button', { name: 'Save question', exact: true })],
    ['answer', page.getByRole('radio').first()],
  ] as const) {
    await control.focus();
    await page.screenshot({
      animations: 'disabled',
      path: test.info().outputPath(`${name}-outline.png`),
    });
    await expectUnclippedFocus(control);
  }
});

test('the question grid shows the whole ring round the current question and a focused one', async ({
  page,
}) => {
  // The grid scrolls inside the drawer; with too little room inside it, the top of the current
  // question's ring was cut off (seen on an iPhone 13).
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/exam/?mode=rules-drill');
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: /^All questions/ }).click();
  const items = page.getByTestId('navigator-drawer').locator('.question-nav__item');
  await expect(items).toHaveCount(10);
  const current = page.getByTestId('navigator-drawer').locator('.question-nav__item.is-current');
  await page.screenshot({
    animations: 'disabled',
    path: test.info().outputPath('grid-current.png'),
  });
  await expectUnclippedFocus(current, { focus: false });
  for (const item of [items.first(), items.last()]) {
    await page.keyboard.press('Tab');
    await expectUnclippedFocus(item);
  }
});

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: narrow study pages and dialogs visual audit`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: theme });
    for (const route of [
      '/',
      '/progress/',
      '/flashcards/',
      '/flashcards/?sheet=signs',
      '/handbooks/',
    ]) {
      await page.goto(route);
      await expect(page.locator('main')).toBeVisible();
      // Judge the finished page: nothing still loading, every picture drawn.
      await expect(page.getByText(/^(Loading|Getting)\b/)).toHaveCount(0);
      await page.evaluate(async () => {
        for (const img of Array.from(document.images)) img.loading = 'eager';
        await Promise.all(Array.from(document.images).map((img) => img.decode().catch(() => {})));
      });
      await page.screenshot({
        animations: 'disabled',
        path: test
          .info()
          .outputPath(`${route.replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '') || 'home'}.png`),
        fullPage: true,
        // The 80-sign sheet is taller than a screenshot may be at an iPhone's 3x.
        scale: 'css',
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        390,
      );
      if (route === '/') {
        const opener = page.getByRole('button', { name: 'Settings', exact: true });
        await opener.click();
        await expect(page.getByRole('dialog')).toBeVisible();
        // Opened by a tap or click, the dialog takes focus itself: no ring on its first button
        // (Safari drew one round the close button). Tab still reaches every control.
        await expect(page.getByRole('dialog')).toBeFocused();
        await expect(page.locator('.modal :focus-visible')).toHaveCount(0);
        await page.screenshot({
          animations: 'disabled',
          path: test.info().outputPath('settings.png'),
        });
        await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
        await expect(page.getByRole('dialog')).toBeHidden();
        await expect(opener).toBeFocused();
      }
    }
  });
  test(`${theme}: Save remains usable in portrait, desktop and short landscape`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/exam/?mode=rules-drill');
    await expect(page.getByTestId('exam-shell')).toBeVisible();
    for (const [width, height] of [
      [320, 740],
      [1440, 900],
      [740, 320],
    ]) {
      await page.setViewportSize({ width: width!, height: height! });
      const save = page.getByRole('button', { name: 'Save question', exact: true });
      await save.hover();
      await page.screenshot({
        animations: 'disabled',
        path: test.info().outputPath(`save-hover-${width}.png`),
        fullPage: true,
      });
      await expect.soft(save).not.toHaveAttribute('title');
      const box = (await save.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width!);
      await save.focus();
      await page.screenshot({
        animations: 'disabled',
        path: test.info().outputPath(`save-focus-${width}.png`),
        fullPage: true,
      });
      await page.keyboard.press('Enter');
      const saved = page.getByRole('button', { name: 'Saved question', exact: true });
      await expect(saved).toHaveAttribute('aria-pressed', 'true');
      await expect.soft(saved).not.toHaveAttribute('title');
      await page.screenshot({
        animations: 'disabled',
        path: test.info().outputPath(`saved-${width}.png`),
        fullPage: true,
      });
      await saved.click();
      await expect(save).toHaveAttribute('aria-pressed', 'false');
    }
  });
}
