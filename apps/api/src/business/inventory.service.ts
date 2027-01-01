import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Database } from '../database';
import type { Prisma } from '../generated/prisma/client';
import type { TenantContext } from '../security/context';
import type {
  AdjustmentDto,
  InventoryDto,
  InventoryListDto,
  MovementListDto,
  RestockDto,
} from './business.dto';
import { businessError, envelope, pageArgs } from './catalog.service';
import { inventorySelect, movementSelect } from './projections';
@Injectable()
export class InventoryService {
  constructor(private readonly db: Database) {}
  async saleOut(
    tx: Prisma.TransactionClient,
    ctx: TenantContext,
    line: {
      saleItemId: string;
      inventoryId: string;
      storeId: string;
      productId: string;
      quantity: number;
      reference: string;
    },
  ) {
    const id = randomUUID();
    await tx.$queryRaw`INSERT INTO public."StockMovement"
      ("id","organizationId","inventoryId","storeId","productId","createdByUserId","movementType","quantityDelta","quantityBefore","quantityAfter","sequence","reason","saleItemId")
      VALUES (${id}::uuid,${ctx.organizationId}::uuid,${line.inventoryId}::uuid,${line.storeId}::uuid,${line.productId}::uuid,${ctx.userId}::uuid,'SALE_OUT'::public."MovementType",${-line.quantity}::integer,0,0,0,${'Penjualan ' + line.reference},${line.saleItemId}::uuid) RETURNING "id"`;
  }
  async list(ctx: TenantContext, q: InventoryListDto) {
    const where = {
      organizationId: ctx.organizationId,
      ...(q.storeId ? { storeId: q.storeId } : {}),
      ...(q.productId ? { productId: q.productId } : {}),
      ...(q.stock
        ? { quantityOnHand: q.stock === 'zero' ? 0 : { gt: 0 } }
        : {}),
      ...(q.search
        ? {
            product: {
              OR: [
                { name: { contains: q.search, mode: 'insensitive' as const } },
                { sku: { contains: q.search.toUpperCase() } },
              ],
            },
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.inventory.findMany({
        where,
        select: inventorySelect,
        orderBy: [{ storeId: 'asc' }, { productId: 'asc' }],
        ...pageArgs(q),
      }),
      this.db.inventory.count({ where }),
    ]);
    return envelope(items, total, q);
  }
  async get(ctx: TenantContext, id: string) {
    const record = await this.db.inventory.findFirst({
      where: { id, organizationId: ctx.organizationId },
      select: inventorySelect,
    });
    if (!record) throw new NotFoundException();
    return record;
  }
  async create(ctx: TenantContext, dto: InventoryDto, requestId: string) {
    try {
      return await this.db.$transaction(async (tx) => {
        if (
          !(await tx.store.findFirst({
            where: {
              id: dto.storeId,
              organizationId: ctx.organizationId,
              isActive: true,
            },
            select: { id: true },
          })) ||
          !(await tx.product.findFirst({
            where: {
              id: dto.productId,
              organizationId: ctx.organizationId,
              isActive: true,
            },
            select: { id: true },
          }))
        )
          throw new NotFoundException();
        const record = await tx.inventory.create({
          data: { ...dto, organizationId: ctx.organizationId },
          select: inventorySelect,
        });
        await tx.auditLog.create({
          data: {
            organizationId: ctx.organizationId,
            actorUserId: ctx.userId,
            entityId: record.id,
            action: 'inventory.create',
            requestId,
          },
        });
        return record;
      });
    } catch (error) {
      businessError(error);
    }
  }
  async adjust(ctx: TenantContext, dto: AdjustmentDto, requestId: string) {
    try {
      return await this.db.$transaction(async (tx) => {
        const inventory = await tx.inventory.findFirst({
          where: { id: dto.inventoryId, organizationId: ctx.organizationId },
          select: { id: true, storeId: true, productId: true },
        });
        if (!inventory) throw new NotFoundException();
        const id = randomUUID();
        // Static, parameterized INSERT preserves SQLSTATE for safe business errors.
        // PostgreSQL fills before/after/sequence under its inventory row lock.
        await tx.$queryRaw`INSERT INTO public."StockMovement"
          ("id", "organizationId", "inventoryId", "storeId", "productId", "createdByUserId", "movementType", "quantityDelta", "quantityBefore", "quantityAfter", "sequence", "reason")
          VALUES (${id}::uuid, ${ctx.organizationId}::uuid, ${inventory.id}::uuid, ${inventory.storeId}::uuid, ${inventory.productId}::uuid, ${ctx.userId}::uuid, ${dto.movementType}::public."MovementType", ${dto.quantityDelta}::integer, 0, 0, 0, ${dto.reason}) RETURNING "id"`;
        const movement = await tx.stockMovement.findUniqueOrThrow({
          where: { id, organizationId: ctx.organizationId },
          select: movementSelect,
        });
        await tx.auditLog.create({
          data: {
            organizationId: ctx.organizationId,
            actorUserId: ctx.userId,
            entityId: movement.id,
            action: 'inventory.adjust',
            requestId,
            metadata: {
              inventoryId: inventory.id,
              movementType: movement.movementType,
              quantityDelta: movement.quantityDelta,
              quantityBefore: movement.quantityBefore,
              quantityAfter: movement.quantityAfter,
            },
          },
        });
        return movement;
      });
    } catch (error) {
      businessError(error);
    }
  }
  async restock(ctx: TenantContext, dto: RestockDto, requestId: string) {
    try {
      return await this.db.$transaction(async (tx) => {
        const [store, product] = await Promise.all([
          tx.store.findFirst({
            where: {
              id: dto.storeId,
              organizationId: ctx.organizationId,
              isActive: true,
            },
            select: { id: true, name: true },
          }),
          tx.product.findFirst({
            where: {
              id: dto.productId,
              organizationId: ctx.organizationId,
              isActive: true,
            },
            select: { id: true, name: true, unit: true },
          }),
        ]);
        if (!store || !product) throw new NotFoundException();

        let unitName = product.unit;
        let conversionQty = 1;
        if (dto.productUnitId) {
          const pu = await tx.productUnit.findFirst({
            where: {
              id: dto.productUnitId,
              organizationId: ctx.organizationId,
              productId: product.id,
              isActive: true,
            },
            select: { id: true, unitName: true, conversionQty: true },
          });
          if (!pu) throw new NotFoundException();
          unitName = pu.unitName;
          conversionQty = pu.conversionQty;
        }

        const addedBaseUnits = dto.purchaseQuantity * conversionQty;
        if (
          !Number.isSafeInteger(addedBaseUnits) ||
          addedBaseUnits < 1 ||
          addedBaseUnits > 1000000000
        ) {
          throw new BadRequestException(
            'Jumlah konversi stok masuk melebihi batas maksimum.',
          );
        }

        let supplierName: string | null = null;
        if (dto.supplierId) {
          const supplier = await tx.supplier.findFirst({
            where: {
              id: dto.supplierId,
              organizationId: ctx.organizationId,
              isActive: true,
            },
            select: { id: true, name: true },
          });
          if (!supplier) throw new NotFoundException();
          supplierName = supplier.name;
        }

        let inventory = await tx.inventory.findFirst({
          where: {
            organizationId: ctx.organizationId,
            storeId: store.id,
            productId: product.id,
          },
          select: { id: true, storeId: true, productId: true },
        });
        if (!inventory) {
          inventory = await tx.inventory.create({
            data: {
              organizationId: ctx.organizationId,
              storeId: store.id,
              productId: product.id,
            },
            select: { id: true, storeId: true, productId: true },
          });
        }

        const convDetail =
          conversionQty > 1
            ? `${dto.purchaseQuantity} ${unitName} (= ${addedBaseUnits} ${product.unit})`
            : `${addedBaseUnits} ${product.unit}`;
        const supplierPart = supplierName ? ` dari ${supplierName}` : '';
        const costPart = dto.unitCost ? ` @ Rp ${dto.unitCost}` : '';
        const notePart = dto.notes ? ` [${dto.notes}]` : '';
        const reason = `Restock masuk: ${convDetail}${supplierPart}${costPart}${notePart}`.slice(
          0,
          500,
        );

        const id = randomUUID();
        await tx.$queryRaw`INSERT INTO public."StockMovement"
          ("id", "organizationId", "inventoryId", "storeId", "productId", "createdByUserId", "movementType", "quantityDelta", "quantityBefore", "quantityAfter", "sequence", "reason")
          VALUES (${id}::uuid, ${ctx.organizationId}::uuid, ${inventory.id}::uuid, ${inventory.storeId}::uuid, ${inventory.productId}::uuid, ${ctx.userId}::uuid, 'ADJUSTMENT_IN'::public."MovementType", ${addedBaseUnits}::integer, 0, 0, 0, ${reason}) RETURNING "id"`;

        const movement = await tx.stockMovement.findUniqueOrThrow({
          where: { id, organizationId: ctx.organizationId },
          select: movementSelect,
        });

        await tx.auditLog.create({
          data: {
            organizationId: ctx.organizationId,
            actorUserId: ctx.userId,
            entityId: movement.id,
            action: 'inventory.restock',
            requestId,
            metadata: {
              inventoryId: inventory.id,
              storeName: store.name,
              productName: product.name,
              supplierName,
              purchaseQuantity: dto.purchaseQuantity,
              unitName,
              conversionQty,
              addedBaseUnits,
              quantityBefore: movement.quantityBefore,
              quantityAfter: movement.quantityAfter,
            },
          },
        });

        return {
          movement,
          purchaseQuantity: dto.purchaseQuantity,
          unitName,
          conversionQty,
          addedBaseUnits,
          quantityBefore: movement.quantityBefore,
          quantityAfter: movement.quantityAfter,
        };
      });
    } catch (error) {
      businessError(error);
    }
  }
  async movements(ctx: TenantContext, q: MovementListDto) {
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
      createdAt: { gte: from, lte: to },
      ...(q.movementType ? { movementType: q.movementType } : {}),
      ...(q.storeId ? { storeId: q.storeId } : {}),
      ...(q.productId ? { productId: q.productId } : {}),
      ...(q.search
        ? {
            inventory: {
              product: {
                name: { contains: q.search, mode: 'insensitive' as const },
              },
            },
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.stockMovement.findMany({
        where,
        select: movementSelect,
        orderBy: [{ createdAt: 'desc' }, { sequence: 'desc' }, { id: 'desc' }],
        ...pageArgs(q),
      }),
      this.db.stockMovement.count({ where }),
    ]);
    return envelope(items, total, q);
  }
  async movement(ctx: TenantContext, id: string) {
    const record = await this.db.stockMovement.findFirst({
      where: { id, organizationId: ctx.organizationId },
      select: movementSelect,
    });
    if (!record) throw new NotFoundException();
    return record;
  }
}
