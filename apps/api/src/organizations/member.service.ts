import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Database } from '../database';
import type { TenantContext } from '../security/context';
import type { InvitationDto, RoleDto } from './organization.dto';
import { digest, secret } from '../security/crypto';
import { publicUser } from '../auth/auth.service';
@Injectable()
export class MemberService {
  constructor(private readonly db: Database) {}
  list(ctx: TenantContext) {
    return this.db.membership.findMany({
      where: { organizationId: ctx.organizationId, status: 'ACTIVE' },
      select: { id: true, roleCode: true, user: { select: publicUser } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }
  async invite(ctx: TenantContext, dto: InvitationDto, requestId: string) {
    const token = secret();
    const invitation = await this.db.$transaction(async (tx) => {
      const invitation = await tx.invitation.create({
        data: {
          organizationId: ctx.organizationId,
          email: dto.email,
          roleCode: dto.roleCode,
          tokenHash: digest(token),
          expiresAt: new Date(Date.now() + 24 * 3600000),
        },
        select: { id: true, expiresAt: true },
      });
      await tx.auditLog.create({
        data: {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          entityId: invitation.id,
          action: 'member.invite',
          requestId,
        },
      });
      return invitation;
    });
    return { ...invitation, token };
  }
  async accept(userId: string, token: string, requestId: string) {
    return this.db.$transaction(async (tx) => {
      const found = await tx.invitation.findUnique({
        where: { tokenHash: digest(token) },
      });
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      if (
        !found ||
        found.acceptedAt ||
        found.expiresAt <= new Date() ||
        found.email !== user?.email
      )
        throw new NotFoundException();
      const consumed = await tx.invitation.updateMany({
        where: {
          id: found.id,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { acceptedAt: new Date() },
      });
      if (consumed.count !== 1) throw new NotFoundException();
      const existing = await tx.membership.findUnique({
        where: {
          organizationId_userId: {
            organizationId: found.organizationId,
            userId,
          },
        },
      });
      if (existing?.status === 'ACTIVE') throw new ConflictException();
      if (existing) {
        await tx.membership.update({
          where: { id: existing.id },
          data: { status: 'ACTIVE', roleCode: found.roleCode },
        });
      } else {
        await tx.membership.create({
          data: {
            organizationId: found.organizationId,
            userId,
            roleCode: found.roleCode,
          },
        });
      }
      await tx.session.deleteMany({ where: { userId } });
      await tx.auditLog.create({
        data: {
          organizationId: found.organizationId,
          actorUserId: userId,
          entityId: found.id,
          action: 'member.accept',
          requestId,
        },
      });
      return { accepted: true };
    });
  }
  async change(
    ctx: TenantContext,
    id: string,
    dto: RoleDto | undefined,
    requestId: string,
  ) {
    return this.db.$transaction(async (tx) => {
      // Static parameterized row lock serializes last-owner decisions in this tenant.
      await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id"=${ctx.organizationId}::uuid FOR UPDATE`;
      // Revalidate authority under the lock; a concurrent demotion must take effect.
      const actor = await tx.membership.findUnique({
        where: {
          organizationId_userId: {
            organizationId: ctx.organizationId,
            userId: ctx.userId,
          },
        },
      });
      if (
        actor?.status !== 'ACTIVE' ||
        !['OWNER', 'DEVELOPER'].includes(actor.roleCode)
      )
        throw new ForbiddenException();
      const target = await tx.membership.findFirst({
        where: { id, organizationId: ctx.organizationId, status: 'ACTIVE' },
      });
      if (!target) throw new NotFoundException();
      if (target.roleCode === 'DEVELOPER' && actor.roleCode !== 'DEVELOPER')
        throw new ForbiddenException();
      if (target.roleCode === 'OWNER' && dto?.roleCode !== 'OWNER') {
        const owners = await tx.membership.count({
          where: {
            organizationId: ctx.organizationId,
            status: 'ACTIVE',
            roleCode: 'OWNER',
          },
        });
        if (owners <= 1) throw new ConflictException();
      }
      await tx.membership.update({
        where: { id: target.id },
        data: dto ? { roleCode: dto.roleCode } : { status: 'INACTIVE' },
      });
      await tx.session.deleteMany({ where: { userId: target.userId } });
      await tx.auditLog.create({
        data: {
          organizationId: ctx.organizationId,
          actorUserId: ctx.userId,
          entityId: target.id,
          action: dto ? 'member.role_change' : 'member.remove',
          requestId,
        },
      });
      return { updated: true };
    });
  }
}
