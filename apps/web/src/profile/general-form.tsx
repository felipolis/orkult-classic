'use client';

import {
  MAX_NAME_LENGTH,
  MAX_PLACE_LENGTH,
  OLDEST_BIRTH_YEAR,
} from '@orkult/contracts/people-rules';
import type { General } from '@orkult/contracts/profiles';
import { ErrorText, FieldRow, FormRow, FormRows, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { type ReactNode, useActionState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import type { GeneralFormState } from './actions.ts';
import type { Choices } from './choices.ts';

type GeneralFormProps = {
  action: (state: GeneralFormState, form: FormData) => Promise<GeneralFormState>;
  choices: Choices;
  /** What is filled in now, or the defaults of a new profile. */
  current: Partial<General>;
  /** A new profile also asks to accept the terms. */
  creating?: boolean;
  /** The rest of the tab, saved with it: languages, "interessado em" and "quem sou eu". */
  children?: ReactNode;
};

/** The general tab: name, who the person is, and a key on what others may see. */
export function GeneralForm({
  action,
  choices,
  current,
  creating = false,
  children,
}: GeneralFormProps) {
  const t = useTranslations('GeneralForm');
  const [state, send, sending] = useActionState(action, {});
  const shown: Partial<General> = state.typed ?? current;
  // A new key makes React fill the fields again with what came back.
  const key = JSON.stringify(state);

  const audience = (field: keyof General, label: string) => (
    <select name={field} aria-label={t('whoSees', { field: label })} defaultValue={shown[field]}>
      {choices.audiences.map(({ value, label: name }) => (
        <option key={value} value={value}>
          {name}
        </option>
      ))}
    </select>
  );

  return (
    <SendOnce send={send} sending={sending} key={key}>
      {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      <FormRows
        buttons={
          <SmallButton aria-disabled={sending}>{t(creating ? 'create' : 'save')}</SmallButton>
        }
      >
        <FormRow
          name="firstName"
          label={t('firstName')}
          defaultValue={shown.firstName}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="given-name"
          required
        />
        <FormRow
          name="lastName"
          label={t('lastName')}
          defaultValue={shown.lastName}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="family-name"
          required
        />
        <FieldRow label={t('gender')} htmlFor="gender">
          <select id="gender" name="gender" defaultValue={shown.gender ?? ''} required>
            <option value="" disabled>
              {t('choose')}
            </option>
            {choices.genders.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </FieldRow>
        <FieldRow label={t('relationship')} htmlFor="relationship">
          <select id="relationship" name="relationship" defaultValue={shown.relationship}>
            {choices.relationships.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {audience('relationshipAudience', t('relationship'))}
        </FieldRow>
        <FieldRow label={t('birthday')} htmlFor="birthDay">
          <select id="birthDay" name="birthDay" defaultValue={shown.birthDay ?? ''} required>
            <option value="" disabled>
              {t('day')}
            </option>
            {Array.from({ length: 31 }, (_, index) => (
              <option key={index} value={index + 1}>
                {index + 1}
              </option>
            ))}
          </select>
          <select
            name="birthMonth"
            aria-label={t('month')}
            defaultValue={shown.birthMonth ?? ''}
            required
          >
            <option value="" disabled>
              {t('month')}
            </option>
            {choices.months.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {audience('birthdayAudience', t('birthday'))}
        </FieldRow>
        <FieldRow label={t('birthYear')} htmlFor="birthYear">
          <input
            id="birthYear"
            name="birthYear"
            type="number"
            inputMode="numeric"
            min={OLDEST_BIRTH_YEAR}
            max={new Date().getFullYear()}
            defaultValue={shown.birthYear}
            size={4}
            required
          />
          {audience('birthYearAudience', t('birthYear'))}
        </FieldRow>
        <FormRow
          name="city"
          label={t('city')}
          defaultValue={shown.city}
          maxLength={MAX_PLACE_LENGTH}
          autoComplete="address-level2"
        />
        <FormRow
          name="state"
          label={t('state')}
          defaultValue={shown.state}
          maxLength={MAX_PLACE_LENGTH}
          autoComplete="address-level1"
        />
        <FieldRow label={t('country')} htmlFor="country">
          <select id="country" name="country" defaultValue={shown.country ?? ''} required>
            <option value="" disabled>
              {t('choose')}
            </option>
            {choices.countries.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {audience('placeAudience', t('place'))}
        </FieldRow>
        {children}
        {creating && (
          <FieldRow label="" htmlFor="terms">
            <input
              id="terms"
              name="terms"
              type="checkbox"
              defaultChecked={state.acceptsTerms}
              required
            />
            <label htmlFor="terms">
              {t.rich('terms', { terms: (text) => <a href="/terms">{text}</a> })}
            </label>
          </FieldRow>
        )}
      </FormRows>
    </SendOnce>
  );
}
