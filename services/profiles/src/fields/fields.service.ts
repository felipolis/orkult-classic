import { Injectable } from '@nestjs/common';
import { Relation } from '@orkult/contracts/friends';
import {
  FIELD_BY_NAME,
  FIELDS,
  fieldsOf,
  isNoAnswer,
  keysOf,
  problemOf,
  TABS,
  type Tab,
} from '@orkult/contracts/profile-fields';
import {
  type Audience,
  type Field,
  type FieldKey,
  UpdateGeneralDenial,
} from '@orkult/contracts/profiles';
import { ProfileEvent } from '@orkult/contracts/profiles-events';
import { announce, inTransaction, lockPeople, refuse } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { type AudienceName, audiences } from '../general/fields.js';
import { canSee } from '../viewing/audiences.js';

/** A key nobody set yet: friends, as every key of a new profile in 2008. */
const DEFAULT_AUDIENCE: AudienceName = 'friends';
const ORDER = new Map<string, number>(FIELDS.map((field, index) => [field.name, index]));
const audienceNames = new Map<Audience, AudienceName>(
  Object.entries(audiences).map(([name, value]) => [value, name as AudienceName]),
);

/**
 * The tabs social, contato, profissional, pessoal and the rest of geral: each saved whole, as
 * its form sends it, and shown field by field as the keys allow.
 */
@Injectable()
export class FieldsService {
  constructor(private readonly pool: Pool) {}

  async update(
    userId: string,
    tab: string,
    sent: Field[],
    sentKeys: FieldKey[],
  ): Promise<'updated' | UpdateGeneralDenial> {
    const checkedTab = TABS.find((each) => each === tab) ?? refuse(`no tab ${tab}`);
    const fields = cleaned(checkedTab, sent);
    const keys = keysChecked(checkedTab, sentKeys);

    return inTransaction(this.pool, async (transaction) => {
      // Two saves of the same person wait for each other, and an erasing waits for both.
      await lockPeople(transaction, userId);
      const { rowCount } = await transaction.query('SELECT FROM general WHERE user_id = $1', [
        userId,
      ]);
      if (!rowCount) return UpdateGeneralDenial.UPDATE_GENERAL_DENIAL_NO_PROFILE;

      await transaction.query('DELETE FROM fields WHERE user_id = $1 AND name = ANY($2)', [
        userId,
        fieldsOf(checkedTab).map(({ name }) => name),
      ]);
      if (fields.length > 0) {
        await transaction.query(
          `INSERT INTO fields (user_id, name, "values")
           SELECT $1, field->>'name', ARRAY(SELECT jsonb_array_elements_text(field->'values'))
           FROM jsonb_array_elements($2::jsonb) AS field`,
          [userId, JSON.stringify(fields)],
        );
      }
      for (const [key, audience] of keys) {
        await transaction.query(
          `INSERT INTO field_keys (user_id, key, audience) VALUES ($1, $2, $3)
           ON CONFLICT (user_id, key) DO UPDATE SET audience = excluded.audience`,
          [userId, key, audience],
        );
      }
      await announceFields(transaction, userId, checkedTab, fields, keys);
      return 'updated';
    });
  }

  /** The fields this relation may see, in order; the owner also gets every key. */
  async view(
    ownerId: string,
    relation: Relation,
  ): Promise<{ fields: Field[]; ownKeys: FieldKey[] }> {
    const [stored, keys] = await Promise.all([this.read(ownerId), this.keys(ownerId)]);
    const audienceOf = (key: string | undefined) =>
      key === undefined ? 'everyone' : (keys.get(key) ?? DEFAULT_AUDIENCE);
    const fields = stored.filter(({ name }) =>
      canSee(relation, audienceOf(FIELD_BY_NAME.get(name)?.key)),
    );
    const ownKeys =
      relation === Relation.RELATION_SELF
        ? TABS.flatMap(keysOf).map((key) => ({
            key,
            audience: audiences[keys.get(key) ?? DEFAULT_AUDIENCE],
          }))
        : [];
    return { fields, ownKeys };
  }

  private async read(userId: string): Promise<Field[]> {
    const { rows } = await this.pool.query<Field>(
      'SELECT name, "values" FROM fields WHERE user_id = $1',
      [userId],
    );
    // A field no longer in the list is kept, but not shown.
    return rows
      .filter(({ name }) => ORDER.has(name))
      .toSorted((a, b) => (ORDER.get(a.name) ?? 0) - (ORDER.get(b.name) ?? 0));
  }

  private async keys(userId: string): Promise<Map<string, AudienceName>> {
    const { rows } = await this.pool.query<{ key: string; audience: AudienceName }>(
      'SELECT key, audience FROM field_keys WHERE user_id = $1',
      [userId],
    );
    return new Map(rows.map(({ key, audience }) => [key, audience]));
  }
}

/** In the transaction that erases the profile. */
export async function eraseFields(transaction: PoolClient, userId: string): Promise<void> {
  await transaction.query('DELETE FROM fields WHERE user_id = $1', [userId]);
  await transaction.query('DELETE FROM field_keys WHERE user_id = $1', [userId]);
}

/**
 * The fields as they are kept: trimmed, the empty and "não há resposta" left out, line ends as
 * one character, as the browser counted them. Anything the form could not have sent is refused.
 */
function cleaned(tab: Tab, sent: Field[]): Field[] {
  const names = new Set<string>();
  const kept = sent.flatMap(({ name, values }) => {
    const field = FIELD_BY_NAME.get(name);
    if (field?.tab !== tab) refuse(`${name} is not on the tab ${tab}`);
    if (names.has(name)) refuse(`${name} sent twice`);
    names.add(name);
    const filled = values
      .map((value) => value.replaceAll('\r\n', '\n').trim())
      .filter((value) => value !== '' && !isNoAnswer(value));
    if (filled.length === 0) return [];
    const problem = problemOf(name, filled);
    if (problem) refuse(`${name}: ${problem}`);
    return [{ name, values: filled }];
  });
  // Whom one dates is asked only with "namoro".
  const dating = kept.some(({ name, values }) => name === 'hereFor' && values.includes('dating'));
  return dating ? kept : kept.filter(({ name }) => name !== 'datingWith');
}

function keysChecked(tab: Tab, sent: FieldKey[]): Map<string, AudienceName> {
  const expected = keysOf(tab);
  const keys = new Map<string, AudienceName>();
  for (const { key, audience } of sent) {
    const name = audienceNames.get(audience);
    if (!expected.includes(key) || !name || keys.has(key)) refuse(`bad key ${key}`);
    keys.set(key, name);
  }
  if (keys.size !== expected.length) refuse(`the tab ${tab} has the keys ${expected.join(', ')}`);
  return keys;
}

/** What friends and the search may learn: everything but what only the owner sees. */
async function announceFields(
  transaction: PoolClient,
  userId: string,
  tab: Tab,
  fields: Field[],
  keys: Map<string, AudienceName>,
): Promise<void> {
  const shared = fields.flatMap(({ name, values }) => {
    const key = FIELD_BY_NAME.get(name)?.key;
    const audience = key === undefined ? 'everyone' : (keys.get(key) ?? DEFAULT_AUDIENCE);
    return audience === 'only me' ? [] : [{ name, values, audience: audiences[audience] }];
  });
  await announce(transaction, {
    topic: 'profiles',
    key: userId,
    payload: ProfileEvent.encode({
      event: { $case: 'fieldsUpdated', value: { userId, tab, fields: shared } },
    }).finish(),
  });
}
