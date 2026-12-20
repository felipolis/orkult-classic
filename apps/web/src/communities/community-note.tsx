import { getTranslations } from 'next-intl/server';
import styles from './community-note.module.css';
import { isProblem, noteOf } from './notes.ts';

/** The yellow line at the top of a page after an action, or a red one when it failed. */
export async function CommunityNote({ note }: { note: string | undefined }) {
  const known = noteOf(note);
  if (!known) return null;
  const t = await getTranslations('CommunityNotes');
  return (
    <p role="status" className={isProblem(known) ? styles.problem : styles.note}>
      {t(known)}
    </p>
  );
}
