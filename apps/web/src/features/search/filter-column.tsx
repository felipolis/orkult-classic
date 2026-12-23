import { Frame } from '@orkult/ui';
import Image, { type StaticImageData } from 'next/image';
import { getTranslations } from 'next-intl/server';
import forumIcon from '@/features/communities/icons/forum.png';
import membersIcon from '@/features/communities/icons/members.png';
import styles from './filter-column.module.css';
import allIcon from './icons/all.png';
import globeIcon from './icons/globe.png';
import type { FilterLabels } from './labels.ts';
import { changed, type SearchQuery, type TabName } from './query.ts';

const ICONS: Record<TabName, StaticImageData> = {
  all: allIcon,
  people: membersIcon,
  communities: globeIcon,
  topics: forumIcon,
};
/** The places and languages listed, the most frequent first. */
const LISTED = 5;

type FilterColumnProps = {
  query: SearchQuery;
  countries: string[];
  languages: string[];
  labels: FilterLabels;
};

/**
 * The right column of the results (nov/2008): "filtrar por tipo", "por local" and "por idioma",
 * with the places and languages of what was found. A filter chosen shows with the way back.
 */
export async function FilterColumn({ query, countries, languages, labels }: FilterColumnProps) {
  const t = await getTranslations('Search');
  const { country, language } = query.filters;
  return (
    <Frame>
      <div className={styles.column}>
        <section>
          <h2 className={styles.heading}>{t('byKind')}</h2>
          <ul className={styles.kinds}>
            {(Object.keys(ICONS) as TabName[]).map((tab) => (
              <li key={tab} className={tab === query.tab ? styles.current : undefined}>
                <Image src={ICONS[tab]} alt="" width={16} height={16} />
                <a
                  href={changed(query, { tab })}
                  aria-current={tab === query.tab ? 'page' : undefined}
                >
                  {t(`tabs.${tab}`)}
                </a>
              </li>
            ))}
          </ul>
        </section>
        {(country || countries.length > 0) && (
          <section>
            <h2 className={styles.heading}>{t('byPlace')}</h2>
            <Choices
              chosen={country}
              values={countries}
              label={labels.country}
              link={(value) => changed(query, { filters: { ...query.filters, country: value } })}
              all={t('everyPlace')}
            />
          </section>
        )}
        {(language || languages.length > 0) && (
          <section>
            <h2 className={styles.heading}>{t('byLanguage')}</h2>
            <Choices
              chosen={language}
              values={languages}
              label={labels.language}
              link={(value) => changed(query, { filters: { ...query.filters, language: value } })}
              all={t('everyLanguage')}
            />
          </section>
        )}
      </div>
    </Frame>
  );
}

type ChoicesProps = {
  chosen: string | undefined;
  values: string[];
  label: (value: string) => string;
  link: (value: string | undefined) => string;
  all: string;
};

function Choices({ chosen, values, label, link, all }: ChoicesProps) {
  if (chosen) {
    return (
      <ul className={styles.choices}>
        <li>
          <b>{label(chosen)}</b>
        </li>
        <li>
          <a href={link(undefined)}>{all}</a>
        </li>
      </ul>
    );
  }
  return (
    <ul className={styles.choices}>
      {values.slice(0, LISTED).map((value) => (
        <li key={value}>
          <a href={link(value)}>{label(value)}</a>
        </li>
      ))}
    </ul>
  );
}
