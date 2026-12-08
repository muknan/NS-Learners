import type { AnswerOption, ExamSession, ExamSettings, HistoryEntry } from '@/types/exam';
import { normalizeSettings } from '@/lib/session';
import { EXAM_MODES, normalizeModeId } from '@/lib/modes';
import { getQuestionById } from '@/lib/questions';

export const CURRENT_SESSION_KEY = 'nsLearner.currentSession';
export const COMPLETED_SESSION_KEY = 'nsLearner.completedSession';
export const SETTINGS_KEY = 'nsLearner.settings';
export const HISTORY_KEY = 'ns-learner-scores';
export const THEME_KEY = 'nsLearner.theme';
export const KEYBOARD_HINT_KEY = 'nsLearner.keyboardHintSeen';
export const ADVANCE_DURATION_KEY = 'ns-learner-advance-duration';
export const RETAKE_QUESTIONS_KEY = 'ns-retake-questions';
export const SESSION_CHANGE_EVENT = 'nsLearner.sessionChange';

const HISTORY_LIMIT = 10;
const DEFAULT_ADVANCE_DURATION = 3;

export function localGet<T>(key: string, fallback: T): T {
  const value = readJson(key, 'local');
  return value === null ? fallback : (value as T);
}

export function localSet(key: string, value: unknown): void {
  writeJson(key, value, 'local');
}

export function sessionGet<T>(key: string, fallback: T): T {
  const value = readJson(key, 'session');
  return value === null ? fallback : (value as T);
}

export function sessionSet(key: string, value: unknown): void {
  writeJson(key, value, 'session');
}

export function readSettings(): ExamSettings {
  return normalizeSettings(readJson(SETTINGS_KEY, 'local'));
}

export function saveSettings(settings: ExamSettings): void {
  writeJson(SETTINGS_KEY, settings, 'local');
}

export function readAdvanceDuration(): number {
  const storage = getStorage('local');

  if (!storage) {
    return DEFAULT_ADVANCE_DURATION;
  }

  try {
    return normalizeAdvanceDuration(storage.getItem(ADVANCE_DURATION_KEY));
  } catch {
    return DEFAULT_ADVANCE_DURATION;
  }
}

export function saveAdvanceDuration(value: number): boolean {
  try {
    const storage = getStorage('local');
    if (!storage) return false;
    storage.setItem(ADVANCE_DURATION_KEY, String(normalizeAdvanceDuration(value)));
    return true;
  } catch {
    return false;
  }
}

export const ROUND_SIZE_KEY = 'nsLearner.roundSize';
export const ROUND_SIZES = [10, 20] as const;
export type RoundSize = (typeof ROUND_SIZES)[number];

export function readRoundSize(): RoundSize {
  try {
    return getStorage('local')?.getItem(ROUND_SIZE_KEY) === '20' ? 20 : 10;
  } catch {
    return 10;
  }
}

export function saveRoundSize(size: RoundSize): boolean {
  try {
    const storage = getStorage('local');
    if (!storage) return false;
    storage.setItem(ROUND_SIZE_KEY, String(size));
    notifySessionChange();
    return true;
  } catch {
    return false;
  }
}

/**
 * Runs `task` holding a named Web Lock when the browser has them, so two tabs can't write
 * the same data at once. Browsers without Web Locks (older Safari, some in-app browsers)
 * run it directly instead of failing.
 */
export async function withLock<T>(name: string, task: () => T | Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(name, async () => task());
  }
  return task();
}

export function readCurrentSession(): ExamSession | null {
  return normalizeSession(readJson(CURRENT_SESSION_KEY, 'local'));
}

export function saveCurrentSession(session: ExamSession): boolean {
  const saved = writeJson(getModeSessionKey(session.mode), session, 'local');
  writeJson(CURRENT_SESSION_KEY, session, 'local');
  notifySessionChange();
  return saved;
}

export function clearCurrentSession(): void {
  getStorage('local')?.removeItem(CURRENT_SESSION_KEY);
  notifySessionChange();
}

export function readSessionForMode(modeId: string): ExamSession | null {
  const session = normalizeSession(readJson(getModeSessionKey(modeId), 'local'));
  if (!session || session.mode !== modeId || session.phase === 'complete') {
    return null;
  }
  return session;
}

export function readAllActiveSessions(): ExamSession[] {
  return [...Object.keys(EXAM_MODES), 'retake']
    .map((mode) => readSessionForMode(mode))
    .filter((session): session is ExamSession => session !== null);
}

export function saveSessionForMode(session: ExamSession): boolean {
  const saved = writeJson(getModeSessionKey(session.mode), session, 'local');
  notifySessionChange();
  return saved;
}

export function clearSessionForMode(modeId: string): void {
  const modeSession = readSessionForMode(modeId);
  const currentSession = readCurrentSession();

  getStorage('local')?.removeItem(getModeSessionKey(modeId));

  if (modeSession && currentSession?.id === modeSession.id) {
    getStorage('local')?.removeItem(CURRENT_SESSION_KEY);
  }

  notifySessionChange();
}

export function readCompletedSession(): ExamSession | null {
  return normalizeSession(readJson(COMPLETED_SESSION_KEY, 'local'));
}

export function saveCompletedSession(session: ExamSession): boolean {
  return writeJson(COMPLETED_SESSION_KEY, session, 'local');
}

export function readHistory(): HistoryEntry[] {
  const value = readJson(HISTORY_KEY, 'local');

  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(isHistoryEntry).slice(0, HISTORY_LIMIT);
}

export function readHistorySession(id: string): ExamSession | null {
  const history = readHistory();
  const entry = history.find((h) => h.id === id);
  if (!entry?.session) return null;
  return normalizeSession(entry.session);
}

export function saveHistory(entry: HistoryEntry): boolean {
  const history = readHistory().filter((item) => item.id !== entry.id);
  const saved = writeJson(HISTORY_KEY, [entry, ...history].slice(0, HISTORY_LIMIT), 'local');
  notifySessionChange();
  return saved;
}

export function clearHistory(): boolean {
  try {
    const storage = getStorage('local');
    if (!storage) return false;
    storage.removeItem(HISTORY_KEY);
    notifySessionChange();
    return true;
  } catch {
    return false;
  }
}

export function readBooleanFlag(key: string): boolean {
  try {
    return getStorage('local')?.getItem(key) === 'true';
  } catch {
    return false;
  }
}

export function saveBooleanFlag(key: string, value: boolean): void {
  try {
    getStorage('local')?.setItem(key, String(value));
  } catch {
    // Storage persistence is best-effort only.
  }
}

/** Removes a flag from localStorage. */
export function clearLocalFlag(key: string): void {
  try {
    getStorage('local')?.removeItem(key);
  } catch {
    // Storage persistence is best-effort only.
  }
}

function readJson(key: string, storageType: 'local' | 'session'): unknown {
  const storage = getStorage(storageType);

  if (!storage) {
    return null;
  }

  try {
    return JSON.parse(storage.getItem(key) ?? 'null') as unknown;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown, storageType: 'local' | 'session'): boolean {
  const storage = getStorage(storageType);

  if (!storage) {
    return false;
  }

  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function notifySessionChange(): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(new Event(SESSION_CHANGE_EVENT));
}

function getStorage(type: 'local' | 'session'): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return type === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function getModeSessionKey(modeId: string): string {
  return `ns-exam-session-${modeId}`;
}

function normalizeSession(value: unknown): ExamSession | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Partial<ExamSession>;

  if (
    (candidate.version !== undefined && candidate.version !== 2) ||
    (candidate.mode !== undefined &&
      candidate.mode !== 'retake' &&
      !Object.hasOwn(EXAM_MODES, candidate.mode)) ||
    typeof candidate.id !== 'string' ||
    !Array.isArray(candidate.questionIds) ||
    typeof candidate.currentIndex !== 'number' ||
    !candidate.answers ||
    Array.isArray(candidate.answers) ||
    typeof candidate.answers !== 'object' ||
    !candidate.optionOrder ||
    Array.isArray(candidate.optionOrder) ||
    typeof candidate.optionOrder !== 'object'
  ) {
    return null;
  }

  const ids = candidate.questionIds;
  if (
    !ids.length ||
    new Set(ids).size !== ids.length ||
    !Number.isInteger(candidate.currentIndex) ||
    candidate.currentIndex < 0 ||
    candidate.currentIndex >= ids.length ||
    ids.some((id) => {
      if (typeof id !== 'string' || !getQuestionById(id)) return true;
      const order = candidate.optionOrder?.[id];
      return (
        !Array.isArray(order) ||
        order.length !== 4 ||
        new Set(order).size !== 4 ||
        order.some((option) => !['a', 'b', 'c', 'd'].includes(option))
      );
    }) ||
    Object.entries(candidate.answers).some(
      ([id, answer]) => !ids.includes(id) || !['a', 'b', 'c', 'd'].includes(answer),
    ) ||
    !Number.isFinite(candidate.startedAt) ||
    (candidate.sectionTwoStartedAt != null &&
      (!Number.isFinite(candidate.sectionTwoStartedAt) || candidate.currentIndex < 20)) ||
    (candidate.expiresAt != null && !Number.isFinite(candidate.expiresAt)) ||
    (candidate.completedAt != null && !Number.isFinite(candidate.completedAt))
  )
    return null;

  const mode = candidate.mode === 'retake' ? 'retake' : normalizeModeId(candidate.mode);
  const sectionTwoStartedAt =
    mode === 'full-test' && candidate.currentIndex >= 20
      ? (candidate.sectionTwoStartedAt ??
        (candidate.version === undefined && candidate.expiresAt != null
          ? candidate.expiresAt - 30 * 60000
          : candidate.startedAt!))
      : null;
  return {
    version: 2,
    sectionTwoStartedAt,
    sectionBreakSeen: candidate.sectionBreakSeen === true,
    id: candidate.id,
    phase:
      candidate.phase === 'in-progress' ||
      candidate.phase === 'review' ||
      candidate.phase === 'complete'
        ? candidate.phase
        : 'in-progress',
    source: candidate.source === 'missed' ? 'missed' : 'full',
    mode,
    ...(typeof candidate.title === 'string' && candidate.title.trim()
      ? { title: candidate.title.slice(0, 80) }
      : {}),
    ...(candidate.pickReasons && typeof candidate.pickReasons === 'object'
      ? { pickReasons: normalizeReasons(candidate.pickReasons, ids) }
      : {}),
    questionIds: candidate.questionIds.filter((id): id is string => typeof id === 'string'),
    optionOrder: normalizeStringRecord(candidate.optionOrder),
    currentIndex: candidate.currentIndex,
    answers: normalizeAnswers(candidate.answers),
    flaggedIds: Array.isArray(candidate.flaggedIds)
      ? [
          ...new Set(
            candidate.flaggedIds.filter(
              (id): id is string => typeof id === 'string' && ids.includes(id),
            ),
          ),
        ]
      : [],
    instantFeedback:
      typeof candidate.instantFeedback === 'boolean'
        ? candidate.instantFeedback
        : (normalizeSettings(candidate.settings).instantFeedback ?? false),
    autoAdvance:
      typeof candidate.autoAdvance === 'boolean'
        ? candidate.autoAdvance
        : normalizeSettings(candidate.settings).autoAdvance,
    previousAutoAdvance:
      typeof candidate.previousAutoAdvance === 'boolean'
        ? candidate.previousAutoAdvance
        : normalizeSettings(candidate.settings).autoAdvance,
    autoAdvanceDurationMs: normalizeAdvanceDurationMs(candidate.autoAdvanceDurationMs),
    autoAdvancedIds: Array.isArray(candidate.autoAdvancedIds)
      ? candidate.autoAdvancedIds.filter((id): id is string => typeof id === 'string')
      : [],
    shouldAutoAdvance: false,
    settings: normalizeSettings(candidate.settings),
    startedAt: typeof candidate.startedAt === 'number' ? candidate.startedAt : Date.now(),
    expiresAt:
      mode === 'full-test' && candidate.phase !== 'complete'
        ? Math.min(
            candidate.expiresAt ?? Infinity,
            (sectionTwoStartedAt ?? candidate.startedAt!) + 30 * 60000,
          )
        : (candidate.expiresAt ?? null),
    completedAt: typeof candidate.completedAt === 'number' ? candidate.completedAt : null,
  };
}

function normalizeReasons(
  value: object,
  ids: readonly string[],
): NonNullable<ExamSession['pickReasons']> {
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, 'missed' | 'new' | 'refresh' | 'extra'] =>
        ids.includes(entry[0]) && ['missed', 'new', 'refresh', 'extra'].includes(entry[1]),
    ),
  );
}

function normalizeAdvanceDuration(value: unknown): number {
  if (value === null || value === undefined || value === '') return DEFAULT_ADVANCE_DURATION;
  const numeric = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(numeric)) {
    return DEFAULT_ADVANCE_DURATION;
  }

  return Math.min(8, Math.max(2, Math.round(numeric * 2) / 2));
}

function normalizeAdvanceDurationMs(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(numeric)) {
    return DEFAULT_ADVANCE_DURATION * 1000;
  }

  return normalizeAdvanceDuration(numeric / 1000) * 1000;
}

function normalizeAnswers(value: object): Record<string, AnswerOption['id']> {
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, AnswerOption['id']] =>
        typeof entry[0] === 'string' &&
        (entry[1] === 'a' || entry[1] === 'b' || entry[1] === 'c' || entry[1] === 'd'),
    ),
  );
}

function normalizeStringRecord(value: object): Record<string, AnswerOption['id'][]> {
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, optionIds]) => {
      if (!Array.isArray(optionIds)) {
        return [];
      }

      return [
        [
          key,
          optionIds.filter(
            (id): id is AnswerOption['id'] => id === 'a' || id === 'b' || id === 'c' || id === 'd',
          ),
        ],
      ];
    }),
  );
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const item = value as Partial<HistoryEntry>;
  return (
    typeof item.id === 'string' &&
    typeof item.completedAt === 'number' &&
    typeof item.correct === 'number' &&
    typeof item.total === 'number' &&
    typeof item.percentage === 'number' &&
    (typeof item.passed === 'boolean' || item.passed === null)
  );
}
