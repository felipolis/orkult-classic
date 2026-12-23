import { LinkButton, SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { ScrapTime } from '@/features/scraps/scrap-time.tsx';
import { removeAnswer, removeQuestion, skipQuestion, thankAnswer } from './actions.ts';
import { AnswerBox } from './answer-box.tsx';
import styles from './question-item.module.css';
import type { QuestionView } from './question-view.ts';

type QuestionItemProps = {
  question: QuestionView;
  viewerId: string;
  /** In the list of what friends asked: it may be left without an answer. */
  waiting?: boolean;
  /** The page to come back to. */
  back: string;
};

/** A question with its answers together under it, and what the person signed in may do. */
export async function QuestionItem({ question, viewerId, waiting, back }: QuestionItemProps) {
  const t = await getTranslations('Questions');
  const { asker, answers, told } = question;
  const own = asker.userId === viewerId;
  const answered = answers.some(({ authorId }) => authorId === viewerId);
  return (
    <li className={styles.question}>
      <a className={styles.photo} href={profileLink(asker.userId)}>
        <PersonPhoto card={asker} size="mini" />
      </a>
      <div className={styles.body}>
        <a className={styles.name} href={profileLink(asker.userId)}>
          {fullName(asker)}
        </a>
        :
        <FormattedHtml html={question.html} />
        <p className={styles.about}>
          {question.label && <b>{question.label}</b>}
          {question.label && ' · '}
          {t(question.amongFriends ? 'askedAmong' : 'askedChosen')}
        </p>
        {told.length > 0 && (
          <p className={styles.about}>{t('told', { names: told.map(fullName).join(', ') })}</p>
        )}
      </div>
      <div className={styles.side}>
        <ScrapTime sentAt={question.askedAt} />
        {own && (
          <form action={removeQuestion}>
            <input type="hidden" name="id" value={question.id} />
            <input type="hidden" name="back" value={back} />
            <SmallButton>{t('remove')}</SmallButton>
          </form>
        )}
      </div>
      <div className={styles.under}>
        {answers.length > 0 && (
          <ul className={styles.answers} aria-label={t('answers')}>
            {answers.map((answer) => (
              <li key={answer.id} className={answer.fresh ? styles.fresh : undefined}>
                <div className={styles.body}>
                  <a className={styles.name} href={profileLink(answer.authorId)}>
                    {fullName(answer.author)}
                  </a>
                  :
                  <FormattedHtml html={answer.html} />
                  {answer.thanked && (
                    <p className={styles.thanked}>
                      {t(own ? 'youThanked' : 'thanked', { name: asker.firstName })}
                    </p>
                  )}
                </div>
                <div className={styles.side}>
                  {answer.fresh && <span className={styles.new}>{t('new')}</span>}
                  <ScrapTime sentAt={answer.answeredAt} />
                  {own && (
                    <form action={thankAnswer}>
                      <input type="hidden" name="id" value={answer.id} />
                      <input type="hidden" name="back" value={back} />
                      <LinkButton name="thanked" value={answer.thanked ? 'no' : 'yes'}>
                        {t(answer.thanked ? 'takeThanksBack' : 'thank')}
                      </LinkButton>
                    </form>
                  )}
                  {(own || answer.authorId === viewerId) && (
                    <form action={removeAnswer}>
                      <input type="hidden" name="id" value={answer.id} />
                      <input type="hidden" name="back" value={back} />
                      <LinkButton>{t('remove')}</LinkButton>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {own && answers.length === 0 && <p className={styles.about}>{t('noAnswers')}</p>}
        {!own && !answered && (
          <div className={styles.actions}>
            <AnswerBox questionId={question.id} askerFirstName={asker.firstName} back={back} />
            {waiting && (
              <form action={skipQuestion}>
                <input type="hidden" name="id" value={question.id} />
                <LinkButton>{t('skip')}</LinkButton>
              </form>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
