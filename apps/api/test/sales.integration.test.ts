import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { createApp } from '../src/bootstrap';
import { Database } from '../src/database';

type Actor = {
  agent: ReturnType<typeof request.agent>;
  csrf: string;
  id: string;
};
type Line = { productId: string; inventoryId: string; quantity: number };
type Sale = {
  id: string;
  reference: string;
  totalAmount: string;
  itemCount: number;
  items: {
    id: string;
    productId: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
    nameSnapshot: string;
    skuSnapshot: string;
    movement: {
      id: string;
      quantityDelta: number;
      quantityBefore: number;
      quantityAfter: number;
    };
  }[];
};
let app: NestExpressApplication, admin: PrismaClient, db: Database;
let owner: Actor, other: Actor, staff: Actor, manager: Actor;
let org: string, foreignOrg: string, store: string, foreignStore: string;
const origin = 'http://localhost:8080';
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
async function register(name: string): Promise<Actor> {
  const agent = request.agent(app.getHttpServer());
  const csrf = await agent.get('/api/v1/auth/csrf').expect(200);
  const response = await agent
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .set('X-CSRF-Token', csrf.body.csrfToken)
    .send({
      email: `${name}@sales.example.test`,
      password: 'sales test-only long passphrase',
      displayName: name,
    })
    .expect(201);
  return {
    agent,
    csrf: response.body.csrfToken as string,
    id: response.body.user.id as string,
  };
}
async function fixture(
  stock = 10,
  price = '12.34',
  tenant = org,
  selectedStore = store,
  actor = owner,
): Promise<Line> {
  const category = await write(
    actor,
    'post',
    `/organizations/${tenant}/categories`,
    { name: 'Sales-' + randomUUID().slice(0, 8) },
  ).expect(201);
  const product = await write(
    actor,
    'post',
    `/organizations/${tenant}/products`,
    {
      sku: 'P-' + randomUUID().slice(0, 8),
      name: 'Original product',
      categoryId: category.body.id,
      unit: 'pack',
      sellingPrice: price,
      defaultCost: '3.00',
    },
  ).expect(201);
  const inventory = await write(
    actor,
    'post',
    `/organizations/${tenant}/inventory`,
    { storeId: selectedStore, productId: product.body.id },
  ).expect(201);
  if (stock)
    await write(
      actor,
      'post',
      `/organizations/${tenant}/inventory/adjustments`,
      {
        inventoryId: inventory.body.id,
        movementType: 'OPENING',
        quantityDelta: stock,
        reason: 'Sales test opening',
      },
    ).expect(201);
  return {
    productId: product.body.id as string,
    inventoryId: inventory.body.id as string,
    quantity: 1,
  };
}
function post(
  lines: Line[],
  key = randomUUID(),
  actor = owner,
  tenant = org,
  selectedStore = store,
) {
  return write(actor, 'post', `/organizations/${tenant}/sales`, {
    storeId: selectedStore,
    items: lines.map(({ productId, quantity }) => ({ productId, quantity })),
  }).set('Idempotency-Key', key);
}
async function stock(line: Line) {
  return (
    await db.inventory.findUniqueOrThrow({ where: { id: line.inventoryId } })
  ).quantityOnHand;
}
async function reconcile(line: Line) {
  const inventory = await db.inventory.findUniqueOrThrow({
    where: { id: line.inventoryId },
  });
  const ledger = await db.stockMovement.findMany({
    where: { inventoryId: line.inventoryId },
    orderBy: { sequence: 'asc' },
  });
  let balance = 0;
  for (const [i, movement] of ledger.entries()) {
    expect(movement.sequence).toBe(i + 1);
    expect(movement.quantityBefore).toBe(balance);
    balance += movement.quantityDelta;
    expect(movement.quantityAfter).toBe(balance);
    expect(balance).toBeGreaterThanOrEqual(0);
  }
  expect(inventory.quantityOnHand).toBe(balance);
  expect(inventory.version).toBe(ledger.length);
}
async function snapshot(lines: Line[]) {
  return {
    sales: await db.sale.count(),
    items: await db.saleItem.count(),
    movements: await db.stockMovement.count(),
    audit: await db.auditLog.count({ where: { action: 'sale.post' } }),
    balances: await db.inventory.findMany({
      where: { id: { in: lines.map((l) => l.inventoryId) } },
      orderBy: { id: 'asc' },
    }),
  };
}
describe('Week 4 real PostgreSQL atomic sales', () => {
  beforeAll(async () => {
    const runtime = process.env.DATABASE_URL,
      migration = process.env.MIGRATION_DATABASE_URL;
    if (
      !runtime ||
      !migration ||
      new URL(runtime).pathname !== '/optibiz_test' ||
      new URL(migration).pathname !== '/optibiz_test'
    )
      throw Error('Only isolated optibiz_test is allowed');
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
    owner = await register('SalesOwner');
    other = await register('SalesOther');
    staff = await register('SalesStaff');
    manager = await register('SalesManager');
    for (const [actor, slug] of [
      [owner, 'sales-a'],
      [other, 'sales-b'],
    ] as const) {
      const organization = await write(actor, 'post', '/organizations', {
        name: slug,
        slug,
        timezone: 'Asia/Jakarta',
        currencyCode: 'IDR',
      }).expect(201);
      const tenant = organization.body.id as string;
      const createdStore = await write(
        actor,
        'post',
        `/organizations/${tenant}/stores`,
        { name: 'Sales store', code: 'MAIN', timezone: 'Asia/Jakarta' },
      ).expect(201);
      if (actor === owner) {
        org = tenant;
        store = createdStore.body.id as string;
      } else {
        foreignOrg = tenant;
        foreignStore = createdStore.body.id as string;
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

  it('posts exact totals, snapshots, matching ledger and one attributable audit', async () => {
    const a = { ...(await fixture()), quantity: 3 },
      b = { ...(await fixture(10, '5.67')), quantity: 2 };
    const sale = (await post([a, b]).expect(201)).body as Sale;
    expect(sale.totalAmount).toBe('48.36');
    expect(sale.itemCount).toBe(2);
    expect(await stock(a)).toBe(7);
    expect(await stock(b)).toBe(8);
    for (const item of sale.items)
      expect(item.movement.quantityDelta).toBe(-item.quantity);
    const audit = await db.auditLog.findMany({
      where: { entityId: sale.id, action: 'sale.post' },
    });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      organizationId: org,
      actorUserId: owner.id,
    });
    const detail = await owner.agent
      .get(`/api/v1/organizations/${org}/sales/${sale.id}`)
      .expect(200);
    expect(detail.body).toEqual(sale);
    expect(JSON.stringify(detail.body)).not.toMatch(
      /requestFingerprint|idempotencyKey|unitCostSnapshot/,
    );
    await reconcile(a);
    await reconcile(b);
  });
  it('normalizes duplicate products into one item and one deduction', async () => {
    const line = await fixture();
    const sale = (await post([line, { ...line, quantity: 2 }]).expect(201))
      .body as Sale;
    expect(sale.items).toHaveLength(1);
    expect(sale.items[0]?.quantity).toBe(3);
    expect(await stock(line)).toBe(7);
    await reconcile(line);
  });
  it('replays a lost response without a second sale, movement or audit', async () => {
    const line = await fixture(),
      key = randomUUID();
    const first = (await post([line], key).expect(201)).body as Sale;
    const before = await snapshot([line]);
    const second = (await post([line], key).expect(201)).body as Sale;
    expect(second).toEqual(first);
    expect(await snapshot([line])).toEqual(before);
  });
  it('treats equivalent duplicate normalization as identical intent', async () => {
    const line = await fixture(),
      key = randomUUID();
    const first = (await post([line, line], key).expect(201)).body as Sale;
    expect(
      (await post([{ ...line, quantity: 2 }], key).expect(201)).body.id,
    ).toBe(first.id);
  });
  it('rejects reused keys with changed quantity without effects', async () => {
    const line = await fixture(),
      key = randomUUID();
    await post([line], key).expect(201);
    const before = await snapshot([line]);
    await post([{ ...line, quantity: 2 }], key).expect(409);
    expect(await snapshot([line])).toEqual(before);
  });
  it('serializes concurrent identical submissions into one posted sale', async () => {
    const line = await fixture(),
      key = randomUUID();
    const results = await Promise.all([post([line], key), post([line], key)]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(results[0]!.body).toEqual(results[1]!.body);
    expect(await stock(line)).toBe(9);
    expect(
      await db.stockMovement.count({
        where: { inventoryId: line.inventoryId, movementType: 'SALE_OUT' },
      }),
    ).toBe(1);
    await reconcile(line);
  });
  it('does not share an idempotency key between tenants or actors', async () => {
    const a = await fixture(),
      b = await fixture(10, '12.34', foreignOrg, foreignStore, other),
      key = randomUUID();
    const first = (await post([a], key).expect(201)).body as Sale;
    const foreign = (
      await post([b], key, other, foreignOrg, foreignStore).expect(201)
    ).body as Sale;
    const colleague = (await post([a], key, staff).expect(201)).body as Sale;
    expect(new Set([first.id, foreign.id, colleague.id]).size).toBe(3);
    expect(await stock(a)).toBe(8);
    expect(await stock(b)).toBe(9);
  });
  it('failed posting does not consume its key', async () => {
    const line = await fixture(1),
      key = randomUUID();
    await post([{ ...line, quantity: 2 }], key).expect(409);
    await post([line], key).expect(201);
    expect(await stock(line)).toBe(0);
  });
  it('concurrent successful sales preserve both deductions', async () => {
    const line = await fixture(10);
    const results = await Promise.all([
      post([{ ...line, quantity: 3 }]),
      post([{ ...line, quantity: 4 }]),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(await stock(line)).toBe(3);
    await reconcile(line);
  });
  it('concurrent overdraw permits exactly one sale with no partial loser', async () => {
    const line = await fixture(5),
      before = await db.sale.count();
    const results = await Promise.all([
      post([{ ...line, quantity: 4 }]),
      post([{ ...line, quantity: 4 }]),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await db.sale.count()).toBe(before + 1);
    expect(await stock(line)).toBe(1);
    await reconcile(line);
  });
  it('rejects a multi-line shortage without changing any aggregate table', async () => {
    const a = { ...(await fixture(10)), quantity: 2 },
      b = { ...(await fixture(1)), quantity: 3 };
    const before = await snapshot([a, b]);
    await post([a, b]).expect(409);
    expect(await snapshot([a, b])).toEqual(before);
    await reconcile(a);
    await reconcile(b);
  });
  it('reversed multi-product request order does not deadlock', async () => {
    const a = await fixture(),
      b = await fixture();
    const results = await Promise.all([post([a, b]), post([b, a])]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(await stock(a)).toBe(8);
    expect(await stock(b)).toBe(8);
    await reconcile(a);
    await reconcile(b);
  });
  it('sale versus adjustment has no lost update and reconciles', async () => {
    const line = await fixture(10);
    const results = await Promise.all([
      post([{ ...line, quantity: 4 }]),
      write(owner, 'post', `/organizations/${org}/inventory/adjustments`, {
        inventoryId: line.inventoryId,
        movementType: 'ADJUSTMENT_OUT',
        quantityDelta: -3,
        reason: 'Concurrent correction',
      }),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(await stock(line)).toBe(3);
    await reconcile(line);
  });
  it('sale versus price edit snapshots one committed price exactly', async () => {
    const line = await fixture();
    const [sale, edit] = await Promise.all([
      post([{ ...line, quantity: 3 }]),
      write(
        owner,
        'patch',
        `/organizations/${org}/products/${line.productId}`,
        { sellingPrice: '5.67' },
      ),
    ]);
    expect(sale.status).toBe(201);
    expect(edit.status).toBe(200);
    expect(['37.02', '17.01']).toContain(sale.body.totalAmount);
    expect(sale.body.totalAmount).toBe(
      sale.body.items[0].unitPrice === '12.34' ? '37.02' : '17.01',
    );
    await reconcile(line);
  });
  it('catalog changes and deactivation preserve historical detail and replay', async () => {
    const line = await fixture(),
      key = randomUUID();
    const sale = (await post([line], key).expect(201)).body as Sale;
    await write(
      owner,
      'patch',
      `/organizations/${org}/products/${line.productId}`,
      { name: 'Renamed', sellingPrice: '99.99', isActive: false },
    ).expect(200);
    expect(
      (
        await owner.agent
          .get(`/api/v1/organizations/${org}/sales/${sale.id}`)
          .expect(200)
      ).body,
    ).toEqual(sale);
    expect((await post([line], key).expect(201)).body).toEqual(sale);
    await post([line]).expect(409);
  });
  for (const role of ['OWNER', 'MANAGER', 'STAFF'] as const)
    it(`${role} can post and read sales`, async () => {
      const actor =
        role === 'OWNER' ? owner : role === 'MANAGER' ? manager : staff;
      const sale = (
        await post([await fixture()], randomUUID(), actor).expect(201)
      ).body as Sale;
      await actor.agent
        .get(`/api/v1/organizations/${org}/sales/${sale.id}`)
        .expect(200);
      await actor.agent.get(`/api/v1/organizations/${org}/sales`).expect(200);
    });
  it('STAFF still cannot edit price or manually adjust inventory', async () => {
    const line = await fixture();
    await write(
      staff,
      'patch',
      `/organizations/${org}/products/${line.productId}`,
      { sellingPrice: '0.01' },
    ).expect(403);
    await write(staff, 'post', `/organizations/${org}/inventory/adjustments`, {
      inventoryId: line.inventoryId,
      movementType: 'ADJUSTMENT_OUT',
      quantityDelta: -1,
      reason: 'Forbidden adjustment',
    }).expect(403);
  });
  it('foreign and missing sale IDs are indistinguishable; foreign org is forbidden', async () => {
    const line = await fixture(),
      sale = (await post([line]).expect(201)).body as Sale;
    const foreign = await other.agent
      .get(`/api/v1/organizations/${foreignOrg}/sales/${sale.id}`)
      .expect(404);
    const absent = await other.agent
      .get(`/api/v1/organizations/${foreignOrg}/sales/${randomUUID()}`)
      .expect(404);
    expect(foreign.body.error.code).toBe(absent.body.error.code);
    await other.agent.get(`/api/v1/organizations/${org}/sales`).expect(404);
    await post([line], randomUUID(), other, org, store).expect(404);
  });
  it('foreign product/store and spoofed tenant properties cannot post', async () => {
    const line = await fixture(),
      foreign = await fixture(10, '12.34', foreignOrg, foreignStore, other);
    const before = await snapshot([line, foreign]);
    await post([foreign]).expect(404);
    await post([line], randomUUID(), owner, org, foreignStore).expect(404);
    await write(owner, 'post', `/organizations/${org}/sales`, {
      storeId: store,
      organizationId: foreignOrg,
      items: [{ productId: line.productId, quantity: 1 }],
    })
      .set('Idempotency-Key', randomUUID())
      .expect(400);
    expect(await snapshot([line, foreign])).toEqual(before);
  });
  it('replay still requires active membership', async () => {
    const line = await fixture(),
      key = randomUUID();
    await post([line], key, staff).expect(201);
    await admin.membership.update({
      where: {
        organizationId_userId: { organizationId: org, userId: staff.id },
      },
      data: { status: 'INACTIVE' },
    });
    try {
      await post([line], key, staff).expect(404);
    } finally {
      await admin.membership.update({
        where: {
          organizationId_userId: { organizationId: org, userId: staff.id },
        },
        data: { status: 'ACTIVE' },
      });
    }
    expect(await stock(line)).toBe(9);
  });
  it('rejects missing/malformed keys, client prices and invalid quantities', async () => {
    const line = await fixture(),
      before = await snapshot([line]);
    const path = `/organizations/${org}/sales`;
    const payload = {
      storeId: store,
      items: [{ productId: line.productId, quantity: 1 }],
    };
    await write(owner, 'post', path, payload).expect(400);
    await write(owner, 'post', path, payload)
      .set('Idempotency-Key', 'bad')
      .expect(400);
    for (const quantity of [0, -1, 1.5, 1000000001])
      await post([{ ...line, quantity }]).expect(400);
    await write(owner, 'post', path, {
      ...payload,
      items: [{ ...payload.items[0], unitPrice: '0.01' }],
    })
      .set('Idempotency-Key', randomUUID())
      .expect(400);
    expect(await snapshot([line])).toEqual(before);
  });
  it('requires authentication, same-origin CSRF and disallows mutation routes', async () => {
    const line = await fixture(),
      path = `/api/v1/organizations/${org}/sales`,
      body = {
        storeId: store,
        items: [{ productId: line.productId, quantity: 1 }],
      };
    await request(app.getHttpServer()).post(path).send(body).expect(401);
    await owner.agent
      .post(path)
      .set('Origin', origin)
      .set('Idempotency-Key', randomUUID())
      .send(body)
      .expect(403);
    await owner.agent
      .post(path)
      .set('Origin', 'https://attacker.invalid')
      .set('X-CSRF-Token', owner.csrf)
      .set('Idempotency-Key', randomUUID())
      .send(body)
      .expect(403);
    const sale = (await post([line]).expect(201)).body as Sale;
    await write(owner, 'patch', `/organizations/${org}/sales/${sale.id}`, {
      totalAmount: '0.00',
    }).expect(404);
    await write(
      owner,
      'delete',
      `/organizations/${org}/sales/${sale.id}`,
    ).expect(404);
  });
  it('bounds and scopes list filters and pagination', async () => {
    const sale = (await post([await fixture()]).expect(201)).body as Sale;
    const base = `/api/v1/organizations/${org}/sales`;
    const list = await owner.agent
      .get(base)
      .query({ reference: sale.reference, storeId: store, pageSize: 1 })
      .expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].id).toBe(sale.id);
    expect(
      (
        await other.agent
          .get(`/api/v1/organizations/${foreignOrg}/sales`)
          .query({ reference: sale.reference })
          .expect(200)
      ).body.total,
    ).toBe(0);
    for (const query of [
      { pageSize: 101 },
      { page: 0 },
      { from: '2020-01-01T00:00:00Z' },
      { from: '2026-01-02T00:00:00Z', to: '2026-01-01T00:00:00Z' },
      { unexpected: 'x' },
    ])
      await owner.agent.get(base).query(query).expect(400);
  });
  it('rejects total overflow with no stock effect', async () => {
    const line = await fixture(2, '9999999999999999.99'),
      before = await snapshot([line]);
    await post([{ ...line, quantity: 2 }]).expect(409);
    expect(await snapshot([line])).toEqual(before);
  });
  for (const table of [
    'Sale',
    'SaleItem',
    'StockMovement',
    'AuditLog',
  ] as const)
    it(`rolls back all effects when ${table} insertion fails in PostgreSQL`, async () => {
      const a = await fixture(),
        b = await fixture(),
        before = await snapshot([a, b]);
      const predicate =
        table === 'StockMovement' || table === 'SaleItem'
          ? `NEW."productId"='${[a.productId, b.productId].sort()[1]}'::uuid`
          : table === 'AuditLog'
            ? 'NEW."action"=\'sale.post\''
            : 'TRUE';
      await admin.$executeRawUnsafe(
        `CREATE FUNCTION public.test_fail_sale() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${predicate} THEN RAISE EXCEPTION 'injected_sales_failure'; END IF; RETURN NEW; END $$`,
      );
      await admin.$executeRawUnsafe(
        `CREATE TRIGGER test_fail_sale BEFORE INSERT ON public."${table}" FOR EACH ROW EXECUTE FUNCTION public.test_fail_sale()`,
      );
      const key = randomUUID();
      try {
        await post([a, b], key).expect(500);
        expect(await snapshot([a, b])).toEqual(before);
      } finally {
        await admin.$executeRawUnsafe(
          `DROP TRIGGER test_fail_sale ON public."${table}"`,
        );
        await admin.$executeRawUnsafe('DROP FUNCTION public.test_fail_sale()');
      }
      await post([a, b], key).expect(201);
      await reconcile(a);
      await reconcile(b);
    });
  it('runtime cannot UPDATE/DELETE posted headers/items or directly update stock', async () => {
    const line = await fixture(),
      sale = (await post([line]).expect(201)).body as Sale;
    await expect(
      db.sale.update({ where: { id: sale.id }, data: { totalAmount: '0.00' } }),
    ).rejects.toThrow();
    await expect(db.sale.delete({ where: { id: sale.id } })).rejects.toThrow();
    await expect(
      db.saleItem.update({
        where: { id: sale.items[0]!.id },
        data: { quantity: 2 },
      }),
    ).rejects.toThrow();
    await expect(
      db.saleItem.delete({ where: { id: sale.items[0]!.id } }),
    ).rejects.toThrow();
    await expect(
      db.inventory.update({
        where: { id: line.inventoryId },
        data: { quantityOnHand: 100 },
      }),
    ).rejects.toThrow();
    await expect(
      admin.sale.update({
        where: { id: sale.id },
        data: { totalAmount: '0.00' },
      }),
    ).rejects.toThrow();
    await reconcile(line);
  });
  it('deferred database constraint rejects a header without items/movements/audit', async () => {
    const before = await db.sale.count();
    await expect(
      db.sale.create({
        data: {
          id: randomUUID(),
          organizationId: org,
          storeId: store,
          createdByUserId: owner.id,
          reference: 'S-' + randomUUID().toUpperCase(),
          currencyCode: 'IDR',
          storeNameSnapshot: 'Store',
          actorNameSnapshot: 'Owner',
          totalAmount: '0.00',
          itemCount: 1,
          idempotencyKey: randomUUID(),
          requestFingerprint: 'a'.repeat(64),
        },
      }),
    ).rejects.toThrow();
    expect(await db.sale.count()).toBe(before);
  });
  it('composite database keys reject a foreign store independently of HTTP guards', async () => {
    await expect(
      db.sale.create({
        data: {
          id: randomUUID(),
          organizationId: org,
          storeId: foreignStore,
          createdByUserId: owner.id,
          reference: 'S-' + randomUUID().toUpperCase(),
          currencyCode: 'IDR',
          storeNameSnapshot: 'Store',
          actorNameSnapshot: 'Owner',
          totalAmount: '0.00',
          itemCount: 1,
          idempotencyKey: randomUUID(),
          requestFingerprint: 'a'.repeat(64),
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });
  it('composite item keys reject foreign product and foreign inventory', async () => {
    const own = await fixture(),
      foreign = await fixture(10, '12.34', foreignOrg, foreignStore, other);
    const sale = (await post([own]).expect(201)).body as Sale;
    const common = {
      id: randomUUID(),
      organizationId: org,
      saleId: sale.id,
      storeId: store,
      productId: foreign.productId,
      inventoryId: own.inventoryId,
      skuSnapshot: 'NO',
      nameSnapshot: 'Forbidden',
      unitSnapshot: 'pack',
      quantity: 1,
      unitPrice: '0.00',
      lineTotal: '0.00',
    };
    await expect(db.saleItem.create({ data: common })).rejects.toMatchObject({
      code: 'P2003',
    });
    const another = await fixture();
    await expect(
      db.saleItem.create({
        data: {
          ...common,
          id: randomUUID(),
          productId: another.productId,
          inventoryId: foreign.inventoryId,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await reconcile(own);
    await reconcile(foreign);
  });
  it('cannot append a line or unmatched SALE_OUT to a committed aggregate', async () => {
    const own = await fixture(),
      another = await fixture();
    const sale = (await post([own]).expect(201)).body as Sale,
      before = await snapshot([own, another]);
    await expect(
      db.saleItem.create({
        data: {
          id: randomUUID(),
          organizationId: org,
          saleId: sale.id,
          storeId: store,
          productId: another.productId,
          inventoryId: another.inventoryId,
          skuSnapshot: 'NO',
          nameSnapshot: 'Append',
          unitSnapshot: 'pack',
          quantity: 1,
          unitPrice: '0.00',
          lineTotal: '0.00',
        },
      }),
    ).rejects.toThrow();
    await expect(
      db.$executeRaw`INSERT INTO public."StockMovement" ("id","organizationId","inventoryId","storeId","productId","createdByUserId","movementType","quantityDelta","quantityBefore","quantityAfter","sequence","reason","saleItemId") VALUES (${randomUUID()}::uuid,${org}::uuid,${own.inventoryId}::uuid,${store}::uuid,${own.productId}::uuid,${owner.id}::uuid,'SALE_OUT',-2,0,0,0,'Invalid sale quantity',${sale.items[0]!.id}::uuid)`,
    ).rejects.toThrow();
    expect(await snapshot([own, another])).toEqual(before);
  });
  it('inactive stores and missing inventory reject the whole sale', async () => {
    const line = await fixture(),
      before = await snapshot([line]);
    await write(owner, 'patch', `/organizations/${org}/stores/${store}`, {
      isActive: false,
    }).expect(200);
    try {
      await post([line]).expect(409);
    } finally {
      await write(owner, 'patch', `/organizations/${org}/stores/${store}`, {
        isActive: true,
      }).expect(200);
    }
    await post([{ ...line, productId: randomUUID() }]).expect(404);
    expect(await snapshot([line])).toEqual(before);
  });
  it('a bounded inventory lock wait returns a retry-safe conflict', async () => {
    const line = await fixture(),
      before = await snapshot([line]),
      key = randomUUID();
    let release!: () => void, locked!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ready = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const blocker = admin.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM public."Inventory" WHERE "id"=${line.inventoryId}::uuid FOR UPDATE`;
        locked();
        await held;
      },
      { timeout: 20000 },
    );
    await ready;
    try {
      await post([line], key).expect(409);
    } finally {
      release();
      await blocker;
    }
    expect(await snapshot([line])).toEqual(before);
    await post([line], key).expect(201);
    await reconcile(line);
  });
});
