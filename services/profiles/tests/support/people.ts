import { Audience, Gender, type General, Relationship } from '@orkult/contracts/profiles';
import type { TestProfiles } from './profiles.js';

let lastId = 5000;

/** Someone with a profile, every field open to everyone; each call a different person. */
export async function newPerson(
  testProfiles: TestProfiles,
  general: Partial<General> = {},
): Promise<string> {
  lastId += 1;
  const userId = String(lastId);
  await testProfiles.createProfile({
    userId,
    general: {
      firstName: 'Ben',
      lastName: 'Carter',
      gender: Gender.GENDER_MALE,
      relationship: Relationship.RELATIONSHIP_SINGLE,
      relationshipAudience: Audience.AUDIENCE_EVERYONE,
      birthDay: 1,
      birthMonth: 1,
      birthdayAudience: Audience.AUDIENCE_EVERYONE,
      birthYear: 1985,
      birthYearAudience: Audience.AUDIENCE_EVERYONE,
      city: '',
      state: '',
      country: 'BR',
      placeAudience: Audience.AUDIENCE_EVERYONE,
      ...general,
    },
    acceptsTerms: true,
  });
  return userId;
}
