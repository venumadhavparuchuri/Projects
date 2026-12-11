import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Role } from '../users/user.entity.js';

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

/** Marks a route as reachable without signing in. Every other route requires a JWT. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Restricts a route to the given roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export interface AuthUser {
  id: number;
  email: string;
  role: Role;
}

/** The signed-in user, as decoded from the JWT by JwtAuthGuard. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user,
);
