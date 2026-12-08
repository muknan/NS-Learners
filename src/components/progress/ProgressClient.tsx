'use client';

import { Bookmark, ChevronRight, Lightbulb, Target } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusedPractice } from '@/components/practice/useFocusedPractice';
import { MistakeCard } from '@/components/results/MistakeCard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ToastViewport, type ToastMessage } from '@/components/ui/Toast';
import { useReview } from '@/hooks/useReview';
import { AREA_ORDER, AREAS, getArea, type StudyArea } from '@/lib/areas';
import { formatAgo, plural } from '@/lib/format';
import { sessionLabel } from '@/lib/modes';
import {
  answersIn,
  ESTIMATE_MIN_ANSWERS,
  estimatePartScore,
  isCategory,
  MASTERED_STREAK,
  PROGRESS_CHANGE_EVENT,
  readProgress,
  summarize,
  type ProgressStore,
} from '@/lib/progress';
import { getQuestionById, questions } from '@/lib/questions';
import type { ReviewEntry } from '@/lib/review';
import { readHistory, SESSION_CHANGE_EVENT } from '@/lib/storage';
import { nextToastId } from '@/lib/toast';
import type { HistoryEntry, QuestionCategory } from '@/types/exam';

const PARTS: { category: QuestionCategory; label: string; mode: string }[] = [
  { category: 'rules', label: 'Road rules', mode: 'rules-drill' },
  { category: 'signs', label: 'Road signs', mode: 'signs-drill' },
];

export function ProgressClient() {
  const [progress, setProgress] = useState<ProgressStore | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const { items, loaded: reviewLoaded, error: reviewError, change } = useReview();
  const focus = useFocusedPractice();

  useEffect(() => {
    const sync = () => {
      setProgress(readProgress());
      setHistory(readHistory());
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener(PROGRESS_CHANGE_EVENT, sync);
    window.addEventListener(SESSION_CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(PROGRESS_CHANGE_EVENT, sync);
      window.removeEventListener(SESSION_CHANGE_EVENT, sync);
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const lists = useMemo(() => {
    const toFix: string[] = [];
    const fixed: string[] = [];
    const saved: string[] = [];
    for (const [id, entry] of Object.entries(items)) {
      if (!getQuestionById(id)) continue;
      const streak = progress?.questions[id]?.streak ?? 0;
      if (entry.wrongCount > 0) (streak >= 2 ? fixed : toFix).push(id);
      if (entry.saved) saved.push(id);
    }
    const byMisses = (a: string, b: string) =>
      (items[b]?.wrongCount ?? 0) - (items[a]?.wrongCount ?? 0) ||
      (items[b]?.updatedAt ?? 0) - (items[a]?.updatedAt ?? 0);
    return { toFix: toFix.sort(byMisses), fixed: fixed.sort(byMisses), saved };
  }, [items, progress]);

  if (!progress) {
    return (
      <p className="page-status" role="status">
        Loading your progress…
      </p>
    );
  }

  const answered = Object.values(progress.questions).reduce((sum, stat) => sum + stat.seen, 0);

  function markLearned(id: string): void {
    let removed: ReviewEntry | undefined;
    void change((store) => {
      removed = store.items[id];
      if (!removed) return;
      // A question you also saved stays saved; only its mistakes go.
      if (removed.saved) store.items[id] = { ...removed, wrongCount: 0 };
      else delete store.items[id];
    }).then((ok) => {
      if (!ok || !removed) return;
      const entry = removed;
      focusHeading('fix-title');
      setToasts((current) => [
        ...current.slice(-1),
        {
          id: nextToastId(),
          message: 'Marked as known. It is off your list of questions to fix.',
          type: 'success',
          action: {
            label: 'Undo',
            onClick: () =>
              void change((store) => {
                const now = store.items[id];
                store.items[id] = now
                  ? {
                      wrongCount: now.wrongCount + entry.wrongCount,
                      saved: now.saved || entry.saved,
                      updatedAt: Math.max(now.updatedAt, entry.updatedAt),
                    }
                  : entry;
              }).then((restored) => {
                if (restored) focusRow('fix-title', id);
              }),
          },
        },
      ]);
    });
  }

  function unsave(id: string): void {
    void change((store) => {
      const item = store.items[id];
      if (!item) return;
      if (item.wrongCount) item.saved = false;
      else delete store.items[id];
    }).then((ok) => {
      if (!ok) return;
      focusHeading('saved-title');
      setToasts((current) => [
        ...current.slice(-1),
        {
          id: nextToastId(),
          message: 'Removed from your saved questions.',
          type: 'success',
          action: {
            label: 'Undo',
            onClick: () =>
              void change((store) => {
                const item = store.items[id];
                store.items[id] = item
                  ? { ...item, saved: true }
                  : { wrongCount: 0, saved: true, updatedAt: Date.now() };
              }).then((restored) => {
                if (restored) focusRow('saved-title', id);
              }),
          },
        },
      ]);
    });
  }

  return (
    <div className="progress-page">
      <header className="page-head">
        <h1 id="progress-title" tabIndex={-1}>
          Your progress
        </h1>
        <p>
          {answered
            ? `Built from the ${plural(answered, 'answer')} you have given in this browser.`
            : 'Answer some practice questions and this page shows how ready you are and what to work on.'}
        </p>
      </header>

      <section className="readiness" aria-label="How ready you are">
        {PARTS.map((part) => {
          const summary = summarize(progress, isCategory(part.category));
          const estimate = estimatePartScore(progress, part.category);
          const answersInPart = answersIn(progress, part.category);
          const state =
            estimate === null
              ? 'none'
              : estimate >= 18
                ? 'ready'
                : estimate >= 16
                  ? 'close'
                  : 'notyet';
          return (
            <article className={`readiness-card is-${state}`} key={part.category}>
              <h2>{part.label}</h2>
              {estimate === null ? (
                <>
                  <p className="readiness-card__big">No estimate yet</p>
                  <p className="readiness-card__note">
                    {plural(ESTIMATE_MIN_ANSWERS - answersInPart, 'more answer')} for an estimate.
                  </p>
                </>
              ) : (
                <>
                  <p className="readiness-card__big">
                    About <strong>{estimate}</strong> of 20
                  </p>
                  <p className="readiness-card__note">
                    {state === 'ready'
                      ? 'Likely a pass. 16 are needed.'
                      : state === 'close'
                        ? 'Right at the pass line. 16 are needed, so practise a bit more.'
                        : `Below the pass line of 16. Keep practising your weak subjects.`}
                  </p>
                </>
              )}
              <dl className="readiness-card__facts">
                <div>
                  <dt>Seen</dt>
                  <dd>
                    {summary.seen} of {summary.total}
                  </dd>
                </div>
                <div>
                  <dt>Mastered</dt>
                  <dd>{summary.mastered}</dd>
                </div>
                <div>
                  <dt>To fix</dt>
                  <dd>{summary.toFix}</dd>
                </div>
              </dl>
              <ButtonLink href={`/exam?mode=${part.mode}`} tone="secondary" size="sm">
                Practise {part.label.toLowerCase()}
              </ButtonLink>
            </article>
          );
        })}
      </section>
      <p className="fine-print">
        Mastered means right {MASTERED_STREAK} times in a row. The estimate is a guide from your
        answers here, not a promise.
      </p>

      <SubjectList progress={progress} onPractise={focus.start} />

      <section className="progress-section" aria-labelledby="fix-title">
        <div className="progress-section__head">
          <h2 id="fix-title" tabIndex={-1}>
            Questions to fix
          </h2>
          {lists.toFix.length ? (
            <Button
              size="sm"
              icon={<Target aria-hidden="true" />}
              onClick={() =>
                focus.start({ ids: lists.toFix.slice(0, 20), title: 'Questions to fix' })
              }
            >
              Practise {Math.min(lists.toFix.length, 20)}
            </Button>
          ) : null}
        </div>
        {reviewError ? (
          <p className="form-error" role="alert">
            {reviewError}
          </p>
        ) : null}
        {!reviewLoaded ? null : lists.toFix.length ? (
          <>
            <p className="section-lead">
              Questions you got wrong. One leaves this list once you get it right twice in a row.
            </p>
            <QuestionRows
              ids={lists.toFix}
              items={items}
              progress={progress}
              onLearned={markLearned}
            />
          </>
        ) : (
          <p className="empty-note">
            {Object.keys(items).length
              ? 'Nothing to fix right now.'
              : 'Questions you get wrong will appear here, with why and a tip to remember.'}
          </p>
        )}
        {lists.fixed.length ? (
          <details className="progress-fold">
            <summary>Fixed recently ({lists.fixed.length})</summary>
            <QuestionRows
              ids={lists.fixed}
              items={items}
              progress={progress}
              onLearned={markLearned}
            />
          </details>
        ) : null}
      </section>

      <section className="progress-section" aria-labelledby="saved-title">
        <div className="progress-section__head">
          <h2 id="saved-title" tabIndex={-1}>
            Saved by you
          </h2>
          {lists.saved.length ? (
            <Button
              size="sm"
              tone="secondary"
              onClick={() =>
                focus.start({ ids: lists.saved.slice(0, 20), title: 'Saved questions' })
              }
            >
              Practise {Math.min(lists.saved.length, 20)}
            </Button>
          ) : null}
        </div>
        {lists.saved.length ? (
          <QuestionRows ids={lists.saved} items={items} progress={progress} onUnsave={unsave} />
        ) : (
          <p className="empty-note">
            <Bookmark aria-hidden="true" /> Tap Save on any question during practice to keep it
            here.
          </p>
        )}
      </section>

      <section className="progress-section" aria-labelledby="history-title">
        <h2 id="history-title">Recent attempts</h2>
        {history.length ? (
          <ul className="history-list">
            {history.map((entry) => (
              <li key={entry.id}>
                <HistoryRow entry={entry} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-note">Finished practice rounds and tests show up here.</p>
        )}
      </section>

      {focus.dialog}
      {focus.error ? (
        <p className="form-error" role="alert">
          {focus.error}
        </p>
      ) : null}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} durationMs={6000} />
    </div>
  );
}

function SubjectList({
  progress,
  onPractise,
}: {
  progress: ProgressStore;
  onPractise: (request: { ids: string[]; title: string; smart?: boolean }) => void;
}) {
  const [category, setCategory] = useState<QuestionCategory>('rules');
  const rows = AREA_ORDER.filter((area) => AREAS[area].category === category)
    .map((area) => {
      const ids = questions.filter((question) => getArea(question) === area).map((q) => q.id);
      const summary = summarize(progress, (id) => ids.includes(id));
      return { area, ids, summary };
    })
    .filter((row) => row.ids.length)
    .sort((a, b) => rank(a.summary) - rank(b.summary));
  const tried = rows.filter((row) => row.summary.accuracy !== null);
  const untried = rows.filter((row) => row.summary.accuracy === null);

  return (
    <section className="progress-section" aria-labelledby="subjects-title">
      <div className="progress-section__head">
        <h2 id="subjects-title">Subjects</h2>
        <div className="segmented" role="group" aria-label="Part">
          {PARTS.map((part) => (
            <button
              aria-pressed={category === part.category}
              key={part.category}
              onClick={() => setCategory(part.category)}
              type="button"
            >
              {part.label}
            </button>
          ))}
        </div>
      </div>
      <p className="section-lead">Weakest first. Open one for ways to remember it.</p>
      {tried.length ? (
        <SubjectRows rows={tried} onPractise={onPractise} />
      ) : (
        <p className="empty-note">
          No {category === 'rules' ? 'road rules' : 'road signs'} questions answered yet.
        </p>
      )}
      {untried.length ? (
        <details className="progress-fold">
          <summary>Not tried yet ({untried.length})</summary>
          <SubjectRows rows={untried} onPractise={onPractise} />
        </details>
      ) : null}
    </section>
  );
}

function SubjectRows({
  rows,
  onPractise,
}: {
  rows: { area: StudyArea; ids: string[]; summary: ReturnType<typeof summarize> }[];
  onPractise: (request: { ids: string[]; title: string; smart?: boolean }) => void;
}) {
  return (
    <ul className="subject-list">
      {rows.map(({ area, ids, summary }) => {
        const status = subjectStatus(summary);
        return (
          <li key={area}>
            <details className="subject">
              <summary>
                <span className="subject__name">{AREAS[area].label}</span>
                <span className={`subject__status is-${status.tone}`}>{status.label}</span>
                <span className="subject__bar" aria-hidden="true">
                  <span style={{ width: `${summary.accuracy ?? 0}%` }} />
                </span>
                <span className="subject__detail">
                  {summary.accuracy === null
                    ? `${plural(ids.length, 'question')}, none tried`
                    : `${summary.accuracy}% right · seen ${summary.seen} of ${summary.total}`}
                </span>
                <ChevronRight className="subject__chevron" aria-hidden="true" />
              </summary>
              <div className="subject__body">
                <ul className="tip-list">
                  {AREAS[area].tips.map((tip) => (
                    <li key={tip}>
                      <Lightbulb aria-hidden="true" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  size="sm"
                  tone="secondary"
                  onClick={() =>
                    onPractise({ ids, title: `${AREAS[area].label} practice`, smart: true })
                  }
                >
                  Practise this subject
                </Button>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

function rank(summary: ReturnType<typeof summarize>): number {
  // Tried and weak first, then untried, then strong.
  if (summary.accuracy === null) return 150;
  return summary.accuracy;
}

function subjectStatus(summary: ReturnType<typeof summarize>): { label: string; tone: string } {
  if (summary.accuracy === null) return { label: 'Not started', tone: 'none' };
  if (summary.accuracy >= 85 && summary.seen === summary.total)
    return { label: 'Strong', tone: 'good' };
  if (summary.accuracy >= 85) return { label: 'Going well', tone: 'good' };
  if (summary.accuracy >= 65) return { label: 'Getting there', tone: 'mid' };
  return { label: 'Needs work', tone: 'low' };
}

function QuestionRows({
  ids,
  items,
  progress,
  onLearned,
  onUnsave,
}: {
  ids: string[];
  items: Record<string, ReviewEntry>;
  progress: ProgressStore;
  onLearned?: (id: string) => void;
  onUnsave?: (id: string) => void;
}) {
  return (
    <ul className="question-rows">
      {ids.map((id) => {
        const question = getQuestionById(id)!;
        const entry = items[id];
        const stat = progress.questions[id];
        return (
          <li data-question-id={id} key={id}>
            <details className="question-row">
              <summary>
                {question.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- static sign asset
                  <img
                    alt=""
                    className="question-row__thumb"
                    height={40}
                    src={question.image}
                    width={40}
                  />
                ) : null}
                <span className="question-row__text">{question.text}</span>
                {entry?.wrongCount ? (
                  <span className="question-row__count">
                    Missed{' '}
                    {entry.wrongCount === 1
                      ? 'once'
                      : entry.wrongCount === 2
                        ? 'twice'
                        : `${entry.wrongCount} times`}
                  </span>
                ) : null}
                <ChevronRight className="question-row__chevron" aria-hidden="true" />
              </summary>
              <MistakeCard question={question} chosenId={stat?.lastWrongAnswer ?? undefined}>
                <div className="mistake__actions">
                  {onLearned ? (
                    <Button size="sm" tone="ghost" onClick={() => onLearned(id)}>
                      I know this now
                    </Button>
                  ) : null}
                  {onUnsave ? (
                    <Button size="sm" tone="ghost" onClick={() => onUnsave(id)}>
                      Remove from saved
                    </Button>
                  ) : null}
                </div>
              </MistakeCard>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

function HistoryRow({ entry }: { entry: HistoryEntry }) {
  const label = entry.session ? sessionLabel(entry.session) : sessionLabel({ mode: entry.mode });
  const verdict = entry.passed === null ? null : entry.passed ? 'Passed' : 'Not passed';
  const content = (
    <>
      <span className="history-row__name">{label}</span>
      <span className="history-row__score">
        {entry.correct} of {entry.total}
        {verdict ? (
          <span
            className={
              entry.passed ? 'history-row__verdict is-pass' : 'history-row__verdict is-fail'
            }
          >
            {' · '}
            {verdict}
          </span>
        ) : null}
      </span>
      <span className="history-row__when">{formatAgo(entry.completedAt)}</span>
      {entry.session ? <ChevronRight className="history-row__chevron" aria-hidden="true" /> : null}
    </>
  );
  return entry.session ? (
    <Link
      className="history-row"
      href={`/results?historyId=${encodeURIComponent(entry.id)}`}
      prefetch={false}
    >
      {content}
    </Link>
  ) : (
    <div className="history-row">{content}</div>
  );
}

/** After a row leaves a list, keyboard focus goes to that list's heading instead of the page top. */
function focusHeading(id: string): void {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

/**
 * After Undo, focus returns to the row that came back. The row appears on React's next render,
 * which can land a few frames later (it did in Safari), so keep looking for about half a second.
 */
function focusRow(headingId: string, questionId: string, framesLeft = 30): void {
  requestAnimationFrame(() => {
    const section = document.getElementById(headingId)?.closest('section');
    const summary = section?.querySelector<HTMLElement>(
      `[data-question-id="${questionId}"] summary`,
    );
    if (summary) summary.focus();
    else if (framesLeft > 0) focusRow(headingId, questionId, framesLeft - 1);
  });
}
