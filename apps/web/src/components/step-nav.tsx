import type { ReactNode } from 'react';
import styles from './step-nav.module.css';

type StepNavProps = {
  /** What is paged, for a screen reader. */
  label: string;
  /** In the order they show; without an address there is no page to go to. */
  steps: { text: ReactNode; to: string | false }[];
};

/** "primeira | < anterior | próxima > | última", grey where there is no page to go to. */
export function StepNav({ label, steps }: StepNavProps) {
  return (
    <nav className={styles.steps} aria-label={label}>
      {steps.map(({ text, to }, index) => (
        <span key={index}>{to ? <a href={to}>{text}</a> : text}</span>
      ))}
    </nav>
  );
}
