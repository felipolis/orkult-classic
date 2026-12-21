import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  APP_DATA_KEY,
  DIRECTORY_PAGE,
  MAX_ACTIVITY_TITLE,
  MAX_APP_DATA_BYTES,
  MAX_APP_DATA_KEYS,
  MAX_APP_MESSAGE_RECIPIENTS,
  MAX_APPS,
  MAX_REVIEW_COMMENT,
} from '@orkult/contracts/app-rules';
import {
  type AddAppRequest,
  type AddAppResponse,
  type AppsServer,
  type ArrangeAppsRequest,
  type ArrangeAppsResponse,
  type DeveloperAppsRequest,
  type DeveloperAppsResponse,
  type DirectoryRequest,
  type DirectoryResponse,
  type FetchPeopleRequest,
  type FetchPeopleResponse,
  type GetAppDataRequest,
  type GetAppDataResponse,
  type GetAppRequest,
  type GetAppResponse,
  type GetCardsRequest,
  type GetCardsResponse,
  Group,
  type ListAddedRequest,
  type ListAddedResponse,
  type ListApprovedAppsRequest,
  type ListApprovedAppsResponse,
  type OpenAppRequest,
  type OpenAppResponse,
  type PendingAppsRequest,
  type PendingAppsResponse,
  type PostActivityRequest,
  type PostActivityResponse,
  type RateAppRequest,
  type RateAppResponse,
  type RefreshAppRequest,
  type RefreshAppResponse,
  type RegisterAppRequest,
  type RegisterAppResponse,
  type RemoveAppRequest,
  type RemoveAppResponse,
  type ReportAppRequest,
  type ReportAppResponse,
  type ReviewAppRequest,
  type ReviewAppResponse,
  type SendAppMessageRequest,
  type SendAppMessageResponse,
  type SetAppSettingsRequest,
  type SetAppSettingsResponse,
  type TakeDownAppRequest,
  type TakeDownAppResponse,
  type UpdateAppDataRequest,
  type UpdateAppDataResponse,
  View,
} from '@orkult/contracts/apps';
import type { Calls } from '@orkult/contracts/calls';
import { MAX_MESSAGE_LENGTH, MAX_SUBJECT_LENGTH } from '@orkult/contracts/message-rules';
import { MAX_REPORT_DETAILS_LENGTH, REASONS_OF } from '@orkult/contracts/moderation-rules';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { check, databaseId, refuse } from '@orkult/service-kit';
import { z } from 'zod';
import { AdditionsService } from './additions/additions.service.js';
import { BridgeService } from './bridge/bridge.service.js';
import { CatalogService } from './catalog/catalog.service.js';
import { DevelopersService } from './developers/developers.service.js';
import { FramesService } from './frames/frames.service.js';
import { ReportApp } from './moderation/report-app.js';
import { StaffService } from './staff/staff.service.js';

/** Far longer than any page sends: not a page of ours. */
const MOST_PAGES = 10_000;
const appRequest = z.object({ userId: databaseId, appId: z.uuid() });
const choicesRequest = appRequest.extend({ onProfile: z.boolean(), postsUpdates: z.boolean() });
const arrangeRequest = z.object({
  userId: databaseId,
  appIds: z.array(z.uuid()).max(MAX_APPS),
});
const rateRequest = appRequest.extend({
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(MAX_REVIEW_COMMENT),
});
const openRequest = z.object({
  viewerId: databaseId,
  ownerId: databaseId,
  appId: z.uuid(),
  view: z.union([z.literal(View.VIEW_CANVAS), z.literal(View.VIEW_PROFILE)]),
});
/** Every call of an app carries its token, and from the page, who is signed in there. */
const bridged = z.object({
  token: z.string().min(1).max(2_000),
  viewerId: z.union([z.literal(''), databaseId]),
});
const group = z.union([
  z.literal(Group.GROUP_VIEWER),
  z.literal(Group.GROUP_OWNER),
  z.literal(Group.GROUP_VIEWER_FRIENDS),
  z.literal(Group.GROUP_OWNER_FRIENDS),
]);
const key = z.string().regex(APP_DATA_KEY);
const fetchRequest = bridged.extend({ group });
const getDataRequest = bridged.extend({ group, keys: z.array(key).max(MAX_APP_DATA_KEYS) });
const updateDataRequest = bridged.extend({ key, value: z.string().max(MAX_APP_DATA_BYTES) });
const activityRequest = bridged.extend({
  title: z.string().trim().min(1).max(MAX_ACTIVITY_TITLE),
});
const messageRequest = bridged.extend({
  recipientIds: z.array(databaseId).min(1).max(MAX_APP_MESSAGE_RECIPIENTS),
  title: z.string().trim().min(1).max(MAX_SUBJECT_LENGTH),
  body: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
  sendKey: z.uuid(),
});
const registerRequest = z.object({ developerId: databaseId, cardUrl: z.string().max(2_000) });
const developerAppRequest = z.object({ developerId: databaseId, appId: z.uuid() });
const reviewRequest = z.object({
  appId: z.uuid(),
  approved: z.boolean(),
  refusal: z.string().trim().max(MAX_REVIEW_COMMENT),
  staffId: databaseId,
  sentAt: z.number().int().positive(),
});
const reportRequest = z.object({
  reporterId: databaseId,
  appId: z.uuid(),
  reason: z
    .enum(Reason)
    .refine((reason) => REASONS_OF[ContentKind.CONTENT_KIND_APP].includes(reason)),
  details: z.string().trim().max(MAX_REPORT_DETAILS_LENGTH),
});

@Controller()
export class AppsController implements Calls<AppsServer> {
  constructor(
    private readonly catalog: CatalogService,
    private readonly additions: AdditionsService,
    private readonly frames: FramesService,
    private readonly bridge: BridgeService,
    private readonly developers: DevelopersService,
    private readonly staff: StaffService,
    private readonly reports: ReportApp,
  ) {}

  @GrpcMethod('Apps', 'directory')
  async directory(request: DirectoryRequest): Promise<DirectoryResponse> {
    const { viewerId, page } = check(
      z.object({ viewerId: databaseId, page: z.number().int().min(0).max(MOST_PAGES) }),
      request,
    );
    return this.catalog.directory(viewerId, page);
  }

  @GrpcMethod('Apps', 'getApp')
  async getApp(request: GetAppRequest): Promise<GetAppResponse> {
    const { viewerId, appId } = check(z.object({ viewerId: databaseId, appId: z.uuid() }), request);
    return this.catalog.page(viewerId, appId);
  }

  @GrpcMethod('Apps', 'addApp')
  async addApp(request: AddAppRequest): Promise<AddAppResponse> {
    const { userId, appId, ...choices } = check(choicesRequest, request);
    const denial = await this.additions.add(userId, appId, choices);
    return denial ? { denial } : {};
  }

  @GrpcMethod('Apps', 'removeApp')
  async removeApp(request: RemoveAppRequest): Promise<RemoveAppResponse> {
    const { userId, appId } = check(appRequest, request);
    await this.additions.remove(userId, appId);
    return {};
  }

  @GrpcMethod('Apps', 'setAppSettings')
  async setAppSettings(request: SetAppSettingsRequest): Promise<SetAppSettingsResponse> {
    const { userId, appId, ...choices } = check(choicesRequest, request);
    await this.additions.choose(userId, appId, choices);
    return {};
  }

  @GrpcMethod('Apps', 'arrangeApps')
  async arrangeApps(request: ArrangeAppsRequest): Promise<ArrangeAppsResponse> {
    const { userId, appIds } = check(arrangeRequest, request);
    await this.additions.arrange(userId, appIds);
    return {};
  }

  @GrpcMethod('Apps', 'listAdded')
  async listAdded(request: ListAddedRequest): Promise<ListAddedResponse> {
    const { ownerId, viewerId } = check(
      z.object({ ownerId: databaseId, viewerId: databaseId }),
      request,
    );
    return { apps: await this.additions.list(ownerId, viewerId) };
  }

  @GrpcMethod('Apps', 'rateApp')
  async rateApp(request: RateAppRequest): Promise<RateAppResponse> {
    const { userId, appId, stars, comment } = check(rateRequest, request);
    const denial = await this.additions.rate(userId, appId, stars, comment);
    return denial ? { denial } : {};
  }

  @GrpcMethod('Apps', 'openApp')
  async openApp(request: OpenAppRequest): Promise<OpenAppResponse> {
    const { viewerId, ownerId, appId, view } = check(openRequest, request);
    const opened = await this.frames.open(viewerId, ownerId, appId, view);
    return opened ? { opened } : {};
  }

  @GrpcMethod('Apps', 'fetchPeople')
  async fetchPeople(request: FetchPeopleRequest): Promise<FetchPeopleResponse> {
    const { token, viewerId, group } = check(fetchRequest, request);
    const session = await this.frames.session(token, viewerId);
    return { people: await this.bridge.fetchPeople(session, group) };
  }

  @GrpcMethod('Apps', 'getAppData')
  async getAppData(request: GetAppDataRequest): Promise<GetAppDataResponse> {
    const { token, viewerId, group, keys } = check(getDataRequest, request);
    const session = await this.frames.session(token, viewerId);
    return { people: await this.bridge.getData(session, group, keys) };
  }

  @GrpcMethod('Apps', 'updateAppData')
  async updateAppData(request: UpdateAppDataRequest): Promise<UpdateAppDataResponse> {
    const { token, viewerId, key, value } = check(updateDataRequest, request);
    const session = await this.frames.session(token, viewerId);
    const denial = await this.bridge.updateData(session, key, value);
    return denial ? { denial } : {};
  }

  @GrpcMethod('Apps', 'postActivity')
  async postActivity(request: PostActivityRequest): Promise<PostActivityResponse> {
    const { token, viewerId, title } = check(activityRequest, request);
    const session = await this.frames.session(token, viewerId);
    const denial = await this.bridge.postActivity(session, title);
    return denial ? { denial } : {};
  }

  @GrpcMethod('Apps', 'sendAppMessage')
  async sendAppMessage(request: SendAppMessageRequest): Promise<SendAppMessageResponse> {
    const { token, viewerId, ...message } = check(messageRequest, request);
    // Only the page shows the box the person writes in: never from the app's own server.
    if (!viewerId) refuse('Only the page sends messages');
    const session = await this.frames.session(token, viewerId);
    const denial = await this.bridge.sendMessage(session, message);
    return denial ? { denial } : {};
  }

  @GrpcMethod('Apps', 'registerApp')
  async registerApp(request: RegisterAppRequest): Promise<RegisterAppResponse> {
    const { developerId, cardUrl } = check(registerRequest, request);
    const made = await this.developers.register(developerId, cardUrl);
    return typeof made === 'string'
      ? { outcome: { $case: 'appId', value: made } }
      : { outcome: { $case: 'denial', value: made } };
  }

  @GrpcMethod('Apps', 'developerApps')
  async developerApps(request: DeveloperAppsRequest): Promise<DeveloperAppsResponse> {
    const { developerId } = check(z.object({ developerId: databaseId }), request);
    return { apps: await this.developers.own(developerId) };
  }

  @GrpcMethod('Apps', 'refreshApp')
  async refreshApp(request: RefreshAppRequest): Promise<RefreshAppResponse> {
    const { developerId, appId } = check(developerAppRequest, request);
    const denial = await this.developers.refresh(developerId, appId);
    return denial ? { denial } : {};
  }

  @GrpcMethod('Apps', 'pendingApps')
  async pendingApps(_request: PendingAppsRequest): Promise<PendingAppsResponse> {
    return { apps: await this.staff.pending() };
  }

  @GrpcMethod('Apps', 'reviewApp')
  async reviewApp(request: ReviewAppRequest): Promise<ReviewAppResponse> {
    return { outcome: await this.staff.review(check(reviewRequest, request)) };
  }

  @GrpcMethod('Apps', 'takeDownApp')
  async takeDownApp(request: TakeDownAppRequest): Promise<TakeDownAppResponse> {
    const { appId } = check(z.object({ appId: z.uuid() }), request);
    await this.staff.takeDown(appId);
    return {};
  }

  @GrpcMethod('Apps', 'listApprovedApps')
  async listApprovedApps(request: ListApprovedAppsRequest): Promise<ListApprovedAppsResponse> {
    const { after } = check(z.object({ after: z.union([z.literal(''), z.uuid()]) }), request);
    return this.catalog.approved(after);
  }

  @GrpcMethod('Apps', 'getCards')
  async getCards(request: GetCardsRequest): Promise<GetCardsResponse> {
    const { appIds } = check(z.object({ appIds: z.array(z.uuid()).max(DIRECTORY_PAGE) }), request);
    return this.catalog.cards(appIds);
  }

  @GrpcMethod('Apps', 'reportApp')
  async reportApp(request: ReportAppRequest): Promise<ReportAppResponse> {
    const { reporterId, appId, reason, details } = check(reportRequest, request);
    return { reported: await this.reports.report(reporterId, appId, reason, details) };
  }
}
