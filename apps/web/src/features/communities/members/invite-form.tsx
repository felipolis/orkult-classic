'use client';

import { MAX_INVITED } from '@orkult/contracts/community-rules';
import { SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { communityLink } from '../links.ts';
import { inviteFriends } from './actions.ts';
import styles from './invite-form.module.css';

type InviteFormProps = { communityId: string; friends: { id: string; name: string }[] };

/** The friends to call to the community, up to fifty at a time [the form of 2008 is inferred]. */
export function InviteForm({ communityId, friends }: InviteFormProps) {
  const t = useTranslations('InviteFriends');
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const list = useRef<HTMLFieldSetElement>(null);

  // Whoever was ticked before the page woke up is ticked on the screen, but React was not told.
  useEffect(() => {
    const ticked = list.current?.querySelectorAll<HTMLInputElement>('input:checked') ?? [];
    setChosen(new Set(Array.from(ticked, ({ value }) => value)));
  }, []);

  function choose(friendId: string, on: boolean) {
    const next = new Set(chosen);
    if (on) next.add(friendId);
    else next.delete(friendId);
    setChosen(next);
  }

  return (
    <form action={inviteFriends} className={styles.form}>
      <input type="hidden" name="cmm" value={communityId} />
      <fieldset ref={list} className={styles.friends} aria-label={t('choose')}>
        {friends.map((friend) => (
          <label key={friend.id}>
            <input
              type="checkbox"
              name="friend"
              value={friend.id}
              checked={chosen.has(friend.id)}
              disabled={!chosen.has(friend.id) && chosen.size >= MAX_INVITED}
              onChange={(event) => choose(friend.id, event.target.checked)}
            />
            {friend.name}
          </label>
        ))}
      </fieldset>
      <div className={styles.buttons}>
        <SmallButton disabled={chosen.size === 0}>{t('invite')}</SmallButton>
        <SmallButtonLink href={communityLink(communityId)}>{t('cancel')}</SmallButtonLink>
        <span>{t('chosen', { count: chosen.size, max: MAX_INVITED })}</span>
      </div>
    </form>
  );
}
