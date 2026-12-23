import { getTranslations } from 'next-intl/server';
import styles from '@/features/communities/community-note.module.css';

const NOTES = ['saved', 'removed', 'rated'] as const;
const PROBLEMS = ['tooMany', 'noStars', 'notRated'] as const;
type Note = (typeof NOTES)[number] | (typeof PROBLEMS)[number];

/** The yellow line after something is done to an app, or a red one when it could not be. */
export async function AppsNote({ note }: { note: string | undefined }) {
  const problem = (PROBLEMS as readonly string[]).includes(note ?? '');
  if (!problem && !(NOTES as readonly string[]).includes(note ?? '')) return null;
  const t = await getTranslations('AppsNotes');
  return (
    <p role="status" className={problem ? styles.problem : styles.note}>
      {t(note as Note)}
    </p>
  );
}
