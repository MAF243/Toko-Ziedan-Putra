import { Injectable, NotFoundException } from '@nestjs/common';
import { Database } from '../database';
import type { TenantContext } from '../security/context';
import type {
  DashboardQueryDto,
  DashboardSummaryResponse,
  SalesAnalyticsQueryDto,
  SalesAnalyticsResponse,
} from './dashboard.dto';
import { aggregateSalesAnalytics } from './sales-analytics.aggregator';

@Injectable()
export class DashboardService {
  constructor(private readonly db: Database) {}

  async getSummary(
    tenant: TenantContext,
    query: DashboardQueryDto,
  ): Promise<DashboardSummaryResponse> {
    const orgId = tenant.organizationId;
    const storeId = query.storeId;

    if (storeId) {
      const storeExists = await this.db.store.findFirst({
        where: { id: storeId, organizationId: orgId },
      });
      if (!storeExists) throw new NotFoundException('Store not found');
    }

    const org = await this.db.organization.findUnique({
      where: { id: orgId },
      select: { timezone: true },
    });
    const timezone = org?.timezone || 'Asia/Jakarta';

    const now = new Date();
    let startOfToday: Date;
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
        hour12: false,
      }).formatToParts(now);
      const getPart = (type: string) =>
        Number(parts.find((p) => p.type === type)?.value || '0');
      const hour = getPart('hour') % 24;
      const minute = getPart('minute');
      const second = getPart('second');
      const msSinceMidnight =
        (hour * 3600 + minute * 60 + second) * 1000 + (now.getTime() % 1000);
      startOfToday = new Date(now.getTime() - msSinceMidnight);
    } catch {
      startOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      );
    }
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(
      startOfToday.getTime() - (startOfToday.getDate() - 1) * 86400000,
    );
    const profitSince =
      startOfMonth.getTime() < sevenDaysAgo.getTime()
        ? startOfMonth
        : sevenDaysAgo;

    const inventoryWhere = {
      organizationId: orgId,
      ...(storeId && { storeId }),
    };

    const salesWhere = {
      organizationId: orgId,
      status: 'POSTED',
      ...(storeId && { storeId }),
    };

    const [
      totalStores,
      activeStores,
      totalProducts,
      activeProducts,
      totalCategories,
      allInventoryRows,
      totalSalesCount,
      totalRevenueSum,
      todaySalesCount,
      todayRevenueSum,
      last7DaysSalesCount,
      last7DaysRevenueSum,
      recentSales,
      recentSaleItems,
      totalBatches,
      confirmedFacts,
    ] = await Promise.all([
      // Stores
      this.db.store.count({ where: { organizationId: orgId } }),
      this.db.store.count({ where: { organizationId: orgId, isActive: true } }),

      // Products & Categories
      this.db.product.count({ where: { organizationId: orgId } }),
      this.db.product.count({
        where: { organizationId: orgId, isActive: true },
      }),
      this.db.category.count({
        where: { organizationId: orgId, isActive: true },
      }),

      // Inventory with per-product lowStockThreshold
      this.db.inventory.findMany({
        where: inventoryWhere,
        select: {
          quantityOnHand: true,
          product: {
            select: {
              id: true,
              sku: true,
              name: true,
              unit: true,
              lowStockThreshold: true,
              isActive: true,
            },
          },
          store: { select: { name: true } },
        },
      }),

      // Sales
      this.db.sale.count({ where: salesWhere }),
      this.db.sale.aggregate({
        where: salesWhere,
        _sum: { totalAmount: true },
      }),
      this.db.sale.count({
        where: { ...salesWhere, soldAt: { gte: startOfToday } },
      }),
      this.db.sale.aggregate({
        where: { ...salesWhere, soldAt: { gte: startOfToday } },
        _sum: { totalAmount: true },
      }),
      this.db.sale.count({
        where: { ...salesWhere, soldAt: { gte: sevenDaysAgo } },
      }),
      this.db.sale.aggregate({
        where: { ...salesWhere, soldAt: { gte: sevenDaysAgo } },
        _sum: { totalAmount: true },
      }),
      this.db.sale.findMany({
        where: salesWhere,
        orderBy: { soldAt: 'desc' },
        take: 5,
        select: {
          id: true,
          reference: true,
          storeNameSnapshot: true,
          soldAt: true,
          totalAmount: true,
          itemCount: true,
        },
      }),
      // Sale items for daily, 7-day, and monthly gross profit & margin
      this.db.saleItem.findMany({
        where: {
          organizationId: orgId,
          ...(storeId && { storeId }),
          sale: { status: 'POSTED', soldAt: { gte: profitSince } },
        },
        select: {
          quantity: true,
          lineTotal: true,
          unitCostSnapshot: true,
          sale: { select: { soldAt: true } },
          product: { select: { defaultCost: true } },
        },
      }),

      // Historical facts & imports
      this.db.historicalImportBatch.count({
        where: { organizationId: orgId, ...(storeId && { storeId }) },
      }),
      this.db.historicalSaleFact.count({
        where: { organizationId: orgId, ...(storeId && { storeId }) },
      }),
    ]);

    const totalInventoryItems = allInventoryRows.length;
    const totalUnits = allInventoryRows.reduce(
      (sum, row) => sum + row.quantityOnHand,
      0,
    );
    const outOfStockCount = allInventoryRows.filter(
      (row) => row.quantityOnHand <= 0,
    ).length;
    const lowStockCount = allInventoryRows.filter(
      (row) =>
        row.quantityOnHand > 0 &&
        row.quantityOnHand <= row.product.lowStockThreshold,
    ).length;
    const criticalInventory = allInventoryRows
      .filter(
        (row) =>
          row.product.isActive &&
          row.quantityOnHand <= row.product.lowStockThreshold,
      )
      .sort((a, b) => a.quantityOnHand - b.quantityOnHand)
      .slice(0, 5);

    let todayRev = 0,
      todayCogs = 0,
      last7Rev = 0,
      last7Cogs = 0,
      monthRev = 0,
      monthCogs = 0;

    for (const item of recentSaleItems) {
      const rev = Number(item.lineTotal);
      const unitCost = Number(
        item.unitCostSnapshot ?? item.product.defaultCost ?? 0,
      );
      const cogs = unitCost * item.quantity;
      const soldMs = item.sale.soldAt.getTime();
      if (soldMs >= startOfToday.getTime()) {
        todayRev += rev;
        todayCogs += cogs;
      }
      if (soldMs >= sevenDaysAgo.getTime()) {
        last7Rev += rev;
        last7Cogs += cogs;
      }
      if (soldMs >= startOfMonth.getTime()) {
        monthRev += rev;
        monthCogs += cogs;
      }
    }

    const calcMargin = (rev: number, profit: number) =>
      rev > 0 ? Math.round((profit / rev) * 1000) / 10 : 0;
    const todayProfit = todayRev - todayCogs;
    const last7Profit = last7Rev - last7Cogs;
    const monthProfit = monthRev - monthCogs;

    return {
      stores: {
        total: totalStores,
        active: activeStores,
      },
      products: {
        total: totalProducts,
        active: activeProducts,
        totalCategories,
      },
      inventory: {
        totalItems: totalInventoryItems,
        totalUnits,
        outOfStockCount,
        lowStockCount,
        criticalProducts: criticalInventory.map((item) => ({
          productId: item.product.id,
          sku: item.product.sku,
          name: item.product.name,
          unit: item.product.unit,
          storeName: item.store.name,
          quantityOnHand: item.quantityOnHand,
          lowStockThreshold: item.product.lowStockThreshold,
        })),
      },
      sales: {
        totalSales: totalSalesCount,
        totalRevenue: (totalRevenueSum._sum.totalAmount ?? 0).toString(),
        todaySales: todaySalesCount,
        todayRevenue: (todayRevenueSum._sum.totalAmount ?? 0).toString(),
        last7DaysSales: last7DaysSalesCount,
        last7DaysRevenue: (
          last7DaysRevenueSum._sum.totalAmount ?? 0
        ).toString(),
        recentTransactions: recentSales.map((s) => ({
          id: s.id,
          reference: s.reference,
          storeName: s.storeNameSnapshot,
          soldAt: s.soldAt.toISOString(),
          totalAmount: s.totalAmount.toString(),
          itemCount: s.itemCount,
        })),
      },
      profit: {
        todayCogs: todayCogs.toFixed(2),
        todayGrossProfit: todayProfit.toFixed(2),
        todayMarginPercent: calcMargin(todayRev, todayProfit),
        last7DaysCogs: last7Cogs.toFixed(2),
        last7DaysGrossProfit: last7Profit.toFixed(2),
        last7DaysMarginPercent: calcMargin(last7Rev, last7Profit),
        monthRevenue: monthRev.toFixed(2),
        monthCogs: monthCogs.toFixed(2),
        monthGrossProfit: monthProfit.toFixed(2),
        monthMarginPercent: calcMargin(monthRev, monthProfit),
      },
      historical: {
        totalBatches,
        confirmedFacts,
      },
    };
  }

  async getSalesAnalytics(
    tenant: TenantContext,
    query: SalesAnalyticsQueryDto,
  ): Promise<SalesAnalyticsResponse> {
    const orgId = tenant.organizationId;
    const storeId = query.storeId;
    const source = query.source ?? 'ALL';

    if (storeId) {
      const storeExists = await this.db.store.findFirst({
        where: { id: storeId, organizationId: orgId },
      });
      if (!storeExists) throw new NotFoundException('Store not found');
    }

    const org = await this.db.organization.findUnique({
      where: { id: orgId },
      select: { timezone: true },
    });
    const timezone = org?.timezone || 'Asia/Jakarta';

    const includePos = source === 'ALL' || source === 'POS';
    const includeHistorical = source === 'ALL' || source === 'HISTORICAL';

    const [salesRows, factRows] = await Promise.all([
      includePos
        ? this.db.sale.findMany({
            where: {
              organizationId: orgId,
              status: 'POSTED',
              ...(storeId && { storeId }),
            },
            orderBy: { soldAt: 'asc' },
            select: {
              soldAt: true,
              totalAmount: true,
              items: {
                select: {
                  quantity: true,
                  unitCostSnapshot: true,
                  product: { select: { defaultCost: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
      includeHistorical
        ? this.db.historicalSaleFact.findMany({
            where: {
              organizationId: orgId,
              ...(storeId && { storeId }),
            },
            orderBy: { soldAt: 'asc' },
            select: {
              soldAt: true,
              granularity: true,
              transactionId: true,
              sourceId: true,
              quantity: true,
              unitPrice: true,
              totalAmount: true,
              product: { select: { sellingPrice: true, defaultCost: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    const aggregated = aggregateSalesAnalytics({
      timezone,
      source,
      posSales: salesRows.map((s) => ({
        soldAt: s.soldAt,
        totalAmount: Number(s.totalAmount),
        units: s.items.reduce((sum, item) => sum + item.quantity, 0),
        cogs: s.items.reduce(
          (sum, item) =>
            sum +
            item.quantity *
              Number(item.unitCostSnapshot ?? item.product?.defaultCost ?? 0),
          0,
        ),
      })),
      historicalFacts: factRows.map((f) => {
        const unitPrice =
          f.unitPrice !== null
            ? Number(f.unitPrice)
            : f.product?.sellingPrice !== undefined
              ? Number(f.product.sellingPrice)
              : 0;
        const revenue =
          f.totalAmount !== null
            ? Number(f.totalAmount)
            : unitPrice * f.quantity;
        const unitCost =
          f.product?.defaultCost !== null &&
          f.product?.defaultCost !== undefined
            ? Number(f.product.defaultCost)
            : 0;
        return {
          soldAt: f.soldAt,
          granularity: f.granularity,
          transactionId: f.transactionId,
          sourceId: f.sourceId,
          quantity: f.quantity,
          revenue,
          cogs: unitCost * f.quantity,
        };
      }),
    });

    // Only DEVELOPER receives the raw ML feature dataset export payload
    if (tenant.roleCode !== 'DEVELOPER') {
      return { ...aggregated, mlDataset: [] };
    }
    return aggregated;
  }
}
