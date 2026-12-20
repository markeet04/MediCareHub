import type { Role } from '@hp/shared';

/** Claims carried in the access token. */
export interface JwtPayload {
  sub: number;
  username: string;
  name: string;
  role: Role;
  dept: number | null;
  /** Password change pending: only auth endpoints are allowed. */
  mcp: boolean;
}

/** The authenticated staff member attached to every request by the JWT strategy. */
export interface RequestUser {
  id: number;
  username: string;
  fullName: string;
  role: Role;
  departmentId: number | null;
  mustChangePassword: boolean;
}

export const toRequestUser = (p: JwtPayload): RequestUser => ({
  id: p.sub,
  username: p.username,
  fullName: p.name,
  role: p.role,
  departmentId: p.dept,
  mustChangePassword: p.mcp,
});
