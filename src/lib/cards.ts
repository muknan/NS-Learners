import { z } from 'zod';

/**
 * Flashcard memory, one box per card (Leitner). "Got it" moves a card up a box and it comes back
 * later; "Not yet" sends it to box 0 and it comes back in the same session. Cards are keyed by
 * question id: the flashcards are the question bank asked without its options.
 */
export const CARDS_KEY = 'nsLearner.cards.v1';
const LEGACY_KEY = 'ns-learners.flashcards.v2';
export const CARDS_CHANGE_EVENT = 'nsLearner.cardsChange';
export const SESSION_SIZE = 20;
/** Days until a card in each box is due again. */
export const BOX_DAYS = [0, 1, 3, 7, 21] as const;
export const LEARNED_BOX = 3;
const DAY = 86_400_000;

const cardSchema = z.object({
  box: z
    .number()
    .int()
    .min(0)
    .max(BOX_DAYS.length - 1),
  dueAt: z.number(),
  seen: z.number().int().min(0),
});
const storeSchema = z.object({
  version: z.literal(1),
  cards: z.record(z.string(), cardSchema),
});
export type CardStore = z.infer<typeof storeSchema>;

export function emptyCards(): CardStore {
  return { version: 1, cards: {} };
}

export function grade(store: CardStore, id: string, gotIt: boolean, now: number): void {
  const current = store.cards[id];
  const box = gotIt ? Math.min(BOX_DAYS.length - 1, (current?.box ?? 0) + 1) : 0;
  store.cards[id] = { box, dueAt: now + BOX_DAYS[box]! * DAY, seen: (current?.seen ?? 0) + 1 };
}

export interface DeckSummary {
  total: number;
  due: number;
  fresh: number;
  learned: number;
}

export function summarizeDeck(ids: readonly string[], store: CardStore, now: number): DeckSummary {
  const summary: DeckSummary = { total: ids.length, due: 0, fresh: 0, learned: 0 };
  for (const id of ids) {
    const state = store.cards[id];
    if (!state) summary.fresh += 1;
    else {
      if (state.dueAt <= now) summary.due += 1;
      if (state.box >= LEARNED_BOX) summary.learned += 1;
    }
  }
  return summary;
}

/**
 * Due cards first (lowest box, then longest overdue), then cards never studied — ones missed in
 * practice (`priority`) before the rest, in pool order — then the cards due soonest.
 */
export function pickCards(
  ids: readonly string[],
  store: CardStore,
  now: number,
  size = SESSION_SIZE,
  priority: ReadonlySet<string> = new Set(),
): string[] {
  const state = (id: string) => store.cards[id];
  const due = ids
    .filter((id) => (state(id)?.dueAt ?? Infinity) <= now)
    .sort((a, b) => state(a)!.box - state(b)!.box || state(a)!.dueAt - state(b)!.dueAt);
  const fresh = ids.filter((id) => !state(id));
  const freshOrdered = [
    ...fresh.filter((id) => priority.has(id)),
    ...fresh.filter((id) => !priority.has(id)),
  ];
  const later = ids
    .filter((id) => (state(id)?.dueAt ?? -Infinity) > now)
    .sort((a, b) => state(a)!.dueAt - state(b)!.dueAt);
  return [...due, ...freshOrdered, ...later].slice(0, size);
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Reads the store. With none saved yet, sign cards marked "known" in the old flashcards
 * (`legacyIdToCard` maps an old card id to its question) start one step from learned.
 */
export function readCards(
  legacyIdToCard: (oldId: string) => string | undefined = () => undefined,
  now = Date.now(),
): CardStore {
  const local = storage();
  if (!local) return emptyCards();
  try {
    const raw = local.getItem(CARDS_KEY);
    if (raw) return storeSchema.parse(JSON.parse(raw));
  } catch {
    return emptyCards();
  }
  const store = emptyCards();
  try {
    const legacy: unknown = JSON.parse(local.getItem(LEGACY_KEY) ?? 'null');
    const known =
      legacy &&
      typeof legacy === 'object' &&
      Array.isArray((legacy as { knownIds?: unknown }).knownIds)
        ? (legacy as { knownIds: unknown[] }).knownIds
        : [];
    for (const oldId of known) {
      const id = typeof oldId === 'string' ? legacyIdToCard(oldId) : undefined;
      if (id) store.cards[id] = { box: LEARNED_BOX - 1, dueAt: now, seen: 1 };
    }
  } catch {
    // Old data that can't be read is ignored.
  }
  return store;
}

export function writeCards(store: CardStore): boolean {
  const local = storage();
  if (!local) return false;
  try {
    local.setItem(CARDS_KEY, JSON.stringify(store));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CARDS_CHANGE_EVENT));
  return true;
}
