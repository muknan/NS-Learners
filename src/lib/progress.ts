import { z } from 'zod';
import { getQuestionById, questions } from '@/lib/questions';
import { readCompletedSession, readHistory, readHistorySession } from '@/lib/storage';
import type { AnswerOption, ExamSession, QuestionCategory } from '@/types/exam';

/**
 * Per-question practice memory. Every completed attempt (any mode) is recorded once.
 * `rounds` counts completed attempts that contained questions of each category, so
 * "how long since this question appeared" can be measured in attempts, not only days.
 */
export const PROGRESS_KEY = 'nsLearner.progress.v1';
export const PROGRESS_CHANGE_EVENT = 'nsLearner.progressChange';
/** Correct answers in a row that count a question as mastered. */
export const MASTERED_STREAK = 3;
const COUNTED_LIMIT = 400;

const answerId = z.enum(['a', 'b', 'c', 'd']);
const statSchema = z.object({
  seen: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  wrong: z.number().int().nonnegative(),
  streak: z.number().int().nonnegative(),
  lastSeenAt: z.number().finite(),
  lastSeenRound: z.number().int().nonnegative(),
  lastWrongAt: z.number().finite().nullable(),
  lastWrongAnswer: answerId.nullable(),
});
const storeSchema = z.object({
  version: z.literal(1),
  rounds: z.object({
    rules: z.number().int().nonnegative(),
    signs: z.number().int().nonnegative(),
  }),
  questions: z.record(statSchema),
  counted: z.array(z.string()),
});

export type QuestionStat = z.infer<typeof statSchema>;
export type ProgressStore = z.infer<typeof storeSchema>;

export function emptyProgress(): ProgressStore {
  return { version: 1, rounds: { rules: 0, signs: 0 }, questions: {}, counted: [] };
}

/** Adds one completed attempt to the store. Returns false when it was already counted. */
export function recordSession(store: ProgressStore, session: ExamSession): boolean {
  if (session.phase !== 'complete' || store.counted.includes(session.id)) return false;
  const when = session.completedAt ?? session.startedAt;
  const answered = session.questionIds.flatMap((id) => {
    const question = getQuestionById(id);
    const answer = session.answers[id];
    return question && answer ? [{ question, answer }] : [];
  });
  const categories = new Set<QuestionCategory>(answered.map((item) => item.question.category));
  for (const category of categories) store.rounds[category] += 1;

  for (const { question, answer } of answered) {
    const previous = store.questions[question.id];
    const isCorrect = answer === question.correctId;
    store.questions[question.id] = {
      seen: (previous?.seen ?? 0) + 1,
      correct: (previous?.correct ?? 0) + (isCorrect ? 1 : 0),
      wrong: (previous?.wrong ?? 0) + (isCorrect ? 0 : 1),
      streak: isCorrect ? (previous?.streak ?? 0) + 1 : 0,
      lastSeenAt: Math.max(previous?.lastSeenAt ?? 0, when),
      lastSeenRound: store.rounds[question.category],
      lastWrongAt: isCorrect ? (previous?.lastWrongAt ?? null) : when,
      lastWrongAnswer: isCorrect ? (previous?.lastWrongAnswer ?? null) : answer,
    };
  }
  store.counted.push(session.id);
  if (store.counted.length > COUNTED_LIMIT)
    store.counted.splice(0, store.counted.length - COUNTED_LIMIT);
  return true;
}

/** Reads the store. A missing store is built from saved history; an unreadable one is set aside. */
export function readProgress(): ProgressStore {
  const storage = getStorage();
  if (!storage) return emptyProgress();
  let raw: string | null = null;
  try {
    raw = storage.getItem(PROGRESS_KEY);
  } catch {
    return emptyProgress();
  }
  if (raw === null) return importHistory(emptyProgress());
  try {
    return storeSchema.parse(JSON.parse(raw));
  } catch {
    try {
      storage.setItem(`${PROGRESS_KEY}.unreadable`, raw);
    } catch {
      // Keeping a copy is best-effort; practice continues with a fresh store.
    }
    return emptyProgress();
  }
}

export function writeProgress(store: ProgressStore): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(store));
  } catch {
    return false;
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PROGRESS_CHANGE_EVENT));
  return true;
}

/** Records a finished attempt. Safe to call twice for the same attempt. */
export function recordCompletedSession(session: ExamSession): boolean {
  const store = readProgress();
  recordSession(store, session);
  return writeProgress(store);
}

export function resetProgress(): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    // Keep the ledger of counted attempts so saved history isn't imported again.
    const counted = readProgress().counted;
    storage.setItem(PROGRESS_KEY, JSON.stringify({ ...emptyProgress(), counted }));
  } catch {
    return false;
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PROGRESS_CHANGE_EVENT));
  return true;
}

function importHistory(store: ProgressStore): ProgressStore {
  const sessions = readHistory()
    .flatMap((entry) => {
      const session = readHistorySession(entry.id);
      return session ? [session] : [];
    })
    .concat(readCompletedSession() ?? [])
    .sort((a, b) => (a.completedAt ?? 0) - (b.completedAt ?? 0));
  for (const session of sessions) recordSession(store, session);
  return store;
}

export interface CategorySummary {
  total: number;
  seen: number;
  mastered: number;
  /** Got it wrong the last time it was answered. */
  toFix: number;
  /** Share of answers that were right, over every recorded answer. */
  accuracy: number | null;
}

export function summarize(
  store: ProgressStore,
  filter: (questionId: string) => boolean = () => true,
): CategorySummary {
  let total = 0;
  let seen = 0;
  let mastered = 0;
  let toFix = 0;
  let right = 0;
  let answers = 0;
  for (const question of questions) {
    if (!filter(question.id)) continue;
    total += 1;
    const stat = store.questions[question.id];
    if (!stat) continue;
    seen += 1;
    if (stat.streak >= MASTERED_STREAK) mastered += 1;
    if (stat.streak === 0 && stat.wrong > 0) toFix += 1;
    right += stat.correct;
    answers += stat.seen;
  }
  return {
    total,
    seen,
    mastered,
    toFix,
    accuracy: answers ? Math.round((right / answers) * 100) : null,
  };
}

/** Answers needed in a part before an estimated score is shown. */
export const ESTIMATE_MIN_ANSWERS = 20;

/**
 * Likely score out of 20 on a part, if the test were taken now. Each question counts with a
 * smoothed share of right answers; recent answers weigh more (a streak), and questions not
 * yet seen count at the learner's own average for that part. Null until there's enough data.
 */
export function estimatePartScore(store: ProgressStore, category: QuestionCategory): number | null {
  const pool = questions.filter((question) => question.category === category);
  const stats = pool.map((question) => store.questions[question.id]);
  const answers = stats.reduce((sum, stat) => sum + (stat?.seen ?? 0), 0);
  if (answers < ESTIMATE_MIN_ANSWERS) return null;
  const right = stats.reduce((sum, stat) => sum + (stat?.correct ?? 0), 0);
  const average = right / answers;
  const chance = stats.map((stat) => {
    if (!stat) return average;
    const smoothed = (stat.correct + 1) / (stat.seen + 2);
    const recent = stat.streak >= 2 ? 0.95 : stat.streak === 1 ? 0.75 : 0.3;
    return (smoothed + recent) / 2;
  });
  const mean = chance.reduce((sum, value) => sum + value, 0) / chance.length;
  return Math.round(mean * 20);
}

/** How many answers have been recorded in one part. */
export function answersIn(store: ProgressStore, category: QuestionCategory): number {
  return questions
    .filter((question) => question.category === category)
    .reduce((sum, question) => sum + (store.questions[question.id]?.seen ?? 0), 0);
}

export function isCategory(category: QuestionCategory) {
  return (questionId: string) => getQuestionById(questionId)?.category === category;
}

export type LastWrongAnswer = AnswerOption['id'] | null;

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
