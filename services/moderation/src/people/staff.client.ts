import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type Member, type StaffServer, StaffService } from '@orkult/contracts/staff';
import { manages } from '@orkult/contracts/staff-roles';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 2_000;

/**
 * What Moderação asks Equipe: who someone of the staff is, on every call of the panel. A page
 * that was let in once is not trusted again, and someone removed is out at once.
 */
@Injectable()
export class StaffClient implements OnApplicationShutdown {
  private readonly logger = new Logger(StaffClient.name);
  private readonly settings = readSettings({ STAFF_ADDRESS: z.string().min(1) });
  private readonly staff = connectTo<StaffServer>(
    StaffService,
    this.settings.STAFF_ADDRESS,
    DEADLINE_MS,
  );

  async mustBeStaff(memberId: string): Promise<Member> {
    const member = await this.get(memberId);
    if (!member) refuse();
    return member;
  }

  /** An administrator, or the owner. */
  async mustManage(memberId: string): Promise<void> {
    if (!manages(await this.mustBeStaff(memberId))) refuse();
  }

  private async get(memberId: string): Promise<Member | undefined> {
    try {
      return (await this.staff.calls.getMember({ memberId })).member;
    } catch (error) {
      this.logger.warn(`Equipe did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Equipe did not answer' });
    }
  }

  onApplicationShutdown(): void {
    this.staff.close();
  }
}

function refuse(): never {
  throw new RpcException({ code: status.PERMISSION_DENIED, message: 'Not for this role' });
}
