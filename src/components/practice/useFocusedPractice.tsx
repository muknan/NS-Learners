'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { readProgress } from '@/lib/progress';
import { questions } from '@/lib/questions';
import { pickRound } from '@/lib/selection';
import { createExamSession } from '@/lib/session';
import {
  readAdvanceDuration,
  readSessionForMode,
  readSettings,
  saveSessionForMode,
} from '@/lib/storage';

interface FocusRequest {
  ids: string[];
  title: string;
  /** Pick a round from these ids by the learner's history instead of using all of them. */
  smart?: boolean;
}

/**
 * Starts a focused practice (missed questions, a study area, a chapter). There is one saved
 * focused practice at a time; starting a new one while one is unfinished asks first.
 */
export function useFocusedPractice() {
  const router = useRouter();
  const [pending, setPending] = useState<FocusRequest | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function launch(request: FocusRequest): void {
    setBusy(true);
    try {
      const pool = questions.filter((question) => request.ids.includes(question.id));
      const round = request.smart ? pickRound({ pool, progress: readProgress(), size: 10 }) : null;
      const session = createExamSession({
        questions,
        settings: readSettings(),
        mode: 'retake',
        source: 'missed',
        questionIds: round?.ids ?? request.ids,
        title: request.title,
        autoAdvanceDurationMs: readAdvanceDuration() * 1000,
        ...(round ? { pickReasons: round.reasons } : {}),
      });
      if (!saveSessionForMode(session)) throw new Error('storage');
      router.push('/exam?mode=retake');
    } catch {
      setBusy(false);
      setError(
        'Practice could not start. Check that this browser allows site storage, then try again.',
      );
    }
  }

  function start(request: FocusRequest): void {
    setError('');
    if (!request.ids.length) return;
    if (readSessionForMode('retake')) {
      setPending(request);
      return;
    }
    launch(request);
  }

  const existing = pending ? readSessionForMode('retake') : null;
  const dialog = pending ? (
    <Modal title="Replace your unfinished practice?" onClose={() => setPending(null)}>
      <div className="modal__body">
        <p>
          You have an unfinished {existing?.title ? `“${existing.title}”` : 'focused practice'}
          {existing
            ? ` (${Object.keys(existing.answers).length} of ${existing.questionIds.length} answered)`
            : ''}
          . Starting “{pending.title}” replaces it.
        </p>
        {error ? (
          <p className="modal__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <footer className="modal__footer modal__footer--stacked">
        <Button disabled={busy} onClick={() => launch(pending)}>
          {busy ? 'Starting…' : `Start “${pending.title}”`}
        </Button>
        <Button tone="secondary" onClick={() => router.push('/exam?mode=retake')}>
          Finish the unfinished one
        </Button>
      </footer>
    </Modal>
  ) : null;

  return { start, dialog, error, busy };
}
