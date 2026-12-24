'use client';

import {
  MAX_EVENT_ADDRESS,
  MAX_EVENT_DETAILS,
  MAX_EVENT_TITLE,
  MAX_INVITED_AT_ONCE,
} from '@orkult/contracts/event-rules';
import { ErrorText, LinkButton, SendOnce, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useId, useState, useSyncExternalStore } from 'react';
import { useAwake } from '@/lib/awake.ts';
import { createEvent, editEvent } from './actions.ts';
import styles from './event-form.module.css';

/** How many names of guests show; the others are only counted. */
const NAMES_SHOWN = 10;

export type PrivacyName = 'open' | 'public' | 'private';
type Friend = { id: string; name: string };

type EventFormProps = {
  /** The event to change; without one, a new event. */
  event?: {
    id: string;
    title: string;
    privacy: PrivacyName;
    date: string;
    time: string;
    timeZone: string;
    address: string;
    details: string;
  };
  /** The friends one may invite: those not ignored either way. */
  friends: Friend[];
  /** Already among the guests: shown chosen, and not sent again. */
  invitedIds?: string[];
  /** Chosen from the start, such as the friend whose page it is. */
  chosenIds?: string[];
  /** Today where the browser is, the first day one may choose. */
  today: string;
  cancel: string;
};

/**
 * "Convidar para um evento" and the page that edits one, as in the capture of oct/2008: título
 * with the privacy beside it, data, hora, detalhes and convidados, each with its "mudar"; "mais
 * detalhes" opens the address.
 */
export function EventForm(props: EventFormProps) {
  const { event, friends, invitedIds = [], chosenIds = [], today, cancel } = props;
  const t = useTranslations('EventFields');
  const [state, send, sending] = useActionState(event ? editEvent : createEvent, {});
  const [privacy, setPrivacy] = useState<PrivacyName>(event?.privacy ?? 'open');
  const [choosingPrivacy, setChoosingPrivacy] = useState(false);
  const [moreDetails, setMoreDetails] = useState(Boolean(event?.address));
  const invited = new Set(invitedIds);
  const [chosen, setChosen] = useState(() => new Set(chosenIds.filter((id) => !invited.has(id))));
  const [choosingGuests, setChoosingGuests] = useState(false);
  const awake = useAwake();
  const ids = useId();
  const field = (name: string) => `${ids}-${name}`;
  const guestNames = friends
    .filter(({ id }) => invited.has(id) || chosen.has(id))
    .map(({ name }) => name);
  // The time zone of the page: where the event happens, almost always. An event keeps its own.
  const browserZone = useSyncExternalStore(neverChanges, zoneOfBrowser, noZoneYet);
  const timeZone = event?.timeZone ?? browserZone;

  function choose(id: string, on: boolean) {
    setChosen((all) => {
      const next = new Set(all);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <SendOnce className={styles.form} send={send} sending={sending}>
      {event && <input type="hidden" name="id" value={event.id} />}
      <input type="hidden" name="timeZone" value={timeZone} />
      <input type="hidden" name="privacy" value={privacy} />
      {[...chosen].map((id) => (
        <input key={id} type="hidden" name="guest" value={id} />
      ))}
      <div className={styles.rows}>
        <label htmlFor={field('title')}>{t('title')}</label>
        <div className={styles.line}>
          <input
            id={field('title')}
            className={styles.title}
            name="title"
            defaultValue={event?.title}
            maxLength={MAX_EVENT_TITLE}
            required
          />
          <span className={styles.aside}>
            ({t(`privacies.${privacy}`)} -{' '}
            <LinkButton type="button" onClick={() => setChoosingPrivacy(!choosingPrivacy)}>
              {t('change')}
            </LinkButton>
            )
          </span>
        </div>
        {choosingPrivacy && (
          <fieldset className={styles.choices} aria-label={t('privacy')}>
            {(['open', 'public', 'private'] as const).map((name) => (
              <label key={name}>
                <input
                  type="radio"
                  checked={privacy === name}
                  onChange={() => {
                    setPrivacy(name);
                    setChoosingPrivacy(false);
                  }}
                />{' '}
                {t(`privacies.${name}`)}
              </label>
            ))}
          </fieldset>
        )}
        <label htmlFor={field('date')}>{t('date')}</label>
        <input
          id={field('date')}
          className={styles.date}
          name="date"
          type="date"
          min={today}
          defaultValue={event?.date}
          required
        />
        <label htmlFor={field('time')}>{t('time')}</label>
        <input
          id={field('time')}
          className={styles.time}
          name="time"
          type="time"
          defaultValue={event?.time}
        />
        {moreDetails && (
          <>
            <label htmlFor={field('address')}>{t('where')}</label>
            <input
              id={field('address')}
              className={styles.wide}
              name="address"
              defaultValue={event?.address}
              maxLength={MAX_EVENT_ADDRESS}
              placeholder={t('addressHint')}
            />
          </>
        )}
        <label htmlFor={field('details')}>{t('details')}</label>
        <textarea
          id={field('details')}
          className={styles.wide}
          name="details"
          rows={3}
          defaultValue={event?.details}
          maxLength={MAX_EVENT_DETAILS}
        />
        <span className={styles.label}>{t('guests')}</span>
        <div className={styles.line}>
          <span className={styles.aside}>
            {guestNames.length === 0 ? t('nobody') : guestNames.slice(0, NAMES_SHOWN).join(', ')}
            {guestNames.length > NAMES_SHOWN &&
              ` ${t('andMore', { count: guestNames.length - NAMES_SHOWN })}`}
          </span>
          <SmallButton type="button" onClick={() => setChoosingGuests(!choosingGuests)}>
            {t('change')}
          </SmallButton>
        </div>
        {choosingGuests && (
          <fieldset className={styles.choices} aria-label={t('chooseGuests')}>
            {friends.length === 0 && <p className={styles.none}>{t('noFriends')}</p>}
            {friends.map((friend) => (
              <label key={friend.id}>
                <input
                  type="checkbox"
                  checked={invited.has(friend.id) || chosen.has(friend.id)}
                  disabled={
                    invited.has(friend.id) ||
                    (!chosen.has(friend.id) && chosen.size >= MAX_INVITED_AT_ONCE)
                  }
                  onChange={(change) => choose(friend.id, change.target.checked)}
                />{' '}
                {friend.name}
              </label>
            ))}
          </fieldset>
        )}
      </div>
      <div className={styles.buttons}>
        <SmallButton disabled={!awake} aria-disabled={sending}>
          {t(event ? 'save' : 'create')}
        </SmallButton>
        <SmallButtonLink href={cancel}>{t('cancel')}</SmallButtonLink>
        {!moreDetails && (
          <span className={styles.more}>
            <LinkButton type="button" onClick={() => setMoreDetails(true)}>
              {t('moreDetails')}
            </LinkButton>
          </span>
        )}
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}

/**
 * A new event happens in the time zone of whoever writes it, which only the browser knows: the
 * page made on the server has none, and the browser fills it in as it takes the page over.
 */
const zoneOfBrowser = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const noZoneYet = () => '';
const neverChanges = () => () => {};
