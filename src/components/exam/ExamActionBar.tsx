'use client';

import { ArrowRight, Flag, Keyboard, Send, SlidersHorizontal } from 'lucide-react';
import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import { SaveReviewButton } from '@/components/review/SaveReviewButton';
import { Button } from '@/components/ui/Button';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';

interface ExamActionBarProps {
  autoAdvanceActive: boolean;
  autoAdvanceDurationMs: number;
  autoAdvance: boolean;
  flagged: boolean;
  instantFeedback: boolean;
  isLast: boolean;
  questionId: string;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  onFlag: () => void;
  onNext: () => void;
  onSaveReview: () => void;
  onSubmit: () => void;
  onToggleAutoAdvance: (value: boolean) => void;
  onToggleInstantFeedback: (value: boolean) => void;
}

export const ExamActionBar = memo(function ExamActionBar({
  autoAdvanceActive,
  autoAdvanceDurationMs,
  autoAdvance,
  flagged,
  instantFeedback,
  isLast,
  questionId,
  onOpenSettings,
  onOpenShortcuts,
  onFlag,
  onNext,
  onSaveReview,
  onSubmit,
  onToggleAutoAdvance,
  onToggleInstantFeedback,
}: ExamActionBarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const toggleHint = instantFeedback
    ? 'The answer and why show after each question.'
    : autoAdvance
      ? `Moves on ${autoAdvanceDurationMs / 1000}s after you answer.`
      : 'Answers are marked at the end.';

  useEffect(() => {
    if (!settingsOpen) {
      return undefined;
    }

    // The panel takes focus itself, not its first switch: Safari rings that switch even after a
    // tap. Tab moves into the switches.
    popoverRef.current?.querySelector<HTMLElement>('.exam-action-popover')?.focus();
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        popoverRef.current?.querySelector<HTMLElement>('[aria-label="Question settings"]')?.focus();
        setSettingsOpen(false);
      }
    }

    function handlePointerDown(event: PointerEvent): void {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setSettingsOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [settingsOpen]);

  return (
    <footer className="exam-action-bar" data-testid="exam-action-bar">
      <div
        className="exam-action-bar__settings"
        ref={popoverRef}
        onBlur={(event) => {
          // WebKit taps can blur to null before click; outside pointers are handled separately.
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node))
            setSettingsOpen(false);
        }}
      >
        <Button
          aria-expanded={settingsOpen}
          aria-label="Question settings"
          tone="ghost"
          size="icon"
          icon={<SlidersHorizontal aria-hidden="true" />}
          onClick={() => {
            onOpenSettings();
            setSettingsOpen((open) => !open);
          }}
        />
        {settingsOpen ? (
          <div
            className="exam-action-popover"
            role="dialog"
            aria-label="Question settings"
            tabIndex={-1}
          >
            <ToggleSwitch
              id="instant-feedback-toggle"
              label="Show answers as I go"
              checked={instantFeedback}
              onChange={onToggleInstantFeedback}
            />
            <ToggleSwitch
              id="auto-advance-toggle"
              label="Move on after answering"
              checked={autoAdvance}
              disabled={instantFeedback}
              onChange={onToggleAutoAdvance}
            />
            <p className="exam-action-popover__hint">{toggleHint}</p>
            <button
              className="exam-action-popover__link exam-action-popover__keys"
              onClick={() => {
                setSettingsOpen(false);
                onOpenShortcuts();
              }}
              type="button"
            >
              <Keyboard aria-hidden="true" /> Keyboard shortcuts
            </button>
          </div>
        ) : null}
      </div>

      <div className="exam-action-bar__primary">
        <SaveReviewButton questionId={questionId} onSave={onSaveReview} />
        <Button
          aria-pressed={flagged}
          aria-label={flagged ? 'Flagged' : 'Flag for later'}
          className={flagged ? 'exam-action-bar__flag is-on' : 'exam-action-bar__flag'}
          icon={<Flag aria-hidden="true" />}
          onClick={onFlag}
          tone="ghost"
        >
          <span className="exam-action-bar__label">{flagged ? 'Flagged' : 'Flag'}</span>
        </Button>
        {isLast ? (
          <Button
            className="exam-action-bar__next"
            icon={<Send aria-hidden="true" />}
            onClick={onSubmit}
          >
            Finish
          </Button>
        ) : (
          <Button
            className={[
              'exam-action-bar__next',
              'next-button',
              autoAdvanceActive ? 'is-counting' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            icon={<ArrowRight aria-hidden="true" />}
            key={autoAdvanceActive ? autoAdvanceDurationMs : 'manual'}
            onClick={onNext}
            style={{ '--advance-duration': `${autoAdvanceDurationMs}ms` } as CSSProperties}
          >
            Next
          </Button>
        )}
      </div>
    </footer>
  );
});
