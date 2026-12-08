'use client';

import { ArrowRight, Copy, Lightbulb, RotateCcw, Target } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusedPractice } from '@/components/practice/useFocusedPractice';
import { MistakeCard } from '@/components/results/MistakeCard';
import { ScoreStrip } from '@/components/results/ScoreStrip';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ToastViewport, type ToastMessage } from '@/components/ui/Toast';
import { useReview } from '@/hooks/useReview';
import { AREAS, getArea, type StudyArea } from '@/lib/areas';
import { formatWhen } from '@/lib/format';
import { getExamMode, sessionLabel } from '@/lib/modes';
import { questions as allQuestions } from '@/lib/questions';
import { buildShareSummary, getQuestionResults, scoreSession } from '@/lib/scoring';
import { readCompletedSession, readHistorySession, readSessionForMode } from '@/lib/storage';
import { nextToastId } from '@/lib/toast';
import type { ExamSession, Question, QuestionResult } from '@/types/exam';

const PASS_MARK = 16;

export function ResultsClient({ questions = allQuestions }: { questions?: Question[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const historyId = searchParams.get('historyId');
  const [loaded, setLoaded] = useState(false);
  const [session, setSession] = useState<ExamSession | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [showAllAreas, setShowAllAreas] = useState(false);
  const [hasSavedTest, setHasSavedTest] = useState(false);
  const focus = useFocusedPractice();
  const { error: reviewError, change: changeReview } = useReview();
  const questionsById = useMemo(
    () => new Map(questions.map((question) => [question.id, question])),
    [questions],
  );

  useEffect(() => {
    setSession(historyId ? readHistorySession(historyId) : readCompletedSession());
    setHasSavedTest(readSessionForMode('full-test') !== null);
    setLoaded(true);
  }, [historyId]);

  const results = useMemo(
    () => (session ? getQuestionResults(session, questionsById) : []),
    [questionsById, session],
  );
  const score = useMemo(
    () => (session ? scoreSession(session, questionsById, session.mode) : null),
    [questionsById, session],
  );
  const missed = useMemo(() => results.filter((result) => !result.isCorrect), [results]);
  const areas = useMemo(() => groupByArea(results), [results]);

  const dismissToast = useCallback((id: string): void => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);
  const addToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToasts((current) => [...current.slice(-2), { id: nextToastId(), message, type }]);
  }, []);

  // "Next round" and "Practise your N mistakes" open without waiting on the network.
  const sessionMode = session?.mode;
  useEffect(() => {
    if (!sessionMode) return;
    if (getExamMode(sessionMode).smartRound) router.prefetch(`/exam?mode=${sessionMode}`);
    router.prefetch('/exam?mode=retake');
  }, [router, sessionMode]);

  if (!loaded) {
    return (
      <p className="page-status" role="status">
        Loading your result…
      </p>
    );
  }

  if (!session || !score) {
    return (
      <section className="empty-page">
        <h1>No result to show</h1>
        <p>
          This result isn&apos;t saved in this browser. Results stay on the device where you took
          the test, and only your last 10 are kept.
        </p>
        <div className="empty-page__actions">
          <ButtonLink href="/">Home</ButtonLink>
          <ButtonLink href="/progress" tone="secondary">
            Your progress
          </ButtonLink>
        </div>
      </section>
    );
  }

  const completed = session;
  const mode = getExamMode(completed.mode);
  const isTest = mode.passMark !== null;
  const expired =
    searchParams.get('expired') === '1' ||
    (completed.expiresAt !== null &&
      completed.completedAt !== null &&
      completed.completedAt >= completed.expiresAt);
  const parts = isTest ? splitParts(completed, results) : [];
  const failedParts = parts.filter((part) => part.correct < PASS_MARK);
  const verdict = buildVerdict(completed, score.correct, score.total, parts, failedParts, results);
  const visibleAreas = showAllAreas ? areas : areas.slice(0, 3);
  const nextRoundMode = mode.smartRound ? mode.id : null;

  async function copySummary(): Promise<void> {
    try {
      await navigator.clipboard.writeText(buildShareSummary(completed, questionsById));
      addToast('Result summary copied.');
    } catch {
      addToast('Couldn’t copy. Your browser blocked the clipboard.', 'error');
    }
  }

  return (
    <div className="results">
      {reviewError ? (
        <aside className="notice notice--warning" role="alert">
          <p>Your result is saved, but your list of questions to fix couldn&apos;t be updated.</p>
          <Button
            tone="secondary"
            size="sm"
            onClick={async () => {
              if (await changeReview(() => {})) document.getElementById('results-title')?.focus();
            }}
          >
            Try again
          </Button>
        </aside>
      ) : null}

      <header className="results-head">
        <p className="results-head__eyebrow">
          {sessionLabel(completed)}
          {completed.completedAt ? ` · ${formatWhen(completed.completedAt)}` : ''}
        </p>
        <h1 id="results-title" tabIndex={-1} data-tone={verdict.tone}>
          {verdict.title}
        </h1>
        <p className="results-head__sub">{verdict.sub}</p>
        {expired ? (
          <p className="results-head__expired">Time ran out before you finished.</p>
        ) : null}
      </header>

      <section className="results-score" aria-label="Score">
        {parts.length ? (
          parts.map((part) => (
            <ScoreStrip
              key={part.label}
              label={part.label}
              passMark={PASS_MARK}
              results={part.results}
            />
          ))
        ) : (
          <ScoreStrip label="This round" results={results} />
        )}
      </section>

      <nav className="results-next" aria-label="What next">
        {missed.length ? (
          <Button
            icon={<Target aria-hidden="true" />}
            onClick={() =>
              focus.start({
                ids: missed.map((result) => result.question.id),
                title: 'Mistakes from your last attempt',
              })
            }
          >
            Practise your {missed.length} {missed.length === 1 ? 'mistake' : 'mistakes'}
          </Button>
        ) : null}
        {nextRoundMode ? (
          <Button
            tone={missed.length ? 'secondary' : 'primary'}
            icon={<ArrowRight aria-hidden="true" />}
            onClick={() => router.push(`/exam?mode=${nextRoundMode}`)}
          >
            Next round
          </Button>
        ) : null}
        {isTest && failedParts.length === 1 && completed.mode === 'full-test' ? (
          <ButtonLink
            href={`/exam?mode=${failedParts[0]!.category === 'rules' ? 'rules-test' : 'signs-test'}`}
            tone={missed.length ? 'secondary' : 'primary'}
            icon={<RotateCcw aria-hidden="true" />}
          >
            Retake the {failedParts[0]!.category === 'rules' ? 'road rules' : 'road signs'} part
          </ButtonLink>
        ) : null}
        {isTest ? (
          <ButtonLink href={`/exam?mode=${completed.mode}`} tone="secondary">
            {completed.mode === 'full-test' && hasSavedTest ? 'Resume saved test' : 'New test'}
          </ButtonLink>
        ) : null}
      </nav>
      {focus.error ? (
        <p className="form-error" role="alert">
          {focus.error}
        </p>
      ) : null}

      {areas.length ? (
        <section className="results-section" aria-labelledby="work-on-title">
          <h2 id="work-on-title">What to work on</h2>
          <p className="section-lead">
            Grouped by subject, most mistakes first. A short practice on one subject is the quickest
            way to fix it.
          </p>
          <ul className="area-list">
            {visibleAreas.map((area) => (
              <li className="area-row" key={area.area}>
                <div className="area-row__head">
                  <h3>{AREAS[area.area].label}</h3>
                  <span className="area-row__score">
                    {area.right} of {area.total} right
                  </span>
                </div>
                <p className="area-row__tip">
                  <Lightbulb aria-hidden="true" />
                  <span>{AREAS[area.area].tips[0]}</span>
                </p>
                <Button
                  size="sm"
                  tone="secondary"
                  onClick={() =>
                    focus.start({
                      ids: allQuestions
                        .filter((question) => getArea(question) === area.area)
                        .map((question) => question.id),
                      title: `${AREAS[area.area].label} practice`,
                      smart: true,
                    })
                  }
                >
                  Practise {AREAS[area.area].label.toLowerCase()}
                </Button>
              </li>
            ))}
          </ul>
          {areas.length > 3 ? (
            <button
              className="text-button"
              onClick={() => setShowAllAreas((value) => !value)}
              type="button"
            >
              {showAllAreas ? 'Show fewer' : `Show all ${areas.length} subjects`}
            </button>
          ) : null}
        </section>
      ) : null}

      <section className="results-section" aria-labelledby="mistakes-title">
        <h2 id="mistakes-title">
          {missed.length ? `Your mistakes (${missed.length})` : 'No mistakes'}
        </h2>
        {missed.length ? (
          <>
            <p className="section-lead">
              What you chose, the right answer, why, and a way to remember it. These are added to
              your list of questions to fix.
            </p>
            <div className="mistake-list">
              {missed.map((result) => (
                <MistakeCard
                  chosenId={result.selectedId}
                  key={result.question.id}
                  question={result.question}
                />
              ))}
            </div>
          </>
        ) : (
          <p className="section-lead">
            {isTest
              ? 'Every answer was right.'
              : 'Every answer was right. Try a full practice test next.'}
          </p>
        )}
      </section>

      {results.length > missed.length ? (
        <details className="results-all">
          <summary>Questions you got right ({results.length - missed.length})</summary>
          <div className="mistake-list">
            {results
              .filter((result) => result.isCorrect)
              .map((result) => (
                <MistakeCard
                  chosenId={result.selectedId}
                  key={result.question.id}
                  question={result.question}
                />
              ))}
          </div>
        </details>
      ) : null}

      <footer className="results-foot">
        <Button tone="ghost" size="sm" icon={<Copy aria-hidden="true" />} onClick={copySummary}>
          Copy result summary
        </Button>
        <ButtonLink href="/progress" tone="ghost" size="sm">
          See all your progress
        </ButtonLink>
      </footer>

      {focus.dialog}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

interface Part {
  label: string;
  category: 'rules' | 'signs';
  results: QuestionResult[];
  correct: number;
}

function splitParts(session: ExamSession, results: QuestionResult[]): Part[] {
  const build = (category: 'rules' | 'signs'): Part => {
    const partResults = results.filter((result) => result.question.category === category);
    return {
      label: category === 'rules' ? 'Road rules' : 'Road signs',
      category,
      results: partResults,
      correct: partResults.filter((result) => result.isCorrect).length,
    };
  };
  if (session.mode === 'rules-test') return [build('rules')];
  if (session.mode === 'signs-test') return [build('signs')];
  return [build('rules'), build('signs')];
}

function buildVerdict(
  session: ExamSession,
  correct: number,
  total: number,
  parts: Part[],
  failed: Part[],
  results: QuestionResult[],
): { title: string; sub: string; tone: 'pass' | 'fail' | 'neutral' } {
  if (parts.length) {
    const partNames = parts.map((part) => `${part.label.toLowerCase()} ${part.correct} of 20`);
    if (!failed.length) {
      return {
        title:
          parts.length === 2
            ? 'You passed both parts'
            : `You passed ${parts[0]!.label.toLowerCase()}`,
        sub: `${capitalize(partNames.join(' and '))}. The real test needs 16 on each part.`,
        tone: 'pass',
      };
    }
    if (failed.length === 1 && parts.length === 2) {
      const part = failed[0]!;
      const short = PASS_MARK - part.correct;
      return {
        title: `Almost: ${part.label.toLowerCase()} needs ${short} more`,
        sub: `${capitalize(partNames.join(' and '))}. In the real test you would only retake the ${part.label.toLowerCase()} part.`,
        tone: 'fail',
      };
    }
    return {
      title: 'Not a pass yet',
      sub: `${capitalize(partNames.join(' and '))}. You need 16 on each part. The mistakes below show where to start.`,
      tone: 'fail',
    };
  }

  const share = total ? correct / total : 0;
  const revisited = results.filter(
    (result) => session.pickReasons?.[result.question.id] === 'missed',
  );
  const fixed = revisited.filter((result) => result.isCorrect).length;
  const title =
    share === 1
      ? `All ${total} right`
      : share >= 0.8
        ? `${correct} of ${total} right. Nice work`
        : share >= 0.6
          ? `${correct} of ${total} right`
          : `${correct} of ${total}. Keep going`;
  const sub = revisited.length
    ? `${revisited.length} ${revisited.length === 1 ? 'question was' : 'questions were'} ones you had missed before; you got ${fixed} right this time.`
    : 'Each round mixes new questions with ones you have missed and ones due for a refresh.';
  return { title, sub, tone: share >= 0.8 ? 'pass' : 'neutral' };
}

function groupByArea(results: QuestionResult[]) {
  const map = new Map<StudyArea, { area: StudyArea; right: number; total: number }>();
  for (const result of results) {
    const area = getArea(result.question);
    const entry = map.get(area) ?? { area, right: 0, total: 0 };
    entry.total += 1;
    if (result.isCorrect) entry.right += 1;
    map.set(area, entry);
  }
  return [...map.values()]
    .filter((entry) => entry.right < entry.total)
    .sort(
      (a, b) => b.total - b.right - (a.total - a.right) || a.right / a.total - b.right / b.total,
    );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
