'use client';

import { ArrowLeft, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { QuestionNav } from '@/components/exam/QuestionNav';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { openerForDialog } from '@/components/ui/returnFocus';
import { lockBodyScroll } from '@/components/ui/scrollLock';
import type { ExamSession, Question } from '@/types/exam';

interface NavigatorDrawerProps {
  open: boolean;
  modeLabel: string;
  progress: {
    answered: number;
    total: number;
    percentage: number;
  };
  questionsById: Map<string, Question>;
  session: ExamSession;
  onClose: () => void;
  onRequestExit: () => void;
  onRequestSubmit: () => void;
  onSelect: (index: number) => void;
}

export function NavigatorDrawer({
  open,
  modeLabel,
  progress,
  questionsById,
  session,
  onClose,
  onRequestExit,
  onRequestSubmit,
  onSelect,
}: NavigatorDrawerProps) {
  const drawerRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const previousActiveElement = openerForDialog();
    const focusableSelector =
      'a[href], button:not([disabled]), textarea, input, select, summary, [tabindex]:not([tabindex="-1"])';

    document.body.classList.add('exam-overlay-open');
    const unlockBodyScroll = lockBodyScroll();
    // The panel takes focus itself, not its first button: Safari rings that button even after
    // a tap. Tab moves into the panel's controls.
    window.setTimeout(() => {
      drawerRef.current?.focus();
    }, 0);

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !drawerRef.current) {
        return;
      }

      const focusable = [...drawerRef.current.querySelectorAll<HTMLElement>(focusableSelector)];
      const first = focusable[0];
      const last = focusable.at(-1);

      if (!first || !last) {
        return;
      }

      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === drawerRef.current)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.classList.remove('exam-overlay-open');
      unlockBodyScroll();
      window.removeEventListener('keydown', handleKeyDown);
      previousActiveElement?.focus();
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const firstUnanswered = session.questionIds.findIndex(
    (id, index) =>
      !session.answers[id] &&
      (session.mode !== 'full-test' ||
        (session.sectionTwoStartedAt != null ? index >= 20 : index < 20)),
  );

  return (
    <div className="navigator-drawer" role="presentation">
      <button
        aria-label="Close question navigator"
        className="navigator-drawer__backdrop"
        onClick={onClose}
        type="button"
      />
      <section
        aria-label="Question navigator"
        aria-modal="true"
        className="navigator-drawer__panel"
        data-testid="navigator-drawer"
        ref={drawerRef}
        role="dialog"
        tabIndex={-1}
      >
        <header className="navigator-drawer__header">
          <div>
            <h2>All questions</h2>
            <p className="navigator-drawer__sub">{modeLabel}</p>
          </div>
          <Button
            aria-label="Close question navigator"
            tone="ghost"
            size="icon"
            icon={<X aria-hidden="true" />}
            onClick={onClose}
          />
        </header>

        <div className="navigator-drawer__progress">
          <div className="progress-card__label">
            <span>Answered</span>
            <strong>
              {progress.answered} of {progress.total}
            </strong>
          </div>
          <ProgressBar value={progress.percentage} label="Exam progress" />
          <Button
            tone="secondary"
            disabled={firstUnanswered < 0}
            onClick={() => {
              onSelect(firstUnanswered);
              onClose();
            }}
          >
            First unanswered
          </Button>
        </div>

        <div className="navigator-drawer__grid" data-testid="navigator-grid">
          <QuestionNav
            onSelect={(index) => {
              onSelect(index);
              onClose();
            }}
            questionsById={questionsById}
            session={session}
          />
        </div>

        <footer className="navigator-drawer__footer">
          <Button tone="ghost" icon={<ArrowLeft aria-hidden="true" />} onClick={onRequestExit}>
            Leave
          </Button>
          <Button onClick={onRequestSubmit}>Finish</Button>
        </footer>
      </section>
    </div>
  );
}
