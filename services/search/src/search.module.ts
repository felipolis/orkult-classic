import { Module } from '@nestjs/common';
import { CommunitiesClient } from './clients/communities.client.js';
import { FriendsClient } from './clients/friends.client.js';
import { Builder } from './indexes/builder.js';
import { Targets } from './indexes/targets.js';
import { EventsReader } from './indexing/events.reader.js';
import { Indexer } from './indexing/indexer.js';
import { OpenSearchModule } from './opensearch/opensearch.module.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './searching/search.service.js';
import { Sources } from './sources/sources.js';

@Module({
  imports: [OpenSearchModule],
  controllers: [SearchController],
  providers: [
    { provide: Sources, useFactory: () => Sources.fromSettings() },
    FriendsClient,
    CommunitiesClient,
    Targets,
    Indexer,
    Builder,
    EventsReader,
    SearchService,
  ],
})
export class SearchModule {}
