'use client';

import { useState } from 'react';
import styles from './post-form.module.css';

/**
 * A day and an hour, as the person's computer reads them; the form sends the moment itself, so
 * the server needs no time zone to understand it.
 */
export function MomentInput({ name, label }: { name: string; label: string }) {
  const [moment, setMoment] = useState('');
  return (
    <label className={styles.field}>
      {label}
      <input
        type="datetime-local"
        className={styles.moment}
        required
        onChange={(event) => {
          const time = new Date(event.target.value).getTime();
          setMoment(Number.isFinite(time) ? String(time) : '');
        }}
      />
      <input type="hidden" name={name} value={moment} />
    </label>
  );
}
