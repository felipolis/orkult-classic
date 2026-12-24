'use client';

import {
  MAX_ALBUM_DESCRIPTION_LENGTH,
  MAX_ALBUM_TITLE_LENGTH,
} from '@orkult/contracts/media-rules';
import { ErrorText, SendOnce, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { useOnAwake } from '@/lib/awake.ts';
import { saveAlbum } from '../actions.ts';
import styles from './album-form.module.css';

export type AudienceName = 'everyone' | 'friends' | 'chosen';
type Choice = { id: string; name: string };

type AlbumFormProps = {
  /** The album to change; without one, a new album. */
  album?: {
    id: string;
    title: string;
    description: string;
    audience: AudienceName;
    chosenIds: string[];
  };
  friends: Choice[];
  groups: Choice[];
  cancel: string;
};

/**
 * "Criar novo álbum" and "Editar álbum" (dez/2008): título, descrição, compartilhar com, and the
 * friends to choose when only some may see it. A group puts in whoever is in it now [inferred:
 * 2008 chose them with an autocomplete; here they are listed].
 */
export function AlbumForm({ album, friends, groups, cancel }: AlbumFormProps) {
  const t = useTranslations('AlbumForm');
  const [state, send, sending] = useActionState(saveAlbum, {});
  const [audience, setAudience] = useState<AudienceName>(album?.audience ?? 'everyone');
  const audienceField = useOnAwake<HTMLSelectElement>(({ value }) =>
    setAudience(value as AudienceName),
  );
  const chosen = new Set(album?.chosenIds);

  return (
    <SendOnce className={styles.form} send={send} sending={sending}>
      {album && <input type="hidden" name="aid" value={album.id} />}
      <div className={styles.rows}>
        <label htmlFor="album-title">{t('title')}</label>
        <input
          id="album-title"
          name="title"
          defaultValue={album?.title}
          maxLength={MAX_ALBUM_TITLE_LENGTH}
          required
        />
        <label htmlFor="album-description">{t('description')}</label>
        <textarea
          id="album-description"
          name="description"
          defaultValue={album?.description}
          maxLength={MAX_ALBUM_DESCRIPTION_LENGTH}
          rows={3}
        />
        <label htmlFor="album-audience">{t('shareWith')}</label>
        <select
          ref={audienceField}
          id="album-audience"
          name="audience"
          value={audience}
          onChange={(event) => setAudience(event.target.value as AudienceName)}
        >
          <option value="everyone">{t('audiences.everyone')}</option>
          <option value="friends">{t('audiences.friends')}</option>
          <option value="chosen">{t('audiences.chosen')}</option>
        </select>
        {audience === 'chosen' && (
          <>
            <span id="album-chosen" className={styles.label}>
              {t('chooseFriends')}
            </span>
            <fieldset className={styles.choices} aria-labelledby="album-chosen">
              {groups.length > 0 && (
                <fieldset>
                  <legend>{t('groups')}</legend>
                  {groups.map((group) => (
                    <label key={group.id}>
                      <input type="checkbox" name="group" value={group.id} /> {group.name}
                    </label>
                  ))}
                </fieldset>
              )}
              <fieldset>
                <legend>{t('friends')}</legend>
                {friends.length === 0 && <p className={styles.none}>{t('noFriends')}</p>}
                {friends.map((friend) => (
                  <label key={friend.id}>
                    <input
                      type="checkbox"
                      name="friend"
                      value={friend.id}
                      defaultChecked={chosen.has(friend.id)}
                    />{' '}
                    {friend.name}
                  </label>
                ))}
              </fieldset>
            </fieldset>
          </>
        )}
      </div>
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t(album ? 'save' : 'create')}</SmallButton>
        <SmallButtonLink href={cancel}>{t('cancel')}</SmallButtonLink>
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
