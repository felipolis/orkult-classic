import { Relation, RequestOutcome } from '@orkult/contracts/friends';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Amigos, startAmigos } from './support/amigos.js';

let amigos: Amigos;

beforeAll(async () => {
  amigos = await startAmigos();
}, 120_000);

afterAll(() => amigos.stop());

test('without Redis, every answer comes from the database, and is right', async () => {
  const [ana, bia] = await Promise.all([amigos.newPerson(), amigos.newPerson()]);
  expect((await amigos.getRelation({ viewerId: ana, ownerId: bia })).relation).toBe(
    Relation.RELATION_NONE,
  );
  await amigos.redis.stop();

  await amigos.requestFriendship({
    fromUserId: ana,
    toUserId: bia,
    message: '',
    knowsEmail: false,
  });
  const { outcome } = await amigos.requestFriendship({
    fromUserId: bia,
    toUserId: ana,
    message: '',
    knowsEmail: false,
  });

  expect(outcome).toBe(RequestOutcome.REQUEST_OUTCOME_BECAME_FRIENDS);
  expect((await amigos.getRelation({ viewerId: ana, ownerId: bia })).relation).toBe(
    Relation.RELATION_FRIEND,
  );
}, 30_000);
