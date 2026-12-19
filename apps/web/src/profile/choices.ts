import 'server-only';
import { countries } from '@orkult/contracts/people-rules';
import { Audience, Gender, type General, Relationship } from '@orkult/contracts/profiles';
import { getLocale, getTranslations } from 'next-intl/server';

type Choice = { value: number | string; label: string };

/** The answers of the general tab in the person's language, in the order of 2008. */
export async function getChoices() {
  const t = await getTranslations('Choices');
  const locale = await getLocale();
  const countryNames = new Intl.DisplayNames([locale], { type: 'region' });
  const monthNames = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });

  return {
    genders: [
      { value: Gender.GENDER_FEMALE, label: t('gender.female') },
      { value: Gender.GENDER_MALE, label: t('gender.male') },
    ],
    relationships: [
      { value: Relationship.RELATIONSHIP_NO_ANSWER, label: t('relationship.noAnswer') },
      { value: Relationship.RELATIONSHIP_SINGLE, label: t('relationship.single') },
      { value: Relationship.RELATIONSHIP_MARRIED, label: t('relationship.married') },
      { value: Relationship.RELATIONSHIP_COMMITTED, label: t('relationship.committed') },
      { value: Relationship.RELATIONSHIP_OPEN_MARRIAGE, label: t('relationship.openMarriage') },
      {
        value: Relationship.RELATIONSHIP_OPEN_RELATIONSHIP,
        label: t('relationship.openRelationship'),
      },
    ],
    audiences: [
      { value: Audience.AUDIENCE_ONLY_ME, label: t('audience.onlyMe') },
      { value: Audience.AUDIENCE_FRIENDS, label: t('audience.friends') },
      { value: Audience.AUDIENCE_FRIENDS_OF_FRIENDS, label: t('audience.friendsOfFriends') },
      { value: Audience.AUDIENCE_EVERYONE, label: t('audience.everyone') },
    ],
    months: Array.from({ length: 12 }, (_, index) => ({
      value: index + 1,
      label: monthNames.format(new Date(Date.UTC(2000, index, 1))),
    })),
    countries: countries
      .map((code) => ({ value: code, label: countryNames.of(code) ?? code }))
      .toSorted((a, b) => a.label.localeCompare(b.label, locale)),
  } satisfies Record<string, Choice[]>;
}

export type Choices = Awaited<ReturnType<typeof getChoices>>;

/** A new profile starts with friends as the key of every field, as in 2008. */
export const blankGeneral: Partial<General> = {
  relationship: Relationship.RELATIONSHIP_NO_ANSWER,
  relationshipAudience: Audience.AUDIENCE_FRIENDS,
  birthdayAudience: Audience.AUDIENCE_FRIENDS,
  birthYearAudience: Audience.AUDIENCE_FRIENDS,
  placeAudience: Audience.AUDIENCE_FRIENDS,
};
