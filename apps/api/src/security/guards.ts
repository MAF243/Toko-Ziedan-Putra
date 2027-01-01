import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Inject,
  HttpException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import { Database } from '../database';
import { SessionService } from '../auth/session.service';
import { CONFIG, type AppConfig } from '../config';
import { digest, equalSecret } from './crypto';
import type { AppRequest } from './context';

@Injectable()
export class RateGuard implements CanActivate {
  constructor(private readonly db: Database) {}
  async consume(key: string, limit: number, windowMs: number) {
    const bucket = Math.floor(Date.now() / windowMs);
    const expires = new Date((bucket + 1) * windowMs);
    const rows = await this.db.$queryRaw<
      { count: number }[]
    >`INSERT INTO "RateLimit" ("key","count","expiresAt") VALUES (${key + ':' + bucket},1,${expires}) ON CONFLICT ("key") DO UPDATE SET "count"="RateLimit"."count"+1 RETURNING "count"`;
    if (!rows[0] || rows[0].count > limit)
      throw new HttpException('Too many requests', 429);
  }
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    await this.consume('ip:' + digest(req.ip ?? 'unknown'), 300, 60000);
    if (req.method === 'POST' && /\/auth\/(login|register)$/.test(req.path)) {
      await this.consume('auth-ip:' + digest(req.ip ?? 'unknown'), 30, 900000);
      const body = req.body as Record<string, unknown> | undefined;
      if (typeof body?.email === 'string')
        await this.consume(
          'account:' + digest(body.email.trim().toLowerCase()),
          10,
          900000,
        );
    }
    return true;
  }
}
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly reflector: Reflector,
    private readonly rate: RateGuard,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    await this.sessions.resolve(req);
    if (req.authSession?.userId) {
      await this.rate.consume('user:' + req.authSession.userId, 300, 60000);
      if (req.method === 'POST' && /\/members$/.test(req.path)) {
        await this.rate.consume('invite:' + req.authSession.userId, 20, 900000);
      }
      if (req.method === 'POST' && /\/organizations$/.test(req.path)) {
        await this.rate.consume(
          'organization:' + req.authSession.userId,
          10,
          900000,
        );
      }
    }
    const publicRoute = this.reflector.getAllAndOverride<boolean>('public', [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!publicRoute && !req.authSession?.userId)
      throw new UnauthorizedException();
    if (
      this.reflector.get<boolean>('recentAuth', ctx.getHandler()) &&
      (!req.authSession?.authenticatedAt ||
        Date.now() - req.authSession.authenticatedAt.getTime() > 600000)
    )
      throw new ForbiddenException();
    return true;
  }
}
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
    const token = req.get('x-csrf-token');
    if (
      req.get('origin') !== this.config.APP_ORIGIN ||
      !token ||
      !req.authSession ||
      !equalSecret(token, req.authSession.csrfToken)
    )
      throw new ForbiddenException();
    return true;
  }
}
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly db: Database,
    private readonly reflector: Reflector,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    if (
      Object.keys(req.query).length &&
      !this.reflector.get<boolean>('businessQuery', ctx.getHandler())
    )
      throw new BadRequestException();
    const permission = this.reflector.get<string>(
      'permission',
      ctx.getHandler(),
    );
    if (!permission) {
      if (req.params.orgId) throw new ForbiddenException();
      return true;
    }
    const organizationId = req.params.orgId;
    if (typeof organizationId !== 'string' || !isUUID(organizationId))
      throw new BadRequestException();
    const session = req.authSession;
    if (!session?.userId) throw new UnauthorizedException();
    if (session.activeOrganizationId !== organizationId)
      throw new NotFoundException();
    const membership = await this.db.membership.findUnique({
      where: {
        organizationId_userId: { organizationId, userId: session.userId },
      },
      include: { role: { include: { permissions: true } } },
    });
    if (!membership || membership.status !== 'ACTIVE')
      throw new NotFoundException();
    const permissions = membership.role.permissions.map(
      (p) => p.permissionCode,
    );
    if (!permissions.includes(permission)) throw new ForbiddenException();
    req.tenant = {
      organizationId,
      userId: session.userId,
      roleCode: membership.roleCode,
      permissions,
    };
    return true;
  }
}
