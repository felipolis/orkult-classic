import { getTranslations } from 'next-intl/server';
import { questions } from '../server/questions.ts';
import { questionsLink } from './links.ts';
import styles from './question-news.module.css';

/** On the home page, while friends ask or answers wait to be read [the wording is inferred]. */
export async function QuestionNews({ userId }: { userId: string }) {
  const t = await getTranslations('Questions');
  const news = await questions()
    .countNews({ userId })
    .catch(() => undefined);
  if (!news) return null;
  return (
    <>
      {news.toAnswer > 0 && (
        <p className={styles.notice}>
          <a href={questionsLink()}>{t('toAnswerHome', { count: news.toAnswer })}</a>
        </p>
      )}
      {news.newAnswers > 0 && (
        <p className={styles.notice}>
          <a href={questionsLink()}>{t('newAnswersHome', { count: news.newAnswers })}</a>
        </p>
      )}
    </>
  );
}
