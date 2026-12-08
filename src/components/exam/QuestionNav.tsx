import { Check, Flag, X } from 'lucide-react';
import type { ExamSession, Question } from '@/types/exam';

interface QuestionNavProps {
  session: ExamSession;
  questionsById: Map<string, Question>;
  onSelect: (index: number) => void;
}

/** The full test shows its two parts apart, each numbered 1 to 20 like the top bar. */
export function QuestionNav({ session, questionsById, onSelect }: QuestionNavProps) {
  const isFullTest = session.mode === 'full-test' && session.questionIds.length === 40;
  const groups = isFullTest
    ? [
        { label: 'Part 1 · Road rules', start: 0, end: 20 },
        { label: 'Part 2 · Road signs', start: 20, end: 40 },
      ]
    : [{ label: '', start: 0, end: session.questionIds.length }];

  return (
    <nav className="question-nav-groups" aria-label="Question navigator">
      {groups.map((group) => (
        <div className="question-nav-group" key={group.start}>
          {group.label ? <h3 className="question-nav-group__label">{group.label}</h3> : null}
          <div className="question-nav">
            {session.questionIds.slice(group.start, group.end).map((questionId, offset) => (
              <NavItem
                index={group.start + offset}
                isFullTest={isFullTest}
                key={questionId}
                onSelect={onSelect}
                question={questionsById.get(questionId)}
                questionId={questionId}
                session={session}
              />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

function NavItem({
  index,
  isFullTest,
  onSelect,
  question,
  questionId,
  session,
}: {
  index: number;
  isFullTest: boolean;
  onSelect: (index: number) => void;
  question: Question | undefined;
  questionId: string;
  session: ExamSession;
}) {
  const selected = session.answers[questionId];
  const flagged = session.flaggedIds.includes(questionId);
  const reviewable = (session.instantFeedback || session.phase === 'complete') && Boolean(selected);
  const correct = reviewable && selected === question?.correctId;
  const wrong = reviewable && selected !== question?.correctId;
  const number = isFullTest ? (index % 20) + 1 : index + 1;
  const part = isFullTest ? `Part ${index < 20 ? 1 : 2}, ` : '';

  return (
    <button
      disabled={isFullTest && session.sectionTwoStartedAt != null && index < 20}
      aria-current={session.currentIndex === index ? 'step' : undefined}
      aria-label={[
        `${part}Question ${number}`,
        selected ? 'answered' : 'unanswered',
        flagged ? 'flagged' : '',
        correct ? 'correct' : '',
        wrong ? 'incorrect' : '',
      ]
        .filter(Boolean)
        .join(', ')}
      className={[
        'question-nav__item',
        session.currentIndex === index ? 'is-current' : '',
        selected ? 'is-answered' : '',
        flagged ? 'is-flagged' : '',
        correct ? 'is-correct' : '',
        wrong ? 'is-wrong' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={() => onSelect(index)}
      type="button"
    >
      <span aria-hidden="true">{number}</span>
      {flagged ? (
        <span className="question-nav__item-icon question-nav__item-icon--flag" aria-hidden="true">
          <Flag aria-hidden="true" />
        </span>
      ) : null}
      {correct ? (
        <span
          className="question-nav__item-icon question-nav__item-icon--correct"
          aria-hidden="true"
        >
          <Check aria-hidden="true" />
        </span>
      ) : null}
      {wrong ? (
        <span className="question-nav__item-icon question-nav__item-icon--wrong" aria-hidden="true">
          <X aria-hidden="true" />
        </span>
      ) : null}
    </button>
  );
}
