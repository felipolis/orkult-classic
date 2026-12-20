import 'server-only';
import { Access, type Community, ContentPrivacy } from '@orkult/contracts/communities';
import { CATEGORIES } from '@orkult/contracts/community-rules';
import { countries } from '@orkult/contracts/people-rules';
import { LANGUAGES } from '@orkult/contracts/profile-fields';
import { getLocale, getTranslations } from 'next-intl/server';

/** The words of a community's settings in the reader's language. */
export async function communityLabels() {
  const t = await getTranslations('CommunityLabels');
  const locale = await getLocale();
  const languages = new Intl.DisplayNames([locale], { type: 'language' });
  const countries = new Intl.DisplayNames([locale], { type: 'region' });
  return {
    category: (slug: string) => t(`categories.${slug}` as 'categories.other'),
    language: (tag: string) => languages.of(tag) ?? tag,
    country: (code: string) => countries.of(code) ?? code,
    access: ({ access, emailDomain }: Community) =>
      access === Access.ACCESS_VALIDATED
        ? t('access.validated', { domain: emailDomain })
        : t(access === Access.ACCESS_MODERATED ? 'access.moderated' : 'access.open'),
    content: ({ content }: Community) =>
      t(
        content === ContentPrivacy.CONTENT_PRIVACY_MEMBERS ? 'content.members' : 'content.everyone',
      ),
  };
}

/** The lists of the community's form, each in alphabetical order of the reader's language. */
export async function communityChoices() {
  const labels = await communityLabels();
  const locale = await getLocale();
  const byLabel = (a: { label: string }, b: { label: string }) =>
    a.label.localeCompare(b.label, locale);
  const list = (values: readonly string[], label: (value: string) => string) =>
    values.map((value) => ({ value, label: label(value) })).sort(byLabel);
  return {
    categories: list(CATEGORIES, labels.category),
    languages: list(LANGUAGES, labels.language),
    countries: list(countries, labels.country),
  };
}
