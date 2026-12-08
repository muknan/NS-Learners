'use client';

import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { ShortcutList } from '@/components/ui/ShortcutList';
import { useTheme, type ThemeChoice } from '@/hooks/useTheme';
import { resetProgress } from '@/lib/progress';
import { updateReview } from '@/lib/review';
import {
  clearHistory,
  readAdvanceDuration,
  readRoundSize,
  ROUND_SIZES,
  saveAdvanceDuration,
  saveRoundSize,
  type RoundSize,
} from '@/lib/storage';

type PendingConfirm = 'progress' | 'history' | 'all-data' | null;
const ADVANCE_DURATIONS = [2, 3, 5, 8] as const;
const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { choice, setChoice } = useTheme();
  const [roundSize, setRoundSize] = useState<RoundSize>(10);
  const [advanceDuration, setAdvanceDuration] = useState(3);
  const [pending, setPending] = useState<PendingConfirm>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setRoundSize(readRoundSize());
    setAdvanceDuration(readAdvanceDuration());
    setError('');
    setNotice('');
    setPending(null);
  }, [open]);

  if (!open) return null;

  function chooseRoundSize(size: RoundSize): void {
    if (!saveRoundSize(size)) {
      setError('Could not save that. Check that this browser allows site storage.');
      return;
    }
    setError('');
    setRoundSize(size);
  }

  function chooseAdvanceDuration(value: number): void {
    if (!saveAdvanceDuration(value)) {
      setError('Could not save that. Check that this browser allows site storage.');
      return;
    }
    setError('');
    setAdvanceDuration(value);
    window.dispatchEvent(
      new CustomEvent('ns-learner-advance-duration-change', { detail: { value } }),
    );
  }

  async function confirmReset(): Promise<void> {
    try {
      // Mistakes leave the to-fix list; questions you saved stay saved.
      await updateReview((store) => {
        for (const [id, item] of Object.entries(store.items)) {
          if (item.saved) item.wrongCount = 0;
          else delete store.items[id];
        }
      });
      if (!resetProgress()) throw new Error('reset failed');
      setPending(null);
      setNotice('Practice progress reset. Saved questions and past scores were kept.');
    } catch {
      setError('Could not reset everything. Check that this browser allows site storage.');
    }
  }

  function confirmClearHistory(): void {
    if (!clearHistory()) {
      setError('Could not clear past scores. Check that this browser allows site storage.');
      return;
    }
    setPending(null);
    setNotice('Past scores cleared.');
  }

  function confirmClearAll(): void {
    try {
      for (const storage of [window.localStorage, window.sessionStorage]) {
        for (const key of Object.keys(storage)) {
          if (
            key.startsWith('ns-learner-') ||
            key.startsWith('ns-learners.') ||
            key.startsWith('ns-retake-') ||
            key.startsWith('nsLearner.') ||
            key.startsWith('ns-exam-session-')
          ) {
            storage.removeItem(key);
          }
        }
      }
      setPending(null);
      window.location.reload();
    } catch {
      setError('Could not clear everything. Some data may already be gone; try again.');
    }
  }

  return (
    <>
      <Modal title="Settings" onClose={onClose}>
        <div className="settings">
          {error && pending === null ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="settings__notice" role="status">
              {notice}
            </p>
          ) : null}

          <section className="settings__group" aria-labelledby="settings-look">
            <h3 id="settings-look">Appearance</h3>
            <div className="segmented segmented--fill" role="group" aria-label="Theme">
              {THEMES.map((theme) => (
                <button
                  aria-pressed={choice === theme.value}
                  key={theme.value}
                  onClick={() => setChoice(theme.value)}
                  type="button"
                >
                  {theme.label}
                </button>
              ))}
            </div>
            <p className="settings__hint">Device follows your phone or computer&apos;s setting.</p>
          </section>

          <section className="settings__group" aria-labelledby="settings-practice">
            <h3 id="settings-practice">Practice</h3>
            <p className="settings__label" id="round-size-label">
              Questions per practice round
            </p>
            <div
              className="segmented segmented--fill"
              role="group"
              aria-labelledby="round-size-label"
            >
              {ROUND_SIZES.map((size) => (
                <button
                  aria-pressed={roundSize === size}
                  key={size}
                  onClick={() => chooseRoundSize(size)}
                  type="button"
                >
                  {size}
                </button>
              ))}
            </div>
            <p className="settings__label" id="advance-label">
              Wait before moving on
            </p>
            <div className="segmented segmented--fill" role="group" aria-labelledby="advance-label">
              {ADVANCE_DURATIONS.map((duration) => (
                <button
                  aria-pressed={advanceDuration === duration}
                  key={duration}
                  onClick={() => chooseAdvanceDuration(duration)}
                  type="button"
                >
                  {duration} s
                </button>
              ))}
            </div>
            <p className="settings__hint">
              Used when &ldquo;Move on after answering&rdquo; is on during a question.
            </p>
          </section>

          <section
            className="settings__group settings__group--keys"
            aria-labelledby="settings-keys"
          >
            <h3 id="settings-keys">Keyboard</h3>
            <h4 className="settings__label">Questions</h4>
            <ShortcutList />
            <h4 className="settings__label">Flashcards</h4>
            <ShortcutList cards />
          </section>

          <section className="settings__group" aria-labelledby="settings-data">
            <h3 id="settings-data">Your data</h3>
            <p className="settings__hint">Everything is kept only in this browser.</p>
            <div className="settings__actions">
              <button className="text-button" onClick={() => openConfirm('progress')} type="button">
                Reset practice progress
              </button>
              <button className="text-button" onClick={() => openConfirm('history')} type="button">
                Clear past scores
              </button>
              <button
                className="text-button text-button--danger"
                onClick={() => openConfirm('all-data')}
                type="button"
              >
                Clear all data
              </button>
            </div>
          </section>
        </div>
      </Modal>
      <ConfirmDialog
        open={pending === 'progress'}
        title="Reset practice progress?"
        description="Practice rounds start over as if every question were new, and your mistakes list and estimates clear. Saved questions and past scores stay."
        confirmLabel="Reset progress"
        onCancel={() => setPending(null)}
        onConfirm={() => void confirmReset()}
        error={error}
      />
      <ConfirmDialog
        open={pending === 'history'}
        title="Clear past scores?"
        description="Your list of finished rounds and tests is removed from this browser. What practice has learned about you stays."
        confirmLabel="Clear scores"
        onCancel={() => setPending(null)}
        onConfirm={confirmClearHistory}
        error={error}
      />
      <ConfirmDialog
        open={pending === 'all-data'}
        title="Clear all data?"
        description="This removes your progress, mistakes, saved questions, past scores, flashcards and settings from this browser. It can't be undone."
        confirmLabel="Clear everything"
        onCancel={() => setPending(null)}
        onConfirm={confirmClearAll}
        error={error}
      />
    </>
  );

  function openConfirm(kind: Exclude<PendingConfirm, null>): void {
    setError('');
    setNotice('');
    setPending(kind);
  }
}
