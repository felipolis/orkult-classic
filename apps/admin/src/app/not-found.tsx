import type { Metadata } from 'next';
import styles from './not-found.module.css';

/** Word for word the title of the site's own page, so nothing tells the panel apart. */
export const metadata: Metadata = { title: { absolute: 'orkult - Página não encontrada' } };

/** Anyone who is not of the staff lands here too: the same page as an address that is wrong. */
export default function NotFound() {
  return (
    <main className={styles.page}>
      <h1>Página não encontrada</h1>
      <p>
        <a href="/home">Voltar ao orkult</a>
      </p>
    </main>
  );
}
