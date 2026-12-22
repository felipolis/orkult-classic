'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './post-form.module.css';

/**
 * A day and an hour, as the person's computer reads them; the form sends the moment itself, so
 * the server needs no time zone to understand it.
 */
export function MomentInput({ name, label }: { name: string; label: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [moment, setMoment] = useState('');

  function read() {
    const time = new Date(field.current?.value ?? '').getTime();
    setMoment(Number.isFinite(time) ? String(time) : '');
  }

  // Whoever chose it before the page woke up is heard too.
  useEffect(read, []);

  return (
    <label className={styles.field}>
      {label}
      <input type="datetime-local" className={styles.moment} required ref={field} onChange={read} />
      <input type="hidden" name={name} value={moment} />
    </label>
  );
}
