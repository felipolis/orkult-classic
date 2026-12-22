import { Role } from './generated/orkult/staff/v1/staff.js';

/** From this role on, one sees the record and looks after the team. */
const MANAGES_FROM = Role.ROLE_ADMINISTRATOR;

export function manages({ role }: { role: Role }): boolean {
  return role >= MANAGES_FROM;
}

/** Everyone below: whom this role invites, gives a new access and removes. */
export function rolesBelow(role: Role): Role[] {
  if (!manages({ role })) return [];
  return [Role.ROLE_ADMINISTRATOR, Role.ROLE_MODERATOR].filter((each) => each < role);
}
