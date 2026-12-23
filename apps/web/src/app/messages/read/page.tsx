import { Frame, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { communityLink } from '../../../communities/links.ts';
import { FormattedHtml } from '../../../formatting/formatted-html.tsx';
import { folderKeyOf } from '../../../messages/folders.ts';
import { messagesLink, writeMessageLink } from '../../../messages/links.ts';
import { noticeKindOf, noticeLink } from '../../../messages/notice.ts';
import { MessagesForm, OpenedButtons } from '../../../messages/selecting.tsx';
import { PageLayout } from '../../../page/page-layout.tsx';
import { fullName, profileLink } from '../../../people/names.ts';
import { cardsOf, requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { PersonPhoto } from '../../../people/person-photo.tsx';
import { ScrapTime } from '../../../scraps/scrap-time.tsx';
import { communities } from '../../../server/communities.ts';
import { unlessInvalid } from '../../../server/connect.ts';
import { messages } from '../../../server/messages.ts';
import styles from './read.module.css';

type ReadPageProps = { searchParams: Promise<{ id?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Messages');
  return { title: t('title') };
}

/** One message, opened: read from then on. "responder" writes back to whoever sent it. */
export default async function ReadMessagePage({ searchParams }: ReadPageProps) {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('Messages');
  const { id } = await searchParams;
  // Someone else's message, or an id that cannot be one: there is nothing here.
  const opened = id
    ? await unlessInvalid(
        messages().openMessage({ ownerId: account.userId, messageId: id, keepUnread: false }),
        {
          message: undefined,
        },
      )
    : undefined;
  const message = opened?.message;
  const heading = message?.heading;
  if (!message || !heading) notFound();
  const folder = folderKeyOf(message.folder);
  const mine = heading.senderId === account.userId;

  const [people, community] = await Promise.all([
    cardsOf([...new Set([heading.senderId, ...heading.toIds])]),
    heading.communityId
      ? communities()
          .getCards({ communityIds: [heading.communityId] })
          .then(({ cards }) => cards[0])
      : undefined,
  ]);
  const personOf = new Map(people.map((card) => [card.userId, card]));
  const sender = personOf.get(heading.senderId);
  const named = heading.toIds.flatMap((each) => personOf.get(each) ?? []);
  const others = heading.toCount - named.length;
  const kind = noticeKindOf(heading.notice);
  const about = {
    name: sender ? fullName(sender) : t('someone'),
    title: heading.notice?.detail ?? '',
  };
  const subject = kind ? t(`notice.${kind}.subject`, about) : heading.subject || t('noSubject');

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame
        title={subject}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={messagesLink(folder)}>{t('title')}</a>{' '}
            &gt; {subject}
          </>
        }
      >
        <MessagesForm folder={folder} />
        <dl className={styles.heading}>
          <dt>{t('from')}:</dt>
          <dd>
            {sender ? (
              <a className={styles.person} href={profileLink(sender.userId)}>
                <PersonPhoto card={sender} size="mini" />
                {fullName(sender)}
              </a>
            ) : (
              <span className={styles.gone}>{t('gone')}</span>
            )}
          </dd>
          <dt>{t('to')}:</dt>
          <dd>
            {heading.communityId ? (
              community ? (
                <a href={communityLink(community.id)}>{t('membersOf', { name: community.name })}</a>
              ) : (
                <span className={styles.gone}>{t('communityGone')}</span>
              )
            ) : (
              <>
                {named.map((card, index) => (
                  <span key={card.userId}>
                    {index > 0 && ', '}
                    <a href={profileLink(card.userId)}>{fullName(card)}</a>
                  </span>
                ))}
                {others > 0 && (
                  <span className={styles.gone}>
                    {named.length > 0 && ' '}
                    {t(named.length > 0 ? 'andOthers' : 'people', { count: others })}
                  </span>
                )}
              </>
            )}
          </dd>
          <dt>{t('date')}:</dt>
          <dd>
            <ScrapTime sentAt={heading.sentAt} />
          </dd>
        </dl>
        <div className={styles.body}>
          {kind ? (
            <>
              <p>{t(`notice.${kind}.text`, about)}</p>
              <p>
                <a href={noticeLink(kind, heading.notice?.target ?? '', heading.senderId)}>
                  {t(`notice.${kind}.link`)}
                </a>
              </p>
            </>
          ) : (
            <FormattedHtml html={message.html} />
          )}
        </div>
        <div className={styles.buttons}>
          {!mine && sender && !kind && (
            <SmallButtonLink href={writeMessageLink({ re: heading.id })}>
              {t('reply')}
            </SmallButtonLink>
          )}
          <OpenedButtons
            messageId={heading.id}
            folder={folder}
            maySpam={folder === 'inbox' && !mine && !kind}
          />
          <SmallButtonLink href={messagesLink(folder)}>{t('back')}</SmallButtonLink>
        </div>
      </Frame>
    </PageLayout>
  );
}
