import { readIdentity } from '@orkult/identity';
import { createClient } from 'redis';

/** As Contas names it: no more than 100 e-mails an hour asked for from one place. */
const COUNT = 'accounts:emails-from-one-place:*';

/**
 * All the tests come from one place and together ask for more e-mails than a person may, so the
 * count starts again. The limit itself is tested in Contas.
 */
export async function forgetEmailsAskedFor(): Promise<void> {
  const redis = createClient({
    url: process.env.REDIS_URL,
    socket: { tls: true, ...readIdentity() },
  });
  await redis.connect();
  try {
    for await (const keys of redis.scanIterator({ MATCH: COUNT, COUNT: 1_000 })) {
      if (keys.length > 0) await redis.del(keys);
    }
  } finally {
    redis.destroy();
  }
}
