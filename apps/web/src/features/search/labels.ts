import 'server-only';
import { CATEGORIES } from '@orkult/contracts/community-rules';
import { SEARCHABLE_RELATIONSHIPS, searchableAnswers } from '@orkult/contracts/search-rules';
import { getLocale, getTranslations } from 'next-intl/server';
import { communityLabels } from '@/features/communities/community-labels.ts';
import { optionLabeler } from '@/features/profile/fields/field-labels.ts';

type Option = { value: string; label: string };

/** Of each relationship, as Perfil keeps it, its name among "Choices". */
const RELATIONSHIP_KEYS = {
  single: 'single',
  married: 'married',
  committed: 'committed',
  'open marriage': 'openMarriage',
  'open relationship': 'openRelationship',
} as const satisfies Record<(typeof SEARCHABLE_RELATIONSHIPS)[number], string>;

/** The words of the filters, in the reader's language. */
export async function filterLabels() {
  const t = await getTranslations('Choices');
  const locale = await getLocale();
  const community = await communityLabels();
  const option = await optionLabeler();
  const byLabel = (one: Option, other: Option) => one.label.localeCompare(other.label, locale);
  return {
    country: community.country,
    language: community.language,
    category: community.category,
    genders: [
      { value: 'female', label: t('gender.female') },
      { value: 'male', label: t('gender.male') },
    ],
    relationships: SEARCHABLE_RELATIONSHIPS.map((value) => ({
      value,
      label: t(`relationship.${RELATIONSHIP_KEYS[value]}`),
    })),
    children: searchableAnswers('children').map((value) => ({
      value,
      label: option('children', value),
    })),
    orientations: searchableAnswers('sexualOrientation').map((value) => ({
      value,
      label: option('sexualOrientation', value),
    })),
    categories: CATEGORIES.map((value) => ({ value, label: community.category(value) })).sort(
      byLabel,
    ),
  };
}

export type FilterLabels = Awaited<ReturnType<typeof filterLabels>>;
