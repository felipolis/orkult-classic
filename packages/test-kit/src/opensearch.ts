import { execFileSync } from 'node:child_process';
import { GenericContainer, Wait } from 'testcontainers';

const HTTP_PORT = 9200;

/** An OpenSearch of its own, empty, set as infra/local/compose.yaml sets the one of the computer. */
export async function startOpenSearch() {
  const container = await new GenericContainer('opensearchproject/opensearch:3.10.1')
    .withExposedPorts(HTTP_PORT)
    .withEnvironment({
      'discovery.type': 'single-node',
      DISABLE_SECURITY_PLUGIN: 'true',
      DISABLE_INSTALL_DEMO_CONFIG: 'true',
      'bootstrap.memory_lock': 'false',
      OPENSEARCH_JAVA_OPTS: '-Xms512m -Xmx512m',
      'cluster.routing.allocation.disk.threshold_enabled': 'false',
      'action.auto_create_index': 'false',
    })
    .withWaitStrategy(
      Wait.forHttp('/_cluster/health?wait_for_status=yellow', HTTP_PORT).forStatusCode(200),
    )
    .withStartupTimeout(180_000)
    .start();
  return {
    url: `http://127.0.0.1:${container.getMappedPort(HTTP_PORT)}`,
    /** OpenSearch stops answering, as when its machine hangs, and later goes on where it was. */
    pause() {
      execFileSync('docker', ['pause', container.getId()]);
    },
    resume() {
      execFileSync('docker', ['unpause', container.getId()]);
    },
    async stop() {
      await container.stop();
    },
  };
}
