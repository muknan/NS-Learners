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

const signNames = new Map(
  getFlashcards()
    .filter((card) => card.image)
    .map((card) => [card.image!, card.title]),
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
