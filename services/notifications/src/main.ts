import { NotificationsService } from '@orkult/contracts/notifications';
import { CassandraModule, PostgresModule, runService } from '@orkult/service-kit';
import { NotificationsModule } from './notifications.module.js';

await runService(NotificationsModule, [NotificationsService], [CassandraModule, PostgresModule]);
