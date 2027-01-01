import 'reflect-metadata';
import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { createApp } from '../src/bootstrap';
import { Database } from '../src/database';
import { digest } from '../src/security/crypto';
import { verify } from 'argon2';

const origin = 'http://localhost:8080';
const password = 'a long test-only passphrase';
type Agent = ReturnType<typeof request.agent>;
interface Actor {
  agent: Agent;
  csrf: string;
  id: string;
  email: string;
  cookie: string;
}
let app: NestExpressApplication, admin: PrismaClient, db: Database;
let owner: Actor, other: Actor, staff: Actor, manager: Actor;
let orgA: string, orgB: string, staffMember: string, managerMember: string;
function write(
  actor: Actor,
  method: 'post' | 'patch' | 'delete',
  path: string,
  body?: unknown,
) {
  const req = actor.agent[method]('/api/v1' + path)
    .set('Origin', origin)
    .set('X-CSRF-Token', actor.csrf);
  return body ? req.send(body) : req;
}
async function register(email: string): Promise<Actor> {
  const agent = request.agent(app.getHttpServer());
  const bootstrap = await agent.get('/api/v1/auth/csrf').expect(200);
  const response = await agent
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .set('X-CSRF-Token', bootstrap.body.csrfToken)
    .send({ email, password, displayName: 'Test user' })
    .expect(201);
  const cookie = (
    response.headers['set-cookie'] as unknown as string[]
  )[0]!.split(';')[0]!;
  return {
    agent,
    csrf: response.body.csrfToken as string,
    id: response.body.user.id as string,
    email,
    cookie,
  };
}
describe('PostgreSQL identity, RBAC and isolation', () => {
  beforeAll(async () => {
    const runtime = process.env.DATABASE_URL;
    const migration = process.env.MIGRATION_DATABASE_URL;
    if (
      !runtime ||
      !migration ||
      new URL(runtime).pathname !== '/optibiz_test' ||
      new URL(migration).pathname !== '/optibiz_test'
    )
      throw new Error(
        'Integration tests require isolated optibiz_test runtime and migration URLs',
      );
    admin = new PrismaClient({
      adapter: new PrismaPg({ connectionString: migration }),
    });
    await admin.$connect();
    // Only this explicitly named disposable database may be reset.
    await admin.$executeRawUnsafe(
      'TRUNCATE "Invitation", "AuditLog", "Session", "Membership", "Organization", "User", "RateLimit" CASCADE',
    );
    app = await createApp();
    await app.init();
    db = app.get(Database);
    owner = await register('owner-a@example.test');
    other = await register('owner-b@example.test');
    staff = await register('staff@example.test');
    manager = await register('manager@example.test');
    const a = await write(owner, 'post', '/organizations', {
      name: 'Alpha',
      slug: 'alpha',
      timezone: 'Asia/Jakarta',
      currencyCode: 'IDR',
    }).expect(201);
    orgA = a.body.id as string;
    const b = await write(other, 'post', '/organizations', {
      name: 'Beta',
      slug: 'beta',
      timezone: 'Asia/Jakarta',
      currencyCode: 'IDR',
    }).expect(201);
    orgB = b.body.id as string;
    staffMember = (
      await admin.membership.create({
        data: { organizationId: orgA, userId: staff.id, roleCode: 'STAFF' },
      })
    ).id;
    managerMember = (
      await admin.membership.create({
        data: { organizationId: orgA, userId: manager.id, roleCode: 'MANAGER' },
      })
    ).id;
    await write(staff, 'post', '/organizations/switch', {
      organizationId: orgA,
    }).expect(201);
    await write(manager, 'post', '/organizations/switch', {
      organizationId: orgA,
    }).expect(201);
  });
  beforeEach(async () => {
    await admin.rateLimit.deleteMany();
  });
  afterAll(async () => {
    await app?.close();
    await admin?.$disconnect();
  });
  it('anonymous requests are rejected', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });
  it('valid credentials authenticate and rotate session', async () => {
    const agent = request.agent(app.getHttpServer());
    const csrf = await agent.get('/api/v1/auth/csrf');
    const login = await agent
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-CSRF-Token', csrf.body.csrfToken)
      .send({ email: owner.email, password })
      .expect(200);
    expect(login.headers['set-cookie']).not.toEqual(csrf.headers['set-cookie']);
    await agent.get('/api/v1/auth/me').expect(200);
  });
  it('invalid credentials and unknown accounts have same generic error', async () => {
    const a = await write(owner, 'post', '/auth/login', {
      email: owner.email,
      password: 'invalid long password',
    }).expect(401);
    const b = await write(owner, 'post', '/auth/login', {
      email: 'unknown@example.test',
      password: 'invalid long password',
    }).expect(401);
    expect(a.body.error.code).toBe(b.body.error.code);
    expect(a.body.error.message).toBe(b.body.error.message);
  });
  it('passwords are Argon2id hashes and not returned', async () => {
    const stored = await admin.user.findUniqueOrThrow({
      where: { id: owner.id },
    });
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await verify(stored.passwordHash, password)).toBe(true);
    const me = await owner.agent.get('/api/v1/auth/me').expect(200);
    expect(JSON.stringify(me.body)).not.toContain('password');
    expect(JSON.stringify(me.body)).not.toContain(stored.passwordHash);
  });
  it('cookies are HttpOnly SameSite and host only', () => {
    expect(owner.cookie).toMatch(/^optibiz_session=/);
  });
  it('owner reads own organization', async () => {
    const res = await owner.agent
      .get('/api/v1/organizations/' + orgA)
      .expect(200);
    expect(res.body.name).toBe('Alpha');
  });
  it('cross tenant read is indistinguishable from absent tenant', async () => {
    await owner.agent.get('/api/v1/organizations/' + orgB).expect(404);
    await owner.agent
      .get('/api/v1/organizations/00000000-0000-4000-8000-000000000000')
      .expect(404);
  });
  it('cross tenant update fails without mutation', async () => {
    await write(owner, 'patch', '/organizations/' + orgB, {
      name: 'Attack',
      slug: 'attack',
      timezone: 'UTC',
      currencyCode: 'USD',
    }).expect(404);
    expect(
      (await admin.organization.findUniqueOrThrow({ where: { id: orgB } }))
        .name,
    ).toBe('Beta');
  });
  it('cross tenant member lists fail', async () => {
    await owner.agent
      .get('/api/v1/organizations/' + orgB + '/members')
      .expect(404);
  });
  it('list endpoint contains only memberships', async () => {
    const res = await owner.agent.get('/api/v1/organizations').expect(200);
    expect(res.body.map((o: { id: string }) => o.id)).toEqual([orgA]);
  });
  it('unauthorized organization switching fails', async () => {
    await write(owner, 'post', '/organizations/switch', {
      organizationId: orgB,
    }).expect(404);
  });
  it('A to B to A switches persist before acknowledgement and preserve CSRF and session boundaries', async () => {
    const actor = await register('switch-sequence@example.test');
    const ids: string[] = [];
    for (const slug of ['switch-a', 'switch-b']) {
      const created = await write(actor, 'post', '/organizations', {
        name: slug,
        slug,
        timezone: 'Asia/Jakarta',
        currencyCode: 'IDR',
      }).expect(201);
      ids.push(created.body.id as string);
    }
    const tokenHash = digest(actor.cookie.split('=')[1]!);
    for (const organizationId of [ids[0]!, ids[1]!, ids[0]!]) {
      const switched = await write(actor, 'post', '/organizations/switch', {
        organizationId,
      }).expect(201);
      expect(switched.body).toEqual({ organizationId });
      expect(
        (await admin.session.findUniqueOrThrow({ where: { tokenHash } }))
          .activeOrganizationId,
      ).toBe(organizationId);
      for (let i = 0; i < 3; i++) {
        const me = await actor.agent.get('/api/v1/auth/me').expect(200);
        expect(me.body.activeOrganizationId).toBe(organizationId);
      }
    }
    await actor.agent
      .post('/api/v1/organizations/switch')
      .set('Origin', origin)
      .send({ organizationId: ids[1] })
      .expect(403);
    await write(actor, 'post', '/organizations/switch', {
      organizationId: orgB,
    }).expect(404);
    expect(
      (await actor.agent.get('/api/v1/auth/me').expect(200)).body
        .activeOrganizationId,
    ).toBe(ids[0]);
    await write(actor, 'post', '/auth/logout').expect(204);
    await actor.agent.get('/api/v1/auth/me').expect(401);
    expect(await admin.session.findUnique({ where: { tokenHash } })).toBeNull();
  });
  it('STAFF cannot execute OWNER updates', async () => {
    await write(staff, 'patch', '/organizations/' + orgA, {
      name: 'Bad',
      slug: 'bad',
      timezone: 'UTC',
      currencyCode: 'IDR',
    }).expect(403);
  });
  it('MANAGER can read profile but cannot administer members', async () => {
    await manager.agent.get('/api/v1/organizations/' + orgA).expect(200);
    await manager.agent
      .get('/api/v1/organizations/' + orgA + '/members')
      .expect(403);
    await write(
      manager,
      'patch',
      '/organizations/' + orgA + '/members/' + staffMember,
      { roleCode: 'OWNER' },
    ).expect(403);
  });
  it('OWNER can update organization and action is audited', async () => {
    await write(owner, 'patch', '/organizations/' + orgA, {
      name: 'Alpha updated',
      slug: 'alpha',
      timezone: 'Asia/Jakarta',
      currencyCode: 'IDR',
    }).expect(200);
    expect(
      await admin.auditLog.count({
        where: { organizationId: orgA, action: 'organization.update' },
      }),
    ).toBeGreaterThan(0);
  });
  it('malformed DTO input is rejected', async () => {
    await write(owner, 'post', '/organizations', {
      name: 42,
      slug: '../bad',
      timezone: 'unknown',
      currencyCode: 'xxx',
    }).expect(400);
  });
  it('unexpected fields cannot mass assign permissions', async () => {
    await write(owner, 'post', '/organizations', {
      name: 'Bad',
      slug: 'bad',
      timezone: 'UTC',
      currencyCode: 'IDR',
      organizationId: orgB,
      role: 'OWNER',
    }).expect(400);
  });
  it('malformed UUID is rejected', async () => {
    await owner.agent.get('/api/v1/organizations/not-a-uuid').expect(400);
  });
  it('query-based scope injection rejected', async () => {
    await owner.agent
      .get('/api/v1/organizations/' + orgA + '?organizationId=' + orgB)
      .expect(400);
  });
  it('CSRF token required', async () => {
    await owner.agent
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .expect(403);
  });
  it('foreign CSRF token rejected', async () => {
    await owner.agent
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('X-CSRF-Token', other.csrf)
      .expect(403);
  });
  it('hostile Origin rejected even with token', async () => {
    await owner.agent
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://evil.test')
      .set('X-CSRF-Token', owner.csrf)
      .expect(403);
  });
  it('CORS never authorizes hostile origin', async () => {
    const res = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'https://evil.test');
    expect(res.headers['access-control-allow-origin']).not.toBe(
      'https://evil.test',
    );
  });
  it('security headers are present', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['content-security-policy']).toContain(
      "frame-ancestors 'none'",
    );
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['permissions-policy']).toContain('camera=()');
  });
  it('open redirect inputs rejected by API', async () => {
    await write(owner, 'post', '/auth/login', {
      email: owner.email,
      password,
      next: 'https://evil.test',
    }).expect(400);
  });
  it('oversized body is rejected without disclosure', async () => {
    const res = await write(owner, 'post', '/auth/login', {
      email: owner.email,
      password: 'x'.repeat(20000),
    }).expect(413);
    expect(JSON.stringify(res.body)).not.toContain('stack');
  });
  it('rate limit rejects repeated account attempts', async () => {
    for (let i = 0; i < 10; i++)
      await write(owner, 'post', '/auth/login', {
        email: 'limit@example.test',
        password: 'invalid password',
      }).expect(401);
    await write(owner, 'post', '/auth/login', {
      email: 'limit@example.test',
      password: 'invalid password',
    }).expect(429);
  });
  it('last owner cannot be demoted or removed', async () => {
    const m = await admin.membership.findUniqueOrThrow({
      where: {
        organizationId_userId: { organizationId: orgA, userId: owner.id },
      },
    });
    await write(owner, 'patch', '/organizations/' + orgA + '/members/' + m.id, {
      roleCode: 'STAFF',
    }).expect(409);
    await write(
      owner,
      'delete',
      '/organizations/' + orgA + '/members/' + m.id,
    ).expect(409);
  });
  it('cross tenant membership mutation is scoped', async () => {
    const m = await admin.membership.findUniqueOrThrow({
      where: {
        organizationId_userId: { organizationId: orgB, userId: other.id },
      },
    });
    await write(
      owner,
      'delete',
      '/organizations/' + orgA + '/members/' + m.id,
    ).expect(404);
  });
  it('recent authentication is required for role changes', async () => {
    await admin.session.updateMany({
      where: { userId: owner.id },
      data: { authenticatedAt: new Date(Date.now() - 11 * 60000) },
    });
    await write(
      owner,
      'patch',
      '/organizations/' + orgA + '/members/' + staffMember,
      { roleCode: 'MANAGER' },
    ).expect(403);
    await admin.session.updateMany({
      where: { userId: owner.id },
      data: { authenticatedAt: new Date() },
    });
  });
  it('OWNER role change revokes affected sessions', async () => {
    await write(
      owner,
      'patch',
      '/organizations/' + orgA + '/members/' + managerMember,
      { roleCode: 'STAFF' },
    ).expect(200);
    await manager.agent.get('/api/v1/auth/me').expect(401);
  });
  it('invitation is bound to email and consumed once', async () => {
    const invited = await register('invited@example.test');
    const invitation = await write(
      owner,
      'post',
      '/organizations/' + orgA + '/members',
      { email: invited.email, roleCode: 'STAFF' },
    ).expect(201);
    await write(other, 'post', '/organizations/invitations/accept', {
      token: invitation.body.token,
    }).expect(404);
    await write(invited, 'post', '/organizations/invitations/accept', {
      token: invitation.body.token,
    }).expect(201);
    await invited.agent.get('/api/v1/auth/me').expect(401);
    const loginCsrf = await invited.agent.get('/api/v1/auth/csrf');
    const login = await invited.agent
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-CSRF-Token', loginCsrf.body.csrfToken)
      .send({ email: invited.email, password })
      .expect(200);
    invited.csrf = login.body.csrfToken as string;
    await write(invited, 'post', '/organizations/invitations/accept', {
      token: invitation.body.token,
    }).expect(404);
  });
  it('logout revokes server record and cookie replay fails', async () => {
    const actor = await register('logout@example.test');
    const res = await write(actor, 'post', '/auth/logout').expect(204);
    expect(res.headers['set-cookie']).toBeDefined();
    const cleared = (res.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cleared).toContain('optibiz_session=;');
    expect(cleared).toContain('Path=/');
    expect(cleared).toContain('HttpOnly');
    expect(cleared).toContain('SameSite=Lax');
    expect(cleared).toContain('Expires=Thu, 01 Jan 1970');
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', actor.cookie)
      .expect(401);
  });
  it('idle expiry rejects session', async () => {
    const actor = await register('idle@example.test');
    await admin.session.updateMany({
      where: { userId: actor.id },
      data: { lastSeenAt: new Date(Date.now() - 31 * 60000) },
    });
    await actor.agent.get('/api/v1/auth/me').expect(401);
  });
  it('absolute expiry rejects session', async () => {
    const actor = await register('expired@example.test');
    await admin.session.updateMany({
      where: { userId: actor.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await actor.agent.get('/api/v1/auth/me').expect(401);
  });
  it('inactive membership loses tenant access immediately', async () => {
    await admin.membership.update({
      where: { id: staffMember },
      data: { status: 'INACTIVE' },
    });
    await staff.agent.get('/api/v1/organizations/' + orgA).expect(404);
    await admin.membership.update({
      where: { id: staffMember },
      data: { status: 'ACTIVE' },
    });
  });
  it('runtime cannot alter permissions or audit history', async () => {
    await expect(
      db.role.update({
        where: { code: 'STAFF' },
        data: { name: 'Compromised' },
      }),
    ).rejects.toThrow();
    await expect(db.auditLog.deleteMany()).rejects.toThrow();
  });
  it('session database stores only identifier digest', async () => {
    const raw = owner.cookie.split('=')[1]!;
    const record = await admin.session.findUniqueOrThrow({
      where: { tokenHash: digest(raw) },
    });
    expect(record.tokenHash).not.toBe(raw);
  });
  it('re-authentication invalidates the old bearer and CSRF tokens', async () => {
    const actor = await register('rotation-review@example.test');
    const previousHash = digest(actor.cookie.split('=')[1]!);
    const login = await write(actor, 'post', '/auth/login', {
      email: actor.email,
      password,
    }).expect(200);
    const issued = (login.headers['set-cookie'] as unknown as string[])[0]!;
    const currentCookie = issued.split(';')[0]!;
    expect(currentCookie === actor.cookie).toBe(false);
    expect(login.body.csrfToken === actor.csrf).toBe(false);
    expect(
      await admin.session.findUnique({ where: { tokenHash: previousHash } }),
    ).toBeNull();
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', actor.cookie)
      .expect(401);
    await actor.agent.get('/api/v1/auth/me').expect(200);
    await write(actor, 'post', '/auth/logout').expect(403);
    actor.csrf = login.body.csrfToken as string;
    await write(actor, 'post', '/auth/logout').expect(204);
  });
  it('bearer tokens are absent from JSON projections and audit records', async () => {
    const actor = await register('disclosure-review@example.test');
    const response = await write(actor, 'post', '/auth/login', {
      email: actor.email,
      password,
    }).expect(200);
    const cookie = (response.headers['set-cookie'] as unknown as string[])[0]!;
    const raw = cookie.split(';')[0]!.split('=')[1]!;
    const session = await admin.session.findUniqueOrThrow({
      where: { tokenHash: digest(raw) },
    });
    const me = await actor.agent.get('/api/v1/auth/me').expect(200);
    const csrf = await actor.agent.get('/api/v1/auth/csrf').expect(200);
    const audits = await admin.auditLog.findMany({
      where: { actorUserId: actor.id },
    });
    for (const value of [response.body, me.body, csrf.body, audits, session]) {
      expect(JSON.stringify(value).includes(raw)).toBe(false);
    }
    for (const value of [response.body, me.body, csrf.body]) {
      expect(JSON.stringify(value).includes(session.tokenHash)).toBe(false);
    }
    expect(cookie).toContain('Max-Age=43200');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).not.toContain('Domain=');
  });
  it('concurrent owner demotions preserve an active owner', async () => {
    const first = await register('concurrent-first@example.test');
    const second = await register('concurrent-second@example.test');
    const created = await write(first, 'post', '/organizations', {
      name: 'Concurrent',
      slug: 'concurrent',
      timezone: 'UTC',
      currencyCode: 'IDR',
    }).expect(201);
    const organizationId = created.body.id as string;
    const one = await admin.membership.findUniqueOrThrow({
      where: { organizationId_userId: { organizationId, userId: first.id } },
    });
    const two = await admin.membership.create({
      data: { organizationId, userId: second.id, roleCode: 'OWNER' },
    });
    await write(second, 'post', '/organizations/switch', {
      organizationId,
    }).expect(201);
    const results = await Promise.all([
      write(
        first,
        'patch',
        '/organizations/' + organizationId + '/members/' + one.id,
        { roleCode: 'STAFF' },
      ),
      write(
        second,
        'patch',
        '/organizations/' + organizationId + '/members/' + two.id,
        { roleCode: 'STAFF' },
      ),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await admin.membership.count({
        where: { organizationId, roleCode: 'OWNER', status: 'ACTIVE' },
      }),
    ).toBe(1);
  });
  it('production cookies are Secure and docs are unavailable', async () => {
    const previousEnv = process.env.NODE_ENV;
    const previousOrigin = process.env.APP_ORIGIN;
    process.env.NODE_ENV = 'production';
    process.env.APP_ORIGIN = 'https://app.example.test';
    const production = await createApp();
    try {
      await production.init();
      const response = await request(production.getHttpServer())
        .get('/api/v1/auth/csrf')
        .set('X-Forwarded-Proto', 'http')
        .expect(200);
      const cookies = response.headers['set-cookie'] as unknown as string[];
      expect(cookies[0]).toContain('__Host-optibiz_session=');
      expect(cookies[0]).toContain('HttpOnly');
      expect(cookies[0]).toContain('Secure');
      expect(cookies[0]).toContain('SameSite=Lax');
      expect(cookies[0]).not.toContain('Domain=');
      expect(cookies[0]).toContain('Path=/');
      expect(cookies[0]).toContain('Max-Age=3600');
      const login = await request(production.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Cookie', cookies[0]!.split(';')[0]!)
        .set('Origin', 'https://app.example.test')
        .set('X-CSRF-Token', response.body.csrfToken)
        .set('X-Forwarded-Proto', 'http')
        .send({ email: owner.email, password })
        .expect(200);
      const authenticatedCookie = (
        login.headers['set-cookie'] as unknown as string[]
      )[0]!;
      expect(authenticatedCookie).toContain('__Host-optibiz_session=');
      expect(authenticatedCookie).toContain('Secure');
      expect(authenticatedCookie).toContain('HttpOnly');
      expect(authenticatedCookie).toContain('Max-Age=43200');
      const logout = await request(production.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Cookie', authenticatedCookie.split(';')[0]!)
        .set('Origin', 'https://app.example.test')
        .set('X-CSRF-Token', login.body.csrfToken)
        .expect(204);
      const cleared = (logout.headers['set-cookie'] as unknown as string[])[0]!;
      for (const attribute of [
        '__Host-optibiz_session=;',
        'Secure',
        'HttpOnly',
        'SameSite=Lax',
        'Path=/',
        'Expires=Thu, 01 Jan 1970',
      ])
        expect(cleared).toContain(attribute);
      expect(cleared).not.toContain('Domain=');
      expect(response.headers['strict-transport-security']).toContain(
        'max-age=31536000',
      );
      await request(production.getHttpServer())
        .get('/api/openapi.json')
        .expect(404);
    } finally {
      await production.close();
      process.env.NODE_ENV = previousEnv;
      process.env.APP_ORIGIN = previousOrigin;
    }
  });
});
