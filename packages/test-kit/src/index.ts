// The tests run alone on one computer.
process.env.INTERNAL_TLS ??= 'off';

export { startCassandra } from './cassandra.js';
export { startContainer } from './container.js';
export { startFakeService } from './fake-service.js';
export { freePort } from './free-port.js';
export { startKafka } from './kafka.js';
export { type MapAnswer, startNominatim } from './nominatim.js';
export { startOpenSearch } from './opensearch.js';
export { watchOutbox } from './outbox.js';
export { startPostgres } from './postgres.js';
export { startSeaweedfs } from './seaweedfs.js';
