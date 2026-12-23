import { OLDEST_AGE, YOUNGEST_AGE } from '@orkult/contracts/search-rules';
import { SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import type { FilterLabels } from './labels.ts';
import { FILTER_PARAMS, keptFields, type SearchQuery } from './query.ts';
import styles from './refine-form.module.css';

type Option = { value: string; label: string };

/** What this form asks itself; everything else of the search goes along unchanged. */
const ASKED = [
  FILTER_PARAMS.gender,
  FILTER_PARAMS.minAge,
  FILTER_PARAMS.maxAge,
  FILTER_PARAMS.relationship,
  FILTER_PARAMS.children,
  FILTER_PARAMS.sexualOrientation,
  FILTER_PARAMS.category,
  'page',
];

type RefineFormProps = {
  query: SearchQuery;
  labels: FilterLabels;
  /** "Resultados de pesquisa para sao paulo", on the left of the same band. */
  heading: ReactNode;
};

/**
 * "refinar os resultados ▸" (nov/2008), opened in place: what only people have, and the category
 * of a community [the fields inferred]. Only what everyone sees on a profile can be asked.
 */
export async function RefineForm({ query, labels, heading }: RefineFormProps) {
  const t = await getTranslations('Search');
  const { filters } = query;
  const people = query.tab === 'all' || query.tab === 'people';
  const communities = query.tab === 'all' || query.tab === 'communities';
  const ages = Array.from({ length: OLDEST_AGE - YOUNGEST_AGE + 1 }, (_, index) => {
    const age = String(YOUNGEST_AGE + index);
    return { value: age, label: age };
  });
  const select = (name: string, label: string, options: Option[], chosen: unknown) => (
    <label className={styles.field}>
      <span>{label}</span>
      <select name={name} defaultValue={chosen === undefined ? '' : String(chosen)}>
        <option value="">{t('any')}</option>
        {options.map(({ value, label: text }) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  const open = [
    filters.gender,
    filters.minAge,
    filters.maxAge,
    filters.relationship,
    filters.children,
    filters.sexualOrientation,
    filters.category,
  ].some((value) => value !== undefined);

  return (
    <details className={styles.refine} open={open}>
      <summary className={styles.band}>
        <span>{heading}</span>
        <span className={styles.toggle}>{t('refine')}</span>
      </summary>
      <form className={styles.form} action="/search">
        {keptFields(query, ASKED).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {people && (
          <>
            {select(FILTER_PARAMS.gender, t('gender'), labels.genders, filters.gender)}
            <div className={styles.field}>
              <span>{t('age')}</span>
              <span className={styles.ages}>
                <select
                  name={FILTER_PARAMS.minAge}
                  defaultValue={filters.minAge ?? ''}
                  aria-label={t('minAge')}
                >
                  <option value="">{t('any')}</option>
                  {ages.map(({ value }) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
                {t('ageTo')}
                <select
                  name={FILTER_PARAMS.maxAge}
                  defaultValue={filters.maxAge ?? ''}
                  aria-label={t('maxAge')}
                >
                  <option value="">{t('any')}</option>
                  {ages.map(({ value }) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </span>
            </div>
            {select(
              FILTER_PARAMS.relationship,
              t('relationship'),
              labels.relationships,
              filters.relationship,
            )}
            {select(FILTER_PARAMS.children, t('children'), labels.children, filters.children)}
            {select(
              FILTER_PARAMS.sexualOrientation,
              t('orientation'),
              labels.orientations,
              filters.sexualOrientation,
            )}
          </>
        )}
        {communities &&
          select(FILTER_PARAMS.category, t('categoryFilter'), labels.categories, filters.category)}
        <p className={styles.note}>{t('refineNote')}</p>
        <div className={styles.send}>
          <SmallButton>{t('search')}</SmallButton>
        </div>
      </form>
    </details>
  );
}
