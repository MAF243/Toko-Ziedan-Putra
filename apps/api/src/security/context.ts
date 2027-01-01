import type { Request } from 'express';
import type { Session, RoleCode } from '../generated/prisma/client';
export interface TenantContext {
  organizationId: string;
  userId: string;
  roleCode: RoleCode;
  permissions: string[];
}
export interface AppRequest extends Request {
  requestId: string;
  authSession?: Session;
  tenant?: TenantContext;
}
export function authenticated(req: AppRequest): Session & { userId: string } {
  if (!req.authSession?.userId)
    throw new Error('Authenticated context required');
  return req.authSession as Session & { userId: string };
}
export function tenant(req: AppRequest): TenantContext {
  if (!req.tenant) throw new Error('Tenant context required');
  return req.tenant;
}
