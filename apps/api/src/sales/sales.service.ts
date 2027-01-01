import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isUUID } from 'class-validator';
import { Database } from '../database';
import { Prisma } from '../generated/prisma/client';
import { InventoryService } from '../business/inventory.service';
import { businessError, envelope, pageArgs } from '../business/catalog.service';
import type { TenantContext } from '../security/context';
import {
  calculateAmounts,
  normalizeSale,
  saleFingerprint,
} from './sales.domain';
import type { CreateSaleDto, SaleListDto } from './sales.dto';

const summarySelect = {
  id: true,
  reference: true,
  storeId: true,
  storeNameSnapshot: true,
  createdByUserId: true,
  actorNameSnapshot: true,
  soldAt: true,
  createdAt: true,
  status: true,
  source: true,
  currencyCode: true,
  totalAmount: true,
  paymentMethod: true,
  cashPaid: true,
  changeAmount: true,
  itemCount: true,
} satisfies Prisma.SaleSelect;
const detailSelect = {
  ...summarySelect,
  items: {
    orderBy: { skuSnapshot: 'asc' as const },
    select: {
      id: true,
      productId: true,
      inventoryId: true,
      skuSnapshot: true,
      nameSnapshot: true,
      unitSnapshot: true,
      quantity: true,
      soldQuantity: true,
      conversionQty: true,
      unitPrice: true,
      lineTotal: true,
      movement: {
        select: {
          id: true,
          quantityDelta: true,
          quantityBefore: true,
          quantityAfter: true,
          sequence: true,
        },
      },
    },
  },
} satisfies Prisma.SaleSelect;
function publicSale<
  T extends {
    totalAmount: Prisma.Decimal;
    cashPaid?: Prisma.Decimal | null;
    changeAmount?: Prisma.Decimal | null;
  },
>(sale: T) {
  return {
    ...sale,
    totalAmount: sale.totalAmount.toFixed(2),
    cashPaid:
      sale.cashPaid !== null && sale.cashPaid !== undefined
        ? sale.cashPaid.toFixed(2)
        : null,
    changeAmount:
      sale.changeAmount !== null && sale.changeAmount !== undefined
        ? sale.changeAmount.toFixed(2)
        : null,
  };
}
type LockedInventory = {
  id: string;
  productId: string;
  quantityOnHand: number;
};
type LockedProduct = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  sellingPrice: Prisma.Decimal;
  defaultCost: Prisma.Decimal | null;
  isActive: boolean;
};
@Injectable()
export class SalesService {
  constructor(
    private readonly db: Database,
    private readonly inventory: InventoryService,
  ) {}
  private async project(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    const sale = await tx.sale.findFirst({
      where: { id, organizationId },
      select: detailSelect,
    });
    if (!sale) throw new NotFoundException();
    return {
      ...publicSale(sale),
      items: sale.items.map((item) => ({
        ...item,
        unitPrice: item.unitPrice.toFixed(2),
        lineTotal: item.lineTotal.toFixed(2),
      })),
    };
  }
  detail(ctx: TenantContext, id: string) {
    return this.project(this.db, ctx.organizationId, id);
  }
  async list(ctx: TenantContext, q: SaleListDto) {
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from
      ? new Date(q.from)
      : new Date(to.getTime() - 30 * 86400000);
    if (
      !Number.isFinite(from.getTime()) ||
      !Number.isFinite(to.getTime()) ||
      from > to ||
      to.getTime() - from.getTime() > 366 * 86400000
    )
      throw new BadRequestException();
    const where = {
      organizationId: ctx.organizationId,
      soldAt: { gte: from, lte: to },
      ...(q.storeId ? { storeId: q.storeId } : {}),
      ...(q.reference
        ? { reference: { contains: q.reference.toUpperCase() } }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.sale.findMany({
        where,
        select: summarySelect,
        orderBy: [{ soldAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(q),
      }),
      this.db.sale.count({ where }),
    ]);
    return envelope(items.map(publicSale), total, q);
  }
  async post(
    ctx: TenantContext,
    input: CreateSaleDto,
    rawKey: string | undefined,
    requestId: string,
  ) {
    if (!rawKey || !isUUID(rawKey, '4')) throw new BadRequestException();
    const key = rawKey.toLowerCase(),
      dto = normalizeSale(input),
      fingerprint = saleFingerprint(dto);
    try {
      return await this.db.$transaction(
        async (tx) => {
          await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
          // Transaction-scoped mutex only serializes retries. Unique constraint is
          // an independent guard; advisory hash collisions never select a sale.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ctx.organizationId + ':' + ctx.userId + ':' + key}, 0))`;
          const members = await tx.$queryRaw<
            { roleCode: string }[]
          >`SELECT "roleCode" FROM public."Membership" WHERE "organizationId"=${ctx.organizationId}::uuid AND "userId"=${ctx.userId}::uuid AND "status"='ACTIVE' FOR SHARE`;
          if (
            !members[0] ||
            !(await tx.rolePermission.findFirst({
              where: {
                roleCode: members[0].roleCode as
                  | 'DEVELOPER'
                  | 'OWNER'
                  | 'MANAGER'
                  | 'STAFF',
                permissionCode: 'sale.create',
              },
            }))
          )
            throw new ForbiddenException();
          const existing = await tx.sale.findUnique({
            where: {
              organizationId_createdByUserId_idempotencyKey: {
                organizationId: ctx.organizationId,
                createdByUserId: ctx.userId,
                idempotencyKey: key,
              },
            },
            select: { id: true, requestFingerprint: true },
          });
          if (existing) {
            if (existing.requestFingerprint !== fingerprint)
              throw new ConflictException();
            return this.project(tx, ctx.organizationId, existing.id);
          }
          const ids = [...new Set(dto.items.map((i) => i.productId))].sort();
          // Inventory first, then store/product share locks: same order as the
          // authoritative Week 3 ledger trigger. Never update balances here.
          const balances = await tx.$queryRaw<LockedInventory[]>(
            Prisma.sql`SELECT * FROM public.lock_sale_inventory(${ctx.organizationId}::uuid, ${dto.storeId}::uuid, ARRAY[${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))}])`,
          );
          if (balances.length !== ids.length) throw new NotFoundException();
          const stores = await tx.$queryRaw<
            { name: string; isActive: boolean }[]
          >`SELECT "name","isActive" FROM public."Store" WHERE "id"=${dto.storeId}::uuid AND "organizationId"=${ctx.organizationId}::uuid FOR SHARE`;
          if (!stores[0]) throw new NotFoundException();
          if (!stores[0].isActive) throw new ConflictException();
          const products = await tx.$queryRaw<LockedProduct[]>(
            Prisma.sql`SELECT "id","sku","name","unit","sellingPrice","defaultCost","isActive" FROM public."Product" WHERE "organizationId"=${ctx.organizationId}::uuid AND "id" IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY "id" FOR SHARE`,
          );
          if (products.length !== ids.length) throw new NotFoundException();
          const requestedUnitIds = dto.items
            .map((i) => i.productUnitId)
            .filter((u): u is string => !!u);
          const productUnits =
            requestedUnitIds.length > 0
              ? await tx.productUnit.findMany({
                  where: {
                    organizationId: ctx.organizationId,
                    id: { in: requestedUnitIds },
                    isActive: true,
                  },
                  select: {
                    id: true,
                    productId: true,
                    unitName: true,
                    conversionQty: true,
                    sellingPrice: true,
                  },
                })
              : [];
          const baseTotalsByProduct = new Map<string, number>();
          let aggregateBaseUnits = 0;
          const lines = dto.items.map((item) => {
            const product = products.find((p) => p.id === item.productId)!;
            const balance = balances.find(
              (b) => b.productId === item.productId,
            )!;
            if (!product.isActive) throw new ConflictException();
            let unitSnapshot = product.unit;
            let conversionQty = 1;
            let unitPrice = product.sellingPrice;
            if (item.productUnitId) {
              const pu = productUnits.find(
                (u) =>
                  u.id === item.productUnitId && u.productId === product.id,
              );
              if (!pu) throw new NotFoundException();
              unitSnapshot = pu.unitName;
              conversionQty = pu.conversionQty;
              unitPrice = pu.sellingPrice;
            }
            const baseQty = item.quantity * conversionQty;
            aggregateBaseUnits += baseQty;
            if (
              !Number.isSafeInteger(baseQty) ||
              baseQty < 1 ||
              baseQty > 1000000000 ||
              aggregateBaseUnits > 1000000000
            ) {
              throw new BadRequestException();
            }
            const accumulated =
              (baseTotalsByProduct.get(product.id) ?? 0) + baseQty;
            baseTotalsByProduct.set(product.id, accumulated);
            if (balance.quantityOnHand < accumulated)
              throw new ConflictException();
            return {
              ...item,
              product,
              balance,
              unitSnapshot,
              conversionQty,
              soldQuantity: item.quantity,
              baseQty,
              unitPrice,
            };
          });
          const amounts = calculateAmounts(
            lines.map((l) => ({
              quantity: l.soldQuantity,
              price: l.unitPrice.toFixed(2),
            })),
          );
          const paymentMethod = dto.paymentMethod ?? 'CASH';
          const totalDec = new Prisma.Decimal(amounts.total);
          let cashPaidVal: string | null = null;
          let changeAmountVal: string | null = null;
          if (dto.cashPaid !== undefined) {
            const paidDec = new Prisma.Decimal(dto.cashPaid);
            if (paidDec.lt(totalDec)) {
              throw new BadRequestException(
                'Uang diterima tidak boleh kurang dari total tagihan.',
              );
            }
            cashPaidVal = paidDec.toFixed(2);
            changeAmountVal = paidDec.minus(totalDec).toFixed(2);
          } else if (paymentMethod === 'NON_CASH') {
            cashPaidVal = totalDec.toFixed(2);
            changeAmountVal = '0.00';
          }
          const organization = await tx.organization.findUniqueOrThrow({
            where: { id: ctx.organizationId },
            select: { currencyCode: true },
          });
          const actor = await tx.user.findUniqueOrThrow({
            where: { id: ctx.userId },
            select: { displayName: true, status: true },
          });
          if (actor.status !== 'ACTIVE') throw new ForbiddenException();
          const id = randomUUID(),
            reference = 'S-' + id.toUpperCase();
          await tx.sale.create({
            data: {
              id,
              organizationId: ctx.organizationId,
              storeId: dto.storeId,
              createdByUserId: ctx.userId,
              reference,
              soldAt: new Date(),
              currencyCode: organization.currencyCode,
              storeNameSnapshot: stores[0].name,
              actorNameSnapshot: actor.displayName,
              totalAmount: amounts.total,
              paymentMethod,
              cashPaid: cashPaidVal,
              changeAmount: changeAmountVal,
              itemCount: lines.length,
              idempotencyKey: key,
              requestFingerprint: fingerprint,
            },
          });
          for (const [index, line] of lines.entries()) {
            const saleItemId = randomUUID();
            await tx.saleItem.create({
              data: {
                id: saleItemId,
                organizationId: ctx.organizationId,
                saleId: id,
                storeId: dto.storeId,
                productId: line.productId,
                inventoryId: line.balance.id,
                skuSnapshot: line.product.sku,
                nameSnapshot: line.product.name,
                unitSnapshot: line.unitSnapshot,
                quantity: line.baseQty,
                soldQuantity: line.soldQuantity,
                conversionQty: line.conversionQty,
                unitPrice: line.unitPrice,
                unitCostSnapshot: line.product.defaultCost,
                lineTotal: amounts.lineTotals[index]!,
              },
            });
            await this.inventory.saleOut(tx, ctx, {
              saleItemId,
              inventoryId: line.balance.id,
              storeId: dto.storeId,
              productId: line.productId,
              quantity: line.baseQty,
              reference,
            });
          }
          await tx.auditLog.create({
            data: {
              organizationId: ctx.organizationId,
              actorUserId: ctx.userId,
              entityId: id,
              action: 'sale.post',
              requestId,
              metadata: {
                storeId: dto.storeId,
                reference,
                itemCount: lines.length,
              },
            },
          });
          return this.project(tx, ctx.organizationId, id);
        },
        { timeout: 15000, maxWait: 5000 },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2028'
      )
        throw new ConflictException();
      businessError(error);
    }
  }
}
