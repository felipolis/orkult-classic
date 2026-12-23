import { fieldsOf, type Tab } from '@orkult/contracts/profile-fields';
import type { Field } from '@orkult/contracts/profiles';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { valueWriter } from './field-labels.ts';
import styles from './field-sections.module.css';
import { interestsIn, isInterest } from './interests.ts';

export type Row = { label: string; value: ReactNode };

/** The table of 2008: labels on the right of a column, rows light and dark in turn. */
export function FieldTable({ rows }: { rows: Row[] }) {
  return (
    <dl className={styles.fields}>
      {rows.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}:</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The rows of the general tab that are not the name, birthday and place, in their order. The
 * owner has "editar" beside "lista de presentes", as the help of November 2007 tells.
 */
export async function generalRows(fields: Field[], edits: boolean): Promise<Row[]> {
  const t = await getTranslations('ProfileFields');
  const write = await valueWriter();
  const find = (name: string) => fields.find((field) => field.name === name);
  const rows: Row[] = [];
  const languages = find('languages');
  if (languages) rows.push({ label: t('labels.languages'), value: write(languages) });
  const hereFor = find('hereFor');
  if (hereFor) {
    // "namoro (homens e mulheres)", as the profile of January 2008 writes it.
    const datingWith = find('datingWith');
    const value = hereFor.values
      .map((option) => {
        const name = write({ name: 'hereFor', values: [option] });
        return option === 'dating' && datingWith ? `${name} (${write(datingWith)})` : name;
      })
      .join(', ');
    rows.push({ label: t('shownHereFor'), value });
  }
  const aboutMe = find('aboutMe');
  if (aboutMe) rows.push({ label: t('labels.aboutMe'), value: write(aboutMe) });
  const wishlist = find('wishlist');
  if (wishlist || edits) {
    const value = (
      <>
        {edits && (
          <a className={styles.edit} href="/profile/edit#field-wishlist">
            {t('editWishlist')}
          </a>
        )}
        {wishlist && write(wishlist)}
      </>
    );
    rows.push({ label: t('labels.wishlist'), value });
  }
  return rows;
}

/** "What are these blue links in my profile?": each leads to who and what shares the interest. */
function Interests({ text }: { text: string }) {
  return interestsIn(text).map(({ text: part, href }, index) =>
    href ? (
      <a key={index} href={href}>
        {part}
      </a>
    ) : (
      part
    ),
  );
}

const SECTIONS: Exclude<Tab, 'general'>[] = ['social', 'contact', 'professional', 'personal'];

/** "ver perfil inteiro": one part for each other tab, only those with something the viewer sees. */
export async function FullProfile({ fields }: { fields: Field[] }) {
  const t = await getTranslations('ProfileFields');
  const tabs = await getTranslations('EditProfile');
  const write = await valueWriter();
  const parts = SECTIONS.flatMap((tab) => {
    const shown = fieldsOf(tab).flatMap(({ name }) => {
      const field = fields.find((each) => each.name === name);
      if (!field) return [];
      const value = write(field);
      return [{ name, value: isInterest(name) ? <Interests text={value} /> : value }];
    });
    if (shown.length === 0) return [];
    // The headline of "pessoal" heads its part, without a label.
    const headline = shown.find(({ name }) => name === 'headline')?.value;
    const rows = shown
      .filter(({ name }) => name !== 'headline')
      .map(({ name, value }) => ({ label: t(`labels.${name}`), value }));
    return [{ tab, headline, rows }];
  });
  if (parts.length === 0) return <p className={styles.nothing}>{t('nothingMore')}</p>;
  return parts.map(({ tab, headline, rows }) => (
    <section key={tab} className={styles.part}>
      <h2>{tabs(`tab.${tab}`)}</h2>
      {headline && <p className={styles.headline}>{headline}</p>}
      {rows.length > 0 && <FieldTable rows={rows} />}
    </section>
  ));
}
