'use client';

import { type ReactNode, useEffect, useId, useRef } from 'react';
import styles from './dialog-box.module.css';

type DialogBoxProps = {
  title: string;
  /** Esc, for whoever uses the keyboard; the box itself is closed by no longer being drawn. */
  onCancel: () => void;
  children: ReactNode;
};

/** A box over the page, white like the others of 2008, that waits for an answer. */
export function DialogBox({ title, onCancel, children }: DialogBoxProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // The window that chooses a file, inside the box, sends the same event when it is closed.
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <h2 id={titleId} className={styles.title}>
        {title}
      </h2>
      {children}
    </dialog>
  );
}
