import { expect, test } from '@playwright/test';

test('a flashcard session asks from memory, brings a missed card back, and remembers progress', async ({
  page,
}) => {
  await page.goto('/');
  // "Flashcards" in the desktop nav, "Cards" in the phone tab bar.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: /^(Flashcards|Cards)$/ })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(/\/flashcards/);
  await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();

  await page.getByLabel(/Road signs/).check();
  await page.getByRole('button', { name: 'Study 20 cards' }).click();
  await expect(page.getByText('1 of 20', { exact: true })).toBeVisible();
  await expect(page.getByText('Answer in your head, then turn the card.')).toBeVisible();

  await page.getByRole('button', { name: 'Turn card' }).click();
  await page.getByRole('button', { name: 'Not yet' }).click();
  // The missed card goes back into this session.
  await expect(page.getByText('2 of 21', { exact: true })).toBeVisible();

  // Keyboard: Space turns, the right arrow says "Got it".
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Got it' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('3 of 21', { exact: true })).toBeVisible();

  const saved = await page.evaluate(() => localStorage.getItem('nsLearner.cards.v1'));
  expect(saved).not.toBeNull();
  expect(Object.keys(JSON.parse(saved!).cards)).toHaveLength(2);

  await page.reload();
  await page.getByLabel(/Road signs/).check();
  await expect(page.locator('.deck.is-selected .deck__meta')).toContainText('78 new');
});

test('leaving flashcards is never blocked', async ({ page }) => {
  await page.goto('/');
  await page.goto('/flashcards/');
  await page.getByRole('button', { name: /^Study/ }).click();
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the sign sheet opens from a link and lists every sign by subject', async ({ page }) => {
  await page.goto('/flashcards/?sheet=signs');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/sign/i);
  await expect(page.locator('.sheet-group').first()).toBeVisible();
  expect(await page.locator('.sheet-list li').count()).toBe(80);
});
