'use client';

import { BarChart3, BookOpen, ChevronRight, Layers } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ToastViewport, type ToastMessage } from '@/components/ui/Toast';
import { formatAgo, plural } from '@/lib/format';
import { getExamMode, sessionLabel } from '@/lib/modes';
import {
  answersIn,
  ESTIMATE_MIN_ANSWERS,
  estimatePartScore,
  isCategory,
  PROGRESS_CHANGE_EVENT,
  readProgress,
  summarize,
  type ProgressStore,
} from '@/lib/progress';
import { readReview, REVIEW_CHANGE_EVENT } from '@/lib/review';
import {
  clearSessionForMode,
  readAllActiveSessions,
  readHistory,
  readRoundSize,
  ROUND_SIZES,
  saveRoundSize,
  SESSION_CHANGE_EVENT,
  type RoundSize,
} from '@/lib/storage';
import { nextToastId } from '@/lib/toast';
import type { ExamSession, HistoryEntry, QuestionCategory } from '@/types/exam';

interface HomeState {
  progress: ProgressStore;
  sessions: ExamSession[];
  history: HistoryEntry[];
  toFix: number;
  roundSize: RoundSize;
}

const ROUNDS: {
  mode: 'rules-drill' | 'signs-drill' | 'assisted';
  title: string;
  line: string;
  category: QuestionCategory | null;
}[] = [
  {
    mode: 'rules-drill',
    title: 'Road rules',
    line: 'Right of way, speed, passing, parking, licence rules and more.',
    category: 'rules',
  },
  {
    mode: 'signs-drill',
    title: 'Road signs',
    line: 'Shapes, colours and meanings of regulatory, warning and work zone signs.',
    category: 'signs',
  },
  {
    mode: 'assisted',
    title: 'Mixed',
    line: 'Half rules, half signs, like the real test.',
    category: null,
  },
];

function readState(): HomeState {
  let toFix = 0;
  try {
    toFix = Object.values(readReview().items).filter((item) => item.wrongCount > 0).length;
  } catch {
    toFix = 0;
  }
  return {
    progress: readProgress(),
    sessions: readAllActiveSessions().filter((session) => session.phase !== 'complete'),
    history: readHistory(),
    toFix,
    roundSize: readRoundSize(),
  };
}

export function HomeClient({ flashcardTotal }: { flashcardTotal: number }) {
  const [state, setState] = useState<HomeState | null>(null);
  const [discard, setDiscard] = useState<ExamSession | null>(null);
  const [error, setError] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const searchParams = useSearchParams();

  useEffect(() => {
    const sync = () => setState(readState());
    sync();
    const events = ['storage', SESSION_CHANGE_EVENT, PROGRESS_CHANGE_EVENT, REVIEW_CHANGE_EVENT];
    for (const name of events) window.addEventListener(name, sync);
    return () => {
      for (const name of events) window.removeEventListener(name, sync);
    };
  }, []);

  useEffect(() => {
    if (searchParams.get('savedProgress') !== '1') return;
    setToasts((current) => [
      ...current,
      {
        id: nextToastId(),
        message: 'Saved. Pick up where you left off at the top of this page.',
        type: 'success',
      },
    ]);
    const url = new URL(window.location.href);
    url.searchParams.delete('savedProgress');
    window.history.replaceState(window.history.state, '', url.toString());
  }, [searchParams]);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  function chooseRoundSize(size: RoundSize): void {
    if (!saveRoundSize(size)) {
      setError('Could not save that. Check that this browser allows site storage.');
      return;
    }
    setError('');
    setState((current) => (current ? { ...current, roundSize: size } : current));
  }

  function confirmDiscard(): void {
    if (!discard) return;
    try {
      clearSessionForMode(discard.mode);
      setDiscard(null);
      setError('');
      setState(readState());
    } catch {
      setError('Could not discard it. Check that this browser allows site storage.');
    }
  }

  // Before storage is read, keep the layout's shape so nothing jumps when it arrives.
  const answered = state
    ? Object.values(state.progress.questions).reduce((sum, stat) => sum + stat.seen, 0)
    : 0;
  const returning = answered > 0;

  return (
    <div className="home">
      {state?.sessions.length ? (
        <section className="resume" aria-label="Unfinished">
          {state.sessions.map((session) => {
            const done = Object.keys(session.answers).length;
            return (
              <div className="resume__row" key={session.id}>
                <div className="resume__text">
                  <p className="resume__title">{sessionLabel(session)} not finished</p>
                  <p className="resume__meta">
                    {done} of {session.questionIds.length} answered
                    {timeLeft(session.expiresAt)}
                  </p>
                </div>
                <div className="resume__actions">
                  <Button tone="ghost" size="sm" onClick={() => setDiscard(session)}>
                    Discard
                  </Button>
                  <ButtonLink href={`/exam?mode=${session.mode}`} size="sm">
                    Resume
                  </ButtonLink>
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      <section className="hero" aria-labelledby="home-title">
        <h1 id="home-title">
          {returning ? 'Keep practising.' : "Get ready for Nova Scotia's learner's test."}
        </h1>
        <p className="hero__lead">
          {returning
            ? 'Each round picks the questions you need most: ones you missed, ones you haven’t seen, and a few to refresh.'
            : 'Free practice from the official Driver’s Handbook, with the reason and a memory tip for every answer.'}
        </p>
        <div className="hero__actions">
          <ButtonLink href="/exam?mode=assisted" size="lg">
            {returning ? 'Start a round' : `Try ${state?.roundSize ?? 10} questions`}
          </ButtonLink>
          <ButtonLink href="/exam?mode=full-test" size="lg" tone="secondary">
            Take a practice test
          </ButtonLink>
        </div>
        {state && returning ? (
          <Readiness progress={state.progress} />
        ) : (
          <ul className="hero__facts" aria-label="The real test">
            <li>
              <strong>2 parts:</strong> road rules and road signs
            </li>
            <li>
              <strong>20 questions</strong> in each part
            </li>
            <li>
              <strong>16 right</strong> in each part to pass
            </li>
            <li>
              <strong>30 minutes</strong> for each part
            </li>
          </ul>
        )}
      </section>

      <section className="home-section" aria-labelledby="rounds-title">
        <div className="home-section__head">
          <div>
            <h2 id="rounds-title">Practice rounds</h2>
            <p className="section-lead">
              Short rounds with the answer and why after each question.
            </p>
          </div>
          <div className="round-size">
            <span id="round-size-home">Questions</span>
            <div className="segmented" role="group" aria-labelledby="round-size-home">
              {ROUND_SIZES.map((size) => (
                <button
                  aria-pressed={(state?.roundSize ?? 10) === size}
                  key={size}
                  onClick={() => chooseRoundSize(size)}
                  type="button"
                >
                  {size}
                </button>
              ))}
            </div>
          </div>
        </div>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <ul className="round-list">
          {ROUNDS.map((round) => {
            const summary = state
              ? summarize(state.progress, round.category ? isCategory(round.category) : () => true)
              : null;
            return (
              <li key={round.mode}>
                <Link className="round" href={`/exam?mode=${round.mode}`} prefetch={false}>
                  <span className="round__title">{round.title}</span>
                  <span className="round__line">{round.line}</span>
                  <span className="round__meta">
                    {summary && summary.seen
                      ? `Seen ${summary.seen} of ${summary.total}${summary.toFix ? ` · ${summary.toFix} to fix` : ''}`
                      : summary
                        ? `${summary.total} questions`
                        : ' '}
                  </span>
                  <ChevronRight className="round__chevron" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="home-section" aria-labelledby="tests-title">
        <h2 id="tests-title">Practice tests</h2>
        <p className="section-lead">Timed like the real thing. Answers show at the end.</p>
        <ul className="round-list">
          <li>
            <Link className="round" href="/exam?mode=full-test" prefetch={false}>
              <span className="round__title">Full practice test</span>
              <span className="round__line">
                Both parts, 20 questions each, 30 minutes per part.
              </span>
              <span className="round__meta">{lastScore(state?.history, 'full-test')}</span>
              <ChevronRight className="round__chevron" aria-hidden="true" />
            </Link>
          </li>
          <li>
            <Link className="round" href="/exam?mode=rules-test" prefetch={false}>
              <span className="round__title">Road rules part</span>
              <span className="round__line">20 questions, 30 minutes.</span>
              <span className="round__meta">{lastScore(state?.history, 'rules-test')}</span>
              <ChevronRight className="round__chevron" aria-hidden="true" />
            </Link>
          </li>
          <li>
            <Link className="round" href="/exam?mode=signs-test" prefetch={false}>
              <span className="round__title">Road signs part</span>
              <span className="round__line">20 questions, 30 minutes.</span>
              <span className="round__meta">{lastScore(state?.history, 'signs-test')}</span>
              <ChevronRight className="round__chevron" aria-hidden="true" />
            </Link>
          </li>
        </ul>
      </section>

      <section className="home-section" aria-labelledby="study-title">
        <h2 id="study-title">Study</h2>
        <ul className="study-links">
          <li>
            <Link href="/progress" prefetch={false}>
              <BarChart3 aria-hidden="true" />
              <span className="study-links__text">
                <span className="study-links__title">Your progress</span>
                <span className="study-links__line">
                  {state?.toFix
                    ? `${plural(state.toFix, 'question')} to fix, and your weakest subjects`
                    : 'How ready you are, and what to work on'}
                </span>
              </span>
              <ChevronRight aria-hidden="true" />
            </Link>
          </li>
          <li>
            <Link href="/flashcards" prefetch={false}>
              <Layers aria-hidden="true" />
              <span className="study-links__text">
                <span className="study-links__title">Flashcards</span>
                <span className="study-links__line">
                  {flashcardTotal} sign and rule cards: answer from memory, then check
                </span>
              </span>
              <ChevronRight aria-hidden="true" />
            </Link>
          </li>
          <li>
            <Link href="/handbooks" prefetch={false}>
              <BookOpen aria-hidden="true" />
              <span className="study-links__text">
                <span className="study-links__title">Handbook</span>
                <span className="study-links__line">
                  The official chapters, and which ones the test covers
                </span>
              </span>
              <ChevronRight aria-hidden="true" />
            </Link>
          </li>
        </ul>
      </section>

      {state?.history.length ? (
        <section className="home-section" aria-labelledby="recent-title">
          <div className="home-section__head">
            <h2 id="recent-title">Recent</h2>
            <Link className="quiet-link" href="/progress#history-title" prefetch={false}>
              All attempts
            </Link>
          </div>
          <ul className="history-list">
            {state.history.slice(0, 3).map((entry) => (
              <li key={entry.id}>
                <Link
                  className="history-row"
                  href={
                    entry.session
                      ? `/results?historyId=${encodeURIComponent(entry.id)}`
                      : '/progress'
                  }
                  prefetch={false}
                >
                  <span className="history-row__name">
                    {entry.session ? sessionLabel(entry.session) : getExamMode(entry.mode).label}
                  </span>
                  <span className="history-row__score">
                    {entry.correct} of {entry.total}
                    {entry.passed === null ? null : (
                      <span
                        className={
                          entry.passed
                            ? 'history-row__verdict is-pass'
                            : 'history-row__verdict is-fail'
                        }
                      >
                        {' · '}
                        {entry.passed ? 'Passed' : 'Not passed'}
                      </span>
                    )}
                  </span>
                  <span className="history-row__when">{formatAgo(entry.completedAt)}</span>
                  <ChevronRight className="history-row__chevron" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ConfirmDialog
        open={discard !== null}
        title="Discard this attempt?"
        description={
          discard
            ? `Your ${Object.keys(discard.answers).length} answers in this ${sessionLabel(discard).toLowerCase()} will be lost. Finished rounds and your progress are not affected.`
            : ''
        }
        confirmLabel="Discard"
        onCancel={() => setDiscard(null)}
        onConfirm={confirmDiscard}
        error={error}
      />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function Readiness({ progress }: { progress: ProgressStore }) {
  return (
    <dl className="hero__readiness">
      {(['rules', 'signs'] as const).map((category) => {
        const estimate = estimatePartScore(progress, category);
        return (
          <div key={category}>
            <dt>{category === 'rules' ? 'Road rules' : 'Road signs'}</dt>
            <dd>
              {estimate === null ? (
                <span className="hero__readiness-none">
                  {plural(ESTIMATE_MIN_ANSWERS - answersIn(progress, category), 'more answer')} for
                  an estimate
                </span>
              ) : (
                <>
                  About <strong>{estimate}</strong> of 20
                  <span
                    className={estimate >= 16 ? 'hero__verdict is-pass' : 'hero__verdict is-fail'}
                  >
                    {estimate >= 16 ? 'pass' : 'below 16'}
                  </span>
                </>
              )}
            </dd>
          </div>
        );
      })}
      <Link className="quiet-link" href="/progress" prefetch={false}>
        See what to work on
      </Link>
    </dl>
  );
}

/** The clock keeps running while away, as in the real test. */
function timeLeft(expiresAt: number | null): string {
  if (expiresAt === null) return '';
  const minutes = Math.ceil((expiresAt - Date.now()) / 60000);
  if (minutes <= 0) return ' · time is up, open it to see your score';
  return ` · ${plural(minutes, 'minute')} left`;
}

function lastScore(history: HistoryEntry[] | undefined, mode: string): string {
  if (!history) return ' ';
  const last = history.find((entry) => entry.mode === mode);
  if (!last) return 'Not taken yet';
  return `Last: ${last.correct} of ${last.total}, ${formatAgo(last.completedAt)}`;
}
