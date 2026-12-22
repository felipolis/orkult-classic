import type { Metadata } from 'next';
import styles from './not-found.module.css';

export const metadata: Metadata = { title: 'Página não encontrada' };

/** An address that is wrong, or a page this role does not open. */
export default function NotFound() {
  return (
    <main className={styles.page}>
      <h1>Página não encontrada</h1>
      <p>
        <a href="/">Voltar ao painel</a>
      </p>
    </main>
  );
}
