import {
  countries,
  MAX_NAME_LENGTH,
  MAX_PLACE_LENGTH,
  MIN_AGE,
  OLDEST_BIRTH_YEAR,
} from '@orkult/contracts/people-rules';
import { Audience, Gender, type General, Relationship } from '@orkult/contracts/profiles';
import { z } from 'zod';

/** How the database writes each answer. The contract's numbers are only for the wire. */
export const audiences = {
  'only me': Audience.AUDIENCE_ONLY_ME,
  friends: Audience.AUDIENCE_FRIENDS,
  'friends of friends': Audience.AUDIENCE_FRIENDS_OF_FRIENDS,
  everyone: Audience.AUDIENCE_EVERYONE,
} as const;
const genders = { female: Gender.GENDER_FEMALE, male: Gender.GENDER_MALE } as const;
const relationships = {
  'no answer': Relationship.RELATIONSHIP_NO_ANSWER,
  single: Relationship.RELATIONSHIP_SINGLE,
  married: Relationship.RELATIONSHIP_MARRIED,
  committed: Relationship.RELATIONSHIP_COMMITTED,
  'open marriage': Relationship.RELATIONSHIP_OPEN_MARRIAGE,
  'open relationship': Relationship.RELATIONSHIP_OPEN_RELATIONSHIP,
} as const;

export type AudienceName = keyof typeof audiences;
/** Who may see a whole part of the page, such as the feeds: it is never for its owner alone. */
export type OuterAudience = Exclude<AudienceName, 'only me'>;

/** The general tab as the database keeps it. */
export type GeneralRow = {
  firstName: string;
  lastName: string;
  gender: keyof typeof genders;
  relationship: keyof typeof relationships;
  relationshipAudience: AudienceName;
  birthDay: number;
  birthMonth: number;
  birthdayAudience: AudienceName;
  birthYear: number;
  birthYearAudience: AudienceName;
  city: string;
  state: string;
  country: string;
  placeAudience: AudienceName;
};

function wordFor<Word extends string>(table: Record<Word, number>) {
  const words = Object.keys(table) as [Word, ...Word[]];
  return z.number().transform((value, context) => {
    const word = words.find((each) => table[each] === value);
    if (!word) context.addIssue({ code: 'custom', message: 'not one of the choices' });
    return word ?? z.NEVER;
  });
}

const name = z.string().trim().min(1).max(MAX_NAME_LENGTH);
const place = z.string().trim().max(MAX_PLACE_LENGTH);
const audience = wordFor(audiences);

/** What the person typed, checked and in the database's words. Dates that do not exist are refused. */
export const general = z
  .object({
    firstName: name,
    lastName: name,
    gender: wordFor(genders),
    relationship: wordFor(relationships),
    relationshipAudience: audience,
    birthDay: z.number().int().min(1).max(31),
    birthMonth: z.number().int().min(1).max(12),
    birthdayAudience: audience,
    birthYear: z.number().int().min(OLDEST_BIRTH_YEAR).max(new Date().getUTCFullYear()),
    birthYearAudience: audience,
    city: place,
    state: place,
    country: z.enum(countries),
    placeAudience: audience,
  })
  .refine(({ birthDay, birthMonth, birthYear }) => {
    const date = new Date(Date.UTC(birthYear, birthMonth - 1, birthDay));
    return date.getUTCDate() === birthDay && date.getUTCMonth() === birthMonth - 1;
  }, 'no such date');

export function toContract(row: GeneralRow): General {
  return {
    ...row,
    gender: genders[row.gender],
    relationship: relationships[row.relationship],
    relationshipAudience: audiences[row.relationshipAudience],
    birthdayAudience: audiences[row.birthdayAudience],
    birthYearAudience: audiences[row.birthYearAudience],
    placeAudience: audiences[row.placeAudience],
  };
}

export function contractRelationship(row: GeneralRow): Relationship {
  return relationships[row.relationship];
}

export function contractGender(row: GeneralRow): Gender {
  return genders[row.gender];
}

/** Age in whole years on this day, by the calendar of Greenwich. */
export function ageOf({ birthDay, birthMonth, birthYear }: GeneralRow, today = new Date()): number {
  const birthdayPassed =
    today.getUTCMonth() + 1 > birthMonth ||
    (today.getUTCMonth() + 1 === birthMonth && today.getUTCDate() >= birthDay);
  return today.getUTCFullYear() - birthYear - (birthdayPassed ? 0 : 1);
}

export function isOldEnough(row: GeneralRow): boolean {
  return ageOf(row) >= MIN_AGE;
}

/** The columns in the order of the statements that write them. */
export const COLUMNS = [
  'first_name',
  'last_name',
  'gender',
  'relationship',
  'relationship_audience',
  'birth_day',
  'birth_month',
  'birthday_audience',
  'birth_year',
  'birth_year_audience',
  'city',
  'state',
  'country',
  'place_audience',
] as const;

export function valuesOf(row: GeneralRow): unknown[] {
  return [
    row.firstName,
    row.lastName,
    row.gender,
    row.relationship,
    row.relationshipAudience,
    row.birthDay,
    row.birthMonth,
    row.birthdayAudience,
    row.birthYear,
    row.birthYearAudience,
    row.city,
    row.state,
    row.country,
    row.placeAudience,
  ];
}

/** The same columns read back under the names of GeneralRow. */
export const SELECT_GENERAL = COLUMNS.map(
  (column) =>
    `${column} AS "${column.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase())}"`,
).join(', ');
