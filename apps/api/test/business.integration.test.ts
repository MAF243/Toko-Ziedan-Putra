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
type Item = {
  id: string;
  productId?: string;
  storeId?: string;
  quantityOnHand?: number;
  sequence?: number;
  quantityBefore?: number;
  quantityAfter?: number;
  quantityDelta?: number;
  sellingPrice?: string;
  defaultCost?: string;
};
let app: NestExpressApplication, admin: PrismaClient, db: Database;
let owner: Actor, other: Actor, staff: Actor, manager: Actor;
let orgA: string, orgB: string;
const data: Record<string, Record<string, Item>> = { a: {}, b: {} };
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
async function register(label: string): Promise<Actor> {
  const agent = request.agent(app.getHttpServer());
  const bootstrap = await agent.get('/api/v1/auth/csrf').expect(200);
  const response = await agent
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .set('X-CSRF-Token', bootstrap.body.csrfToken)
    .send({
      email: `${label}-business@example.test`,
      password: 'business test-only long passphrase',
      displayName: label,
    })
    .expect(201);
  return {
    agent,
    csrf: response.body.csrfToken as string,
    id: response.body.user.id as string,
  };
}
async function createBalance(label: string) {
  const store = await write(owner, 'post', `/organizations/${orgA}/stores`, {
    name: label,
    code: 'S-' + randomUUID().slice(0, 8),
    timezone: 'Asia/Jakarta',
  }).expect(201);
  const response = await write(
    owner,
    'post',
    `/organizations/${orgA}/inventory`,
    { storeId: store.body.id, productId: data.a!.products!.id },
  ).expect(201);
  return response.body as Item;
}
function adjust(
  actor: Actor,
  inventoryId: string,
  delta: number,
  movementType: string = delta > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
  reason = 'Physical count correction',
) {
  return write(actor, 'post', `/organizations/${orgA}/inventory/adjustments`, {
    inventoryId,
    quantityDelta: delta,
    movementType,
    reason,
  });
}
describe('Week 3 business, tenant isolation and immutable inventory', () => {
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
    owner = await register('BusinessOwner');
    other = await register('BusinessOther');
    staff = await register('BusinessStaff');
    manager = await register('BusinessManager');
    for (const [key, actor] of [
      ['a', owner],
      ['b', other],
    ] as const) {
      const org = await write(actor, 'post', '/organizations', {
        name: key,
        slug: 'business-' + key,
        timezone: 'Asia/Jakarta',
        currencyCode: 'IDR',
      }).expect(201);
      const orgId = org.body.id as string;
      if (key === 'a') orgA = orgId;
      else orgB = orgId;
      const base = `/organizations/${orgId}`;
      data[key]!.stores = (
        await write(actor, 'post', base + '/stores', {
          code: 'MAIN',
          name: 'Main store',
          timezone: 'Asia/Jakarta',
        }).expect(201)
      ).body as Item;
      data[key]!.categories = (
        await write(actor, 'post', base + '/categories', {
          name: 'Beverages',
        }).expect(201)
      ).body as Item;
      data[key]!.products = (
        await write(actor, 'post', base + '/products', {
          sku: 'COFFEE',
          name: 'Coffee',
          categoryId: data[key]!.categories!.id,
          unit: 'pack',
          sellingPrice: '12500.50',
          defaultCost: '9000.00',
        }).expect(201)
      ).body as Item;
      data[key]!.suppliers = (
        await write(actor, 'post', base + '/suppliers', {
          name: 'Supplier',
          defaultLeadTimeDays: 5,
        }).expect(201)
      ).body as Item;
      data[key]!.inventory = (
        await write(actor, 'post', base + '/inventory', {
          storeId: data[key]!.stores!.id,
          productId: data[key]!.products!.id,
        }).expect(201)
      ).body as Item;
    }
    for (const [actor, roleCode] of [
      [staff, 'STAFF'],
      [manager, 'MANAGER'],
    ] as const) {
      await admin.membership.create({
        data: { organizationId: orgA, userId: actor.id, roleCode },
      });
      await write(actor, 'post', '/organizations/switch', {
        organizationId: orgA,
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
  for (const kind of [
    'stores',
    'categories',
    'products',
    'suppliers',
    'inventory',
  ] as const) {
    it(`${kind}: read own resource, deny foreign and nonexistent identically`, async () => {
      const base = `/organizations/${orgA}/${kind}`;
      await owner.agent
        .get('/api/v1' + base + '/' + data.a![kind]!.id)
        .expect(200);
      const foreign = await owner.agent
        .get('/api/v1' + base + '/' + data.b![kind]!.id)
        .expect(404);
      const absent = await owner.agent
        .get('/api/v1' + base + '/' + randomUUID())
        .expect(404);
      expect(foreign.body.error.code).toBe(absent.body.error.code);
      await owner.agent
        .get(`/api/v1/organizations/${orgB}/${kind}`)
        .expect(404);
    });
    it(`${kind}: lists contain only active tenant records and STAFF can read`, async () => {
      const response = await staff.agent
        .get(`/api/v1/organizations/${orgA}/${kind}?pageSize=100`)
        .expect(200);
      const ids = (response.body.items as Item[]).map((r) => r.id);
      expect(ids).toContain(data.a![kind]!.id);
      expect(ids).not.toContain(data.b![kind]!.id);
    });
  }
  for (const kind of [
    'stores',
    'categories',
    'products',
    'suppliers',
  ] as const) {
    it(`${kind}: update/deactivate honors tenant and immutable historical identity`, async () => {
      const path = `/organizations/${orgA}/${kind}/`;
      await write(owner, 'patch', path + data.b![kind]!.id, {
        name: 'Intrusion',
        isActive: false,
      }).expect(404);
      const foreign = await other.agent
        .get(`/api/v1/organizations/${orgB}/${kind}/${data.b![kind]!.id}`)
        .expect(200);
      expect(foreign.body.name).not.toBe('Intrusion');
      expect(foreign.body.isActive).toBe(true);
      await write(manager, 'patch', path + data.a![kind]!.id, {
        name: 'Updated',
        isActive: false,
      }).expect(200);
      await owner.agent.get('/api/v1' + path + data.a![kind]!.id).expect(200);
      await write(owner, 'patch', path + data.a![kind]!.id, {
        isActive: true,
      }).expect(200);
      await write(owner, 'delete', path + data.a![kind]!.id).expect(404);
    });
    it(`${kind}: STAFF cannot configure entities`, async () => {
      await write(
        staff,
        'patch',
        `/organizations/${orgA}/${kind}/${data.a![kind]!.id}`,
        { name: 'Forbidden' },
      ).expect(403);
      await write(staff, 'post', `/organizations/${orgA}/${kind}`, {}).expect(
        403,
      );
    });
  }
  it('store code is canonical and unique within tenant', async () => {
    await write(owner, 'post', `/organizations/${orgA}/stores`, {
      code: ' main ',
      name: 'Duplicate',
      timezone: 'Asia/Jakarta',
    }).expect(409);
    await write(owner, 'post', `/organizations/${orgA}/stores`, {
      code: 'SECOND',
      name: 'Main store',
      timezone: 'Asia/Jakarta',
    }).expect(201);
  });
  it('category names are case insensitive and tenant scoped', async () => {
    const existing = await owner.agent
      .get(`/api/v1/organizations/${orgA}/categories/${data.a!.categories!.id}`)
      .expect(200);
    await write(owner, 'post', `/organizations/${orgA}/categories`, {
      name: ' ' + String(existing.body.name).toLowerCase() + ' ',
    }).expect(409);
    await write(other, 'post', `/organizations/${orgB}/categories`, {
      name: 'Different',
    }).expect(201);
  });
  it('SKU uniqueness is tenant scoped and exact decimal contracts preserve large values', async () => {
    expect(data.a!.products!.sellingPrice).toBe('12500.50');
    await write(owner, 'post', `/organizations/${orgA}/products`, {
      sku: 'coffee',
      name: 'Duplicate',
      categoryId: data.a!.categories!.id,
      unit: 'pack',
      sellingPrice: '1',
    }).expect(409);
    const response = await write(
      owner,
      'post',
      `/organizations/${orgA}/products`,
      {
        sku: 'PRECISE',
        name: 'Precise',
        categoryId: data.a!.categories!.id,
        unit: 'unit',
        sellingPrice: '9007199254740993.99',
        defaultCost: '0.10',
      },
    ).expect(201);
    expect(response.body.sellingPrice).toBe('9007199254740993.99');
    expect(response.body.defaultCost).toBe('0.10');
  });
  it('product rejects foreign category and inactive category', async () => {
    const path = `/organizations/${orgA}/products/${data.a!.products!.id}`;
    await write(owner, 'patch', path, {
      categoryId: data.b!.categories!.id,
    }).expect(404);
    await write(
      owner,
      'patch',
      `/organizations/${orgA}/categories/${data.a!.categories!.id}`,
      { isActive: false },
    ).expect(200);
    try {
      await write(owner, 'patch', path, {
        categoryId: data.a!.categories!.id,
      }).expect(404);
    } finally {
      await write(
        owner,
        'patch',
        `/organizations/${orgA}/categories/${data.a!.categories!.id}`,
        { isActive: true },
      ).expect(200);
    }
  });
  it('product-supplier link validates ownership, lead time, uniqueness and metadata update', async () => {
    const path = `/organizations/${orgA}/products/${data.a!.products!.id}/suppliers`;
    await write(owner, 'post', path, {
      supplierId: data.b!.suppliers!.id,
      leadTimeDays: 5,
    }).expect(404);
    await write(owner, 'post', path, {
      supplierId: data.a!.suppliers!.id,
      leadTimeDays: -1,
    }).expect(400);
    const created = await write(owner, 'post', path, {
      supplierId: data.a!.suppliers!.id,
      leadTimeDays: 5,
      unitCost: '100.10',
      isPreferred: true,
    }).expect(201);
    await write(owner, 'post', path, {
      supplierId: data.a!.suppliers!.id,
      leadTimeDays: 5,
    }).expect(409);
    const updated = await write(
      manager,
      'patch',
      path + '/' + created.body.id,
      { leadTimeDays: 7, unitCost: '101.20' },
    ).expect(200);
    expect(updated.body.leadTimeDays).toBe(7);
    expect(updated.body.unitCost).toBe('101.20');
    await write(staff, 'patch', path + '/' + created.body.id, {
      leadTimeDays: 1,
    }).expect(403);
    await owner.agent
      .get(
        `/api/v1/organizations/${orgA}/products/${data.b!.products!.id}/suppliers`,
      )
      .expect(404);
  });
  it('inventory starts at zero, is unique and supports the same product in several stores', async () => {
    expect(data.a!.inventory!.quantityOnHand).toBe(0);
    await write(owner, 'post', `/organizations/${orgA}/inventory`, {
      storeId: data.a!.stores!.id,
      productId: data.a!.products!.id,
    }).expect(409);
    const second = await createBalance('Another store');
    expect(second.quantityOnHand).toBe(0);
    expect(second.id).not.toBe(data.a!.inventory!.id);
  });
  it('inventory rejects foreign store and foreign product without changing data', async () => {
    const count = await db.inventory.count({ where: { organizationId: orgA } });
    for (const input of [
      { storeId: data.b!.stores!.id, productId: data.a!.products!.id },
      { storeId: data.a!.stores!.id, productId: data.b!.products!.id },
    ])
      await write(
        owner,
        'post',
        `/organizations/${orgA}/inventory`,
        input,
      ).expect(404);
    expect(await db.inventory.count({ where: { organizationId: orgA } })).toBe(
      count,
    );
  });
  it('balance cannot be edited through arbitrary inventory/product fields', async () => {
    await write(
      owner,
      'patch',
      `/organizations/${orgA}/inventory/${data.a!.inventory!.id}`,
      { quantityOnHand: 99 },
    ).expect(404);
    await write(
      owner,
      'patch',
      `/organizations/${orgA}/products/${data.a!.products!.id}`,
      { quantityOnHand: 99 },
    ).expect(400);
    await write(owner, 'post', `/organizations/${orgA}/inventory`, {
      storeId: data.a!.stores!.id,
      productId: data.a!.products!.id,
      quantityOnHand: 99,
    }).expect(400);
  });
  it('ledger chain 0→100→70→75 reconciles with the balance', async () => {
    const inventory = await createBalance('Ledger');
    const opening = await adjust(owner, inventory.id, 100, 'OPENING').expect(
      201,
    );
    const out = await adjust(owner, inventory.id, -30).expect(201);
    const incoming = await adjust(owner, inventory.id, 5).expect(201);
    expect(
      [opening.body, out.body, incoming.body].map((m: Item) => [
        m.quantityBefore,
        m.quantityAfter,
      ]),
    ).toEqual([
      [0, 100],
      [100, 70],
      [70, 75],
    ]);
    const rows = await db.stockMovement.findMany({
      where: { inventoryId: inventory.id },
      orderBy: { sequence: 'asc' },
    });
    expect(rows.map((r) => r.sequence)).toEqual([1, 2, 3]);
    expect(rows.reduce((sum, r) => sum + r.quantityDelta, 0)).toBe(75);
    expect(
      (await db.inventory.findUniqueOrThrow({ where: { id: inventory.id } }))
        .quantityOnHand,
    ).toBe(75);
    expect(
      await db.auditLog.count({
        where: { entityId: opening.body.id, action: 'inventory.adjust' },
      }),
    ).toBe(1);
    await adjust(owner, inventory.id, 1, 'OPENING').expect(409);
  });
  it('invalid signs, zero, overdraw and excess balance roll back', async () => {
    const inventory = await createBalance('Bounds');
    await adjust(owner, inventory.id, 5, 'OPENING').expect(201);
    for (const [delta, type, status] of [
      [0, 'ADJUSTMENT_IN', 400],
      [-6, 'ADJUSTMENT_OUT', 409],
      [-1, 'ADJUSTMENT_IN', 409],
      [1, 'ADJUSTMENT_OUT', 409],
      [1000000000, 'ADJUSTMENT_IN', 409],
    ] as const)
      await adjust(owner, inventory.id, delta, type).expect(status);
    expect(
      (await db.inventory.findUniqueOrThrow({ where: { id: inventory.id } }))
        .quantityOnHand,
    ).toBe(5);
    expect(
      await db.stockMovement.count({ where: { inventoryId: inventory.id } }),
    ).toBe(1);
  });
  it('forced movement persistence failure rolls back the trigger balance update', async () => {
    const inventory = await createBalance('Rollback');
    await admin.$executeRawUnsafe(
      `CREATE FUNCTION public.week3_test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."reason" = 'ROLLBACK TEST' THEN RAISE EXCEPTION 'forced_test_failure' USING ERRCODE = '23514'; END IF; RETURN NEW; END $$`,
    );
    await admin.$executeRawUnsafe(
      'CREATE TRIGGER week3_test_fail AFTER INSERT ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION public.week3_test_fail()',
    );
    try {
      await adjust(owner, inventory.id, 5, 'OPENING', 'ROLLBACK TEST').expect(
        409,
      );
      expect(
        (await db.inventory.findUniqueOrThrow({ where: { id: inventory.id } }))
          .quantityOnHand,
      ).toBe(0);
      expect(
        await db.stockMovement.count({ where: { inventoryId: inventory.id } }),
      ).toBe(0);
    } finally {
      await admin.$executeRawUnsafe(
        'DROP TRIGGER week3_test_fail ON "StockMovement"',
      );
      await admin.$executeRawUnsafe('DROP FUNCTION public.week3_test_fail()');
    }
  });
  it('bounded operational filters return matching tenant records and reject invalid choices', async () => {
    const inventory = await createBalance('Filters');
    const path = `/api/v1/organizations/${orgA}`;
    const zero = await owner.agent
      .get(path + '/inventory')
      .query({
        stock: 'zero',
        storeId: inventory.storeId,
        productId: inventory.productId,
      })
      .expect(200);
    expect(zero.body.items.map((row: { id: string }) => row.id)).toContain(
      inventory.id,
    );
    await adjust(owner, inventory.id, 8, 'OPENING').expect(201);
    const nowZero = await owner.agent
      .get(path + '/inventory')
      .query({
        stock: 'zero',
        storeId: inventory.storeId,
        productId: inventory.productId,
      })
      .expect(200);
    expect(nowZero.body.items).toHaveLength(0);
    const available = await owner.agent
      .get(path + '/inventory')
      .query({
        stock: 'available',
        storeId: inventory.storeId,
        productId: inventory.productId,
      })
      .expect(200);
    expect(available.body.items).toHaveLength(1);
    await adjust(owner, inventory.id, -2).expect(201);
    const movements = await owner.agent
      .get(path + '/stock-movements')
      .query({
        storeId: inventory.storeId,
        productId: inventory.productId,
        movementType: 'ADJUSTMENT_OUT',
      })
      .expect(200);
    expect(movements.body.items).toHaveLength(1);
    expect(movements.body.items[0].quantityAfter).toBe(6);
    await owner.agent
      .get(path + '/stock-movements')
      .query({ movementType: 'SALE_RETURN' })
      .expect(400);
    await owner.agent
      .get(path + '/inventory')
      .query({ stock: 'negative' })
      .expect(400);
    await owner.agent
      .get(path + '/products')
      .query({ sortBy: 'organizationId' })
      .expect(400);
    const products = await owner.agent
      .get(path + '/products')
      .query({
        categoryId: data.a!.categories!.id,
        sortBy: 'sellingPrice',
        sortOrder: 'desc',
      })
      .expect(200);
    expect(products.body.items.length).toBeGreaterThan(0);
    const foreign = await owner.agent
      .get(path + '/stock-movements')
      .query({ storeId: data.b!.stores!.id })
      .expect(200);
    expect(foreign.body.items).toHaveLength(0);
  });
  it('concurrent -3 and -4 from 10 serialize to 3 with a consistent chain', async () => {
    const inventory = await createBalance('Concurrency');
    await adjust(owner, inventory.id, 10, 'OPENING').expect(201);
    const results = await Promise.all([
      adjust(owner, inventory.id, -3),
      adjust(manager, inventory.id, -4),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    const rows = await db.stockMovement.findMany({
      where: { inventoryId: inventory.id },
      orderBy: { sequence: 'asc' },
    });
    expect(rows).toHaveLength(3);
    expect(rows[1]!.quantityBefore).toBe(10);
    expect(rows[2]!.quantityBefore).toBe(rows[1]!.quantityAfter);
    expect(rows[2]!.quantityAfter).toBe(3);
    expect(rows.reduce((s, r) => s + r.quantityDelta, 0)).toBe(3);
    expect(
      (await db.inventory.findUniqueOrThrow({ where: { id: inventory.id } }))
        .quantityOnHand,
    ).toBe(3);
  });
  it('concurrent overdraw permits only one withdrawal and no negative inventory', async () => {
    const inventory = await createBalance('Overdraw');
    await adjust(owner, inventory.id, 5, 'OPENING').expect(201);
    const results = await Promise.all([
      adjust(owner, inventory.id, -4),
      adjust(manager, inventory.id, -4),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      (await db.inventory.findUniqueOrThrow({ where: { id: inventory.id } }))
        .quantityOnHand,
    ).toBe(1);
    expect(
      await db.stockMovement.count({ where: { inventoryId: inventory.id } }),
    ).toBe(2);
  });
  it('runtime cannot update balance or mutate immutable ledger; APIs have no edit/delete', async () => {
    const inventory = await createBalance('Immutable');
    const movement = await adjust(owner, inventory.id, 1, 'OPENING').expect(
      201,
    );
    await expect(
      db.inventory.update({
        where: { id: inventory.id },
        data: { quantityOnHand: 500 },
      }),
    ).rejects.toThrow();
    await expect(
      db.stockMovement.update({
        where: { id: movement.body.id as string },
        data: { reason: 'Changed' },
      }),
    ).rejects.toThrow();
    await expect(
      db.stockMovement.delete({ where: { id: movement.body.id as string } }),
    ).rejects.toThrow();
    await expect(
      admin.stockMovement.update({
        where: { id: movement.body.id as string },
        data: { reason: 'Changed' },
      }),
    ).rejects.toThrow();
    for (const method of ['patch', 'delete'] as const)
      await write(
        owner,
        method,
        `/organizations/${orgA}/stock-movements/${movement.body.id}`,
        { reason: 'Changed' },
      ).expect(404);
  });
  it('database composite foreign keys reject cross-tenant category, inventory and supplier links', async () => {
    await expect(
      db.product.create({
        data: {
          organizationId: orgA,
          categoryId: data.b!.categories!.id,
          sku: 'BADFK',
          name: 'Bad',
          unit: 'unit',
          sellingPrice: '1',
        },
      }),
    ).rejects.toThrow();
    await expect(
      db.inventory.create({
        data: {
          organizationId: orgA,
          storeId: data.b!.stores!.id,
          productId: data.a!.products!.id,
        },
      }),
    ).rejects.toThrow();
    await expect(
      db.productSupplier.create({
        data: {
          organizationId: orgA,
          productId: data.a!.products!.id,
          supplierId: data.b!.suppliers!.id,
          leadTimeDays: 1,
        },
      }),
    ).rejects.toThrow();
    await expect(
      admin.inventory.create({
        data: {
          organizationId: orgA,
          storeId: data.a!.stores!.id,
          productId: data.a!.products!.id,
          quantityOnHand: 55,
        },
      }),
    ).rejects.toThrow();
  });
  it('STAFF and foreign tenant cannot create/adjust stock or read foreign ledger', async () => {
    await adjust(staff, data.a!.inventory!.id, 1).expect(403);
    await write(staff, 'post', `/organizations/${orgA}/inventory`, {
      storeId: data.a!.stores!.id,
      productId: data.a!.products!.id,
    }).expect(403);
    await adjust(owner, data.b!.inventory!.id, 1).expect(404);
    const foreign = await write(
      other,
      'post',
      `/organizations/${orgB}/inventory/adjustments`,
      {
        inventoryId: data.b!.inventory!.id,
        quantityDelta: 1,
        movementType: 'OPENING',
        reason: 'Opening',
      },
    ).expect(201);
    await owner.agent
      .get(`/api/v1/organizations/${orgA}/stock-movements/${foreign.body.id}`)
      .expect(404);
    const list = await staff.agent
      .get(`/api/v1/organizations/${orgA}/stock-movements`)
      .expect(200);
    expect(
      (list.body.items as Item[]).some((r) => r.id === foreign.body.id),
    ).toBe(false);
  });
  it('inactive store/product reject adjustments and history survives deactivation', async () => {
    const inventory = await createBalance('Inactive');
    await adjust(owner, inventory.id, 1, 'OPENING').expect(201);
    await write(
      owner,
      'patch',
      `/organizations/${orgA}/stores/${(await db.inventory.findUniqueOrThrow({ where: { id: inventory.id } })).storeId}`,
      { isActive: false },
    ).expect(200);
    await adjust(owner, inventory.id, 1).expect(409);
    await owner.agent
      .get(`/api/v1/organizations/${orgA}/inventory/${inventory.id}`)
      .expect(200);
    const active = await createBalance('Inactive product');
    await write(
      owner,
      'patch',
      `/organizations/${orgA}/products/${data.a!.products!.id}`,
      { isActive: false },
    ).expect(200);
    try {
      await adjust(owner, active.id, 1).expect(409);
    } finally {
      await write(
        owner,
        'patch',
        `/organizations/${orgA}/products/${data.a!.products!.id}`,
        { isActive: true },
      ).expect(200);
    }
  });
  it('all list endpoints bound page size and reject tenant query injection', async () => {
    for (const kind of [
      'stores',
      'categories',
      'products',
      'suppliers',
      'inventory',
      'stock-movements',
    ]) {
      await owner.agent
        .get(`/api/v1/organizations/${orgA}/${kind}?pageSize=101`)
        .expect(400);
      await owner.agent
        .get(`/api/v1/organizations/${orgA}/${kind}?organizationId=${orgB}`)
        .expect(400);
      await owner.agent
        .get(`/api/v1/organizations/${orgA}/${kind}?page=-1`)
        .expect(400);
    }
    const first = await owner.agent
      .get(`/api/v1/organizations/${orgA}/stores?page=1&pageSize=1`)
      .expect(200);
    const second = await owner.agent
      .get(`/api/v1/organizations/${orgA}/stores?page=2&pageSize=1`)
      .expect(200);
    expect(first.body.items).toHaveLength(1);
    expect(second.body.items).toHaveLength(1);
    expect(first.body.items[0].id).not.toBe(second.body.items[0].id);
    await owner.agent
      .get(
        `/api/v1/organizations/${orgA}/stock-movements?from=2020-01-01&to=2026-01-01`,
      )
      .expect(400);
  });
  it('malformed money, mass assignment, null mandatory fields and missing CSRF are rejected', async () => {
    const path = `/organizations/${orgA}/products/${data.a!.products!.id}`;
    for (const sellingPrice of [
      -1,
      '1.001',
      '1e2',
      '-1',
      '99999999999999999',
      'NaN',
    ])
      await write(owner, 'patch', path, { sellingPrice }).expect(400);
    for (const body of [
      { organizationId: orgB },
      { isActive: null },
      { name: null },
      { packSize: null },
      { roleCode: 'OWNER' },
    ])
      await write(owner, 'patch', path, body).expect(400);
    await owner.agent
      .patch('/api/v1' + path)
      .set('Origin', origin)
      .send({ name: 'No CSRF' })
      .expect(403);
    await write(owner, 'post', `/organizations/${orgA}/inventory/adjustments`, {
      inventoryId: data.a!.inventory!.id,
      quantityDelta: 1,
      movementType: 'SALE_OUT',
      reason: 'Invalid',
    }).expect(400);
  });
});
