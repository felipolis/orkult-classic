import 'server-only';
import { FIELD_BY_NAME, type ProfileField } from '@orkult/contracts/profile-fields';
import type { Field } from '@orkult/contracts/profiles';
import { getLocale, getTranslations } from 'next-intl/server';

/** Lists whose options are their own names in every language: degrees and years. */
const AS_WRITTEN = new Set(['degree', 'year']);
type Unnamed = 'languages' | 'degree' | 'year';

/** Every option of profile-fields.ts that a language must name. */
type CatalogOption = ProfileField extends infer Field
  ? Field extends {
      name: infer Name extends string;
      options: readonly (infer Option extends string)[];
    }
    ? Name extends Unnamed
      ? never
      : `options.${Name}.${Option}`
    : never
  : never;

/** Names an option of a field in the person's language; languages are named by the browser's list. */
export async function optionLabeler(): Promise<(field: string, option: string) => string> {
  const t = await getTranslations('ProfileFields');
  const languages = new Intl.DisplayNames([await getLocale()], { type: 'language' });
  return (field, option) => {
    if (field === 'languages') return languages.of(option) ?? option;
    if (AS_WRITTEN.has(field)) return option;
    // Which field this is is known only at run time. Still, t takes CatalogOption only while
    // each language names every option of the list: a missing name fails to compile.
    return t(`options.${field}.${option}` as CatalogOption);
  };
}

/** A field as the profile shows it: the options picked in a row, the height in centimeters. */
export async function valueWriter(): Promise<(field: Field) => string> {
  const t = await getTranslations('ProfileFields');
  const label = await optionLabeler();
  return ({ name, values }) => {
    const spec = FIELD_BY_NAME.get(name);
    if (spec?.kind === 'number') return t('height', { value: values[0] ?? '' });
    if (spec?.kind === 'choice' || spec?.kind === 'choices') {
      return values.map((value) => label(name, value)).join(', ');
    }
    return values.join('');
  };
}
