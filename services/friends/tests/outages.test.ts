import { Relation, RequestOutcome } from '@orkult/contracts/friends';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startFriends, type TestFriends } from './support/friends.js';

let testFriends: TestFriends;

beforeAll(async () => {
  testFriends = await startFriends();
}, 120_000);

afterAll(() => testFriends.stop());

test('without Redis, every answer comes from the database, and is right', async () => {
  const [ana, bia] = await Promise.all([testFriends.newPerson(), testFriends.newPerson()]);
  expect((await testFriends.getRelation({ viewerId: ana, ownerId: bia })).relation).toBe(
    Relation.RELATION_NONE,
  );
  await testFriends.redis.stop();

  await testFriends.requestFriendship({
    fromUserId: ana,
    toUserId: bia,
    message: '',
    knowsEmail: false,
  });
  const { outcome } = await testFriends.requestFriendship({
    fromUserId: bia,
    toUserId: ana,
    message: '',
    knowsEmail: false,
  });

  expect(outcome).toBe(RequestOutcome.REQUEST_OUTCOME_BECAME_FRIENDS);
  expect((await testFriends.getRelation({ viewerId: ana, ownerId: bia })).relation).toBe(
    Relation.RELATION_FRIEND,
  );
}, 30_000);
