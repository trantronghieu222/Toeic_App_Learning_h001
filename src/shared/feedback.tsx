'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './ui';
import styles from './ui.module.css';

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={styles.modal}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
      <Button onClick={onClose}>Đóng</Button>
    </dialog>
  );
}

export function Toast({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss: () => void;
}) {
  return (
    <div className={styles.toast}>
      <span role="status">{message}</span>
      {message && (
        <Button onClick={onDismiss} aria-label="Đóng thông báo">
          Đóng
        </Button>
      )}
    </div>
  );
}
