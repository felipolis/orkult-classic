'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useOnAwake } from '@/lib/awake.ts';
import styles from './requesters-choice.module.css';

type Country = { value: string; label: string };
type RequestersChoiceProps = {
  countries: Country[];
  /** The codes chosen; none when anyone may ask. */
  chosen: string[];
};

/** "who may send me friend requests" (Help, October 2008): anyone, or people from some countries. */
export function RequestersChoice({ countries, chosen: saved }: RequestersChoiceProps) {
  const t = useTranslations('Settings');
  const [only, setOnly] = useState(saved.length > 0);
  const [chosen, setChosen] = useState(saved);
  const onlySome = useOnAwake<HTMLInputElement>(({ checked }) => setOnly(checked));
  return (
    <>
      <label>
        <input
          type="radio"
          name="requesters"
          value="anyone"
          checked={!only}
          onChange={() => setOnly(false)}
        />
        {t('anyone')}
      </label>
      <label>
        <input
          ref={onlySome}
          type="radio"
          name="requesters"
          value="countries"
          checked={only}
          onChange={() => setOnly(true)}
        />
        {t('onlyCountries')}
      </label>
      {only && (
        <div className={styles.countries}>
          {chosen.length > 0 && (
            <ul className={styles.chosen}>
              {countries
                .filter(({ value }) => chosen.includes(value))
                .map(({ value, label }) => (
                  <li key={value}>
                    <input type="hidden" name="country" value={value} />
                    {label}
                    <button
                      type="button"
                      aria-label={t('removeCountry', { country: label })}
                      onClick={() => setChosen(chosen.filter((each) => each !== value))}
                    >
                      ×
                    </button>
                  </li>
                ))}
            </ul>
          )}
          <select
            aria-label={t('addCountry')}
            value=""
            // With no country chosen the choice would let nobody in.
            required={chosen.length === 0}
            onChange={(event) => setChosen([...chosen, event.target.value])}
          >
            <option value="" disabled>
              {t('addCountry')}
            </option>
            {countries
              .filter(({ value }) => !chosen.includes(value))
              .map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
          </select>
        </div>
      )}
    </>
  );
}
