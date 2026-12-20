import { ChatService } from '@orkult/contracts/chat';
import { CassandraModule, PostgresModule, runService } from '@orkult/service-kit';
import { ChatModule } from './chat.module.js';

await runService(ChatModule, [ChatService], [CassandraModule, PostgresModule]);
