import { describe, expect, it } from 'vitest';
import { emptyProgress, recordSession, type ProgressStore } from '@/lib/progress';
import { questions } from '@/lib/questions';
import { pickRound } from '@/lib/selection';
import type { ExamSession } from '@/types/exam';

const rules = questions.filter((question) => question.category === 'rules');
const signs = questions.filter((question) => question.category === 'signs');

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function wrongOption(id: string): 'a' | 'b' | 'c' | 'd' {
  const question = questions.find((item) => item.id === id)!;
  return question.options.find((option) => option.id !== question.correctId)!.id;
}

function correctOption(id: string): 'a' | 'b' | 'c' | 'd' {
  return questions.find((item) => item.id === id)!.correctId;
}

let sessionNumber = 0;
/** Records a finished round where `wrong` ids were answered wrongly and the rest correctly. */
function finishRound(store: ProgressStore, ids: string[], wrong: string[] = [], at = Date.now()) {
  sessionNumber += 1;
  const session = {
    id: `s-${sessionNumber}`,
    phase: 'complete',
    questionIds: ids,
    answers: Object.fromEntries(
      ids.map((id) => [id, wrong.includes(id) ? wrongOption(id) : correctOption(id)]),
    ),
    startedAt: at,
    completedAt: at,
  } as unknown as ExamSession;
  expect(recordSession(store, session)).toBe(true);
}

describe('recordSession', () => {
  it('counts an attempt once and tracks streaks', () => {
    const store = emptyProgress();
    const [a, b] = [rules[0]!.id, rules[1]!.id];
    finishRound(store, [a, b], [b]);
    expect(store.rounds.rules).toBe(1);
    expect(store.questions[a]).toMatchObject({ seen: 1, correct: 1, streak: 1, lastSeenRound: 1 });
    expect(store.questions[b]).toMatchObject({ seen: 1, wrong: 1, streak: 0 });
    expect(store.questions[b]!.lastWrongAnswer).toBe(wrongOption(b));

    const again = { id: `s-${sessionNumber}`, phase: 'complete' } as unknown as ExamSession;
    expect(recordSession(store, again)).toBe(false);
    expect(store.rounds.rules).toBe(1);
  });

  it('a wrong answer resets the streak', () => {
    const store = emptyProgress();
    const id = rules[2]!.id;
    finishRound(store, [id]);
    finishRound(store, [id]);
    finishRound(store, [id], [id]);
    expect(store.questions[id]).toMatchObject({ seen: 3, correct: 2, wrong: 1, streak: 0 });
  });

  it('does not record unanswered questions', () => {
    const store = emptyProgress();
    const session = {
      id: 'unanswered',
      phase: 'complete',
      questionIds: [rules[0]!.id, rules[1]!.id],
      answers: { [rules[0]!.id]: correctOption(rules[0]!.id) },
      startedAt: 1,
      completedAt: 2,
    } as unknown as ExamSession;
    recordSession(store, session);
    expect(store.questions[rules[1]!.id]).toBeUndefined();
  });
});

describe('pickRound', () => {
  it('starts with new questions spread across topics', () => {
    const round = pickRound({
      pool: rules,
      progress: emptyProgress(),
      size: 10,
      random: seeded(1),
    });
    expect(round.ids).toHaveLength(10);
    expect(new Set(round.ids).size).toBe(10);
    expect(Object.values(round.reasons).every((reason) => reason === 'new')).toBe(true);
    const topics = new Set(round.ids.map((id) => rules.find((q) => q.id === id)!.topic));
    expect(topics.size).toBe(10);
  });

  it('second round brings back the misses and fills with unseen questions', () => {
    const store = emptyProgress();
    const first = pickRound({ pool: rules, progress: store, size: 10, random: seeded(2) });
    const missed = first.ids.slice(0, 3);
    finishRound(store, first.ids, missed);

    const second = pickRound({ pool: rules, progress: store, size: 10, random: seeded(3) });
    expect(second.ids).toEqual(expect.arrayContaining(missed));
    const others = second.ids.filter((id) => !missed.includes(id));
    expect(others).toHaveLength(7);
    for (const id of others) {
      expect(store.questions[id]).toBeUndefined();
      expect(second.reasons[id]).toBe('new');
    }
  });

  it('keeps misses to half a round so new material still comes in', () => {
    const store = emptyProgress();
    const ids = rules.slice(0, 10).map((question) => question.id);
    finishRound(store, ids, ids.slice(0, 8));
    const round = pickRound({ pool: rules, progress: store, size: 10, random: seeded(4) });
    expect(round.ids.filter((id) => round.reasons[id] === 'missed')).toHaveLength(5);
    expect(round.ids.filter((id) => round.reasons[id] === 'new')).toHaveLength(5);
  });

  it('on a later attempt puts often-missed first, then the longest-unseen questions', () => {
    const store = emptyProgress();
    const start = Date.UTC(2026, 0, 1);
    const all = rules.map((question) => question.id);
    // Attempt 1 sees 15 questions, all right. Attempts 2-4 see the rest; one question is
    // missed every time, another only once.
    const firstSeen = all.slice(0, 15);
    finishRound(store, firstSeen, [], start);
    const oftenMissed = all[20]!;
    const onceMissed = all[21]!;
    finishRound(store, all.slice(15, 30), [oftenMissed, onceMissed], start + 60_000);
    finishRound(store, all.slice(30, 45), [], start + 120_000);
    finishRound(store, [...all.slice(45), oftenMissed], [oftenMissed], start + 180_000);
    finishRound(store, [oftenMissed], [oftenMissed], start + 240_000);

    const round = pickRound({
      pool: rules,
      progress: store,
      size: 10,
      now: start + 300_000,
      random: seeded(5),
    });
    expect(round.reasons[oftenMissed]).toBe('missed');
    expect(round.reasons[onceMissed]).toBe('missed');
    const refreshers = round.ids.filter((id) => round.reasons[id] === 'refresh');
    expect(refreshers.length).toBe(8);
    // The 15 questions not seen since attempt 1 are the most overdue.
    for (const id of refreshers) expect(firstSeen).toContain(id);
    // Questions answered right in the latest attempts are not repeated yet.
    for (const id of all.slice(45)) {
      if (id !== oftenMissed) expect(round.ids).not.toContain(id);
    }
    expect(round.ids.length).toBe(10);
  });

  it('keeps room for overdue refreshers while unseen questions remain', () => {
    const store = emptyProgress();
    const all = rules.map((question) => question.id);
    finishRound(store, all.slice(0, 10));
    finishRound(store, all.slice(10, 20));
    finishRound(store, all.slice(20, 30));
    const round = pickRound({ pool: rules, progress: store, size: 10, random: seeded(9) });
    const refreshers = round.ids.filter((id) => round.reasons[id] === 'refresh');
    expect(refreshers).toHaveLength(2);
    for (const id of refreshers) expect(all.slice(0, 10)).toContain(id);
    expect(round.ids.filter((id) => round.reasons[id] === 'new')).toHaveLength(8);
  });

  it('prefers the most-missed questions when there are more misses than room', () => {
    const store = emptyProgress();
    const ids = rules.slice(0, 10).map((question) => question.id);
    const heavy = ids.slice(0, 3);
    finishRound(store, ids, ids.slice(0, 8));
    finishRound(store, heavy, heavy);
    finishRound(store, heavy, heavy);
    for (let seed = 10; seed < 20; seed += 1) {
      const round = pickRound({ pool: rules, progress: store, size: 10, random: seeded(seed) });
      expect(round.ids).toEqual(expect.arrayContaining(heavy));
    }
  });

  it('a missed question stays in the missed group until it is right twice in a row', () => {
    const store = emptyProgress();
    const id = rules[5]!.id;
    finishRound(store, [id], [id]);
    finishRound(store, [id]);
    const once = pickRound({ pool: rules, progress: store, size: 10, random: seeded(21) });
    expect(once.reasons[id]).toBe('missed');
    finishRound(store, [id]);
    const twice = pickRound({ pool: rules, progress: store, size: 10, random: seeded(22) });
    expect(twice.reasons[id]).not.toBe('missed');
  });

  it('splits a mixed round between rules and signs', () => {
    const round = pickRound({
      pool: questions,
      progress: emptyProgress(),
      size: 10,
      random: seeded(6),
    });
    const ruleCount = round.ids.filter((id) => rules.some((q) => q.id === id)).length;
    expect(ruleCount).toBe(5);
    expect(round.ids.filter((id) => signs.some((q) => q.id === id))).toHaveLength(5);
  });

  it('never returns more questions than the pool has', () => {
    const pool = rules.slice(0, 4);
    const round = pickRound({ pool, progress: emptyProgress(), size: 10, random: seeded(7) });
    expect(round.ids).toHaveLength(4);
  });

  it('once everything is mastered and recent, still fills the round', () => {
    const store = emptyProgress();
    const pool = rules.slice(0, 12);
    const ids = pool.map((question) => question.id);
    for (let index = 0; index < 4; index += 1) finishRound(store, ids);
    const round = pickRound({ pool, progress: store, size: 10, random: seeded(8) });
    expect(round.ids).toHaveLength(10);
  });
});
