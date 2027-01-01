import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Database } from '../database';
import { Prisma } from '../generated/prisma/client';
import type { TenantContext } from '../security/context';
import type {
  CategoryDto,
  CategoryPatchDto,
  ListDto,
  ProductDto,
  ProductListDto,
  ProductPatchDto,
  ProductSupplierDto,
  ProductSupplierPatchDto,
  ProductUnitDto,
  StoreDto,
  StorePatchDto,
  SupplierDto,
  SupplierPatchDto,
} from './business.dto';
import {
  categorySelect,
  linkSelect,
  productSelect,
  storeSelect,
  supplierSelect,
} from './projections';

export function pageArgs(q: ListDto) {
  return { skip: (q.page - 1) * q.pageSize, take: q.pageSize };
}
export function envelope<T>(items: T[], total: number, q: ListDto) {
  return { items, total, page: q.page, pageSize: q.pageSize };
}
export function activeFilter(q: ListDto) {
  return q.active === undefined ? {} : { isActive: q.active === 'true' };
}
export function businessError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const adapter = error.meta?.driverAdapterError;
    const cause =
      typeof adapter === 'object' && adapter !== null && 'cause' in adapter
        ? adapter.cause
        : undefined;
    const state =
      typeof cause === 'object' && cause !== null && 'originalCode' in cause
        ? String(cause.originalCode)
        : String(error.meta?.code);
    if (
      error.code === 'P2010' &&
      ['23514', '23503', '55P03', '40P01', '40001', '57014'].includes(state)
    )
      throw new ConflictException();
    if (['P2002', 'P2003', 'P2004', 'P2034'].includes(error.code))
      throw new ConflictException();
    if (error.code === 'P2025') throw new NotFoundException();
  }
  throw error;
}
@Injectable()
export class CatalogService {
  constructor(private readonly db: Database) {}
  private async mutation<T extends { id: string }>(
    ctx: TenantContext,
    action: string,
    requestId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    try {
      return await this.db.$transaction(async (tx) => {
        const record = await fn(tx);
        const auditAfter = JSON.parse(JSON.stringify(record)) as Record<
          string,
          unknown
        >;
        if (
          typeof auditAfter.imageUrl === 'string' &&
          auditAfter.imageUrl.length > 128
        ) {
          auditAfter.imageUrl = `[image:${auditAfter.imageUrl.length}chars]`;
        }
        await tx.auditLog.create({
          data: {
            organizationId: ctx.organizationId,
            actorUserId: ctx.userId,
            entityId: record.id,
            action,
            requestId,
            metadata: {
              after: auditAfter as Prisma.InputJsonValue,
            },
          },
        });
        return record;
      });
    } catch (error) {
      businessError(error);
    }
  }
  async stores(ctx: TenantContext, q: ListDto) {
    const where = {
      organizationId: ctx.organizationId,
      ...activeFilter(q),
      ...(q.search
        ? {
            OR: [
              { name: { contains: q.search, mode: 'insensitive' as const } },
              { code: { contains: q.search.toUpperCase() } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.store.findMany({
        where,
        select: storeSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(q),
      }),
      this.db.store.count({ where }),
    ]);
    return envelope(items, total, q);
  }
  async store(ctx: TenantContext, id: string) {
    const record = await this.db.store.findFirst({
      where: { id, organizationId: ctx.organizationId },
      select: storeSelect,
    });
    if (!record) throw new NotFoundException();
    return record;
  }
  createStore(ctx: TenantContext, dto: StoreDto, requestId: string) {
    return this.mutation(ctx, 'store.create', requestId, (tx) =>
      tx.store.create({
        data: { ...dto, organizationId: ctx.organizationId },
        select: storeSelect,
      }),
    );
  }
  updateStore(
    ctx: TenantContext,
    id: string,
    dto: StorePatchDto,
    requestId: string,
  ) {
    return this.mutation(ctx, 'store.update', requestId, (tx) =>
      tx.store.update({
        where: { id, organizationId: ctx.organizationId },
        data: dto,
        select: storeSelect,
      }),
    );
  }
  async categories(ctx: TenantContext, q: ListDto) {
    const where = {
      organizationId: ctx.organizationId,
      ...activeFilter(q),
      ...(q.search
        ? { name: { contains: q.search, mode: 'insensitive' as const } }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.category.findMany({
        where,
        select: categorySelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(q),
      }),
      this.db.category.count({ where }),
    ]);
    return envelope(items, total, q);
  }
  async category(ctx: TenantContext, id: string) {
    const record = await this.db.category.findFirst({
      where: { id, organizationId: ctx.organizationId },
      select: categorySelect,
    });
    if (!record) throw new NotFoundException();
    return record;
  }
  createCategory(ctx: TenantContext, dto: CategoryDto, requestId: string) {
    return this.mutation(ctx, 'category.create', requestId, (tx) =>
      tx.category.create({
        data: { ...dto, organizationId: ctx.organizationId },
        select: categorySelect,
      }),
    );
  }
  updateCategory(
    ctx: TenantContext,
    id: string,
    dto: CategoryPatchDto,
    requestId: string,
  ) {
    return this.mutation(ctx, 'category.update', requestId, (tx) =>
      tx.category.update({
        where: { id, organizationId: ctx.organizationId },
        data: dto,
        select: categorySelect,
      }),
    );
  }
  private money<
    T extends {
      sellingPrice: Prisma.Decimal;
      defaultCost: Prisma.Decimal | null;
      unitPrices?: {
        id: string;
        unitName: string;
        conversionQty: number;
        sellingPrice: Prisma.Decimal;
      }[];
    },
  >(record: T) {
    return {
      ...record,
      sellingPrice: record.sellingPrice.toFixed(2),
      defaultCost: record.defaultCost?.toFixed(2) ?? null,
      ...(record.unitPrices
        ? {
            unitPrices: record.unitPrices.map((u) => ({
              ...u,
              sellingPrice: u.sellingPrice.toFixed(2),
            })),
          }
        : {}),
    };
  }
  async products(ctx: TenantContext, q: ProductListDto) {
    const where = {
      organizationId: ctx.organizationId,
      ...activeFilter(q),
      ...(q.categoryId ? { categoryId: q.categoryId } : {}),
      ...(q.search
        ? {
            OR: [
              { name: { contains: q.search, mode: 'insensitive' as const } },
              { sku: { contains: q.search.toUpperCase() } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.product.findMany({
        where,
        select: productSelect,
        orderBy: [
          { [q.sortBy ?? 'name']: q.sortOrder ?? 'asc' },
          { id: 'asc' },
        ],
        ...pageArgs(q),
      }),
      this.db.product.count({ where }),
    ]);
    return envelope(
      items.map((r) => this.money(r)),
      total,
      q,
    );
  }
  async product(ctx: TenantContext, id: string) {
    const record = await this.db.product.findFirst({
      where: { id, organizationId: ctx.organizationId },
      select: productSelect,
    });
    if (!record) throw new NotFoundException();
    return this.money(record);
  }
  private validatePricing(
    sellingPrice: string | Prisma.Decimal,
    defaultCost: string | Prisma.Decimal | null | undefined,
  ) {
    const sell = Number(sellingPrice);
    if (!Number.isFinite(sell) || sell <= 0) {
      throw new BadRequestException('Harga jual produk harus lebih besar dari 0.');
    }
    if (defaultCost !== null && defaultCost !== undefined) {
      const cost = Number(defaultCost);
      if (!Number.isFinite(cost) || cost < 0 || cost > sell) {
        throw new BadRequestException(
          'Harga modal (beli) tidak boleh lebih besar dari harga jual produk.',
        );
      }
    }
  }
  private validateUnitPrices(
    baseUnit: string,
    unitPrices: ProductUnitDto[] | undefined,
  ) {
    if (!unitPrices || unitPrices.length === 0) return;
    const seen = new Set<string>([baseUnit.trim().toLowerCase()]);
    for (const u of unitPrices) {
      const norm = u.unitName.trim().toLowerCase();
      if (!norm || seen.has(norm)) {
        throw new BadRequestException(
          `Satuan jual tambahan "${u.unitName}" duplikat atau sama dengan satuan dasar (${baseUnit}).`,
        );
      }
      seen.add(norm);
      const price = Number(u.sellingPrice);
      if (!Number.isFinite(price) || price <= 0) {
        throw new BadRequestException(
          `Harga jual satuan "${u.unitName}" harus lebih besar dari 0.`,
        );
      }
      if (!Number.isInteger(u.conversionQty) || u.conversionQty < 2) {
        throw new BadRequestException(
          `Isi konversi satuan "${u.unitName}" minimal 2 ${baseUnit}.`,
        );
      }
    }
  }
  private computeEan13CheckDigit(digits12: string): string {
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const d = Number(digits12[i]);
      sum += i % 2 === 0 ? d : d * 3;
    }
    return String((10 - (sum % 10)) % 10);
  }
  private async generateUniqueSku(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<string> {
    const count = await tx.product.count({ where: { organizationId } });
    for (let offset = 1; offset <= 200; offset++) {
      const candidate = `TZP-P${String(count + offset).padStart(3, '0')}`;
      const exists = await tx.product.findFirst({
        where: { organizationId, sku: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
    }
    return `TZP-P${Date.now().toString().slice(-6)}`;
  }
  private async generateUniqueBarcode(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<string> {
    const count = await tx.product.count({ where: { organizationId } });
    for (let offset = 1; offset <= 200; offset++) {
      const seq = String(count + offset).padStart(5, '0');
      const base12 = `8992026${seq}`; // 899 = Indonesia GS1 prefix
      const candidate = base12 + this.computeEan13CheckDigit(base12);
      const exists = await tx.product.findFirst({
        where: { organizationId, barcode: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
    }
    const fallback12 = `899${Date.now().toString().slice(-9)}`;
    return fallback12 + this.computeEan13CheckDigit(fallback12);
  }
  async createProduct(ctx: TenantContext, dto: ProductDto, requestId: string) {
    this.validatePricing(dto.sellingPrice, dto.defaultCost);
    this.validateUnitPrices(dto.unit, dto.unitPrices);
    const { unitPrices, ...productData } = dto;
    const record = await this.mutation(
      ctx,
      'product.create',
      requestId,
      async (tx) => {
        if (
          !(await tx.category.findFirst({
            where: {
              id: productData.categoryId,
              organizationId: ctx.organizationId,
              isActive: true,
            },
            select: { id: true },
          }))
        )
          throw new NotFoundException();
        const sku =
          productData.sku && productData.sku.trim().length > 0
            ? productData.sku.trim().toUpperCase()
            : await this.generateUniqueSku(tx, ctx.organizationId);
        const barcode =
          productData.barcode && productData.barcode.trim().length > 0
            ? productData.barcode.trim()
            : await this.generateUniqueBarcode(tx, ctx.organizationId);
        return tx.product.create({
          data: {
            ...productData,
            sku,
            barcode,
            organizationId: ctx.organizationId,
            ...(unitPrices && unitPrices.length > 0
              ? {
                  unitPrices: {
                    create: unitPrices.map((u) => ({
                      unitName: u.unitName.trim(),
                      conversionQty: u.conversionQty,
                      sellingPrice: u.sellingPrice,
                    })),
                  },
                }
              : {}),
          },
          select: productSelect,
        });
      },
    );
    return this.money(record);
  }
  async updateProduct(
    ctx: TenantContext,
    id: string,
    dto: ProductPatchDto,
    requestId: string,
  ) {
    const { unitPrices, ...productData } = dto;
    const record = await this.mutation(
      ctx,
      'product.update',
      requestId,
      async (tx) => {
        const current = await tx.product.findFirst({
          where: { id, organizationId: ctx.organizationId },
          select: { sellingPrice: true, defaultCost: true, unit: true },
        });
        if (!current) throw new NotFoundException();
        const nextSelling = productData.sellingPrice ?? current.sellingPrice;
        const nextCost =
          productData.defaultCost === undefined
            ? current.defaultCost
            : productData.defaultCost;
        this.validatePricing(nextSelling, nextCost);
        const nextUnit = productData.unit ?? current.unit;
        if (unitPrices !== undefined) {
          this.validateUnitPrices(nextUnit, unitPrices);
        }
        if (
          productData.categoryId &&
          !(await tx.category.findFirst({
            where: {
              id: productData.categoryId,
              organizationId: ctx.organizationId,
              isActive: true,
            },
            select: { id: true },
          }))
        )
          throw new NotFoundException();
        if (unitPrices !== undefined) {
          await tx.productUnit.deleteMany({
            where: { organizationId: ctx.organizationId, productId: id },
          });
          if (unitPrices.length > 0) {
            await tx.productUnit.createMany({
              data: unitPrices.map((u) => ({
                organizationId: ctx.organizationId,
                productId: id,
                unitName: u.unitName.trim(),
                conversionQty: u.conversionQty,
                sellingPrice: u.sellingPrice,
              })),
            });
          }
        }
        return tx.product.update({
          where: { id, organizationId: ctx.organizationId },
          data: productData,
          select: productSelect,
        });
      },
    );
    return this.money(record);
  }
  async suppliers(ctx: TenantContext, q: ListDto) {
    const where = {
      organizationId: ctx.organizationId,
      ...activeFilter(q),
      ...(q.search
        ? { name: { contains: q.search, mode: 'insensitive' as const } }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.supplier.findMany({
        where,
        select: supplierSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(q),
      }),
      this.db.supplier.count({ where }),
    ]);
    return envelope(items, total, q);
  }
  async supplier(ctx: TenantContext, id: string) {
    const record = await this.db.supplier.findFirst({
      where: { id, organizationId: ctx.organizationId },
      select: supplierSelect,
    });
    if (!record) throw new NotFoundException();
    return record;
  }
  createSupplier(ctx: TenantContext, dto: SupplierDto, requestId: string) {
    return this.mutation(ctx, 'supplier.create', requestId, (tx) =>
      tx.supplier.create({
        data: { ...dto, organizationId: ctx.organizationId },
        select: supplierSelect,
      }),
    );
  }
  updateSupplier(
    ctx: TenantContext,
    id: string,
    dto: SupplierPatchDto,
    requestId: string,
  ) {
    return this.mutation(ctx, 'supplier.update', requestId, (tx) =>
      tx.supplier.update({
        where: { id, organizationId: ctx.organizationId },
        data: dto,
        select: supplierSelect,
      }),
    );
  }
  async links(ctx: TenantContext, productId: string, q: ListDto) {
    await this.product(ctx, productId);
    const where = { organizationId: ctx.organizationId, productId };
    const [items, total] = await this.db.$transaction([
      this.db.productSupplier.findMany({
        where,
        select: linkSelect,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        ...pageArgs(q),
      }),
      this.db.productSupplier.count({ where }),
    ]);
    return envelope(
      items.map((r) => ({ ...r, unitCost: r.unitCost?.toFixed(2) ?? null })),
      total,
      q,
    );
  }
  async link(
    ctx: TenantContext,
    productId: string,
    dto: ProductSupplierDto,
    requestId: string,
    id?: string,
  ) {
    const record = await this.mutation(
      ctx,
      id ? 'product-supplier.update' : 'product-supplier.create',
      requestId,
      async (tx) => {
        if (
          !(await tx.product.findFirst({
            where: {
              id: productId,
              organizationId: ctx.organizationId,
              isActive: true,
            },
            select: { id: true },
          })) ||
          !(await tx.supplier.findFirst({
            where: {
              id: dto.supplierId,
              organizationId: ctx.organizationId,
              isActive: true,
            },
            select: { id: true },
          }))
        )
          throw new NotFoundException();
        if (dto.isPreferred) {
          await tx.productSupplier.updateMany({
            where: {
              organizationId: ctx.organizationId,
              productId,
              isPreferred: true,
              ...(id ? { id: { not: id } } : {}),
            },
            data: { isPreferred: false },
          });
        }
        return id
          ? tx.productSupplier.update({
              where: { id, productId, organizationId: ctx.organizationId },
              data: dto,
              select: linkSelect,
            })
          : tx.productSupplier.create({
              data: { ...dto, productId, organizationId: ctx.organizationId },
              select: linkSelect,
            });
      },
    );
    return { ...record, unitCost: record.unitCost?.toFixed(2) ?? null };
  }
  async updateLink(
    ctx: TenantContext,
    productId: string,
    id: string,
    dto: ProductSupplierPatchDto,
    requestId: string,
  ) {
    const current = await this.db.productSupplier.findFirst({
      where: { id, productId, organizationId: ctx.organizationId },
    });
    if (!current) throw new NotFoundException();
    return this.link(
      ctx,
      productId,
      {
        ...dto,
        supplierId: dto.supplierId ?? current.supplierId,
        leadTimeDays: dto.leadTimeDays ?? current.leadTimeDays,
      },
      requestId,
      id,
    );
  }
}
