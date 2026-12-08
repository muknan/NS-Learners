import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ResultsClient } from '@/components/results/ResultsClient';
import { createExamSession, completeSession } from '@/lib/session';
import type * as StorageModule from '@/lib/storage';
import type { Question } from '@/types/exam';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));

vi.mock('@/lib/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof StorageModule>();
  return { ...actual, readCompletedSession: vi.fn() };
});

import { readCompletedSession } from '@/lib/storage';

const mockReadCompletedSession = vi.mocked(readCompletedSession);

const testQuestions: Question[] = [
  {
    id: 'q-001',
    category: 'rules',
    topic: 'speed-limits',
    difficulty: 'easy',
    text: 'What is the default urban speed limit in Nova Scotia?',
    options: [
      { id: 'a', text: '50 km/h' },
      { id: 'b', text: '80 km/h' },
      { id: 'c', text: '30 km/h' },
      { id: 'd', text: '100 km/h' },
    ],
    correctId: 'a',
    explanation: 'The default speed limit in urban areas is 50 km/h unless otherwise posted.',
  },
  {
    id: 'q-002',
    category: 'signs',
    topic: 'road-signs',
    difficulty: 'easy',
    text: 'What shape is a stop sign?',
    options: [
      { id: 'a', text: 'Triangle' },
      { id: 'b', text: 'Circle' },
      { id: 'c', text: 'Octagon' },
      { id: 'd', text: 'Diamond' },
    ],
    correctId: 'c',
    explanation: 'Stop signs are octagonal and red.',
  },
];

function completedWith(answers: Record<string, 'a' | 'b' | 'c' | 'd'>) {
  const session = createExamSession({
    questions: testQuestions,
    mode: 'assisted',
    questionIds: testQuestions.map((q) => q.id),
  });
  return completeSession({ ...session, answers });
}

describe('ResultsClient', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal('navigator', { ...window.navigator, clipboard: { writeText: vi.fn() } });
  });

  it('explains why there is nothing to show when no result is saved', () => {
    mockReadCompletedSession.mockReturnValue(null);
    render(<ResultsClient questions={testQuestions} />);
    expect(screen.getByRole('heading', { name: /no result to show/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /your progress/i })).toBeInTheDocument();
  });

  it('shows the score with no mistakes section when every answer is right', () => {
    mockReadCompletedSession.mockReturnValue(completedWith({ 'q-001': 'a', 'q-002': 'c' }));
    render(<ResultsClient questions={testQuestions} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('All 2 right');
    expect(screen.queryByRole('button', { name: /practise your/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /your mistakes/i })).not.toBeInTheDocument();
  });

  it('lists each mistake with the right answer and offers to practise them', () => {
    mockReadCompletedSession.mockReturnValue(completedWith({ 'q-001': 'b', 'q-002': 'a' }));
    render(<ResultsClient questions={testQuestions} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/0 of 2/);
    expect(screen.getByRole('button', { name: 'Practise your 2 mistakes' })).toBeEnabled();
    expect(screen.getByRole('heading', { name: 'Your mistakes (2)' })).toBeInTheDocument();
    expect(screen.getByText('50 km/h')).toBeInTheDocument();
    expect(screen.getByText('Octagon')).toBeInTheDocument();
  });
});
