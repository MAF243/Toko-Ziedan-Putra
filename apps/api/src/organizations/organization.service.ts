import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Database } from '../database';
import type { OrganizationDto } from './organization.dto';
import type { TenantContext } from '../security/context';
export const organizationSelect = {
  id: true,
  name: true,
  slug: true,
  timezone: true,
  currencyCode: true,
} as const;
@Injectable()
export class OrganizationService {
  constructor(private readonly db: Database) {}
  async list(userId: string) {
    const memberships = await this.db.membership.findMany({
      where: { userId, status: 'ACTIVE' },
      include: {
        organization: { select: organizationSelect },
        role: { include: { permissions: true } },
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    return memberships.map((m) => ({
      ...m.organization,
      roleCode: m.roleCode,
      permissions: m.role.permissions.map((p) => p.permissionCode),
    }));
  }
  async create(
    userId: string,
    sessionId: string,
    dto: OrganizationDto,
    requestId: string,
  ) {
    try {
      return await this.db.$transaction(async (tx) => {
        const org = await tx.organization.create({
          data: {
            ...dto,
            memberships: { create: { userId, roleCode: 'OWNER' } },
          },
          select: organizationSelect,
        });
        await tx.session.update({
          where: { id: sessionId },
          data: { activeOrganizationId: org.id },
        });
        await tx.auditLog.create({
          data: {
            organizationId: org.id,
            actorUserId: userId,
            entityId: org.id,
            action: 'organization.create',
            requestId,
          },
        });
        return org;
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error &&
        'code' in error &&
        error.code === 'P2002'
      )
        throw new ConflictException();
      throw error;
    }
  }
  async switch(userId: string, sessionId: string, organizationId: string) {
    const membership = await this.db.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!membership || membership.status !== 'ACTIVE')
      throw new NotFoundException();
    await this.db.session.update({
      where: { id: sessionId },
      data: { activeOrganizationId: organizationId },
    });
    return { organizationId };
  }
  get(context: TenantContext) {
    return this.db.organization.findUniqueOrThrow({
      where: { id: context.organizationId },
      select: organizationSelect,
    });
  }
  async update(
    context: TenantContext,
    dto: OrganizationDto,
    requestId: string,
  ) {
    try {
      return await this.db.$transaction(async (tx) => {
        const org = await tx.organization.update({
          where: { id: context.organizationId },
          data: {
            name: dto.name,
            slug: dto.slug,
            timezone: dto.timezone,
            currencyCode: dto.currencyCode,
          },
          select: organizationSelect,
        });
        await tx.auditLog.create({
          data: {
            organizationId: context.organizationId,
            actorUserId: context.userId,
            entityId: org.id,
            action: 'organization.update',
            requestId,
          },
        });
        return org;
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error &&
        'code' in error &&
        error.code === 'P2002'
      )
        throw new ConflictException();
      throw error;
    }
  }
  roles() {
    return this.db.role.findMany({
      select: {
        code: true,
        name: true,
        permissions: { select: { permissionCode: true } },
      },
    });
  }
  audit(context: TenantContext) {
    return this.db.auditLog.findMany({
      where: { organizationId: context.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        action: true,
        actorUserId: true,
        entityId: true,
        createdAt: true,
      },
    });
  }
}
