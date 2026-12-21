import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { type OpenedApp, View } from '@orkult/contracts/apps';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';
import { AdditionsService } from '../additions/additions.service.js';
import { type AppRow, visibleTo } from '../catalog/app-row.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { People } from '../people/people.clients.js';
import { type Session, Tokens } from './tokens.js';

/** A session whose app and owner were checked again just now. */
export type CheckedSession = Session & { app: AppRow };

/** Opens an app's views, and checks the token of each thing an app asks. */
@Injectable()
export class FramesService {
  private readonly site = new URL(readSettings({ SITE_URL: z.url() }).SITE_URL).origin;

  constructor(
    private readonly tokens: Tokens,
    private readonly catalog: CatalogService,
    private readonly additions: AdditionsService,
    private readonly people: People,
  ) {}

  /**
   * The view, if the viewer may see it: their own app on its whole page or their profile; and
   * someone else's that is on that person's profile, when that person does not ignore them.
   */
  async open(
    viewerId: string,
    ownerId: string,
    appId: string,
    view: View,
  ): Promise<OpenedApp | undefined> {
    const app = await this.catalog.find(appId);
    if (!app || !visibleTo(app, viewerId) || !visibleTo(app, ownerId)) return undefined;
    const address = view === View.VIEW_PROFILE ? app.profile_url : app.canvas_url;
    if (!address) return undefined;
    if (!(await this.reachable(viewerId, ownerId, appId))) return undefined;
    const token = this.tokens.make({ appId, ownerId, viewerId, view });
    const url = new URL(address);
    url.hash = new URLSearchParams({ token, parent: this.site }).toString();
    return { frameUrl: url.href, origin: url.origin, token };
  }

  /**
   * The token's session, if the app is still up and the viewer may still reach it: the owner
   * has it, and for a visitor, still shows it on the profile and does not ignore them. From the
   * page, the one signed in there must be the token's viewer.
   */
  async session(token: string, signedIn: string): Promise<CheckedSession> {
    const session = this.tokens.read(token);
    if (!session || (signedIn && signedIn !== session.viewerId)) {
      throw new RpcException({ code: status.UNAUTHENTICATED, message: 'No such token' });
    }
    const app = await this.catalog.find(session.appId);
    const usable =
      app &&
      visibleTo(app, session.viewerId) &&
      visibleTo(app, session.ownerId) &&
      (await this.reachable(session.viewerId, session.ownerId, session.appId));
    if (!app || !usable) {
      throw new RpcException({ code: status.PERMISSION_DENIED, message: 'The app is gone' });
    }
    return { ...session, app };
  }

  /** The owner has the app, and shows it to this viewer: on the profile, to whom they do not ignore. */
  private async reachable(viewerId: string, ownerId: string, appId: string): Promise<boolean> {
    const addition = await this.additions.addition(ownerId, appId);
    if (!addition) return false;
    if (viewerId === ownerId) return true;
    return addition.onProfile && !(await this.people.ownerIgnores(ownerId, viewerId));
  }
}
