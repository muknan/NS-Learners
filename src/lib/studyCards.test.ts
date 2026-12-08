import { describe, expect, it } from 'vitest';
import { questions } from '@/lib/questions';
import { SIGN_NAMES, studyCards } from '@/lib/studyCards';

describe('sign cards', () => {
  it('give every picture card a name', () => {
    const unnamed = studyCards.filter((card) => card.question.image && !card.name);
    expect(unnamed.map((card) => card.id)).toEqual([]);
  });

  it('only rename pictures that questions actually use', () => {
    const used = new Set(questions.map((question) => question.image));
    expect(Object.keys(SIGN_NAMES).filter((image) => !used.has(image))).toEqual([]);
  });

  it('name the slippery-when-wet sign, not the topic it came from', () => {
    const card = studyCards.find((item) => item.question.image === '/signs/slippery-when-wet.png');
    expect(card?.name).toBe('Slippery When Wet');
  });
});
