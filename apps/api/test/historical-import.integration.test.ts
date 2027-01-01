import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { readdir, utimes } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { createApp } from '../src/bootstrap';
import { Database } from '../src/database';
import { HistoricalImportService } from '../src/historical-import/historical-import.service';
import { LocalImportStorage } from '../src/historical-import/local-import-storage';

type Actor = {
  agent: ReturnType<typeof request.agent>;
  csrf: string;
  id: string;
};
let app: NestExpressApplication, admin: PrismaClient, db: Database;
let owner: Actor, other: Actor, staff: Actor, manager: Actor;
let org: string, foreignOrg: string, store: string, foreignStore: string;
const origin = 'http://localhost:8080';
const csv = 'sales_date,product_sku,quantity\n2026-01-01,COFFEE,2\n';
const mapping = ['sales_date', 'product_sku', 'quantity'].map((name) => ({
  sourceHeader: name,
  target: name,
}));
const base = () => `/organizations/${org}/historical-imports`;
function write(
  actor: Actor,
  method: 'post' | 'patch',
  path: string,
  body?: unknown,
) {
  const req = actor.agent[method]('/api/v1' + path)
    .set('Origin', origin)
    .set('X-CSRF-Token', actor.csrf);
  return body ? req.send(body) : req;
}
function upload(
  actor = owner,
  options: {
    bytes?: Buffer;
    filename?: string;
    key?: string;
    source?: string;
    selectedStore?: string;
    tenant?: string;
  } = {},
) {
  return write(
    actor,
    'post',
    `/organizations/${options.tenant ?? org}/historical-imports`,
  )
    .set('Idempotency-Key', options.key ?? randomUUID())
    .field('storeId', options.selectedStore ?? store)
    .field('sourceIdentifier', options.source ?? 'synthetic-register')
    .field('sourceType', 'SYNTHETIC')
    .field('granularity', 'DAILY_PRODUCT_AGGREGATE')
    .field('timezone', 'Asia/Jakarta')
    .attach('file', options.bytes ?? Buffer.from(csv), {
      filename: options.filename ?? 'synthetic.csv',
      contentType: 'application/octet-stream',
    });
}
async function register(name: string): Promise<Actor> {
  const agent = request.agent(app.getHttpServer());
  const token = await agent.get('/api/v1/auth/csrf').expect(200);
  const r = await agent
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .set('X-CSRF-Token', token.body.csrfToken)
    .send({
      email: `${name}@import.example.test`,
      password: 'import synthetic test-only long passphrase',
      displayName: name,
    })
    .expect(201);
  return {
    agent,
    csrf: r.body.csrfToken as string,
    id: r.body.user.id as string,
  };
}
async function ready(options: Parameters<typeof upload>[1] = {}) {
  const batch = await upload(owner, options).expect(201);
  const mapped = await write(
    owner,
    'patch',
    base() + '/' + batch.body.id + '/mapping',
    { expectedRevision: 0, assignments: mapping },
  ).expect(200);
  expect(mapped.body.mappingRevision).toBe(1);
  const validated = await write(
    owner,
    'post',
    base() + '/' + batch.body.id + '/validate',
    { expectedRevision: 1 },
  ).expect(201);
  return validated.body as {
    id: string;
    status: string;
    mappingRevision: number;
    validationRevision: number;
    validRowCount: number;
    invalidRowCount: number;
    duplicateCount: number;
    conflictCount: number;
  };
}
async function businessSnapshot() {
  return JSON.stringify({
    sales: await db.sale.findMany({ orderBy: { id: 'asc' } }),
    items: await db.saleItem.findMany({ orderBy: { id: 'asc' } }),
    movements: await db.stockMovement.findMany({ orderBy: { id: 'asc' } }),
    inventory: await db.inventory.findMany({ orderBy: { id: 'asc' } }),
  });
}
async function expiredFixture(activeClaim = false) {
  const file = await new LocalImportStorage('/tmp/imports').write(
    Readable.from([Buffer.from(csv)]),
  );
  const source = await admin.historicalImportSource.create({
    data: { organizationId: org, identifier: 'expiry-' + randomUUID() },
  });
  const createdAt = new Date(Date.now() - 8 * 86400000);
  return admin.historicalImportBatch.create({
    data: {
      organizationId: org,
      storeId: store,
      sourceId: source.id,
      createdByUserId: owner.id,
      idempotencyKey: randomUUID(),
      requestFingerprint: file.sha256,
      storageKey: file.key,
      rawFileSha256: file.sha256,
      fileSize: file.size,
      originalFilename: 'synthetic-expiry.csv',
      format: 'CSV',
      granularity: 'DAILY_PRODUCT_AGGREGATE',
      sourceType: 'SYNTHETIC',
      timezone: 'Asia/Jakarta',
      createdAt,
      expiresAt: new Date(createdAt.getTime() + 86400000),
      retentionUntil: new Date(createdAt.getTime() + 7 * 86400000),
      ...(activeClaim
        ? {
            claimToken: randomUUID(),
            claimExpiresAt: new Date(Date.now() + 120000),
          }
        : {}),
    },
  });
}

describe('Week 5C disposable staging and tenant safety', () => {
  beforeAll(async () => {
    const runtime = process.env.DATABASE_URL,
      migration = process.env.MIGRATION_DATABASE_URL;
    if (
      !runtime ||
      !migration ||
      new URL(runtime).pathname !== '/optibiz_test' ||
      new URL(migration).pathname !== '/optibiz_test' ||
      process.env.IMPORT_STORAGE_ROOT !== '/tmp/imports'
    )
      throw Error(
        'Only dedicated disposable database and upload root permitted',
      );
    admin = new PrismaClient({
      adapter: new PrismaPg({ connectionString: migration }),
    });
    await admin.$connect();
    await admin.$executeRawUnsafe(
      'TRUNCATE "Invitation", "AuditLog", "Session", "Membership", "Organization", "User", "RateLimit" CASCADE',
    );
    app = await createApp();
    await app.init();
    db = app.get(Database);
    owner = await register('ImportOwner');
    other = await register('ImportOther');
    staff = await register('ImportStaff');
    manager = await register('ImportManager');
    for (const [actor, name] of [
      [owner, 'imports-own'],
      [other, 'imports-foreign'],
    ] as const) {
      const organization = await write(actor, 'post', '/organizations', {
        name,
        slug: name,
        timezone: 'Asia/Jakarta',
        currencyCode: 'IDR',
      }).expect(201);
      const organizationId = organization.body.id as string;
      const shop = await write(
        actor,
        'post',
        `/organizations/${organizationId}/stores`,
        { code: 'MAIN', name, timezone: 'Asia/Jakarta' },
      ).expect(201);
      if (actor === owner) {
        org = organizationId;
        store = shop.body.id as string;
      } else {
        foreignOrg = organizationId;
        foreignStore = shop.body.id as string;
      }
      const category = await write(
        actor,
        'post',
        `/organizations/${organizationId}/categories`,
        { name: 'Synthetic' },
      ).expect(201);
      const product = await write(
        actor,
        'post',
        `/organizations/${organizationId}/products`,
        {
          sku: actor === owner ? 'COFFEE' : 'FOREIGN-ONLY',
          name: 'Synthetic coffee',
          categoryId: category.body.id,
          unit: 'pack',
          sellingPrice: '10.00',
          defaultCost: '4.00',
        },
      ).expect(201);
      if (actor === owner) {
        const balance = await write(
          actor,
          'post',
          `/organizations/${org}/inventory`,
          { storeId: store, productId: product.body.id },
        ).expect(201);
        await write(
          actor,
          'post',
          `/organizations/${org}/inventory/adjustments`,
          {
            inventoryId: balance.body.id,
            movementType: 'OPENING',
            quantityDelta: 10,
            reason: 'Synthetic fixture',
          },
        ).expect(201);
        await write(actor, 'post', `/organizations/${org}/sales`, {
          storeId: store,
          items: [{ productId: product.body.id, quantity: 1 }],
        })
          .set('Idempotency-Key', randomUUID())
          .expect(201);
      }
    }
    for (const [actor, roleCode] of [
      [staff, 'STAFF'],
      [manager, 'MANAGER'],
    ] as const) {
      await admin.membership.create({
        data: { organizationId: org, userId: actor.id, roleCode },
      });
      await write(actor, 'post', '/organizations/switch', {
        organizationId: org,
      }).expect(201);
    }
  });
  beforeEach(async () => {
    await admin.rateLimit.deleteMany();
  });
  afterAll(async () => {
    await app?.close();
    await admin?.$disconnect();
  });

  it('CSV upload, explicit mapping and preview preserve all operational rows', async () => {
    const before = await businessSnapshot();
    expect(await db.sale.count()).toBeGreaterThan(0);
    const batch = await ready({ source: 'happy-path' });
    expect(batch.status).toBe('PREVIEW_READY');
    expect(batch.validRowCount).toBe(1);
    expect(batch.validationRevision).toBe(1);
    const preview = await owner.agent
      .get('/api/v1' + base() + '/' + batch.id + '/preview?page=1&pageSize=1')
      .expect(200);
    expect(preview.body.items).toHaveLength(1);
    expect(preview.body.items[0].normalized.quantity).toBe(2);
    expect(preview.body.items[0].normalized.granularity).toBe(
      'DAILY_PRODUCT_AGGREGATE',
    );
    expect(await businessSnapshot()).toBe(before);
  });
  it('anonymous access and STAFF operations are denied', async () => {
    await request(app.getHttpServer())
      .get('/api/v1' + base())
      .expect(401);
    await upload(staff).expect(403);
    const batch = await upload().expect(201);
    for (const suffix of [
      '',
      '/' + batch.body.id,
      '/' + batch.body.id + '/preview',
      '/' + batch.body.id + '/issues',
    ])
      await staff.agent.get('/api/v1' + base() + suffix).expect(403);
    await write(staff, 'patch', base() + '/' + batch.body.id + '/mapping', {
      expectedRevision: 0,
      assignments: mapping,
    }).expect(403);
    await write(staff, 'post', base() + '/' + batch.body.id + '/validate', {
      expectedRevision: 0,
    }).expect(403);
  });
  it('MANAGER can upload, map and validate', async () => {
    const batch = await upload(manager, { source: 'manager' }).expect(201);
    await write(manager, 'patch', base() + '/' + batch.body.id + '/mapping', {
      expectedRevision: 0,
      assignments: mapping,
    }).expect(200);
    const valid = await write(
      manager,
      'post',
      base() + '/' + batch.body.id + '/validate',
      { expectedRevision: 1 },
    ).expect(201);
    expect(valid.body.validRowCount).toBe(1);
  });
  it('foreign tenant, store and batch IDs do not disclose data', async () => {
    const batch = await upload(other, {
      tenant: foreignOrg,
      selectedStore: foreignStore,
    }).expect(201);
    await owner.agent.get('/api/v1' + base() + '/' + batch.body.id).expect(404);
    await owner.agent
      .get(`/api/v1/organizations/${foreignOrg}/historical-imports`)
      .expect(404);
    await upload(owner, { selectedStore: foreignStore }).expect(404);
    await owner.agent
      .get('/api/v1' + base() + '?storeId=' + foreignStore)
      .expect(404);
  });
  it('CSRF and invalid Origin block upload before storage', async () => {
    const files = await readdir('/tmp/imports');
    await owner.agent
      .post('/api/v1' + base())
      .set('Origin', origin)
      .expect(403);
    await owner.agent
      .post('/api/v1' + base())
      .set('Origin', 'https://attacker.invalid')
      .set('X-CSRF-Token', owner.csrf)
      .expect(403);
    expect(await readdir('/tmp/imports')).toEqual(files);
  });
  it('idempotent retry returns same batch; changed bytes conflict without orphan', async () => {
    const key = randomUUID();
    const first = await upload(owner, { key }).expect(201);
    const before = (await readdir('/tmp/imports')).sort();
    const replay = await upload(owner, { key }).expect(201);
    expect(replay.body.id).toBe(first.body.id);
    await upload(owner, {
      key,
      bytes: Buffer.from(csv.replace(',2\n', ',3\n')),
    }).expect(409);
    expect((await readdir('/tmp/imports')).sort()).toEqual(before);
  });
  it('raw paths are private and lineage records actor/hash without raw content', async () => {
    const batch = await upload().expect(201);
    expect(batch.body.rawFileSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(batch.body)).not.toMatch(
      /storageKey|\/tmp\/imports|\.sealed/,
    );
    const saved = await admin.historicalImportBatch.findUniqueOrThrow({
      where: { id: batch.body.id as string },
    });
    expect(saved.createdByUserId).toBe(owner.id);
    expect(saved.organizationId).toBe(org);
    expect(saved.storeId).toBe(store);
    expect(saved.expiresAt.getTime() - saved.createdAt.getTime()).toBe(
      86400000,
    );
  });
  it('missing mapping cannot produce preview; unknown columns require explicit ignore', async () => {
    const batch = await upload(owner, {
      bytes: Buffer.from(
        'sales_date,product_sku,quantity,note\n2026-01-01,COFFEE,2,manual\n',
      ),
    }).expect(201);
    const incomplete = await write(
      owner,
      'patch',
      base() + '/' + batch.body.id + '/mapping',
      { expectedRevision: 0, assignments: mapping },
    ).expect(200);
    expect(
      incomplete.body.issues.some(
        (i: { code: string }) => i.code === 'MISSING_MAPPING',
      ),
    ).toBe(true);
    const invalid = await write(
      owner,
      'post',
      base() + '/' + batch.body.id + '/validate',
      { expectedRevision: 1 },
    ).expect(201);
    expect(invalid.body.status).toBe('INVALID');
    expect(invalid.body.validRowCount).toBe(0);
    await write(owner, 'patch', base() + '/' + batch.body.id + '/mapping', {
      expectedRevision: 1,
      assignments: [
        ...mapping,
        {
          sourceHeader: 'note',
          target: null,
          ignoreReason: 'Noncanonical source comment',
        },
      ],
    }).expect(200);
  });
  it('concurrent mapping revisions have exactly one winner', async () => {
    const batch = await upload().expect(201);
    const responses = await Promise.all(
      [0, 1].map(() =>
        write(owner, 'patch', base() + '/' + batch.body.id + '/mapping', {
          expectedRevision: 0,
          assignments: mapping,
        }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  });
  it('repeat validation is deterministic and stale revision is rejected', async () => {
    const batch = await ready({ source: 'repeat-validation' });
    const before = await admin.historicalImportRow.count({
      where: { batchId: batch.id },
    });
    const repeated = await write(
      owner,
      'post',
      base() + '/' + batch.id + '/validate',
      { expectedRevision: 1 },
    ).expect(201);
    expect(repeated.body.validationRevision).toBe(1);
    expect(
      await admin.historicalImportRow.count({ where: { batchId: batch.id } }),
    ).toBe(before);
    await write(owner, 'patch', base() + '/' + batch.id + '/mapping', {
      expectedRevision: 0,
      assignments: mapping,
    }).expect(409);
  });
  it('invalid quantity/date and foreign SKU are visible issues, never resolved cross-tenant', async () => {
    const batch = await ready({
      source: 'invalid-rows',
      bytes: Buffer.from(
        'sales_date,product_sku,quantity\nnot-a-date,COFFEE,0\n2026-01-01,FOREIGN-ONLY,2\n',
      ),
    });
    expect(batch.invalidRowCount).toBe(2);
    expect(batch.status).toBe('INVALID');
    const issues = await owner.agent
      .get('/api/v1' + base() + '/' + batch.id + '/issues?pageSize=1')
      .expect(200);
    expect(issues.body.items).toHaveLength(1);
    const rows = await admin.historicalImportRow.findMany({
      where: { batchId: batch.id },
    });
    expect(rows.every((r) => r.productId === null)).toBe(true);
  });
  it('file and semantic replay and conflicting payload stay distinct', async () => {
    await ready({ source: 'duplicate-source' });
    const replay = await ready({ source: 'duplicate-source' });
    expect(replay.duplicateCount).toBeGreaterThan(0);
    const detail = await owner.agent
      .get('/api/v1' + base() + '/' + replay.id)
      .expect(200);
    expect(detail.body.fileReplay).toBe(true);
    const conflict = await ready({
      source: 'duplicate-source',
      bytes: Buffer.from(csv.replace(',2\n', ',3\n')),
    });
    expect(conflict.conflictCount).toBe(1);
  });
  it('both in-file duplicate occurrences remain visible; conflicting payloads block readiness', async () => {
    const replay = await ready({
      source: 'infile-replay',
      bytes: Buffer.from(csv + '2026-01-01,COFFEE,2\n'),
    });
    expect(replay.duplicateCount).toBe(2);
    expect(replay.conflictCount).toBe(0);
    const conflict = await ready({
      source: 'infile-conflict',
      bytes: Buffer.from(csv + '2026-01-01,COFFEE,3\n'),
    });
    expect(conflict.duplicateCount).toBe(2);
    expect(conflict.conflictCount).toBe(2);
    expect(conflict.status).toBe('INVALID');
    const preview = await owner.agent
      .get('/api/v1' + base() + '/' + conflict.id + '/preview')
      .expect(200);
    expect(preview.body.items).toHaveLength(2);
    expect(
      preview.body.items.every(
        (row: { duplicate: string }) => row.duplicate === 'CONFLICT',
      ),
    ).toBe(true);
  });
  it('malformed CSV and misleading XLSX cannot become preview-ready', async () => {
    for (const fixture of [
      { bytes: Buffer.from('a,b\n"broken'), filename: 'bad.csv' },
      { bytes: Buffer.from(csv), filename: 'fake.xlsx' },
    ]) {
      const result = await upload(owner, fixture);
      expect([201, 400, 422]).toContain(result.status);
      if (result.status === 201)
        expect(['INVALID', 'FAILED']).toContain(result.body.status);
    }
  });
  it('oversized multipart is rejected and leaves no partial or sealed orphan', async () => {
    const before = (await readdir('/tmp/imports')).sort();
    await upload(owner, {
      bytes: Buffer.alloc(5 * 1024 * 1024 + 1, 65),
    }).expect(413);
    expect((await readdir('/tmp/imports')).sort()).toEqual(before);
  });
  it('history is tenant scoped and pagination is bounded', async () => {
    const list = await owner.agent
      .get('/api/v1' + base() + '?page=1&pageSize=2')
      .expect(200);
    expect(list.body.items.length).toBeLessThanOrEqual(2);
    expect(
      list.body.items.every((r: { storeId: string }) => r.storeId === store),
    ).toBe(true);
    await owner.agent.get('/api/v1' + base() + '?pageSize=51').expect(400);
  });
  it('database composite FK and immutable lineage reject cross-tenant mutation', async () => {
    const batch = await upload().expect(201);
    await expect(
      admin.historicalImportBatch.update({
        where: { id: batch.body.id as string },
        data: { storeId: foreignStore },
      }),
    ).rejects.toThrow();
    await expect(
      db.historicalImportBatch.delete({
        where: { id: batch.body.id as string },
      }),
    ).rejects.toThrow();
  });
  it('expiry leaves lineage visible but denies preview and every editing operation', async () => {
    const batch = await expiredFixture();
    const detail = await owner.agent
      .get('/api/v1' + base() + '/' + batch.id)
      .expect(200);
    expect(detail.body.status).toBe('EXPIRED');
    await owner.agent
      .get('/api/v1' + base() + '/' + batch.id + '/preview')
      .expect(410);
    await owner.agent
      .get('/api/v1' + base() + '/' + batch.id + '/issues')
      .expect(410);
    await write(owner, 'patch', base() + '/' + batch.id + '/mapping', {
      expectedRevision: 0,
      assignments: mapping,
    }).expect(410);
    await write(owner, 'post', base() + '/' + batch.id + '/validate', {
      expectedRevision: 0,
    }).expect(410);
  });
  it('operator purge removes expired raw objects and aged orphans, preserving lineage and active leases', async () => {
    const before = await businessSnapshot();
    const expired = await expiredFixture();
    const leased = await expiredFixture(true);
    const storage = new LocalImportStorage('/tmp/imports');
    const orphan = await storage.write(Readable.from([Buffer.from(csv)]));
    const old = new Date(Date.now() - 8 * 86400000);
    await utimes(`/tmp/imports/${orphan.key}.sealed`, old, old);
    const result = await app.get(HistoricalImportService).purgeExpiredRaw(1000);
    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(result.orphanDeleted).toBe(1);
    const saved = await admin.historicalImportBatch.findUniqueOrThrow({
      where: { id: expired.id },
    });
    expect(saved.rawPurgedAt).not.toBeNull();
    expect(saved.rawFileSha256).toBe(expired.rawFileSha256);
    expect(
      (await readdir('/tmp/imports')).includes(`${expired.storageKey}.sealed`),
    ).toBe(false);
    expect(
      (await readdir('/tmp/imports')).includes(`${leased.storageKey}.sealed`),
    ).toBe(true);
    expect(
      (await readdir('/tmp/imports')).includes(`${orphan.key}.sealed`),
    ).toBe(false);
    expect(await businessSnapshot()).toBe(before);
  });
  it('a suspended membership is rechecked even with a previously valid service context', async () => {
    const session = await admin.session.findFirstOrThrow({
      where: { userId: manager.id, activeOrganizationId: org },
    });
    await admin.membership.update({
      where: {
        organizationId_userId: { organizationId: org, userId: manager.id },
      },
      data: { status: 'INACTIVE' },
    });
    try {
      await expect(
        app.get(HistoricalImportService).list(
          {
            organizationId: org,
            userId: manager.id,
            roleCode: 'MANAGER',
            permissions: ['historical-import.manage'],
            sessionId: session.id,
          },
          { page: 1, pageSize: 20 },
        ),
      ).rejects.toMatchObject({ status: 404 });
      await upload(manager).expect(404);
    } finally {
      await admin.membership.update({
        where: {
          organizationId_userId: { organizationId: org, userId: manager.id },
        },
        data: { status: 'ACTIVE' },
      });
    }
  });
  it('active organization changes invalidate a captured import context', async () => {
    const session = await admin.session.findFirstOrThrow({
      where: { userId: owner.id, activeOrganizationId: org },
    });
    await admin.session.update({
      where: { id: session.id },
      data: { activeOrganizationId: null },
    });
    try {
      await expect(
        app.get(HistoricalImportService).detail(
          {
            organizationId: org,
            userId: owner.id,
            roleCode: 'OWNER',
            permissions: ['historical-import.manage'],
            sessionId: session.id,
          },
          randomUUID(),
        ),
      ).rejects.toMatchObject({ status: 404 });
    } finally {
      await admin.session.update({
        where: { id: session.id },
        data: { activeOrganizationId: org },
      });
    }
  });
  it('inactive tenant products are flagged and audit events exclude row values', async () => {
    const product = await admin.product.findUniqueOrThrow({
      where: { organizationId_sku: { organizationId: org, sku: 'COFFEE' } },
    });
    await admin.product.update({
      where: { id: product.id },
      data: { isActive: false },
    });
    try {
      const batch = await ready({ source: 'inactive-product' });
      expect(batch.invalidRowCount).toBe(1);
      const issues = await owner.agent
        .get('/api/v1' + base() + '/' + batch.id + '/issues')
        .expect(200);
      expect(
        issues.body.items.some(
          (entry: { code: string }) => entry.code === 'PRODUCT_INACTIVE',
        ),
      ).toBe(true);
      const logs = await admin.auditLog.findMany({
        where: { entityId: batch.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(logs.map((log) => log.action)).toEqual([
        'historical-import.upload',
        'historical-import.mapping',
        'historical-import.validate',
      ]);
      expect(
        logs.every(
          (log) => log.actorUserId === owner.id && log.organizationId === org,
        ),
      ).toBe(true);
      expect(JSON.stringify(logs.map((log) => log.metadata))).not.toMatch(
        /COFFEE|2026-01-01|storageKey|sealed|\/tmp/,
      );
    } finally {
      await admin.product.update({
        where: { id: product.id },
        data: { isActive: true },
      });
    }
  });
  it('staging source and revision relationships cannot cross organizations', async () => {
    const batch = await upload().expect(201);
    await expect(
      admin.historicalImportRevision.create({
        data: {
          organizationId: foreignOrg,
          batchId: batch.body.id as string,
          revision: 1,
          assignments: [],
          headers: [],
          createdByUserId: other.id,
        },
      }),
    ).rejects.toThrow();
  });
});
