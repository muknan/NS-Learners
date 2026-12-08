'use client';

import { ArrowLeft, Check, Lightbulb, RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { preloadImages, SignImage } from '@/components/exam/SignImage';
import { Button, ButtonLink } from '@/components/ui/Button';
import { AREA_ORDER, AREAS, getArea } from '@/lib/areas';
import {
  CARDS_CHANGE_EVENT,
  grade,
  LEARNED_BOX,
  pickCards,
  readCards,
  summarizeDeck,
  writeCards,
  type CardStore,
} from '@/lib/cards';
import { plural } from '@/lib/format';
import { readReview, REVIEW_CHANGE_EVENT } from '@/lib/review';
import { legacyCardId, studyCardMap, studyCards, type StudyCard } from '@/lib/studyCards';

type DeckId = 'signs' | 'rules' | 'mistakes';
type View = 'start' | 'study' | 'done' | 'sheet';

const DECKS: { id: DeckId; title: string; line: string }[] = [
  { id: 'signs', title: 'Road signs', line: 'See the sign, say what it means.' },
  { id: 'rules', title: 'Road rules', line: 'Read the question, answer without choices.' },
  { id: 'mistakes', title: 'Your mistakes', line: 'Questions you got wrong in practice.' },
];
/** A card you miss comes back later in the same session, at most this many extra times. */
const MAX_REPEATS = 2;

interface Run {
  queue: string[];
  index: number;
  revealed: boolean;
  firstTry: Record<string, boolean>;
  repeats: Record<string, number>;
}

function readMissed(): Set<string> {
  try {
    return new Set(
      Object.entries(readReview().items)
        .filter(([id, item]) => item.wrongCount > 0 && studyCardMap.has(id))
        .map(([id]) => id),
    );
  } catch {
    return new Set();
  }
}

function deckIds(deck: DeckId, missed: ReadonlySet<string>): string[] {
  if (deck === 'mistakes')
    return studyCards.filter((card) => missed.has(card.id)).map((card) => card.id);
  return studyCards.filter((card) => card.question.category === deck).map((card) => card.id);
}

export function FlashcardsClient() {
  const [store, setStore] = useState<CardStore | null>(null);
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const [deck, setDeck] = useState<DeckId>('signs');
  const [view, setView] = useState<View>('start');
  const [run, setRun] = useState<Run | null>(null);
  const [saveError, setSaveError] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const sync = () => {
      setStore(readCards(legacyCardId));
      setMissed(readMissed());
    };
    sync();
    const events = ['storage', CARDS_CHANGE_EVENT, REVIEW_CHANGE_EVENT];
    for (const name of events) window.addEventListener(name, sync);
    return () => {
      for (const name of events) window.removeEventListener(name, sync);
    };
  }, []);

  // /flashcards?sheet=signs (or rules) opens straight on the "see them all" sheet.
  useEffect(() => {
    const sheet = new URLSearchParams(window.location.search).get('sheet');
    if (sheet === 'signs' || sheet === 'rules') {
      setDeck(sheet);
      setView('sheet');
    }
  }, []);

  const ids = useMemo(() => deckIds(deck, missed), [deck, missed]);
  const summary = useMemo(
    () => (store ? summarizeDeck(ids, store, Date.now()) : null),
    [ids, store],
  );

  const start = useCallback(() => {
    const queue = pickCards(ids, readCards(legacyCardId), Date.now(), undefined, missed);
    if (!queue.length) return;
    setRun({ queue, index: 0, revealed: false, firstTry: {}, repeats: {} });
    setSaveError('');
    setView('study');
  }, [ids, missed]);

  const reveal = useCallback(() => {
    setRun((current) => (current ? { ...current, revealed: true } : current));
  }, []);

  const answer = useCallback(
    (gotIt: boolean) => {
      if (!run || !run.revealed || run.index >= run.queue.length) return;
      const id = run.queue[run.index]!;
      const next = readCards(legacyCardId);
      grade(next, id, gotIt, Date.now());
      setSaveError(
        writeCards(next) ? '' : 'Not saved. Check that this browser allows site storage.',
      );
      const queue = [...run.queue];
      const repeats = { ...run.repeats };
      if (!gotIt && (repeats[id] ?? 0) < MAX_REPEATS) {
        repeats[id] = (repeats[id] ?? 0) + 1;
        queue.push(id);
      }
      const firstTry = id in run.firstTry ? run.firstTry : { ...run.firstTry, [id]: gotIt };
      const index = run.index + 1;
      setRun({ queue, index, revealed: false, firstTry, repeats });
      if (index >= queue.length) setView('done');
    },
    [run],
  );

  // Space or Enter turns the card; 1 or ← is "Not yet", 2 or → is "Got it".
  useEffect(() => {
    if (view !== 'study' || !run) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      // A dialog on top (Settings) owns the keyboard.
      if (document.querySelector('[role="dialog"], dialog[open]')) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (!run.revealed && (event.key === ' ' || event.key === 'Enter')) {
        if (target?.closest('button, a')) return;
        event.preventDefault();
        reveal();
      } else if (run.revealed && (event.key === '1' || event.key === 'ArrowLeft')) {
        event.preventDefault();
        answer(false);
      } else if (run.revealed && (event.key === '2' || event.key === 'ArrowRight')) {
        event.preventDefault();
        answer(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, reveal, run, view]);

  // Each new card or screen moves focus to its heading, so screen readers hear it.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: view !== 'start' });
    if (view !== 'start') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [view, run?.index]);

  // The next few cards' pictures load while this one is studied.
  useEffect(() => {
    if (view !== 'study' || !run) return;
    const upcoming = run.queue.slice(run.index, run.index + 4);
    preloadImages(upcoming.map((id) => studyCardMap.get(id)?.question.image));
  }, [run, view]);

  if (!store || !summary) {
    return (
      <p className="page-status" role="status">
        Loading flashcards…
      </p>
    );
  }

  if (view === 'sheet') {
    return (
      <Sheet
        deck={deck}
        ids={ids}
        headingRef={headingRef}
        onBack={() => setView('start')}
        onStudy={start}
      />
    );
  }

  if (view === 'done' && run) {
    const seen = Object.keys(run.firstTry);
    const right = seen.filter((id) => run.firstTry[id]).length;
    const missedNow = seen.filter((id) => !run.firstTry[id]).map((id) => studyCardMap.get(id)!);
    return (
      <div className="cards-page">
        <header className="page-head">
          <h1 ref={headingRef} tabIndex={-1}>
            {right === seen.length ? 'All known on the first try' : 'Session done'}
          </h1>
          <p>
            You knew {right} of {seen.length} on the first try.
            {missedNow.length ? ' These come back first next time:' : ''}
          </p>
        </header>
        {missedNow.length ? (
          <ul className="sheet-list">
            {missedNow.map((card) => (
              <SheetItem card={card} key={card.id} />
            ))}
          </ul>
        ) : null}
        <div className="cards-done__actions">
          <Button icon={<RotateCcw aria-hidden="true" />} onClick={start}>
            Another {Math.min(20, ids.length)}
          </Button>
          <Button tone="secondary" onClick={() => setView('start')}>
            Choose cards
          </Button>
          <ButtonLink
            tone="ghost"
            href={
              deck === 'rules'
                ? '/exam?mode=rules-drill'
                : deck === 'signs'
                  ? '/exam?mode=signs-drill'
                  : '/progress'
            }
          >
            {deck === 'mistakes' ? 'See your progress' : 'Practise with choices'}
          </ButtonLink>
        </div>
      </div>
    );
  }

  if (view === 'study' && run && run.index < run.queue.length) {
    const card = studyCardMap.get(run.queue[run.index]!)!;
    const total = run.queue.length;
    const repeat = (run.repeats[card.id] ?? 0) > 0 && card.id in run.firstTry;
    return (
      <div className="cards-page cards-page--study">
        <div className="cards-bar">
          <Button
            tone="ghost"
            size="sm"
            icon={<ArrowLeft aria-hidden="true" />}
            onClick={() => setView('start')}
          >
            End
          </Button>
          <span className="cards-bar__count">
            {run.index + 1} of {total}
          </span>
          <span className="cards-bar__track" aria-hidden="true">
            <span style={{ width: `${(run.index / total) * 100}%` }} />
          </span>
        </div>

        <article
          className={run.revealed ? 'flashcard is-revealed' : 'flashcard'}
          data-question-id={card.id}
        >
          <p className="flashcard__meta">
            <span>{AREAS[getArea(card.question)].label}</span>
            {repeat ? (
              <span className="flashcard__reason">Again</span>
            ) : missed.has(card.id) ? (
              <span className="flashcard__reason is-missed">Missed in practice</span>
            ) : null}
          </p>
          {card.question.image ? <SignImage question={card.question} /> : null}
          <h1 className="flashcard__prompt" ref={headingRef} tabIndex={-1}>
            {card.question.text}
          </h1>

          {run.revealed ? (
            <div className="flashcard__answer">
              {card.name ? <p className="flashcard__name">{card.name}</p> : null}
              <p className="flashcard__key">{card.answer}</p>
              <p className="flashcard__why">{card.question.explanation}</p>
              <p className="flashcard__tip">
                <Lightbulb aria-hidden="true" />
                <span>{card.tip}</span>
              </p>
            </div>
          ) : (
            <p className="flashcard__ask">Answer in your head, then turn the card.</p>
          )}
        </article>

        {saveError ? (
          <p className="form-error" role="alert">
            {saveError}
          </p>
        ) : null}

        <div className="cards-actions">
          {run.revealed ? (
            <>
              <Button
                tone="secondary"
                size="lg"
                icon={<X aria-hidden="true" />}
                onClick={() => answer(false)}
              >
                Not yet
              </Button>
              <Button size="lg" icon={<Check aria-hidden="true" />} onClick={() => answer(true)}>
                Got it
              </Button>
            </>
          ) : (
            <Button size="lg" onClick={reveal}>
              Turn card
            </Button>
          )}
          <p className="cards-keys" aria-hidden="true">
            {run.revealed ? 'Keys: ← not yet, → got it' : 'Key: Space to turn'}
          </p>
        </div>
      </div>
    );
  }

  const sessionSize = Math.min(20, ids.length);
  return (
    <div className="cards-page">
      <header className="page-head">
        <h1 ref={headingRef} tabIndex={-1}>
          Flashcards
        </h1>
        <p>
          Answer in your head before you look: pulling an answer from memory makes it stick better
          than rereading. Cards you know come back less often; ones you miss come back soon.
        </p>
      </header>

      <fieldset className="deck-choice">
        <legend className="visually-hidden">Which cards</legend>
        {DECKS.filter((item) => item.id !== 'mistakes' || missed.size).map((item) => {
          const itemIds = deckIds(item.id, missed);
          const itemSummary = summarizeDeck(itemIds, store, Date.now());
          return (
            <label className={deck === item.id ? 'deck is-selected' : 'deck'} key={item.id}>
              <input
                checked={deck === item.id}
                name="deck"
                onChange={() => setDeck(item.id)}
                type="radio"
                value={item.id}
              />
              <span className="deck__title">{item.title}</span>
              <span className="deck__line">{item.line}</span>
              <span className="deck__meta">{deckMeta(itemSummary)}</span>
            </label>
          );
        })}
      </fieldset>

      <div className="cards-start__actions">
        <Button size="lg" onClick={start} disabled={!sessionSize}>
          Study {plural(sessionSize, 'card')}
        </Button>
        <Button tone="secondary" size="lg" onClick={() => setView('sheet')}>
          {deck === 'signs'
            ? 'See all signs at once'
            : deck === 'rules'
              ? 'See all rules at once'
              : 'See them all at once'}
        </Button>
      </div>
      <p className="fine-print">
        {summary.learned ? `${summary.learned} of ${summary.total} learned. ` : ''}A card counts as
        learned once you know it {LEARNED_BOX} times in a row, a day or more apart.
      </p>
    </div>
  );
}

function deckMeta(summary: ReturnType<typeof summarizeDeck>): string {
  const parts = [plural(summary.total, 'card')];
  if (summary.due) parts.push(`${summary.due} due`);
  if (summary.fresh && summary.fresh < summary.total) parts.push(`${summary.fresh} new`);
  if (summary.learned) parts.push(`${summary.learned} learned`);
  return parts.join(' · ');
}

function Sheet({
  deck,
  ids,
  headingRef,
  onBack,
  onStudy,
}: {
  deck: DeckId;
  ids: string[];
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onBack: () => void;
  onStudy: () => void;
}) {
  const cards = ids.map((id) => studyCardMap.get(id)!);
  const groups = AREA_ORDER.map((area) => ({
    area,
    cards: cards.filter((card) => getArea(card.question) === area),
  })).filter((group) => group.cards.length);
  const title =
    deck === 'signs' ? 'All road signs' : deck === 'rules' ? 'All road rules' : 'Your mistakes';

  return (
    <div className="cards-page cards-page--sheet">
      <div className="cards-bar">
        <Button tone="ghost" size="sm" icon={<ArrowLeft aria-hidden="true" />} onClick={onBack}>
          Flashcards
        </Button>
      </div>
      <header className="page-head">
        <h1 ref={headingRef} tabIndex={-1}>
          {title}
        </h1>
        <p>
          {deck === 'signs'
            ? 'Every sign in the practice bank, grouped by type. Shape and colour tell you the type before you can read the sign.'
            : 'Each question with its answer, grouped by subject. Read it through, then test yourself.'}
        </p>
        <Button size="sm" onClick={onStudy}>
          Test yourself on these
        </Button>
      </header>
      {groups.map((group) => (
        <section className="sheet-group" key={group.area} aria-labelledby={`sheet-${group.area}`}>
          <h2 id={`sheet-${group.area}`}>
            {AREAS[group.area].label}{' '}
            <span className="sheet-group__count">{group.cards.length}</span>
          </h2>
          <p className="sheet-group__tip">
            <Lightbulb aria-hidden="true" />
            <span>{AREAS[group.area].tips[0]}</span>
          </p>
          <ul className={deck === 'rules' ? 'sheet-list' : 'sheet-list sheet-list--grid'}>
            {group.cards.map((card) => (
              <SheetItem card={card} key={card.id} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function SheetItem({ card }: { card: StudyCard }) {
  return (
    <li
      className={card.question.image ? 'sheet-item sheet-item--sign' : 'sheet-item'}
      data-question-id={card.id}
    >
      {card.question.image ? <SignImage compact question={card.question} /> : null}
      <div className="sheet-item__text">
        {card.question.image ? (
          card.name ? (
            <p className="sheet-item__name">{card.name}</p>
          ) : null
        ) : (
          <p className="sheet-item__question">{card.question.text}</p>
        )}
        <p className="sheet-item__answer">{card.answer}</p>
      </div>
    </li>
  );
}
