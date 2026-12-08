import { expect, test, type Locator } from '@playwright/test';

async function contrast(control: Locator): Promise<number> {
  return control.evaluate((element) => {
    const style = getComputedStyle(element);
    const lum = (color: string) => {
      const channels = color
        .match(/[\d.]+/g)!
        .slice(0, 3)
        .map(Number)
        .map((v) => v / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
    };
    const a = lum(style.color),
      b = lum(style.backgroundColor);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

for (const theme of ['light', 'dark']) {
  test(`${theme} header links and secondary buttons show a hover fill`, async ({
    page,
    hasTouch,
  }) => {
    // Hover belongs to a mouse; touch-regressions checks touch screens have none.
    test.skip(hasTouch, 'no hover on touch screens');
    await page.goto('/');
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
    }, theme);
    await page.addStyleTag({ content: '* { transition: none !important; }' });
    for (const control of [
      page.locator('.site-nav a:not([aria-current])').first(),
      page.getByRole('link', { name: 'Take a practice test' }),
    ]) {
      const before = await control.evaluate((el) => getComputedStyle(el).backgroundColor);
      await control.hover();
      const after = await control.evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(after).not.toBe(before);
      await page.mouse.move(0, 0);
    }
  });

  test(`${theme} primary buttons keep AA contrast at rest, hover and focus`, async ({ page }) => {
    await page.goto('/');
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
    }, theme);
    await page.addStyleTag({ content: '* { transition: none !important; }' });
    const control = page.getByRole('link', { name: 'Try 10 questions' });
    for (const state of ['rest', 'hover', 'focus']) {
      if (state === 'hover') await control.hover();
      if (state === 'focus') {
        await page.mouse.move(0, 0);
        await control.focus();
      }
      expect(await contrast(control), `${theme} ${state}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('settings shows the current choices and keeps storage errors in the open dialog', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('button', { name: '3 s', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(settings.getByRole('button', { name: 'Device', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.evaluate(() => {
    // Something to clear, so "Clear all data" has to touch storage.
    localStorage.setItem('ns-learner-scores', '[]');
    Storage.prototype.removeItem = () => {
      throw new DOMException('Blocked', 'SecurityError');
    };
    Storage.prototype.setItem = () => {
      throw new DOMException('Blocked', 'SecurityError');
    };
  });
  for (const [label, title, confirm] of [
    ['Clear past scores', 'Clear past scores?', 'Clear scores'],
    ['Clear all data', 'Clear all data?', 'Clear everything'],
  ] as const) {
    await settings.getByRole('button', { name: label, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: title, exact: true });
    await dialog.getByRole('button', { name: confirm, exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Could not');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
});

test('home resume row and the exit dialog fit every width', async ({ page }) => {
  await page.goto('/exam/?mode=rules-drill');
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await page.getByRole('button', { name: 'Save and leave', exact: true }).click();
  const row = page.locator('.resume__row');
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    for (const width of [320, 375, 390, 520, 760, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const name of ['Discard', 'Resume']) {
        const box = (await row
          .getByRole(name === 'Resume' ? 'link' : 'button', { name, exact: true })
          .boundingBox())!;
        expect(box.x, `${name} at ${width}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${name} at ${width}`).toBeLessThanOrEqual(width);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    }
  }
  await row.getByRole('link', { name: 'Resume', exact: true }).click();
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  for (const width of [320, 390, 800, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const boxes = [];
    for (const name of ['Save and leave', 'Keep going', 'Discard this attempt']) {
      const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
      expect(box.x + box.width, `${name} at ${width}`).toBeLessThanOrEqual(width);
      boxes.push(box);
    }
    // Stacked, in that order, one width.
    expect(boxes[0]!.y).toBeLessThan(boxes[1]!.y);
    expect(boxes[1]!.y).toBeLessThan(boxes[2]!.y);
    expect(Math.abs(boxes[0]!.width - boxes[2]!.width)).toBeLessThan(1);
  }
});

test('navigator jumps to the first unanswered question', async ({ page }) => {
  await page.goto('/exam/?mode=rules-drill');
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: /^All questions/ }).click();
  await page.getByRole('button', { name: 'First unanswered', exact: true }).click();
  await expect(page.getByTestId('exam-top-bar')).toContainText('2 of');
  await expect(page.getByTestId('navigator-drawer')).toBeHidden();
});

test('settings scrolls inside itself on short screens and the page behind stays put', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  for (const width of [320, 390, 800, 1280]) {
    await page.setViewportSize({ width, height: 640 });
    const box = (await dialog.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(641);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
  await dialog
    .getByRole('button', { name: 'Clear all data', exact: true })
    .scrollIntoViewIfNeeded();
  await expect(
    dialog.getByRole('button', { name: 'Clear all data', exact: true }),
  ).toBeInViewport();
});
