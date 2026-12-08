import { Check, Lightbulb, X } from 'lucide-react';
import { SignImage } from '@/components/exam/SignImage';
import { areaLabel, getArea, tipFor } from '@/lib/areas';
import type { Question } from '@/types/exam';

/** One question with the learner's answer, the right one, why, and a memory tip. */
export function MistakeCard({
  question,
  chosenId,
  headingLevel = 3,
  children,
}: {
  question: Question;
  /** The answer the learner gave; null when it was left blank. Undefined hides the line. */
  chosenId?: string | null | undefined;
  headingLevel?: 2 | 3;
  children?: React.ReactNode;
}) {
  const correct = question.options.find((option) => option.id === question.correctId);
  const chosen =
    chosenId === undefined
      ? undefined
      : (question.options.find((option) => option.id === chosenId) ?? null);
  const isRight = chosenId === question.correctId;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';

  return (
    <article
      className={question.image ? 'mistake mistake--image' : 'mistake'}
      data-question-id={question.id}
    >
      {question.image ? <SignImage compact question={question} /> : null}
      <div className="mistake__body">
        <p className="mistake__area">{areaLabel(getArea(question))}</p>
        <Heading className="mistake__question">{question.text}</Heading>
        <ul className="mistake__answers">
          {chosen !== undefined && !isRight ? (
            <li className="mistake__answer is-wrong">
              <X aria-hidden="true" />
              <span>
                <span className="mistake__answer-label">
                  {chosen ? 'You chose' : 'You left this blank'}
                </span>
                {chosen ? ` ${chosen.text}` : ''}
              </span>
            </li>
          ) : null}
          <li className="mistake__answer is-right">
            <Check aria-hidden="true" />
            <span>
              <span className="mistake__answer-label">
                {isRight ? 'You got it' : 'Right answer'}
              </span>{' '}
              {correct?.text}
            </span>
          </li>
        </ul>
        <p className="mistake__why">{question.explanation}</p>
        <p className="mistake__tip">
          <Lightbulb aria-hidden="true" />
          <span>{tipFor(question)}</span>
        </p>
        {children}
      </div>
    </article>
  );
}
