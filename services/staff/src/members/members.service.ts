import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  type ListedMember,
  type Member,
  type MemberName,
  RecordStep,
  Role,
} from '@orkult/contracts/staff';
import { manages, rolesBelow } from '@orkult/contracts/staff-roles';
import { inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { giveNewAccess } from '../access/access-link.js';
import { Sealed } from '../codes/sealed.js';
import { requestEmail } from '../emails/request-email.js';
import { EMAILED_LINK_MS } from '../lifecycle/lifetimes.js';
import { record } from '../record/record.service.js';
import { HAS_ACCESS, MEMBER } from './member-row.js';

type Change = { staffId: string; memberId: string; clientAddress: string };

/** Who is of the staff, and what administrators and the owner do about it. */
@Injectable()
export class MembersService {
  constructor(
    private readonly pool: Pool,
    private readonly sealed: Sealed,
  ) {}

  async get(memberId: string): Promise<Member | undefined> {
    const { rows } = await this.pool.query<Member>(
      `SELECT ${MEMBER} FROM members WHERE id = $1 AND ${HAS_ACCESS}`,
      [memberId],
    );
    return rows[0];
  }

  async names(memberIds: string[]): Promise<MemberName[]> {
    const { rows } = await this.pool.query<MemberName>(
      `SELECT id AS "memberId", CASE name WHEN '' THEN email ELSE name END AS name
       FROM members WHERE id = ANY($1::uuid[])`,
      [memberIds],
    );
    return rows;
  }

  /** Refuses whoever does not manage the team. */
  async mustManage(staffId: string): Promise<Member> {
    const member = await this.get(staffId);
    if (!member || !manages(member)) refuse();
    return member;
  }

  async list(): Promise<ListedMember[]> {
    const { rows } = await this.pool.query<
      Member & { linkExpiresAt: Date | null; lastLogInAt: Date | null }
    >(
      `SELECT ${MEMBER}, expires_at AS "linkExpiresAt", last_log_in_at AS "lastLogInAt"
       FROM members LEFT JOIN access_links ON member_id = members.id
       WHERE removed_at IS NULL ORDER BY role DESC, name = '', name, email`,
    );
    return rows.map(({ linkExpiresAt, lastLogInAt, ...member }) => ({
      member,
      linkExpiresAt: linkExpiresAt ?? undefined,
      lastLogInAt: lastLogInAt ?? undefined,
    }));
  }

  /** False when the address already is of the staff. */
  async invite(
    staffId: string,
    email: string,
    role: Role,
    clientAddress: string,
  ): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const inviter = await lockManager(transaction, staffId);
      if (!rolesBelow(inviter.role).includes(role)) refuse();
      const { rows } = await transaction.query<{ id: string }>(
        `INSERT INTO members (email, role) VALUES ($1, $2)
         ON CONFLICT (email) WHERE removed_at IS NULL DO NOTHING RETURNING id`,
        [email, role],
      );
      const memberId = rows[0]?.id;
      if (!memberId) return false;
      const change = { staffId, memberId, clientAddress };
      await this.sendInvitation(transaction, inviter, change, email);
      return true;
    });
  }

  /** Someone who never took the invitation is invited again; anyone else gets a new access. */
  async renew(change: Change): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const manager = await lockManager(transaction, change.staffId);
      const member = await lockBelow(transaction, manager, change.memberId);
      if (!member) return false;
      if (!member.name) {
        await this.sendInvitation(transaction, manager, change, member.email);
        return true;
      }
      const { token, expiresAt } = await giveNewAccess(
        transaction,
        this.sealed,
        member.memberId,
        EMAILED_LINK_MS,
      );
      await record(transaction, {
        step: RecordStep.RECORD_STEP_RENEWED_ACCESS,
        staffId: change.staffId,
        aboutId: member.memberId,
        clientAddress: change.clientAddress,
      });
      await requestEmail(transaction, {
        to: member.email,
        expiresAt,
        email: { $case: 'staffAccessRenewed', value: { token } },
      });
      return true;
    });
  }

  /** The row stays, without access, for the record to have a name. */
  async remove({ staffId, memberId, clientAddress }: Change): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const manager = await lockManager(transaction, staffId);
      if (!(await lockBelow(transaction, manager, memberId))) return false;
      await transaction.query(
        `UPDATE members SET removed_at = now(), password_hash = NULL, code_key = NULL
         WHERE id = $1`,
        [memberId],
      );
      await transaction.query('DELETE FROM sessions WHERE member_id = $1', [memberId]);
      await transaction.query('DELETE FROM access_links WHERE member_id = $1', [memberId]);
      await record(transaction, {
        step: RecordStep.RECORD_STEP_REMOVED,
        staffId,
        aboutId: memberId,
        clientAddress,
      });
      return true;
    });
  }

  private async sendInvitation(
    transaction: PoolClient,
    inviter: Member,
    { staffId, memberId, clientAddress }: Change,
    email: string,
  ): Promise<void> {
    const { token, expiresAt } = await giveNewAccess(
      transaction,
      this.sealed,
      memberId,
      EMAILED_LINK_MS,
    );
    await record(transaction, {
      step: RecordStep.RECORD_STEP_INVITED,
      staffId,
      aboutId: memberId,
      clientAddress,
    });
    await requestEmail(transaction, {
      to: email,
      expiresAt,
      email: { $case: 'staffInvited', value: { token, inviterName: inviter.name } },
    });
  }
}

/** Whoever manages stays so until the end: removed at the same moment, one waits for the other. */
async function lockManager(transaction: PoolClient, staffId: string): Promise<Member> {
  const { rows } = await transaction.query<Member>(
    `SELECT ${MEMBER} FROM members WHERE id = $1 AND ${HAS_ACCESS} FOR SHARE`,
    [staffId],
  );
  const manager = rows[0];
  if (!manager || !manages(manager)) refuse();
  return manager;
}

/** Nothing when they were removed; refused when they are not below. */
async function lockBelow(
  transaction: PoolClient,
  manager: Member,
  memberId: string,
): Promise<Member | undefined> {
  const { rows } = await transaction.query<Member>(
    `SELECT ${MEMBER} FROM members WHERE id = $1 AND removed_at IS NULL FOR UPDATE`,
    [memberId],
  );
  const member = rows[0];
  if (member && !rolesBelow(manager.role).includes(member.role)) refuse();
  return member;
}

function refuse(): never {
  throw new RpcException({ code: status.PERMISSION_DENIED, message: 'Not for this role' });
}
