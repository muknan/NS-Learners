import { getFlashcards } from '@/lib/flashcards';
import { officialMaterials, questions } from '@/lib/questions';

export interface Chapter {
  number: number;
  title: string;
  href: string;
  fileSize: string;
  questionIds: string[];
  keyPoints: { title: string; text: string }[];
  /** A sentence on how much this chapter matters for the Class 7 test. */
  note: string;
}

const NOTES: Record<number, string> = {
  1: 'The graduated licence steps, learner rules and the knowledge test itself.',
  2: 'The core of the road rules part: right of way, traffic lights, passing, following distance, merging and parking.',
  3: 'The whole road signs part comes from this chapter: signs, pavement markings and work zones.',
  4: 'Vehicle checks, seat belts, blind spots and braking.',
  5: 'Night driving, bad weather, hydroplaning and brake failure.',
  6: 'Alcohol, drugs and medication, and what a roadside test result means.',
  7: 'Registration, inspection and insurance. Worth a skim.',
  8: 'Written for motorcycle riders. None of the practice questions here come from it.',
};

function chapterOf(section: string | undefined): number | null {
  const match = section?.match(/^Chapter (\d+)/);
  return match ? Number(match[1]) : null;
}

export function getChapters(): Chapter[] {
  return officialMaterials
    .filter((material) => /^driver-handbook-chapter-\d+$/.test(material.id))
    .map((material) => {
      const number = Number(material.id.split('-').pop());
      return {
        number,
        title: material.label.replace(/^Chapter \d+ - /, ''),
        href: material.href,
        fileSize: material.fileSize.replace(/^PDF /, ''),
        questionIds: questions
          .filter((question) => chapterOf(question.handbookSection) === number)
          .map((question) => question.id),
        keyPoints: getFlashcards()
          .filter(
            (card) =>
              chapterOf(card.chapter) === number && card.category !== 'signs' && card.keyPoint,
          )
          .map((card) => ({ title: card.title, text: card.keyPoint! })),
        note: NOTES[number] ?? '',
      };
    })
    .sort((a, b) => a.number - b.number);
}

export function getMaterial(id: string) {
  return officialMaterials.find((material) => material.id === id);
}
