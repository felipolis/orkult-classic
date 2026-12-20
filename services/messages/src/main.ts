import { MessagesService } from '@orkult/contracts/messages';
import { CassandraModule, runService } from '@orkult/service-kit';
import { MessagesModule } from './messages.module.js';

await runService(MessagesModule, [MessagesService], [CassandraModule]);
