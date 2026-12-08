/** One list of keyboard shortcuts, used in Settings and in the practice screen's own panel. */
const QUESTION_KEYS: Array<[keys: string[], what: string]> = [
  [['1', '2', '3', '4'], 'Choose an answer'],
  [['Enter', '→'], 'Next question, or finish on the last'],
  [['←'], 'Previous question'],
  [['F'], 'Flag or unflag the question'],
  [['?'], 'Show these shortcuts'],
  [['Esc'], 'Close a panel'],
];

const CARD_KEYS: Array<[keys: string[], what: string]> = [
  [['Space', 'Enter'], 'Turn the card'],
  [['←', '1'], 'Not yet'],
  [['→', '2'], 'Got it'],
];

export function ShortcutList({ cards = false }: { cards?: boolean }) {
  return (
    <dl className="shortcut-list">
      {(cards ? CARD_KEYS : QUESTION_KEYS).map(([keys, what]) => (
        <div key={what}>
          <dt>
            {keys.map((key, index) => (
              <span key={key}>
                {index ? ' ' : null}
                <kbd>{key}</kbd>
              </span>
            ))}
          </dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  );
}
