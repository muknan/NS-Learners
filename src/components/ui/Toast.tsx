'use client';

import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export type ToastType = 'info' | 'success' | 'error' | 'warning';

export interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
  /** One follow-up such as Undo. Pressing it also closes the notice. */
  action?: { label: string; onClick: () => void };
}

export function ToastViewport({
  toasts,
  onDismiss,
  durationMs = 4000,
}: {
  toasts: readonly ToastMessage[];
  onDismiss: (id: string) => void;
  durationMs?: number;
}) {
  if (!toasts.length) {
    return null;
  }
  return <ToastStack durationMs={durationMs} onDismiss={onDismiss} toasts={toasts} />;
}

const MODAL_OPEN = 'dialog[open], [aria-modal="true"]';

/** True while a modal (Settings, a confirm, the question navigator) covers the page. */
function useModalOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const update = () => setOpen(Boolean(document.querySelector(MODAL_OPEN)));
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['open', 'aria-modal'],
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, []);
  return open;
}

function ToastStack({
  toasts,
  onDismiss,
  durationMs,
}: {
  toasts: readonly ToastMessage[];
  onDismiss: (id: string) => void;
  durationMs: number;
}) {
  // A modal's backdrop would dim the notice into a grey strip, and an Undo could run out unseen:
  // notices step aside while one is open and keep the time they had left.
  const covered = useModalOpen();
  return (
    <div className="toast-viewport" aria-live="polite" data-covered={covered || undefined}>
      {toasts.map((toast) => (
        <ToastItem
          covered={covered}
          durationMs={durationMs}
          key={toast.id}
          onDismiss={onDismiss}
          toast={toast}
        />
      ))}
    </div>
  );
}

function ToastItem({
  toast,
  onDismiss,
  durationMs,
  covered,
}: {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
  durationMs: number;
  covered: boolean;
}) {
  // Hovering or focusing the notice holds it, so an Undo can't vanish under the pointer.
  const [held, setHeld] = useState(false);
  const remaining = useRef(durationMs);

  useEffect(() => {
    if (toast.type === 'error' || held || covered) return;
    const started = Date.now();
    const timer = window.setTimeout(() => onDismiss(toast.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(1500, remaining.current - (Date.now() - started));
    };
  }, [covered, held, onDismiss, toast.id, toast.type]);

  return (
    <div
      className={`toast toast--${toast.type}`}
      onBlur={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      role={toast.type === 'error' ? 'alert' : 'status'}
    >
      <span className="toast__message">{toast.message}</span>
      {toast.action ? (
        <button
          className="toast__action"
          onClick={() => {
            toast.action!.onClick();
            onDismiss(toast.id);
          }}
          type="button"
        >
          {toast.action.label}
        </button>
      ) : null}
      <button
        aria-label="Dismiss notification"
        className="toast__close"
        onClick={() => onDismiss(toast.id)}
        type="button"
      >
        <X aria-hidden="true" />
      </button>
    </div>
  );
}
