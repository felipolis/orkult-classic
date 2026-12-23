import type { Update } from '@orkult/contracts/notifications';
import { FIELD_BY_NAME, type ProfileField } from '@orkult/contracts/profile-fields';
import { SmallButton } from '@orkult/ui';
import Image, { type StaticImageData } from 'next/image';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import appIcon from '@/features/apps/icons/app.png';
import { appInfoLink } from '@/features/apps/links.ts';
import eventsIcon from '@/features/communities/icons/events.png';
import { eventLink } from '@/features/events/links.ts';
import photosIcon from '@/features/people/icons/photos.png';
import profileIcon from '@/features/people/icons/profile.png';
import testimonialsIcon from '@/features/people/icons/testimonials.png';
import videosIcon from '@/features/people/icons/videos.png';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { albumLink } from '@/features/photos/links.ts';
import { valueWriter } from '@/features/profile/fields/field-labels.ts';
import { ScrapTime } from '@/features/scraps/scrap-time.tsx';
import { testimonialsLink } from '@/features/testimonials/links.ts';
import { videosLink } from '@/features/videos/links.ts';
import { hideUpdate } from './actions.ts';
import styles from './update-list.module.css';

type What = NonNullable<Update['what']>;

const ICONS: Record<What['$case'], StaticImageData> = {
  photos: photosIcon,
  video: videosIcon,
  profile: profileIcon,
  status: profileIcon,
  testimonial: testimonialsIcon,
  going: eventsIcon,
  app: appIcon,
};

type UpdateListProps = {
  updates: Update[];
  /** On "minhas atualizações": each one with "ocultar". */
  hiding?: boolean;
};

/**
 * One line per update, with its icon, as the box of January 2008: who did what, with a link to
 * it, and when. A profile update lists the fields under it, as the box of 2007.
 */
export async function UpdateList({ updates, hiding = false }: UpdateListProps) {
  const t = await getTranslations('Updates');
  const fieldNames = await getTranslations('ProfileFields');
  const write = await valueWriter();
  const people = new Map(
    (await cardsOf([...new Set(updates.flatMap(peopleOf))])).map((card) => [card.userId, card]),
  );

  const items = updates.flatMap(({ id, actorId, at, what }) => {
    const actor = people.get(actorId);
    if (!actor || !what) return [];
    const name = (text: ReactNode) => <a href={profileLink(actorId)}>{text}</a>;
    let line: ReactNode;
    let under: ReactNode;
    switch (what.$case) {
      case 'photos':
        line = t.rich('photos', {
          name,
          album: (text) => <a href={albumLink(what.value.albumId)}>{text}</a>,
          person: fullName(actor),
          count: what.value.count,
          title: what.value.albumTitle,
        });
        break;
      case 'video':
        line = t.rich('video', {
          name,
          video: (text) => <a href={videosLink(actorId, what.value.videoId)}>{text}</a>,
          person: fullName(actor),
          title: what.value.title,
        });
        break;
      case 'profile': {
        line = t.rich('profile', { name, person: fullName(actor) });
        const fields = what.value.fields.filter(({ name: field }) => FIELD_BY_NAME.has(field));
        under = (
          <dl className={styles.fields}>
            {fields.map((field) => (
              <div key={field.name}>
                <dt>{fieldNames(`labels.${field.name as ProfileField['name']}`)}:</dt>
                <dd>{write(field)}</dd>
              </div>
            ))}
          </dl>
        );
        break;
      }
      case 'status':
        line = t.rich('status', { name, person: fullName(actor) });
        under = (
          <p className={styles.status}>
            <FormattedHtml html={what.value.html} inline />
          </p>
        );
        break;
      case 'testimonial': {
        const author = people.get(what.value.authorId);
        if (!author) return [];
        line = t.rich('testimonial', {
          name,
          testimonials: (text) => <a href={testimonialsLink(actorId)}>{text}</a>,
          author: (text) => <a href={profileLink(author.userId)}>{text}</a>,
          person: fullName(actor),
          authorName: fullName(author),
        });
        break;
      }
      case 'going':
        line = t.rich('going', {
          name,
          event: (text) => <a href={eventLink(what.value.eventId)}>{text}</a>,
          person: fullName(actor),
          title: what.value.title,
        });
        break;
      // The app's own words after the name, and which app said them under it, so no app can
      // pass for Orkult.
      case 'app':
        line = t.rich('app', { name, person: fullName(actor), title: what.value.title });
        under = (
          <p className={styles.via}>
            {t.rich('appVia', {
              app: (text) => <a href={appInfoLink(what.value.appId)}>{text}</a>,
              appTitle: what.value.appTitle,
            })}
          </p>
        );
        break;
    }
    return [{ id, at, icon: ICONS[what.$case], line, under }];
  });

  return (
    <ul className={styles.list}>
      {items.map(({ id, at, icon, line, under }) => (
        <li key={id} className={styles.item}>
          <Image src={icon} width={16} height={16} alt="" className={styles.icon} />
          <div className={styles.body}>
            <p className={styles.line}>
              <span>{line}</span>
              <span className={styles.time}>
                <ScrapTime sentAt={at} />
              </span>
            </p>
            {under}
          </div>
          {hiding && (
            <form action={hideUpdate} className={styles.hide}>
              <input type="hidden" name="id" value={id} />
              <SmallButton>{t('hide')}</SmallButton>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}

function peopleOf({ actorId, what }: Update): string[] {
  return what?.$case === 'testimonial' ? [actorId, what.value.authorId] : [actorId];
}
