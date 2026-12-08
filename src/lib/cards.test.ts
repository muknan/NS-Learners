import { beforeEach, describe, expect, it } from 'vitest';
import { CARDS_KEY, emptyCards, grade, pickCards, readCards, summarizeDeck } from '@/lib/cards';

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const ids = Array.from({ length: 20 }, (_, index) => `q-${String(index + 1).padStart(3, '0')}`);

describe('flashcard boxes', () => {
  beforeEach(() => window.localStorage.clear());

  it('moves a card up a box on "Got it" and back to the start on "Not yet"', () => {
    const store = emptyCards();
    grade(store, 'q-001', true, NOW);
    grade(store, 'q-001', true, NOW);
    expect(store.cards['q-001']).toMatchObject({ box: 2, dueAt: NOW + 3 * DAY, seen: 2 });
    grade(store, 'q-001', false, NOW);
    expect(store.cards['q-001']).toMatchObject({ box: 0, dueAt: NOW, seen: 3 });
  });

  it('shows due cards first, weakest box first, then new cards in order', () => {
    const store = emptyCards();
    store.cards['q-010'] = { box: 2, dueAt: NOW - DAY, seen: 2 };
    store.cards['q-005'] = { box: 0, dueAt: NOW - 1, seen: 1 };
    store.cards['q-001'] = { box: 1, dueAt: NOW + DAY, seen: 1 };
    expect(pickCards(ids, store, NOW, 5)).toEqual(['q-005', 'q-010', 'q-002', 'q-003', 'q-004']);
  });

  it('puts new cards missed in practice ahead of other new cards', () => {
    const store = emptyCards();
    expect(pickCards(ids, store, NOW, 3, new Set(['q-017', 'q-009']))).toEqual([
      'q-009',
      'q-017',
      'q-001',
    ]);
  });

  it('fills a session with cards due soonest once everything has been studied', () => {
    const store = emptyCards();
    for (const [index, id] of ids.entries())
      store.cards[id] = { box: 3, dueAt: NOW + (20 - index) * DAY, seen: 3 };
    expect(pickCards(ids, store, NOW, 2)).toEqual(['q-020', 'q-019']);
  });

  it('counts due, new and learned cards', () => {
    const store = emptyCards();
    store.cards['q-001'] = { box: 3, dueAt: NOW + DAY, seen: 3 };
    store.cards['q-002'] = { box: 1, dueAt: NOW - DAY, seen: 1 };
    expect(summarizeDeck(ids.slice(0, 10), store, NOW)).toEqual({
      total: 10,
      due: 1,
      fresh: 8,
      learned: 1,
    });
  });

  it('carries sign cards marked known in the old flashcards into the new boxes', () => {
    window.localStorage.setItem(
      'ns-learners.flashcards.v2',
      JSON.stringify({ knownIds: ['fc-004', 'fc-001'] }),
    );
    const store = readCards((old) => (old === 'fc-004' ? 'q-070' : undefined), NOW);
    expect(Object.keys(store.cards)).toEqual(['q-070']);
    expect(store.cards['q-070']).toMatchObject({ box: 2, dueAt: NOW });
    expect(window.localStorage.getItem(CARDS_KEY)).toBeNull();
  });
});
