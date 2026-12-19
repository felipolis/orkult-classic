import { GenericContainer, Wait } from 'testcontainers';

const CQL_PORT = 9042;

/** An empty Cassandra, small enough for a test. The service makes its own keyspace. */
export async function startCassandra() {
  const container = await new GenericContainer('cassandra:5.0.9')
    .withExposedPorts(CQL_PORT)
    .withEnvironment({
      MAX_HEAP_SIZE: '512M',
      HEAP_NEWSIZE: '128M',
      CASSANDRA_DC: 'local',
      CASSANDRA_ENDPOINT_SNITCH: 'GossipingPropertyFileSnitch',
      // One machine: nobody else to wait for before answering.
      JVM_EXTRA_OPTS: '-Dcassandra.skip_wait_for_gossip_to_settle=0 -Dcassandra.initial_token=0',
    })
    .withWaitStrategy(Wait.forLogMessage(/Starting listening for CQL clients/))
    .withStartupTimeout(180_000)
    .start();
  return {
    contactPoint: `127.0.0.1:${container.getMappedPort(CQL_PORT)}`,
    datacenter: 'local',
    async stop() {
      await container.stop();
    },
  };
}
