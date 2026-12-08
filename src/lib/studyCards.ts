import { tipFor } from '@/lib/areas';
import { getFlashcards } from '@/lib/flashcards';
import { questions } from '@/lib/questions';
import type { Question } from '@/types/exam';

/** A question from the bank asked without its options: recall it, then check. */
export interface StudyCard {
  id: string;
  question: Question;
  /** The sign's name, for sign cards ("Yield"). */
  name: string | undefined;
  answer: string;
  tip: string;
}

/**
 * Some old flashcards carry a topic as their title ("Bad Weather" on the slippery-when-wet sign),
 * which is right as a Handbook heading but wrong as the sign's name on a card.
 */
export const SIGN_NAMES: Record<string, string> = {
  '/signs/traffic-signal-lights-ahead.png': 'Traffic Signal Lights Ahead',
  '/signs/pedestrian-crosswalk.png': 'Pedestrian Crosswalk',
  '/signs/yield-sign.png': 'Yield',
  '/signs/stop-sign.png': 'Stop',
  '/signs/merge.png': 'Merge',
  '/signs/workers-active.png': 'Workers Active',
  '/signs/slippery-when-wet.png': 'Slippery When Wet',
  '/signs/school-zone-sign.png': 'School Zone',
  '/signs/flashing-light-unit-two-arrows.png': 'Flashing Light Unit Two Arrows',
  '/signs/crossbuck-sign.png': 'Railway Crossbuck',
  '/signs/highway-102.png': 'Highway 102',
  '/signs/construction-activities-1-5-km-ahead.png': 'Construction Activities 1.5 km Ahead',
  '/signs/no-u-turn.png': 'No U-Turn',
};

const signNames = new Map(
  getFlashcards()
    .filter((card) => card.image)
    .map((card) => [card.image!, SIGN_NAMES[card.image!] ?? card.title]),
);

export const studyCards: StudyCard[] = questions.map((question) => ({
  id: question.id,
  question,
  name: question.image ? signNames.get(question.image) : undefined,
  answer: question.options.find((option) => option.id === question.correctId)?.text ?? '',
  tip: tipFor(question),
}));

export const studyCardMap = new Map(studyCards.map((card) => [card.id, card]));

/** Old flashcard ids (fc-…) map to the sign question with the same picture. */
const legacyMap = new Map(
  getFlashcards()
    .filter((card) => card.image)
    .flatMap((card) => {
      const question = questions.find((item) => item.image === card.image);
      return question ? [[card.id, question.id] as const] : [];
    }),
);

export function legacyCardId(oldId: string): string | undefined {
  return legacyMap.get(oldId);
}
