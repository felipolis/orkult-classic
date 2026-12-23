import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { get as getSecurely } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Controller, type INestMicroservice, Module } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type HealthServer, HealthService } from '@orkult/contracts/health';
import { type StaffServer, StaffService } from '@orkult/contracts/staff';
import { createInsideServer, type Identity, readIdentity } from '@orkult/identity';
import { freePort } from '@orkult/test-kit';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { runService, storeUrl } from '../src/index.js';
import { issue, newAuthority } from './support/certificates.js';

const folder = mkdtempSync(join(tmpdir(), 'orkult-certificates-'));
const authorities = { ours: await newAuthority(), strangers: await newAuthority() };

/** A certificate of the named authority; "ours" is the one the services believe. */
async function identityOf(
  name: string,
  authority: keyof typeof authorities = 'ours',
): Promise<string> {
  const issued = await issue(authorities[authority], name);
  const own = join(folder, `${authority}-${name}`);
  mkdirSync(own);
  writeFileSync(join(own, 'ca.pem'), authorities[authority].certificate.toString('pem'));
  writeFileSync(join(own, 'cert.pem'), issued.cert);
  writeFileSync(join(own, 'key.pem'), issued.key);
  return own;
}

afterEach(() => vi.unstubAllEnvs());
afterAll(() => rmSync(folder, { recursive: true }));

describe('a service', () => {
  let service: INestMicroservice;
  let address: string;

  beforeAll(async () => {
    /** Equipe, as far as this test needs it. */
    class Staff {
      getAccess() {
        return {};
      }
    }
    const method = Object.getOwnPropertyDescriptor(Staff.prototype, 'getAccess');
    GrpcMethod('Staff', 'getAccess')(Staff.prototype, 'getAccess', method ?? {});
    class StaffModule {}
    Controller()(Staff);
    Module({ controllers: [Staff] })(StaffModule);

    address = `localhost:${await freePort()}`;
    vi.stubEnv('INTERNAL_TLS', await identityOf('staff'));
    vi.stubEnv('GRPC_ADDRESS', address);
    service = await runService(StaffModule, [StaffService], []);
  });
  afterAll(() => service.close());

  async function call(identity: Identity | undefined): Promise<unknown> {
    const staff = connectTo<StaffServer>(StaffService, address, 3_000, identity);
    try {
      return await staff.calls.getAccess({ token: 'x' });
    } finally {
      staff.close();
    }
  }

  test('answers who is on the list of its callers', async () => {
    await expect(call(readIdentity(await identityOf('admin')))).resolves.toBeDefined();
  });

  test('refuses another piece of Orkult that has no business with it', async () => {
    const web = readIdentity(await identityOf('web'));
    await expect(call(web)).rejects.toThrow('Not one of the callers');
    const health = connectTo<HealthServer>(HealthService, address, 3_000, web);
    await expect(health.calls.check({ service: '' })).resolves.toBeDefined();
    health.close();
  });

  test('does not talk to who has no certificate, or one of somebody else', async () => {
    await expect(call(undefined)).rejects.toThrow();
    const stranger = readIdentity(await identityOf('admin', 'strangers'));
    const ours = readIdentity(await identityOf('moderation'));
    if (!stranger || !ours) throw new Error('no identity');
    // It believes our authority, as anyone may; it is the service that does not believe it.
    await expect(call({ ...stranger, ca: ours.ca })).rejects.toThrow();
  });
});

describe('a site', () => {
  test('gives its pages to Envoy and to nobody else', async () => {
    vi.stubEnv('INTERNAL_TLS', await identityOf('search'));
    const server = createInsideServer((_, response) => response.end('page'));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const statusFor = async (name: string) => {
      const { ca, cert, key } = readIdentity(await identityOf(name)) as Identity;
      return new Promise((resolve, reject) => {
        getSecurely({ host: '127.0.0.1', port, ca, cert, key, agent: false }, (response) => {
          response.resume();
          resolve(response.statusCode);
        }).on('error', reject);
      });
    };
    expect(await statusFor('envoy')).toBe(200);
    expect(await statusFor('chat')).toBe(403);
    await expect(
      new Promise((resolve, reject) => {
        get({ host: '127.0.0.1', port, agent: false }, resolve).on('error', reject);
      }),
    ).rejects.toThrow();
    server.close();
  });
});

describe('a forgotten setting', () => {
  test('stops the piece instead of leaving it in the open', () => {
    vi.stubEnv('INTERNAL_TLS', '');
    expect(() => readIdentity()).toThrow('INTERNAL_TLS is missing');
  });

  test('an address in the open is refused where the services speak encrypted', async () => {
    vi.stubEnv('INTERNAL_TLS', await identityOf('events'));
    const postgres = storeUrl(/^postgres(ql)?$/);
    expect(postgres.safeParse('postgresql://a:b@postgres/events').success).toBe(false);
    expect(postgres.safeParse('postgresql://a:b@postgres/events?sslmode=require').success).toBe(
      false,
    );
    expect(postgres.safeParse('postgresql://a:b@postgres/events?sslmode=verify-full').success).toBe(
      true,
    );
    expect(storeUrl(/^rediss?$/).safeParse('redis://redis:6379').success).toBe(false);
    vi.stubEnv('INTERNAL_TLS', 'off');
    expect(storeUrl(/^rediss?$/).safeParse('redis://127.0.0.1:4779').success).toBe(true);
  });
});
