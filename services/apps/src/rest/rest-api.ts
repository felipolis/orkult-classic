import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { status } from '@grpc/grpc-js';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { APP_DATA_KEY, MAX_ACTIVITY_TITLE, MAX_APP_DATA_BYTES } from '@orkult/contracts/app-rules';
import { ActivityDenial, DataDenial, Group } from '@orkult/contracts/apps';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';
import { BridgeService } from '../bridge/bridge.service.js';
import { FramesService } from '../frames/frames.service.js';

/** A request body is a key and its value, or a line of text: never more than this. */
const MOST_BODY = MAX_APP_DATA_BYTES + 1_024;

/** "@viewer/@friends" and the others, as OpenSocial 0.8 writes them in an address. */
const GROUPS: Record<string, Group> = {
  '@viewer/@self': Group.GROUP_VIEWER,
  '@owner/@self': Group.GROUP_OWNER,
  '@viewer/@friends': Group.GROUP_VIEWER_FRIENDS,
  '@owner/@friends': Group.GROUP_OWNER_FRIENDS,
};

const dataBody = z.object({
  key: z.string().regex(APP_DATA_KEY),
  value: z.string().max(MAX_APP_DATA_BYTES),
});
const activityBody = z.object({ title: z.string().trim().min(1).max(MAX_ACTIVITY_TITLE) });

const DATA_DENIALS: Partial<Record<DataDenial, string>> = {
  [DataDenial.DATA_DENIAL_TOO_BIG]: 'tooBig',
  [DataDenial.DATA_DENIAL_NOT_ADDED]: 'notAdded',
};
const ACTIVITY_DENIALS: Partial<Record<ActivityDenial, string>> = {
  [ActivityDenial.ACTIVITY_DENIAL_NOT_OWNER]: 'notOwner',
  [ActivityDenial.ACTIVITY_DENIAL_TURNED_OFF]: 'turnedOff',
  [ActivityDenial.ACTIVITY_DENIAL_TOO_MANY]: 'tooMany',
  [ActivityDenial.ACTIVITY_DENIAL_NOT_APPROVED]: 'notApproved',
};

class Answer {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {}
}

/**
 * The REST API of OpenSocial 0.8, for an app's own server: the same as the page offers, with
 * the token the app was opened with ("Authorization: Bearer"), and as the person it was opened
 * for. Messages are not here: only the page shows the box a person writes them in.
 *
 *   GET  /opensocial/app                         which app the token is for, and its card
 *   GET  /opensocial/people/{@viewer|@owner}/{@self|@friends}
 *   GET  /opensocial/appdata/{@viewer|@owner}/{@self|@friends}?fields=a,b
 *   POST /opensocial/appdata/@viewer/@self      {"key": "...", "value": "..."}
 *   POST /opensocial/activities/@viewer/@self   {"title": "..."}
 */
@Injectable()
export class RestApi implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RestApi.name);
  private readonly port = readSettings({
    HTTP_PORT: z.coerce.number().int().min(0).max(65_535),
  }).HTTP_PORT;
  private server?: Server;

  constructor(
    private readonly frames: FramesService,
    private readonly bridge: BridgeService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const server = createServer((request, response) => void this.serve(request, response));
    this.server = server;
    await new Promise<void>((resolve) => server.listen(this.port, '127.0.0.1', resolve));
  }

  /** Where it listens: the port asked for, or the one given when 0 was asked. */
  address(): string {
    const address = this.server?.address();
    return typeof address === 'object' && address ? `http://127.0.0.1:${address.port}` : '';
  }

  private async serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    let answer: Answer;
    try {
      answer = await this.answer(request);
    } catch (error) {
      answer = answerOf(error);
      if (answer.status === 500) this.logger.error(error);
    }
    response.writeHead(answer.status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    response.end(JSON.stringify(answer.body));
  }

  private async answer(request: IncomingMessage): Promise<Answer> {
    const url = new URL(request.url ?? '/', 'http://apps');
    const [, root, kind, ...rest] = url.pathname.split('/');
    const group = GROUPS[rest.join('/')];
    if (root !== 'opensocial' || !kind) return notFound();
    const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
    if (!token) return new Answer(401, { error: 'noToken' });
    const method = request.method ?? 'GET';

    // Which app the token is for: an app's server takes only its own, never one another app's
    // server passes on to act as that person.
    if (kind === 'app' && rest.length === 0 && method === 'GET') {
      const { app } = await this.frames.session(token, '');
      return new Answer(200, { entry: { appId: app.id, cardUrl: app.card_url } });
    }
    if (group === undefined) return notFound();

    if (kind === 'people' && method === 'GET') {
      const session = await this.frames.session(token, '');
      return new Answer(200, { entry: await this.bridge.fetchPeople(session, group) });
    }
    if (kind === 'appdata' && method === 'GET') {
      const keys = (url.searchParams.get('fields') ?? '').split(',').filter(Boolean);
      const session = await this.frames.session(token, '');
      const people = await this.bridge.getData(session, group, keys);
      return new Answer(200, {
        entry: Object.fromEntries(people.map(({ userId, values }) => [userId, values])),
      });
    }
    if (method !== 'POST' || group !== Group.GROUP_VIEWER) return notFound();
    if (kind === 'appdata') {
      const { key, value } = await bodyOf(request, dataBody);
      const session = await this.frames.session(token, '');
      return denied(await this.bridge.updateData(session, key, value), DATA_DENIALS);
    }
    if (kind === 'activities') {
      const { title } = await bodyOf(request, activityBody);
      const session = await this.frames.session(token, '');
      return denied(await this.bridge.postActivity(session, title), ACTIVITY_DENIALS);
    }
    return notFound();
  }

  async onApplicationShutdown(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise((resolve) => this.server?.close(resolve) ?? resolve(undefined));
  }
}

function notFound(): Answer {
  return new Answer(404, { error: 'notFound' });
}

/** 200 when done, 403 with the reason when the rules said no. */
function denied<Denial extends number>(
  denial: Denial | undefined,
  names: Partial<Record<Denial, string>>,
): Answer {
  return denial === undefined
    ? new Answer(200, {})
    : new Answer(403, { error: names[denial] ?? 'refused' });
}

async function bodyOf<Schema extends z.ZodType>(
  request: IncomingMessage,
  schema: Schema,
): Promise<z.output<Schema>> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request) {
    size += (part as Buffer).byteLength;
    if (size > MOST_BODY) throw new Answer(413, { error: 'tooBig' });
    parts.push(part as Buffer);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    throw new Answer(400, { error: 'invalid' });
  }
  const result = schema.safeParse(parsed);
  if (!result.success) throw new Answer(400, { error: 'invalid' });
  return result.data;
}

/** What a refusal of the service becomes over HTTP. */
function answerOf(error: unknown): Answer {
  if (error instanceof Answer) return error;
  const refused = error instanceof RpcException ? error.getError() : undefined;
  const code = typeof refused === 'object' ? (refused as { code?: number }).code : undefined;
  if (code === status.UNAUTHENTICATED) return new Answer(401, { error: 'badToken' });
  if (code === status.PERMISSION_DENIED) return new Answer(403, { error: 'appGone' });
  if (code === status.UNAVAILABLE) return new Answer(503, { error: 'tryAgain' });
  return new Answer(500, { error: 'failed' });
}
