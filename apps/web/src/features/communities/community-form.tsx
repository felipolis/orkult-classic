'use client';

import {
  MAX_COMMUNITY_PHOTO_BYTES,
  MAX_DESCRIPTION_LENGTH,
  MAX_DOMAIN_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NEWS_KEYWORDS_LENGTH,
  MEMBERS_MESSAGE_LIMIT,
} from '@orkult/contracts/community-rules';
import { PHOTO_TYPES } from '@orkult/contracts/media-rules';
import { ErrorText, SendOnce, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { useOnAwake } from '@/lib/awake.ts';
import { saveCommunity } from './actions.ts';
import styles from './community-form.module.css';

type Choice = { value: string; label: string };
export type AccessName = 'open' | 'moderated' | 'validated';
export type SectionName = 'shown' | 'left' | 'off';

/** What the form starts with: a community as it is, or the choices of a new one. */
export type CommunityFields = {
  id?: string;
  name: string;
  description: string;
  category: string;
  language: string;
  country: string;
  access: AccessName;
  domain: string;
  membersOnly: boolean;
  forum: SectionName;
  polls: SectionName;
  events: SectionName;
  news: boolean;
  newsKeywords: string;
  refuseAnonymous: boolean;
  htmlFormatting: boolean;
  membersMessage: boolean;
};

type CommunityFormProps = {
  fields: CommunityFields;
  categories: Choice[];
  languages: Choice[];
  countries: Choice[];
  cancel: string;
};

/**
 * "Criar comunidade" (nome, descrição, categoria, idioma, país, tipo, foto: set/2008) and "editar
 * comunidade", where the owner also turns sections off or leaves them only in the column
 * (out/2007) and shows the news (dez/2007). The layout is that of the other forms of 2008.
 */
export function CommunityForm({
  fields,
  categories,
  languages,
  countries,
  cancel,
}: CommunityFormProps) {
  const t = useTranslations('CommunityForm');
  const [state, send, sending] = useActionState(saveCommunity, {});
  const [access, setAccess] = useState<AccessName>(fields.access);
  const [news, setNews] = useState(fields.news);
  const newsBox = useOnAwake<HTMLInputElement>(({ checked }) => setNews(checked));
  const accessList = useOnAwake<HTMLFieldSetElement>((list) => {
    const chosen = list.querySelector<HTMLInputElement>('input[name=access]:checked');
    if (chosen) setAccess(chosen.value as AccessName);
  });
  const tooBig = t('errors.tooBig', { kilobytes: MAX_COMMUNITY_PHOTO_BYTES / 1024 });
  const select = (name: string, label: string, options: Choice[], value: string) => (
    <>
      <label htmlFor={`community-${name}`}>{label}</label>
      <select id={`community-${name}`} name={name} defaultValue={value} required>
        <option value="" disabled>
          {t('choose')}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </>
  );
  const section = (name: 'forum' | 'polls' | 'events') => (
    <>
      <label htmlFor={`community-${name}`}>{t(`sections.${name}`)}</label>
      <select id={`community-${name}`} name={name} defaultValue={fields[name]}>
        <option value="shown">{t('modes.shown')}</option>
        <option value="left">{t('modes.left')}</option>
        <option value="off">{t('modes.off')}</option>
      </select>
    </>
  );

  return (
    <SendOnce className={styles.form} send={send} sending={sending}>
      {fields.id && <input type="hidden" name="cmm" value={fields.id} />}
      <div className={styles.rows}>
        <label htmlFor="community-name">{t('name')}</label>
        <input
          id="community-name"
          name="name"
          defaultValue={fields.name}
          maxLength={MAX_NAME_LENGTH}
          required
        />
        {select('category', t('category'), categories, fields.category)}
        {select('language', t('language'), languages, fields.language)}
        {select('country', t('country'), countries, fields.country)}
        <label htmlFor="community-description">{t('description')}</label>
        <textarea
          id="community-description"
          name="description"
          defaultValue={fields.description}
          maxLength={MAX_DESCRIPTION_LENGTH}
          rows={6}
          required
        />
        <span id="community-access" className={styles.label}>
          {t('access')}
        </span>
        <fieldset ref={accessList} className={styles.options} aria-labelledby="community-access">
          {(['open', 'moderated', 'validated'] as const).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="access"
                value={value}
                checked={access === value}
                onChange={() => setAccess(value)}
              />{' '}
              {t(`accesses.${value}`)}
            </label>
          ))}
          {access === 'validated' && (
            <label className={styles.domain}>
              {t('domain')}{' '}
              <input
                name="domain"
                defaultValue={fields.domain}
                maxLength={MAX_DOMAIN_LENGTH}
                placeholder="exemplo.edu.br"
                required
              />
            </label>
          )}
        </fieldset>
        <span id="community-content" className={styles.label}>
          {t('content')}
        </span>
        <fieldset className={styles.options} aria-labelledby="community-content">
          <label>
            <input
              type="radio"
              name="content"
              value="everyone"
              defaultChecked={!fields.membersOnly}
            />{' '}
            {t('contents.everyone')}
          </label>
          <label>
            <input
              type="radio"
              name="content"
              value="members"
              defaultChecked={fields.membersOnly}
            />{' '}
            {t('contents.members')}
          </label>
        </fieldset>
        {section('forum')}
        {section('polls')}
        {section('events')}
        <span className={styles.label}>{t('news')}</span>
        <label className={styles.check}>
          <input
            ref={newsBox}
            type="checkbox"
            name="news"
            checked={news}
            onChange={(event) => setNews(event.target.checked)}
          />{' '}
          {t('showNews')}
        </label>
        {news && (
          <>
            <label htmlFor="community-newsKeywords">{t('newsKeywords')}</label>
            <div className={styles.withHint}>
              <input
                id="community-newsKeywords"
                name="newsKeywords"
                defaultValue={fields.newsKeywords}
                maxLength={MAX_NEWS_KEYWORDS_LENGTH}
              />
              <span className={styles.hint}>
                {t('newsKeywordsHint', { max: MAX_NEWS_KEYWORDS_LENGTH })}
              </span>
            </div>
          </>
        )}
        <span className={styles.label}>{t('anonymous')}</span>
        <label className={styles.check}>
          <input type="checkbox" name="refuseAnonymous" defaultChecked={fields.refuseAnonymous} />{' '}
          {t('refuseAnonymous')}
        </label>
        <span className={styles.label}>{t('html')}</span>
        <label className={styles.check}>
          <input type="checkbox" name="htmlFormatting" defaultChecked={fields.htmlFormatting} />{' '}
          {t('allowHtml')}
        </label>
        {/* Only a moderated community could be written to, and only if its owner allowed it (2008). */}
        {access === 'moderated' && (
          <>
            <span className={styles.label}>{t('membersMessage')}</span>
            <label className={styles.check}>
              <input type="checkbox" name="membersMessage" defaultChecked={fields.membersMessage} />{' '}
              {t('allowMembersMessage', { max: MEMBERS_MESSAGE_LIMIT })}
            </label>
          </>
        )}
        <label htmlFor="community-photo">{t('photo')}</label>
        <div className={styles.withHint}>
          <input
            id="community-photo"
            type="file"
            name="photo"
            accept={PHOTO_TYPES.join(',')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.setCustomValidity(
                file && file.size > MAX_COMMUNITY_PHOTO_BYTES ? tooBig : '',
              );
            }}
          />
          <span className={styles.hint}>
            {t('photoRules', { kilobytes: MAX_COMMUNITY_PHOTO_BYTES / 1024 })}
          </span>
        </div>
      </div>
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t(fields.id ? 'save' : 'create')}</SmallButton>
        <SmallButtonLink href={cancel}>{t('cancel')}</SmallButtonLink>
        {state.error && (
          <ErrorText>{state.error === 'tooBig' ? tooBig : t(`errors.${state.error}`)}</ErrorText>
        )}
      </div>
    </SendOnce>
  );
}
