import type { ModeId, QuestionFilter } from '@/types/exam';

export interface ExamModeConfig {
  id: ModeId;
  /** Name used in headings, history and the exam's top bar. */
  label: string;
  /** One line under the name on the home page. */
  description: string;
  filter: QuestionFilter;
  /** Fixed question count; null for a practice round (size from settings) or a given list. */
  questionCount: number | null;
  /** Practice rounds pick questions from the learner's history. */
  smartRound: boolean;
  defaultInstantFeedback: boolean;
  defaultAutoAdvance: boolean;
  /** Minutes per timed part; null when untimed. */
  partMinutes: number | null;
  sectionBreak: boolean;
  passMark: { perSection: number; sections: number } | null;
  /** Hidden modes keep old saved attempts and history readable but aren't offered any more. */
  hidden?: boolean;
}

export const EXAM_MODES: Record<Exclude<ModeId, 'retake'>, ExamModeConfig> = {
  'full-test': {
    id: 'full-test',
    label: 'Practice test',
    description: 'Both parts, timed, marked like the real test.',
    filter: 'all',
    questionCount: 40,
    smartRound: false,
    defaultInstantFeedback: false,
    defaultAutoAdvance: false,
    partMinutes: 30,
    sectionBreak: true,
    passMark: { perSection: 16, sections: 2 },
  },
  'rules-test': {
    id: 'rules-test',
    label: 'Road rules test',
    description: 'Just the rules part: 20 questions in 30 minutes.',
    filter: 'rules',
    questionCount: 20,
    smartRound: false,
    defaultInstantFeedback: false,
    defaultAutoAdvance: false,
    partMinutes: 30,
    sectionBreak: false,
    passMark: { perSection: 16, sections: 1 },
  },
  'signs-test': {
    id: 'signs-test',
    label: 'Road signs test',
    description: 'Just the signs part: 20 questions in 30 minutes.',
    filter: 'signs',
    questionCount: 20,
    smartRound: false,
    defaultInstantFeedback: false,
    defaultAutoAdvance: false,
    partMinutes: 30,
    sectionBreak: false,
    passMark: { perSection: 16, sections: 1 },
  },
  'rules-drill': {
    id: 'rules-drill',
    label: 'Road rules practice',
    description: 'Right-of-way, speed, parking, impairment and more.',
    filter: 'rules',
    questionCount: null,
    smartRound: true,
    defaultInstantFeedback: true,
    defaultAutoAdvance: false,
    partMinutes: null,
    sectionBreak: false,
    passMark: null,
  },
  'signs-drill': {
    id: 'signs-drill',
    label: 'Road signs practice',
    description: 'Regulatory, warning and work-zone signs, and pavement markings.',
    filter: 'signs',
    questionCount: null,
    smartRound: true,
    defaultInstantFeedback: true,
    defaultAutoAdvance: false,
    partMinutes: null,
    sectionBreak: false,
    passMark: null,
  },
  assisted: {
    id: 'assisted',
    label: 'Mixed practice',
    description: 'Half rules, half signs.',
    filter: 'all',
    questionCount: null,
    smartRound: true,
    defaultInstantFeedback: true,
    defaultAutoAdvance: false,
    partMinutes: null,
    sectionBreak: false,
    passMark: null,
  },
  'all-questions': {
    id: 'all-questions',
    label: 'All questions',
    description: 'Every question in the bank.',
    filter: 'all',
    questionCount: null,
    smartRound: false,
    defaultInstantFeedback: false,
    defaultAutoAdvance: false,
    partMinutes: null,
    sectionBreak: false,
    passMark: null,
    hidden: true,
  },
};

export const RETAKE_MODE: ExamModeConfig = {
  id: 'retake',
  label: 'Focused practice',
  description: 'Practise a chosen set of questions.',
  filter: 'all',
  questionCount: null,
  smartRound: false,
  defaultInstantFeedback: true,
  defaultAutoAdvance: false,
  partMinutes: null,
  sectionBreak: false,
  passMark: null,
};

export const PRACTICE_MODES = ['rules-drill', 'signs-drill', 'assisted'] as const;
export const TEST_MODES = ['full-test', 'rules-test', 'signs-test'] as const;

export function getExamMode(modeId: string | null | undefined): ExamModeConfig {
  if (modeId === 'retake') {
    return RETAKE_MODE;
  }

  const normalized = normalizeModeId(modeId);
  return EXAM_MODES[normalized];
}

/** The label for an attempt: a focused practice keeps the title it was started with. */
export function sessionLabel(session: { mode: ModeId; title?: string | undefined }): string {
  return session.mode === 'retake' && session.title
    ? session.title
    : getExamMode(session.mode).label;
}

export function normalizeModeId(modeId: string | null | undefined): Exclude<ModeId, 'retake'> {
  switch (modeId) {
    case 'full':
    case 'full-test':
      return 'full-test';
    case 'rules-test':
      return 'rules-test';
    case 'signs-test':
      return 'signs-test';
    case 'rules':
    case 'rules-drill':
      return 'rules-drill';
    case 'signs':
    case 'signs-drill':
      return 'signs-drill';
    case 'assisted':
    case 'mixed':
      return 'assisted';
    case 'all':
    case 'all-questions':
      return 'all-questions';
    default:
      return 'full-test';
  }
}
