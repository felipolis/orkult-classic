import type { ComponentProps, ReactNode } from 'react';
import styles from './form.module.css';

type FormRowsProps = { children: ReactNode; buttons: ReactNode };

/** The light blue block of a castro form, with its buttons under the line. */
export function FormRows({ children, buttons }: FormRowsProps) {
  return (
    <div>
      <div className={styles.rows}>{children}</div>
      <div className={styles.buttons}>{buttons}</div>
    </div>
  );
}

type FormRowProps = ComponentProps<'input'> & { name: string; label: string; hint?: string };

export function FormRow({ label, hint, ...input }: FormRowProps) {
  const hintId = `${input.name}-hint`;
  return (
    <div className={styles.row}>
      <label htmlFor={input.name}>{label}</label>
      <div>
        <input id={input.name} aria-describedby={hint && hintId} {...input} />
        {hint && (
          <p id={hintId} className={styles.hint}>
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}

type FieldRowProps = { label: string; htmlFor: string; children: ReactNode };

/** A row with more than one control, such as a day, a month and who may see them. */
export function FieldRow({ label, htmlFor, children }: FieldRowProps) {
  return (
    <div className={styles.row}>
      <label htmlFor={htmlFor}>{label}</label>
      <div className={styles.controls}>{children}</div>
    </div>
  );
}
