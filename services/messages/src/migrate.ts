import { migrate } from '@orkult/service-kit';

await migrate({ cassandra: 'migrations/cassandra' });
