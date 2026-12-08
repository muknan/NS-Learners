'use client';

import { CheckCircle2, Lightbulb, XCircle } from 'lucide-react';
import { memo, useEffect, useRef } from 'react';
import { AnswerOption } from '@/components/exam/AnswerOption';
import { SignImage } from '@/components/exam/SignImage';
import { AREAS, getArea, tipFor } from '@/lib/areas';
import { reasonLabel } from '@/lib/selection';
import { getOrderedOptions } from '@/lib/session';
import type { QuestionStat } from '@/lib/progress';
import type { AnswerOption as AnswerOptionValue, ExamSession, Question } from '@/types/exam';

interface ExamCardProps {
  locked?: boolean;
  session: ExamSession;
  question: Question;
  instantFeedback: boolean;
  /** What the learner had done with this question before this attempt started. */
  priorStat?: QuestionStat | undefined;
  onAnswer: (optionId: AnswerOptionValue['id']) => void;
}

export const ExamCard = memo(function ExamCard({
  locked = false,
  session,
  question,
  instantFeedback,
  priorStat,
  onAnswer,
}: ExamCardProps) {
  const selectedId = session.answers[question.id] ?? null;
  const showFeedback = instantFeedback && selectedId !== null && session.phase === 'review';
  const orderedOptions = getOrderedOptions(question, session);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const hasImage = Boolean(question.image);
  const reason = reasonLabel(session.pickReasons?.[question.id], priorStat);
  const isCorrect = selectedId === question.correctId;
  const correctText = question.options.find((option) => option.id === question.correctId)?.text;

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    // A new question always starts at the top of the scroll area.
    headingRef.current?.closest('.exam-main')?.scrollTo({ top: 0 });
  }, [question.id]);

  useEffect(() => {
    if (showFeedback) {
      feedbackRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [showFeedback]);

  return (
    <article
      className={hasImage ? 'exam-card exam-card--with-image' : 'exam-card'}
      data-question-id={question.id}
    >
      {hasImage ? (
        <div className="exam-card__image">
          <SignImage question={question} />
        </div>
      ) : null}

      <div className="exam-card__body">
        <p className="exam-card__meta">
          <span>{AREAS[getArea(question)].label}</span>
          {reason ? (
            <span
              className={`exam-card__reason exam-card__reason--${session.pickReasons?.[question.id]}`}
            >
              {reason}
            </span>
          ) : null}
        </p>

        <h2 ref={headingRef} className="exam-question" data-testid="exam-question" tabIndex={-1}>
          {question.text}
        </h2>

        <div className="answer-list" role="radiogroup" aria-label="Answer choices">
          {orderedOptions.map((option, index) => (
            <AnswerOption
              tabIndex={selectedId === option.id || (selectedId === null && index === 0) ? 0 : -1}
              correct={option.id === question.correctId}
              disabled={showFeedback || locked}
              index={index}
              key={option.id}
              onSelect={() => onAnswer(option.id)}
              option={option}
              selected={selectedId === option.id}
              showFeedback={showFeedback}
              wrong={showFeedback && selectedId === option.id && option.id !== question.correctId}
            />
          ))}
        </div>

        {showFeedback ? (
          <div
            className={isCorrect ? 'answer-feedback is-correct' : 'answer-feedback is-wrong'}
            data-testid="answer-feedback"
            ref={feedbackRef}
            role="status"
          >
            <p className="answer-feedback__verdict">
              {isCorrect ? <CheckCircle2 aria-hidden="true" /> : <XCircle aria-hidden="true" />}
              {isCorrect ? 'Correct' : `Not quite. The answer is: ${correctText}`}
            </p>
            <p className="answer-feedback__why">{question.explanation}</p>
            {isCorrect ? null : (
              <p className="answer-feedback__tip">
                <Lightbulb aria-hidden="true" />
                <span>{tipFor(question)}</span>
              </p>
            )}
            {question.handbookSection ? (
              <p className="answer-feedback__source">Handbook: {question.handbookSection}</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
});
