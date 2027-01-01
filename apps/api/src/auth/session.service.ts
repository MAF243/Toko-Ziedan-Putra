import { Injectable, Inject } from '@nestjs/common';
import type { Response } from 'express';
import { Database } from '../database';
import { CONFIG, type AppConfig } from '../config';
import { secret, digest } from '../security/crypto';
import type { AppRequest } from '../security/context';
@Injectable()
export class SessionService {
  constructor(
    private readonly db: Database,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}
  async resolve(req: AppRequest) {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const value = cookies?.[this.config.cookieName];
    if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) return;
    const found = await this.db.session.findUnique({
      where: { tokenHash: digest(value) },
      include: { user: { select: { status: true } } },
    });
    if (!found) return;
    const now = new Date();
    if (
      found.expiresAt <= now ||
      now.getTime() - found.lastSeenAt.getTime() > 30 * 60 * 1000 ||
      (found.userId && found.user?.status !== 'ACTIVE')
    ) {
      await this.db.session.deleteMany({ where: { id: found.id } });
      return;
    }
    // updateMany avoids resurrecting a session revoked by a concurrent request.
    const touched = await this.db.session.updateMany({
      where: { id: found.id },
      data: { lastSeenAt: now },
    });
    if (touched.count) req.authSession = found;
  }
  async issue(req: AppRequest, res: Response, userId?: string) {
    const token = secret();
    const now = new Date();
    const session = await this.db.$transaction(async (tx) => {
      if (req.authSession)
        await tx.session.deleteMany({ where: { id: req.authSession.id } });
      let activeOrganizationId: string | null = null;
      if (userId) {
        const memberships = await tx.membership.findMany({
          where: { userId, status: 'ACTIVE' },
          include: { organization: { select: { id: true, slug: true } } },
          orderBy: { createdAt: 'asc' },
        });
        const primary =
          memberships.find((m) => m.organization.slug === 'toko-ziedan-putra') ??
          memberships[0];
        activeOrganizationId = primary?.organizationId ?? null;
      }
      return tx.session.create({
        data: {
          tokenHash: digest(token),
          csrfToken: secret(),
          userId,
          activeOrganizationId,
          authenticatedAt: userId ? now : null,
          expiresAt: new Date(now.getTime() + (userId ? 12 : 1) * 3600000),
        },
      });
    });
    res.cookie(this.config.cookieName, token, {
      httpOnly: true,
      secure: this.config.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: (userId ? 12 : 1) * 3600000,
    });
    req.authSession = session;
    return session;
  }
  async revoke(req: AppRequest, res: Response) {
    if (req.authSession)
      await this.db.session.deleteMany({ where: { id: req.authSession.id } });
    res.clearCookie(this.config.cookieName, {
      httpOnly: true,
      secure: this.config.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });
  }
}
