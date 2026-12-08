'use client';

import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Clear',
  cancelLabel = 'Cancel',
  onCancel,
  onConfirm,
  error,
  tone = 'danger',
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
  error?: string;
  tone?: 'danger' | 'primary';
}) {
  if (!open) {
    return null;
  }

  return (
    <Modal title={title} onClose={onCancel}>
      <div className="modal__body">
        <p>{description}</p>
        {error ? (
          <p className="modal__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <footer className="modal__footer">
        <Button tone="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button tone={tone} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </footer>
    </Modal>
  );
}
