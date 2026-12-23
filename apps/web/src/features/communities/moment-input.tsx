'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './forum/post-form.module.css';

/** A moment as the field writes it, in the hours of the person's computer. */
function localTime(moment: number): string {
  const date = new Date(moment);
  return new Date(moment - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** The moment the field says, as the form sends it; empty for none. */
function momentIn(field: HTMLInputElement | null): string {
  const time = new Date(field?.value ?? '').getTime();
  return Number.isFinite(time) ? String(time) : '';
}

type MomentInputProps = {
  name: string;
  label: string;
  /** The moment it starts with, when one is being changed. */
  initial?: number;
};

/**
 * A day and an hour, as the person's computer reads them; the form sends the moment itself, so
 * the server needs no time zone to understand it.
 */
export function MomentInput({ name, label, initial }: MomentInputProps) {
  const field = useRef<HTMLInputElement>(null);
  const [moment, setMoment] = useState('');

  useEffect(() => {
    if (field.current && !field.current.value && initial !== undefined) {
      field.current.value = localTime(initial);
    }
    // Whoever chose it before the page woke up is heard too.
    setMoment(momentIn(field.current));
  }, [initial]);

  return (
    <label className={styles.field}>
      {label}
      <input
        type="datetime-local"
        className={styles.moment}
        required
        ref={field}
        onChange={(event) => setMoment(momentIn(event.target))}
      />
      <input type="hidden" name={name} value={moment} />
    </label>
  );
}
