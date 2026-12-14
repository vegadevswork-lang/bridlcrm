import type { NodeRequest } from '@nestjs/platform-node';
import type { UserRole } from '../db/schema.js';

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
}

export type RequestWithUser = NodeRequest & {
  user?: AuthUser;
  cookies?: Record<string, string>;
};

export const isManager = (u: Pick<AuthUser, 'role'>) => u.role === 'admin' || u.role === 'manager';
