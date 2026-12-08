import type { ProgressStore, QuestionStat } from '@/lib/progress';
import type { Question, QuestionCategory } from '@/types/exam';

/** Why a question was picked for a practice round. Shown to the learner. */
export type PickReason = 'missed' | 'new' | 'refresh' | 'extra';

/**
 * Spacing by correct answers in a row: after a streak of N, a question is due again once
 * ROUND_GAP[N] attempts of its category have passed, or DAY_GAP[N] days, whichever is first.
 */
const ROUND_GAP = [1, 2, 4, 7, 12, 20] as const;
const DAY_GAP = [0, 1, 3, 7, 21, 45] as const;
const DAY_MS = 24 * 60 * 60 * 1000;
/** At most this share of a round is questions missed before, so every round still moves forward. */
const MISSED_SHARE = 0.5;
/** This share of a round is kept for overdue refreshers whenever some are due. */
const REFRESH_SHARE = 0.2;

export interface Round {
  ids: string[];
  reasons: Record<string, PickReason>;
}

interface PickOptions {
  pool: readonly Question[];
  progress: ProgressStore;
  size: number;
  now?: number;
  random?: () => number;
}

/** Picks a practice round. A pool with both categories is split evenly between them. */
export function pickRound({
  pool,
  progress,
  size,
  now = Date.now(),
  random = Math.random,
}: PickOptions): Round {
  const categories = (['rules', 'signs'] as const).filter((category) =>
    pool.some((question) => question.category === category),
  );
  if (categories.length < 2) {
    return pickFromCategory(pool, progress, size, now, random);
  }
  const rules = pool.filter((question) => question.category === 'rules');
  const signs = pool.filter((question) => question.category === 'signs');
  const rulesSize = Math.min(rules.length, Math.ceil(size / 2));
  const signsSize = Math.min(signs.length, size - rulesSize);
  const first = pickFromCategory(rules, progress, rulesSize, now, random);
  const second = pickFromCategory(signs, progress, signsSize, now, random);
  return {
    ids: shuffleWith([...first.ids, ...second.ids], random),
    reasons: { ...first.reasons, ...second.reasons },
  };
}

function pickFromCategory(
  pool: readonly Question[],
  progress: ProgressStore,
  size: number,
  now: number,
  random: () => number,
): Round {
  const target = Math.min(size, pool.length);
  const missed: { question: Question; score: number }[] = [];
  const unseen: Question[] = [];
  const due: { question: Question; score: number }[] = [];
  const rest: { question: Question; lastSeenAt: number }[] = [];

  for (const question of pool) {
    const stat = progress.questions[question.id];
    if (!stat) {
      unseen.push(question);
      continue;
    }
    if (isStillMissed(stat)) {
      missed.push({
        question,
        score: missedScore(stat, gapRounds(stat, progress, question.category)),
      });
      continue;
    }
    const overdue = overdueRatio(stat, gapRounds(stat, progress, question.category), now);
    if (overdue >= 1) due.push({ question, score: overdue });
    else rest.push({ question, lastSeenAt: stat.lastSeenAt });
  }

  // Small random jitter keeps equal scores from always coming back in the same order.
  missed.sort((a, b) => b.score - a.score || random() - 0.5);
  due.sort((a, b) => b.score - a.score || random() - 0.5);
  rest.sort((a, b) => a.lastSeenAt - b.lastSeenAt || random() - 0.5);
  const newOrder = spreadAcrossTopics(unseen, random);

  const picked: string[] = [];
  const reasons: Record<string, PickReason> = {};
  const take = (ids: readonly string[], reason: PickReason, limit: number) => {
    for (const id of ids) {
      if (picked.length >= target || limit <= 0) return;
      if (reasons[id]) continue;
      picked.push(id);
      reasons[id] = reason;
      limit -= 1;
    }
  };
  const missedIds = missed.map((item) => item.question.id);
  const dueIds = due.map((item) => item.question.id);

  take(missedIds, 'missed', Math.ceil(target * MISSED_SHARE));
  take(dueIds, 'refresh', dueIds.length ? Math.max(1, Math.round(target * REFRESH_SHARE)) : 0);
  take(
    newOrder.map((question) => question.id),
    'new',
    target,
  );
  take(dueIds, 'refresh', target);
  take(missedIds, 'missed', target);
  take(
    rest.map((item) => item.question.id),
    'extra',
    target,
  );

  return { ids: shuffleWith(picked, random), reasons };
}

/** Missed last time, or missed before and not yet right twice in a row since. */
export function isStillMissed(stat: QuestionStat): boolean {
  return stat.wrong > 0 && stat.streak < 2;
}

function missedScore(stat: QuestionStat, gap: number): number {
  return (stat.streak === 0 ? 10 : 0) + stat.wrong * 3 - stat.correct + Math.min(gap, 10) * 0.5;
}

function overdueRatio(stat: QuestionStat, gap: number, now: number): number {
  const level = Math.min(stat.streak, ROUND_GAP.length - 1);
  const byRounds = gap / ROUND_GAP[level]!;
  const dayGap = DAY_GAP[level]!;
  const byDays = dayGap ? (now - stat.lastSeenAt) / (dayGap * DAY_MS) : 0;
  return Math.max(byRounds, byDays);
}

function gapRounds(
  stat: QuestionStat,
  progress: ProgressStore,
  category: QuestionCategory,
): number {
  return Math.max(0, progress.rounds[category] - stat.lastSeenRound);
}

/** Orders new questions so a round covers many topics before repeating one. */
function spreadAcrossTopics(items: readonly Question[], random: () => number): Question[] {
  const byTopic = new Map<string, Question[]>();
  for (const question of shuffleWith(items, random)) {
    const list = byTopic.get(question.topic) ?? [];
    list.push(question);
    byTopic.set(question.topic, list);
  }
  const lists = shuffleWith([...byTopic.values()], random);
  const ordered: Question[] = [];
  for (let index = 0; ordered.length < items.length; index += 1) {
    for (const list of lists) {
      const question = list[index];
      if (question) ordered.push(question);
    }
  }
  return ordered;
}

export function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other]!, copy[index]!];
  }
  return copy;
}

export function reasonLabel(
  reason: PickReason | undefined,
  stat: QuestionStat | undefined,
): string {
  switch (reason) {
    case 'missed':
      return stat && stat.wrong > 1 ? `Missed ${stat.wrong} times before` : 'Missed before';
    case 'new':
      return 'New to you';
    case 'refresh':
      return 'Refresher';
    default:
      return '';
  }
}
