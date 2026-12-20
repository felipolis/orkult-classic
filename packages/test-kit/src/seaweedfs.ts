import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GenericContainer, Wait } from 'testcontainers';

const S3_PORT = 8333;
/** The master, which says when the whole server is ready. */
const MASTER_PORT = 9333;
const IDENTITIES = {
  identities: [
    {
      name: 'tests',
      credentials: [{ accessKey: 'tests', secretKey: 'tests-secret' }],
      actions: ['Read', 'Write', 'List', 'Admin'],
    },
  ],
};

/**
 * A SeaweedFS with an empty bucket: one anyone may read, as Envoy serves the photos of
 * profiles, or a private one, whose files open only with a signed address.
 */
export async function startSeaweedfs(bucket: string, access: 'public' | 'private' = 'public') {
  const config = join(tmpdir(), `seaweedfs-tests-${process.pid}.json`);
  await writeFile(config, JSON.stringify(IDENTITIES));
  const container = await new GenericContainer('chrislusf/seaweedfs:4.58')
    .withCommand([
      'server',
      '-dir=/data',
      '-s3',
      `-s3.port=${S3_PORT}`,
      '-s3.config=/etc/seaweedfs/s3.json',
      '-volume.max=4',
    ])
    .withCopyFilesToContainer([{ source: config, target: '/etc/seaweedfs/s3.json' }])
    .withExposedPorts(S3_PORT, MASTER_PORT)
    .withWaitStrategy(Wait.forHttp('/cluster/healthz', MASTER_PORT).forStatusCode(200))
    .start();

  const commands = [`s3.bucket.create -name ${bucket}`];
  if (access === 'public') commands.push(`s3.anonymous.set -bucket ${bucket} -access Read`);
  for (const command of commands) {
    const { exitCode, output } = await container.exec([
      'sh',
      '-c',
      `echo '${command}' | weed shell`,
    ]);
    if (exitCode !== 0) throw new Error(`SeaweedFS refused "${command}": ${output}`);
  }

  return {
    url: `http://127.0.0.1:${container.getMappedPort(S3_PORT)}`,
    accessKey: 'tests',
    secretKey: 'tests-secret',
    stop: () => container.stop(),
  };
}
