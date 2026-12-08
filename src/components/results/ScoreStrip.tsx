import type { QuestionResult } from '@/types/exam';

/**
 * One square per question: filled for right, crossed for wrong, empty for blank. With a pass
 * mark, a line sits after the square you need to reach. Reads at a glance at any age.
 */
export function ScoreStrip({
  label,
  results,
  passMark,
}: {
  label: string;
  results: readonly QuestionResult[];
  passMark?: number | undefined;
}) {
  const correct = results.filter((result) => result.isCorrect).length;
  const wrong = results.filter((result) => !result.isCorrect && result.selectedId !== null).length;
  const blank = results.length - correct - wrong;
  const passed = passMark === undefined ? null : correct >= passMark;
  const ordered = [
    ...Array.from({ length: correct }, () => 'right'),
    ...Array.from({ length: wrong }, () => 'wrong'),
    ...Array.from({ length: blank }, () => 'blank'),
  ];
  const summary = [
    `${correct} right`,
    wrong ? `${wrong} wrong` : '',
    blank ? `${blank} left blank` : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="score-strip" data-passed={passed === null ? undefined : String(passed)}>
      <div className="score-strip__head">
        <span className="score-strip__label">{label}</span>
        <span className="score-strip__score">
          <strong>{correct}</strong> of {results.length}
        </span>
        {passed !== null ? (
          <span
            className={passed ? 'score-strip__verdict is-pass' : 'score-strip__verdict is-fail'}
          >
            {passed ? 'Passed' : `${passMark! - correct} short`}
          </span>
        ) : null}
      </div>
      <div
        className="score-strip__cells"
        role="img"
        aria-label={`${label}: ${summary}${passMark ? `. ${passMark} needed to pass.` : '.'}`}
        style={{ gridTemplateColumns: `repeat(${results.length}, minmax(0, 28px))` }}
      >
        {ordered.map((kind, index) => (
          <span
            className={[
              'score-strip__cell',
              `is-${kind}`,
              passMark !== undefined && index === passMark - 1 ? 'is-pass-line' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            key={index}
          />
        ))}
      </div>
      <p className="score-strip__legend">
        {summary}
        {passMark !== undefined ? ` · ${passMark} needed to pass` : ''}
      </p>
    </div>
  );
}
