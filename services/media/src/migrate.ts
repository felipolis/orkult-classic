import { migrate } from '@orkult/service-kit';

await migrate({ postgres: 'migrations/postgres', cassandra: 'migrations/cassandra' });
