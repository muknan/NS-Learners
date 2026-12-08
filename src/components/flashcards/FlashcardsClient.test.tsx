import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { FlashcardsClient } from '@/components/flashcards/FlashcardsClient';
import { CARDS_KEY } from '@/lib/cards';

function savedCards(): Record<string, { box: number }> {
  return JSON.parse(window.localStorage.getItem(CARDS_KEY) ?? '{"cards":{}}').cards;
}

describe('FlashcardsClient', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.scrollTo = () => {};
  });

  it('asks from memory, reveals the answer, and brings a missed card back in the same session', async () => {
    const user = userEvent.setup();
    render(<FlashcardsClient />);

    await user.click(await screen.findByRole('radio', { name: /Road rules/ }));
    await user.click(screen.getByRole('button', { name: 'Study 20 cards' }));

    const firstPrompt = screen.getByRole('heading', { level: 1 }).textContent;
    expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Turn card' }));
    await user.click(screen.getByRole('button', { name: 'Not yet' }));

    expect(screen.getByText('2 of 21')).toBeTruthy();
    expect(Object.values(savedCards())).toEqual([expect.objectContaining({ box: 0 })]);

    for (let card = 2; card <= 20; card += 1) {
      await user.click(screen.getByRole('button', { name: 'Turn card' }));
      await user.click(screen.getByRole('button', { name: 'Got it' }));
    }
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(firstPrompt);
    await user.click(screen.getByRole('button', { name: 'Turn card' }));
    await user.click(screen.getByRole('button', { name: 'Got it' }));

    expect(screen.getByRole('heading', { name: 'Session done' })).toBeTruthy();
    expect(screen.getByText(/You knew 19 of 20 on the first try/)).toBeTruthy();
  });

  it('turns and grades cards from the keyboard', async () => {
    const user = userEvent.setup();
    render(<FlashcardsClient />);
    await user.click(await screen.findByRole('button', { name: 'Study 20 cards' }));

    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Got it' })).toBeTruthy();
    await user.keyboard('{ArrowRight}');

    expect(screen.getByText('2 of 20')).toBeTruthy();
    expect(Object.values(savedCards())).toEqual([expect.objectContaining({ box: 1 })]);
  });
});
