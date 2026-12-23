import 'server-only';
import { Gender, type Profile, Relationship } from '@orkult/contracts/profiles';
import { getLocale, getTranslations } from 'next-intl/server';

/** "masculino, casado(a)" and "Belo Horizonte, Brasil", as under the photo in 2008. */
export async function summarize(profile: Profile) {
  const t = await getTranslations('Choices');
  const gender = profile.gender === Gender.GENDER_FEMALE ? t('gender.female') : t('gender.male');
  const relationship = relationshipLabel(t, profile.relationship);
  return {
    who: [gender, relationship].filter(Boolean).join(', '),
    place: await placeOf(profile),
  };
}

/** City, state and the country in the person's language; only what the viewer may see. */
export async function placeOf({ city, state, country }: Profile): Promise<string> {
  const countryName =
    country && new Intl.DisplayNames([await getLocale()], { type: 'region' }).of(country);
  return [city, state, countryName].filter(Boolean).join(', ');
}

export function relationshipLabel(
  t: Awaited<ReturnType<typeof getTranslations<'Choices'>>>,
  relationship: Relationship | undefined,
): string | undefined {
  switch (relationship) {
    case Relationship.RELATIONSHIP_SINGLE:
      return t('relationship.single');
    case Relationship.RELATIONSHIP_MARRIED:
      return t('relationship.married');
    case Relationship.RELATIONSHIP_COMMITTED:
      return t('relationship.committed');
    case Relationship.RELATIONSHIP_OPEN_MARRIAGE:
      return t('relationship.openMarriage');
    case Relationship.RELATIONSHIP_OPEN_RELATIONSHIP:
      return t('relationship.openRelationship');
    default:
      return undefined;
  }
}
