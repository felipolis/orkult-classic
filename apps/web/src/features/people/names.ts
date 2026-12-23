import type { Card } from '@orkult/contracts/profiles';

export function fullName({ firstName, lastName }: Pick<Card, 'firstName' | 'lastName'>): string {
  return `${firstName} ${lastName}`;
}

export function profileLink(userId: string): string {
  return `/profile?uid=${userId}`;
}
