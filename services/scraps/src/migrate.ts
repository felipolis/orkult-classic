import { migrate } from '@orkult/service-kit';

await migrate({ postgres: 'migrations', cassandra: 'cassandra' });
