import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import { Relation } from '@orkult/contracts/friends';
import {
  Audience,
  type CreateProfileRequest,
  type CreateProfileResponse,
  type GetCardsRequest,
  type GetCardsResponse,
  type GetProfileRequest,
  type GetProfileResponse,
  type ProfilesServer,
  type RemovePhotoRequest,
  type RemovePhotoResponse,
  type SetPhotoRequest,
  type SetPhotoResponse,
  type UpdateGeneralRequest,
  type UpdateGeneralResponse,
} from '@orkult/contracts/profiles';
import { check, databaseId, refuse } from '@orkult/service-kit';
import { z } from 'zod';
import { general } from './general/fields.js';
import { ProfilesService } from './general/profiles.service.js';
import { PhotosService } from './photos/photos.service.js';
import { relationOfAudience } from './viewing/audiences.js';
import { FriendsClient } from './viewing/friends.client.js';

/** The most cards one call may ask for: a page of friends is 20. */
const MOST_CARDS = 100;

const createProfileRequest = z.object({
  userId: databaseId,
  general,
  acceptsTerms: z.literal(true),
});
const updateGeneralRequest = z.object({ userId: databaseId, general });
const getProfileRequest = z.object({
  ownerId: databaseId,
  viewerId: databaseId.optional(),
  seenAs: z.enum(Audience).optional(),
});
const getCardsRequest = z.object({ userIds: z.array(databaseId).max(MOST_CARDS) });

/** Receives the gRPC calls, refuses the malformed ones and hands the rest over. */
@Controller()
export class ProfilesController implements Calls<ProfilesServer> {
  constructor(
    private readonly profiles: ProfilesService,
    private readonly photos: PhotosService,
    private readonly friends: FriendsClient,
  ) {}

  @GrpcMethod('Profiles', 'createProfile')
  async createProfile(request: CreateProfileRequest): Promise<CreateProfileResponse> {
    const checked = check(createProfileRequest, request);
    const result = await this.profiles.create(checked.userId, checked.general);
    return {
      outcome:
        result === 'created' ? { $case: 'created', value: {} } : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Profiles', 'getProfile')
  async getProfile(request: GetProfileRequest): Promise<GetProfileResponse> {
    const { ownerId, viewerId, seenAs } = check(getProfileRequest, request);
    const isOwner = viewerId === ownerId;
    if (seenAs !== undefined && !isOwner) refuse('only the owner sees the profile as others do');

    let relation = Relation.RELATION_NONE;
    if (seenAs !== undefined) {
      relation = relationOfAudience[seenAs] ?? refuse('no such audience');
    } else if (isOwner) {
      relation = Relation.RELATION_SELF;
    } else if (viewerId) {
      relation = await this.friends.relation(viewerId, ownerId);
    }
    return { profile: await this.profiles.view(ownerId, relation) };
  }

  @GrpcMethod('Profiles', 'updateGeneral')
  async updateGeneral(request: UpdateGeneralRequest): Promise<UpdateGeneralResponse> {
    const checked = check(updateGeneralRequest, request);
    const result = await this.profiles.update(checked.userId, checked.general);
    return {
      outcome:
        result === 'updated' ? { $case: 'updated', value: {} } : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Profiles', 'setPhoto')
  async setPhoto(request: SetPhotoRequest): Promise<SetPhotoResponse> {
    const id = check(databaseId, request.userId);
    const result = await this.photos.set(id, Buffer.from(request.image));
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'card', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Profiles', 'removePhoto')
  async removePhoto(request: RemovePhotoRequest): Promise<RemovePhotoResponse> {
    await this.photos.remove(check(databaseId, request.userId));
    return {};
  }

  @GrpcMethod('Profiles', 'getCards')
  async getCards(request: GetCardsRequest): Promise<GetCardsResponse> {
    const { userIds } = check(getCardsRequest, request);
    return { cards: await this.profiles.cards(userIds) };
  }
}
