import { Module } from '@nestjs/common';
import { CassandraModule, PostgresModule } from '@orkult/service-kit';
import { AdditionsService } from './additions/additions.service.js';
import { AppsController } from './apps.controller.js';
import { AppDataStore } from './bridge/app-data.store.js';
import { BridgeService } from './bridge/bridge.service.js';
import { CardReader } from './catalog/card-reader.js';
import { CatalogService } from './catalog/catalog.service.js';
import { Counts } from './catalog/counts.js';
import { DevelopersService } from './developers/developers.service.js';
import { EventsReader } from './events/events.reader.js';
import { FramesService } from './frames/frames.service.js';
import { Tokens } from './frames/tokens.js';
import { ErasePerson } from './lifecycle/erase-person.js';
import { ReportApp } from './moderation/report-app.js';
import { People } from './people/people.clients.js';
import { RestApi } from './rest/rest-api.js';
import { StaffService } from './staff/staff.service.js';

@Module({
  imports: [CassandraModule, PostgresModule],
  controllers: [AppsController],
  providers: [
    People,
    AppDataStore,
    CatalogService,
    Counts,
    CardReader,
    AdditionsService,
    Tokens,
    FramesService,
    BridgeService,
    DevelopersService,
    StaffService,
    ErasePerson,
    ReportApp,
    EventsReader,
    RestApi,
  ],
})
export class AppsModule {}
