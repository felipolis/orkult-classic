/**
 * Builds indexes again from the rows of their owners, while the search keeps answering from the
 * old ones: "pnpm search:rebuild" for all, "pnpm search:rebuild people" for one. Run while Busca runs, so the
 * changes made meanwhile reach the new index too.
 */

import { KINDS, type Kind } from './indexes/kinds.js';
import { rebuild } from './indexes/rebuild.js';
import { connectToOpenSearch } from './opensearch/opensearch.module.js';
import { Sources } from './sources/sources.js';

const asked = process.argv.slice(2);
const unknown = asked.filter((kind) => !(KINDS as readonly string[]).includes(kind));
if (unknown.length) {
  console.error(`Not an index: ${unknown.join(', ')}. The indexes are ${KINDS.join(', ')}.`);
  process.exit(1);
}

const client = connectToOpenSearch();
const sources = Sources.fromSettings();
try {
  for (const kind of asked.length ? (asked as Kind[]) : KINDS) {
    if ((await rebuild(client, sources, kind, (text) => console.log(text))) === 'busy') {
      console.error(`${kind} is being built already; try again once it is done.`);
      process.exitCode = 1;
    }
  }
} finally {
  sources.close();
  await client.close();
}
