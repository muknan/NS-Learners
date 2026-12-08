'use client';

import { RotateCcw } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ExamActionBar } from '@/components/exam/ExamActionBar';
import { ExamCard } from '@/components/exam/ExamCard';
import { ExamTopBar } from '@/components/exam/ExamTopBar';
import { NavigatorDrawer } from '@/components/exam/NavigatorDrawer';
import { preloadImages } from '@/components/exam/SignImage';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { ShortcutList } from '@/components/ui/ShortcutList';
import { ToastViewport, type ToastMessage, type ToastType } from '@/components/ui/Toast';
import { useExam, ExamProvider } from '@/hooks/useExam';
import { useNavigationBlocker } from '@/hooks/useNavigationBlocker';
import { useProgress } from '@/hooks/useProgress';
import { useTimer } from '@/hooks/useTimer';
import { getExamMode, sessionLabel } from '@/lib/modes';
import { readProgress, recordCompletedSession, type ProgressStore } from '@/lib/progress';
import { questions as bankQuestions, getQuestionById } from '@/lib/questions';
import { collectMistakes, updateReview } from '@/lib/review';
import { getQuestionResults, toHistoryEntry } from '@/lib/scoring';
import { pickRound } from '@/lib/selection';
import {
  completeSession,
  createExamSession,
  getCurrentQuestion,
  getUnansweredQuestionNumbers,
} from '@/lib/session';
import {
  clearLocalFlag,
  clearSessionForMode,
  ADVANCE_DURATION_KEY,
  localGet,
  readAdvanceDuration,
  readRoundSize,
  readSessionForMode,
  readSettings,
  RETAKE_QUESTIONS_KEY,
  saveCompletedSession,
  saveHistory,
  saveSessionForMode,
  withLock,
} from '@/lib/storage';
import { nextToastId } from '@/lib/toast';
import type { AnswerOption, ExamSession, Question } from '@/types/exam';

type LoadState = 'loading' | 'ready' | 'empty' | 'locked';
const SWIPE_INTERACTIVE_SELECTOR =
  'button, a, input, label, textarea, select, details, summary, [role="button"]';

/** Builds a new attempt for a mode: a smart round for practice, a fresh draw for tests. */
function createSessionForMode(modeId: string, questions: Question[]): ExamSession | null {
  const mode = getExamMode(modeId);
  const base = {
    questions,
    settings: readSettings(),
    mode: mode.id,
    autoAdvanceDurationMs: readAdvanceDuration() * 1000,
  };
  if (mode.id === 'retake') {
    // Older builds stored a comma list for a retake; kept so an in-flight link still works.
    const ids = localGet<string>(RETAKE_QUESTIONS_KEY, '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => getQuestionById(id));
    clearLocalFlag(RETAKE_QUESTIONS_KEY);
    if (!ids.length) return null;
    return createExamSession({
      ...base,
      questionIds: ids,
      source: 'missed',
      title: 'Missed questions',
    });
  }
  if (mode.smartRound) {
    const pool = questions.filter(
      (question) => mode.filter === 'all' || question.category === mode.filter,
    );
    const round = pickRound({ pool, progress: readProgress(), size: readRoundSize() });
    return createExamSession({ ...base, questionIds: round.ids, pickReasons: round.reasons });
  }
  return createExamSession(base);
}

/**
 * The bank comes from the client bundle. Passing it from the page also wrote all 140 questions
 * into the page's data (106 KB), downloaded again on every visit and prefetch.
 */
export function ExamClient({ questions = bankQuestions }: { questions?: Question[] }) {
  const searchParams = useSearchParams();
  const mode = getExamMode(searchParams.get('mode'));
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [session, setSession] = useState<ExamSession | null>(null);

  useEffect(() => {
    let disposed = false;
    let release: (() => void) | undefined;
    setLoadState('loading');
    function initialize(): void {
      try {
        const restored = readSessionForMode(mode.id);
        if (restored) {
          setSession(restored);
          setLoadState('ready');
          return;
        }
        const created = createSessionForMode(mode.id, questions);
        if (!created) {
          setSession(null);
          setLoadState('empty');
          return;
        }
        saveSessionForMode(created);
        setSession(created);
        setLoadState('ready');
      } catch (err) {
        if (process.env.NODE_ENV === 'development') {
          console.error('[ExamClient] Session initialization error:', err);
        }
        setSession(null);
        setLoadState('empty');
      }
    }

    // One open attempt per mode across tabs. Browsers without Web Locks still work;
    // they just can't stop the same mode being opened twice.
    if (!navigator.locks?.request) {
      initialize();
      return () => {
        disposed = true;
      };
    }
    // Wait a moment for the lock rather than giving up at once: a remount of this same page
    // (or a reload) can find it still held by the instance that is just letting go. Only a
    // tab that keeps holding it past the wait is another open tab.
    const waiting = new AbortController();
    const giveUp = window.setTimeout(() => waiting.abort(), 1500);
    void navigator.locks
      .request(`ns-exam-mode-${mode.id}`, { signal: waiting.signal }, async () => {
        window.clearTimeout(giveUp);
        if (disposed) return;
        await new Promise<void>((resolve) => {
          release = resolve;
          initialize();
        });
      })
      .catch((error: unknown) => {
        window.clearTimeout(giveUp);
        if (disposed) return;
        if (error instanceof DOMException && error.name === 'AbortError') setLoadState('locked');
        else initialize();
      });
    return () => {
      disposed = true;
      window.clearTimeout(giveUp);
      waiting.abort();
      release?.();
    };
  }, [mode.id, questions]);

  if (loadState === 'loading') {
    return (
      <section className="exam-status" role="status">
        <p>Getting your questions ready…</p>
      </section>
    );
  }

  if (loadState === 'locked') {
    return (
      <section className="exam-status">
        <h1>This is already open in another tab</h1>
        <p>Carry on there, or close that tab and try again here.</p>
        <div className="exam-status__actions">
          <Button onClick={() => window.location.reload()}>Try again</Button>
          <ButtonLink href="/" tone="secondary">
            Home
          </ButtonLink>
        </div>
      </section>
    );
  }
  if (!session || loadState === 'empty') {
    return (
      <section className="exam-status">
        <h1>{mode.id === 'retake' ? 'Nothing to practise here' : 'Something went wrong'}</h1>
        <p>
          {mode.id === 'retake'
            ? 'That set of questions is no longer saved. Start a practice round instead.'
            : 'This attempt could not be started. Check that this browser allows site storage, then try again.'}
        </p>
        <div className="exam-status__actions">
          {mode.id === 'retake' ? (
            <ButtonLink href="/exam?mode=assisted">Start mixed practice</ButtonLink>
          ) : (
            <Button
              onClick={() => window.location.reload()}
              icon={<RotateCcw aria-hidden="true" />}
            >
              Try again
            </Button>
          )}
          <ButtonLink href="/" tone="secondary">
            Home
          </ButtonLink>
        </div>
      </section>
    );
  }

  return (
    <ExamProvider initialSession={session} key={session.id}>
      <ExamWorkspace questions={questions} />
    </ExamProvider>
  );
}

function ExamWorkspace({ questions }: { questions: Question[] }) {
  const router = useRouter();
  const { state, dispatch, saveFailed } = useExam();
  const session = state.session;
  const questionsById = useMemo(
    () => new Map(questions.map((question) => [question.id, question])),
    [questions],
  );
  const currentQuestion = getCurrentQuestion(session, questionsById);

  // The results page loads during the round, so Finish doesn't wait on the network. Not at once:
  // that competed with drawing the first question (about 60 ms on a slow phone).
  useEffect(() => {
    const timer = window.setTimeout(() => router.prefetch('/results'), 1500);
    return () => window.clearTimeout(timer);
  }, [router]);

  // While one question is read, the next few pictures load, so each is there when it appears.
  useEffect(() => {
    const upcoming = session.questionIds.slice(session.currentIndex, session.currentIndex + 5);
    preloadImages(upcoming.map((id) => questionsById.get(id)?.image));
  }, [questionsById, session.currentIndex, session.questionIds]);

  const progress = useProgress(session);
  // What the learner knew when this attempt opened (for "Missed 2 times before").
  const priorProgress = useMemo<ProgressStore>(
    () => readProgress(),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a snapshot per attempt
    [session.id],
  );
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [exitError, setExitError] = useState('');
  const [resultSaveError, setResultSaveError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const sectionBreakSeen = session.sectionBreakSeen === true;
  const submittingRef = useRef(false);
  const [autoAdvanceActive, setAutoAdvanceActive] = useState(false);
  const [timerAnnouncement, setTimerAnnouncement] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const pointerStartX = useRef<number | null>(null);
  const pointerStartY = useRef<number | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const announcedTimerMilestonesRef = useRef(new Set<number>());
  const sessionRef = useRef(session);
  const remainingRef = useRef<number | null>(null);
  const currentQuestionRef = useRef(currentQuestion);
  const overlayOpenRef = useRef(false);
  const dispatchRef = useRef(dispatch);
  const cancelAutoAdvanceRef = useRef<() => void>(() => undefined);
  const handleFlagRef = useRef<() => void>(() => undefined);
  const requestSubmitRef = useRef<() => void>(() => undefined);
  const continueToSectionTwoRef = useRef(continueToSectionTwo);
  const showSectionBreakRef = useRef(false);
  const modeLabel = sessionLabel(session);
  const isFullTest = session.mode === 'full-test' && session.questionIds.length === 40;
  const inPartTwo = isFullTest && session.currentIndex >= 20;
  const questionNumber = isFullTest ? (session.currentIndex % 20) + 1 : session.currentIndex + 1;
  const totalShown = isFullTest ? 20 : session.questionIds.length;
  const answeredShown = isFullTest
    ? session.questionIds
        .slice(inPartTwo ? 20 : 0, inPartTwo ? 40 : 20)
        .filter((id) => session.answers[id]).length
    : progress.answered;
  const part = isFullTest
    ? inPartTwo
      ? { name: 'Road signs', number: 2 }
      : { name: 'Road rules', number: 1 }
    : undefined;
  const isLastQuestion = session.currentIndex === session.questionIds.length - 1;
  const currentQuestionFlagged = session.flaggedIds.includes(currentQuestion.id);
  const showSectionBreak = isFullTest && session.currentIndex >= 20 && !sectionBreakSeen;
  const flaggedCount = session.flaggedIds.length;
  sessionRef.current = session;
  currentQuestionRef.current = currentQuestion;
  overlayOpenRef.current =
    submitModalOpen || exitModalOpen || shortcutsOpen || navigatorOpen || leaveConfirmOpen;
  dispatchRef.current = dispatch;
  continueToSectionTwoRef.current = continueToSectionTwo;
  showSectionBreakRef.current = showSectionBreak;
  const sectionOneScore = useMemo(() => {
    if (!showSectionBreak) {
      return null;
    }
    const sectionQuestionIds = session.questionIds.slice(0, 20);
    const sectionResults = getQuestionResults(
      { ...session, questionIds: sectionQuestionIds },
      questionsById,
    );
    return {
      correct: sectionResults.filter((result) => result.isCorrect).length,
      total: sectionResults.length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- memo reads session via spread; key deps are questionIds and answers
  }, [questionsById, showSectionBreak, session.questionIds, session.answers]);

  const dismissToast = useCallback((id: string): void => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const continueBlockedNavigation = useNavigationBlocker({
    enabled: session.phase === 'in-progress' || session.phase === 'review',
    stateKey: 'examNavigationGuard',
    onBlocked: () => setLeaveConfirmOpen(true),
  });

  const addToast = useCallback((message: string, type: ToastType = 'info'): void => {
    setToasts((current) => [...current.slice(-2), { id: nextToastId(), message, type }]);
  }, []);

  const cancelAutoAdvance = useCallback((): void => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }

    setAutoAdvanceActive(false);
    dispatch({ type: 'cancel-auto-advance' });
  }, [dispatch]);

  const submitExam = useCallback(
    async (expired = false): Promise<void> => {
      if (sessionRef.current.phase === 'complete' || submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);

      const completed = completeSession(sessionRef.current);
      const historyEntry = toHistoryEntry(completed, questionsById);

      cancelAutoAdvance();
      try {
        const saved = await withLock(
          'ns-exam-history',
          () => saveCompletedSession(completed) && saveHistory(historyEntry),
        );
        if (!saved) throw new Error('Result storage unavailable');
        // Practice memory and Review are extras: a failure here never loses the result.
        try {
          await withLock('nsLearner.progress', () => recordCompletedSession(completed));
        } catch {
          // The next visit imports the attempt from history.
        }
        try {
          await updateReview((store) => collectMistakes(store, [completed]));
        } catch {
          // Results retries the history import and shows a recoverable Review warning.
        }
        clearSessionForMode(completed.mode);
        dispatch({ type: 'submit', now: completed.completedAt ?? Date.now() });
        router.push(
          `/results?historyId=${encodeURIComponent(completed.id)}${expired ? '&expired=1' : ''}`,
        );
      } catch {
        submittingRef.current = false;
        setSubmitting(false);
        setResultSaveError(
          'Your result could not be saved. Keep this tab open, free some browser storage, then try again.',
        );
      }
    },
    [cancelAutoAdvance, dispatch, questionsById, router],
  );
  const handleTimerExpire = useCallback(() => {
    if (submittingRef.current) return;
    if (
      sessionRef.current.mode === 'full-test' &&
      sessionRef.current.sectionTwoStartedAt == null &&
      sessionRef.current.questionIds.length === 40
    ) {
      cancelAutoAdvance();
      dispatch({ type: 'go-to', index: 20 });
      addToast('Time is up for road rules. Part 2, road signs, has started.', 'warning');
      return;
    }
    setTimerAnnouncement("Time's up");
    addToast("Time's up. Saving your result…", 'warning');
    void submitExam(true);
  }, [addToast, cancelAutoAdvance, dispatch, submitExam]);
  const remaining = useTimer(session.expiresAt, handleTimerExpire);
  remainingRef.current = remaining;
  useEffect(() => {
    if (submitModalOpen || exitModalOpen || shortcutsOpen || navigatorOpen || leaveConfirmOpen)
      cancelAutoAdvance();
  }, [
    submitModalOpen,
    exitModalOpen,
    shortcutsOpen,
    navigatorOpen,
    leaveConfirmOpen,
    cancelAutoAdvance,
  ]);

  const handleFlag = useCallback((): void => {
    const flagged = session.flaggedIds.includes(currentQuestion.id);
    dispatch({ type: 'toggle-flag', questionId: currentQuestion.id });
    addToast(
      flagged ? 'Flag removed.' : `Question ${questionNumber} flagged. Find it in All questions.`,
    );
  }, [addToast, currentQuestion.id, dispatch, questionNumber, session.flaggedIds]);

  const requestSubmit = useCallback((): void => {
    const unanswered = getUnansweredQuestionNumbers(session);

    if (unanswered.length || session.flaggedIds.length) {
      setSubmitModalOpen(true);
      return;
    }

    void submitExam();
  }, [session, submitExam]);

  const answer = useCallback(
    (optionId: AnswerOption['id']): void => {
      dispatch({ type: 'answer', questionId: currentQuestion.id, optionId });
    },
    [currentQuestion.id, dispatch],
  );

  const handleNext = useCallback((): void => {
    cancelAutoAdvance();
    dispatch({ type: 'next' });
  }, [cancelAutoAdvance, dispatch]);

  const handleToggleAutoAdvance = useCallback(
    (value: boolean): void => {
      cancelAutoAdvance();
      dispatch({ type: 'set-auto-advance', value });
    },
    [cancelAutoAdvance, dispatch],
  );

  const handleToggleInstantFeedback = useCallback(
    (value: boolean): void => {
      cancelAutoAdvance();
      dispatch({ type: 'set-instant-feedback', value });
    },
    [cancelAutoAdvance, dispatch],
  );

  const handleActionFlag = useCallback((): void => {
    cancelAutoAdvance();
    handleFlag();
  }, [cancelAutoAdvance, handleFlag]);

  const handleOpenExitModal = useCallback((): void => {
    cancelAutoAdvance();
    setNavigatorOpen(false);
    setExitError('');
    setExitModalOpen(true);
  }, [cancelAutoAdvance]);

  const handleOpenNavigator = useCallback((): void => {
    cancelAutoAdvance();
    setNavigatorOpen(true);
  }, [cancelAutoAdvance]);

  const handleCloseNavigator = useCallback((): void => {
    setNavigatorOpen(false);
  }, []);

  const handleOpenShortcuts = useCallback((): void => setShortcutsOpen(true), []);

  const handleNavigatorSelect = useCallback(
    (index: number): void => {
      cancelAutoAdvance();
      dispatch({ type: 'go-to', index });
    },
    [cancelAutoAdvance, dispatch],
  );
  cancelAutoAdvanceRef.current = cancelAutoAdvance;
  handleFlagRef.current = handleFlag;
  requestSubmitRef.current = requestSubmit;

  useEffect(() => {
    document.documentElement.classList.add('exam-route-active');
    document.body.classList.add('exam-route-active');

    return () => {
      document.documentElement.classList.remove('exam-route-active');
      document.body.classList.remove('exam-route-active');
    };
  }, []);

  useEffect(() => {
    announcedTimerMilestonesRef.current.clear();
    setTimerAnnouncement('');
  }, [session.id, session.expiresAt]);

  useEffect(() => {
    if (remaining === null || remaining <= 0) {
      return;
    }

    const milestone = remaining <= 30 ? 30 : remaining <= 60 ? 60 : remaining <= 300 ? 300 : null;

    if (milestone === null || announcedTimerMilestonesRef.current.has(milestone)) {
      return;
    }

    announcedTimerMilestonesRef.current.add(milestone);
    setTimerAnnouncement(
      milestone === 300
        ? '5 minutes remaining'
        : milestone === 60
          ? '1 minute remaining'
          : '30 seconds remaining',
    );
  }, [remaining]);

  useEffect(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }

    if (
      !session.shouldAutoAdvance ||
      !session.autoAdvance ||
      session.currentIndex >= session.questionIds.length - 1
    ) {
      setAutoAdvanceActive(false);
      return undefined;
    }

    setAutoAdvanceActive(true);
    const timer = window.setTimeout(() => {
      setAutoAdvanceActive(false);
      autoAdvanceTimerRef.current = null;
      if (
        !document.querySelector('[role="dialog"], dialog[open]') &&
        sessionRef.current.phase !== 'complete'
      )
        dispatch({ type: 'next' });
      dispatch({ type: 'cancel-auto-advance' });
    }, session.autoAdvanceDurationMs);

    autoAdvanceTimerRef.current = timer;

    return () => window.clearTimeout(timer);
  }, [
    dispatch,
    session.currentIndex,
    session.autoAdvance,
    session.autoAdvanceDurationMs,
    session.questionIds.length,
    session.shouldAutoAdvance,
  ]);

  useEffect(() => {
    function syncAdvanceDuration(event: Event): void {
      if (event instanceof StorageEvent && event.key !== ADVANCE_DURATION_KEY) return;
      dispatch({
        type: 'set-auto-advance-duration',
        valueMs: readAdvanceDuration() * 1000,
      });
    }

    window.addEventListener('storage', syncAdvanceDuration);
    window.addEventListener('ns-learner-advance-duration-change', syncAdvanceDuration);

    return () => {
      window.removeEventListener('storage', syncAdvanceDuration);
      window.removeEventListener('ns-learner-advance-duration-change', syncAdvanceDuration);
    };
  }, [dispatch]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (
        event.defaultPrevented ||
        document.querySelector('[role="dialog"], dialog[open]') ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      // When the section break screen is visible, only Continue works.
      if (showSectionBreakRef.current) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          continueToSectionTwoRef.current();
        }
        return;
      }

      if (overlayOpenRef.current) {
        return;
      }

      const target = event.target;

      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        ((event.key === 'Enter' || event.key === ' ') &&
          target instanceof HTMLElement &&
          Boolean(target.closest('button, a, summary'))) ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }

      const activeSession = sessionRef.current;
      const activeQuestion = currentQuestionRef.current;

      if (/^[1-4]$/.test(event.key)) {
        if (remainingRef.current !== null && remainingRef.current <= 0) return;
        const optionIndex = Number(event.key) - 1;
        const optionId = activeSession.optionOrder[activeQuestion.id]?.[optionIndex];
        const alreadyLocked =
          activeSession.instantFeedback &&
          activeSession.answers[activeQuestion.id] !== undefined &&
          activeSession.phase === 'review';

        if (optionId && !alreadyLocked) {
          event.preventDefault();
          dispatchRef.current({ type: 'answer', questionId: activeQuestion.id, optionId });
        }
        return;
      }

      if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        cancelAutoAdvanceRef.current();
        handleFlagRef.current();
        return;
      }

      if (event.key === 'ArrowRight' || event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        cancelAutoAdvanceRef.current();
        if (activeSession.currentIndex >= activeSession.questionIds.length - 1) {
          requestSubmitRef.current();
        } else {
          dispatchRef.current({ type: 'next' });
        }
        return;
      }

      if (event.key === 'ArrowLeft' || event.key === 'p' || event.key === 'P') {
        event.preventDefault();
        cancelAutoAdvanceRef.current();
        dispatchRef.current({ type: 'previous' });
        return;
      }

      if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen(true);
        return;
      }

      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        cancelAutoAdvanceRef.current();
        if (activeSession.currentIndex >= activeSession.questionIds.length - 1) {
          requestSubmitRef.current();
        } else {
          dispatchRef.current({ type: 'next' });
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  function confirmSubmit(): void {
    setSubmitModalOpen(false);
    void submitExam();
  }

  function exitExam(saveProgress: boolean): void {
    if (submittingRef.current || sessionRef.current.phase === 'complete') return;
    submittingRef.current = true;
    setExitError('');
    try {
      const current = sessionRef.current;
      if (saveProgress) {
        if (!saveSessionForMode({ ...current, shouldAutoAdvance: false })) {
          throw new Error('Storage unavailable');
        }
      } else {
        clearSessionForMode(current.mode);
      }
      router.push(saveProgress ? '/?savedProgress=1' : '/');
    } catch {
      submittingRef.current = false;
      setExitError(
        saveProgress
          ? 'Your progress could not be saved. Keep this tab open and try again.'
          : 'This attempt could not be removed. Keep this tab open and try again.',
      );
    }
  }

  function continueToSectionTwo(): void {
    dispatch({ type: 'dismiss-section-break' });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>): void {
    if (event.pointerType !== 'touch' || document.querySelector('[role="dialog"], dialog[open]')) {
      pointerStartX.current = null;
      pointerStartY.current = null;
      return;
    }

    const target = event.target;
    if (!(target instanceof Element) || target.closest(SWIPE_INTERACTIVE_SELECTOR)) {
      pointerStartX.current = null;
      pointerStartY.current = null;
      return;
    }

    pointerStartX.current = event.clientX;
    pointerStartY.current = event.clientY;
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>): void {
    if (
      event.pointerType !== 'touch' ||
      document.querySelector('[role="dialog"], dialog[open]') ||
      pointerStartX.current === null ||
      pointerStartY.current === null
    ) {
      pointerStartX.current = null;
      pointerStartY.current = null;
      return;
    }

    const horizontalDelta = event.clientX - pointerStartX.current;
    const verticalDelta = Math.abs(event.clientY - pointerStartY.current);
    pointerStartX.current = null;
    pointerStartY.current = null;

    if (Math.abs(horizontalDelta) < Math.max(70, 1.5 * verticalDelta)) {
      return;
    }

    cancelAutoAdvance();
    if (horizontalDelta < 0 && isLastQuestion) {
      requestSubmit();
      return;
    }

    dispatch({ type: horizontalDelta < 0 ? 'next' : 'previous' });
  }

  function handlePointerCancel(): void {
    pointerStartX.current = null;
    pointerStartY.current = null;
  }

  const unansweredNumbers = useMemo(
    () => (submitModalOpen ? getUnansweredQuestionNumbers(session) : []),
    [submitModalOpen, session],
  );
  const partOneUnanswered = session.questionIds
    .slice(0, 20)
    .filter((id) => !session.answers[id]).length;
  const timed = session.expiresAt !== null;

  return (
    <section
      className="exam-layout"
      data-testid="exam-shell"
      onPointerDown={handlePointerDown}
      onPointerCancel={handlePointerCancel}
      onPointerUp={handlePointerUp}
    >
      <ExamTopBar
        answered={answeredShown}
        flaggedCount={flaggedCount}
        modeLabel={modeLabel}
        onExit={handleOpenExitModal}
        onOpenNavigator={handleOpenNavigator}
        part={part}
        questionNumber={questionNumber}
        remaining={remaining}
        totalQuestions={totalShown}
      />

      <div className="exam-main">
        {resultSaveError ? (
          <div className="exam-alert" role="alert">
            <p>{resultSaveError}</p>
            <Button onClick={() => void submitExam(remaining !== null && remaining <= 0)}>
              Try saving again
            </Button>
          </div>
        ) : null}
        {saveFailed ? (
          <p className="exam-alert" role="alert">
            Your answers aren&apos;t being saved in this browser. Keep this tab open until you
            finish.
          </p>
        ) : null}
        {showSectionBreak ? (
          <section className="section-break" role="status">
            <p className="section-break__eyebrow">Part 1 done</p>
            <h1>
              Road rules: {sectionOneScore?.correct ?? 0} of {sectionOneScore?.total ?? 20}
            </h1>
            <p>
              {(sectionOneScore?.correct ?? 0) >= 16
                ? 'That would pass this part (16 needed).'
                : 'This part needs 16 to pass. Keep going; the signs part is marked separately.'}
            </p>
            <p>Part 2 has 20 road sign questions. Its 30-minute timer has started.</p>
            <Button size="lg" onClick={continueToSectionTwo}>
              Start road signs
            </Button>
          </section>
        ) : (
          <ExamCard
            locked={remaining !== null && remaining <= 0}
            instantFeedback={session.instantFeedback}
            onAnswer={answer}
            priorStat={priorProgress.questions[currentQuestion.id]}
            question={currentQuestion}
            session={session}
          />
        )}
      </div>

      {showSectionBreak ? null : (
        <ExamActionBar
          autoAdvance={session.autoAdvance}
          autoAdvanceActive={autoAdvanceActive}
          autoAdvanceDurationMs={session.autoAdvanceDurationMs}
          flagged={currentQuestionFlagged}
          instantFeedback={session.instantFeedback}
          isLast={isLastQuestion}
          questionId={currentQuestion.id}
          onOpenSettings={cancelAutoAdvance}
          onOpenShortcuts={handleOpenShortcuts}
          onFlag={handleActionFlag}
          onNext={handleNext}
          onSaveReview={cancelAutoAdvance}
          onSubmit={requestSubmit}
          onToggleAutoAdvance={handleToggleAutoAdvance}
          onToggleInstantFeedback={handleToggleInstantFeedback}
        />
      )}

      <NavigatorDrawer
        modeLabel={modeLabel}
        onClose={handleCloseNavigator}
        onRequestExit={handleOpenExitModal}
        onRequestSubmit={() => {
          setNavigatorOpen(false);
          requestSubmit();
        }}
        onSelect={handleNavigatorSelect}
        open={navigatorOpen}
        progress={progress}
        questionsById={questionsById}
        session={session}
      />

      <div className="sr-only" aria-live="polite">
        {timerAnnouncement}
      </div>

      {submitModalOpen ? (
        <Modal title="Finish now?" onClose={() => setSubmitModalOpen(false)}>
          <div className="modal__body">
            <p>
              {[
                unansweredNumbers.length
                  ? `${unansweredNumbers.length} ${unansweredNumbers.length === 1 ? 'question is' : 'questions are'} unanswered and will be marked wrong.`
                  : '',
                flaggedCount
                  ? `${flaggedCount} ${flaggedCount === 1 ? 'question is' : 'questions are'} flagged.`
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
            {unansweredNumbers.length ? (
              <p className="modal__muted">
                Unanswered: {unansweredNumbers.slice(0, 12).join(', ')}
                {unansweredNumbers.length > 12 ? '…' : ''}
              </p>
            ) : null}
          </div>
          <footer className="modal__footer">
            <Button tone="secondary" onClick={() => setSubmitModalOpen(false)}>
              Keep going
            </Button>
            <Button onClick={confirmSubmit} disabled={submitting}>
              Finish
            </Button>
          </footer>
        </Modal>
      ) : null}

      {state.pendingSectionIndex !== undefined ? (
        <Modal title="Start road signs?" onClose={() => dispatch({ type: 'cancel-section' })}>
          <div className="modal__body">
            <p>
              Once you start part 2 you can&apos;t go back to road rules.
              {partOneUnanswered
                ? ` ${partOneUnanswered} road rules ${partOneUnanswered === 1 ? 'question is' : 'questions are'} unanswered.`
                : ''}{' '}
              Part 2 has its own 30 minutes.
            </p>
          </div>
          <footer className="modal__footer">
            <Button tone="secondary" onClick={() => dispatch({ type: 'cancel-section' })}>
              Stay on road rules
            </Button>
            <Button
              onClick={() => {
                setNavigatorOpen(false);
                dispatch({ type: 'confirm-section' });
              }}
            >
              Start road signs
            </Button>
          </footer>
        </Modal>
      ) : null}

      {exitModalOpen ? (
        <Modal title="Leave this attempt?" onClose={() => setExitModalOpen(false)}>
          <div className="modal__body">
            <p>
              Save it to pick up where you left off from the home page.
              {timed ? ' The timer keeps running while you are away, as in the real test.' : ''}
            </p>
            {exitError ? (
              <p className="modal__error" role="alert">
                {exitError}
              </p>
            ) : null}
          </div>
          <footer className="modal__footer modal__footer--stacked">
            <Button onClick={() => exitExam(true)}>Save and leave</Button>
            <Button tone="secondary" onClick={() => setExitModalOpen(false)}>
              Keep going
            </Button>
            <Button tone="danger-quiet" onClick={() => exitExam(false)}>
              Discard this attempt
            </Button>
          </footer>
        </Modal>
      ) : null}

      {shortcutsOpen ? (
        <Modal title="Keyboard shortcuts" onClose={() => setShortcutsOpen(false)}>
          <div className="modal__body">
            <ShortcutList />
          </div>
        </Modal>
      ) : null}

      <ConfirmDialog
        open={leaveConfirmOpen}
        title="Leave this attempt?"
        description="Your answers are saved in this browser. You can pick up where you left off from the home page."
        confirmLabel="Leave"
        cancelLabel="Stay"
        tone="primary"
        onCancel={() => setLeaveConfirmOpen(false)}
        onConfirm={continueBlockedNavigation}
      />

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </section>
  );
}
