import { FriendsService } from '@orkult/contracts/friends';
import { runService } from '@orkult/service-kit';
import { FriendsModule } from './friends.module.js';

await runService(FriendsModule, [FriendsService]);
