'use client';

import { Flag, LayoutGrid, X } from 'lucide-react';
import { Timer } from '@/components/exam/Timer';
import { Button } from '@/components/ui/Button';

interface ExamTopBarProps {
  modeLabel: string;
  /** The full test names its part; the count below says which part it is. */
  part?: { name: string; number: number } | undefined;
  questionNumber: number;
  totalQuestions: number;
  answered: number;
  remaining: number | null;
  flaggedCount: number;
  onExit: () => void;
  onOpenNavigator: () => void;
}

export function ExamTopBar({
  modeLabel,
  part,
  questionNumber,
  totalQuestions,
  answered,
  remaining,
  flaggedCount,
  onExit,
  onOpenNavigator,
}: ExamTopBarProps) {
  const progress = totalQuestions ? Math.round((answered / totalQuestions) * 100) : 0;
  return (
    <header className="exam-top-bar" data-testid="exam-top-bar">
      <Button
        aria-label="Exit"
        className="exam-top-bar__exit"
        tone="ghost"
        size="icon"
        icon={<X aria-hidden="true" />}
        onClick={onExit}
      />

      <div className="exam-top-bar__title">
        <strong className="exam-top-bar__mode">{part?.name ?? modeLabel}</strong>
        <span
          className="exam-top-bar__count"
          aria-label={`${part ? `Part ${part.number}, ` : ''}Question ${questionNumber} of ${totalQuestions}`}
        >
          {part ? `Part ${part.number} · ` : ''}
          {questionNumber} of {totalQuestions}
        </span>
      </div>

      <div className="exam-top-bar__tools">
        {remaining !== null ? <Timer remaining={remaining} /> : null}
        <Button
          aria-label={flaggedCount ? `All questions, ${flaggedCount} flagged` : 'All questions'}
          className="exam-top-bar__grid"
          tone="ghost"
          size="sm"
          icon={<LayoutGrid aria-hidden="true" />}
          onClick={onOpenNavigator}
        >
          {flaggedCount ? (
            <span className="exam-top-bar__flags">
              <Flag aria-hidden="true" />
              {flaggedCount}
            </span>
          ) : null}
        </Button>
      </div>

      <div
        className="exam-top-bar__progress"
        role="progressbar"
        aria-label="Answered"
        aria-valuemin={0}
        aria-valuemax={totalQuestions}
        aria-valuenow={answered}
      >
        <span style={{ width: `${progress}%` }} />
      </div>
    </header>
  );
}
