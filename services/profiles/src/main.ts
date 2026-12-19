import { ProfilesService } from '@orkult/contracts/profiles';
import { runService } from '@orkult/service-kit';
import { ProfilesModule } from './profiles.module.js';

await runService(ProfilesModule, [ProfilesService]);
