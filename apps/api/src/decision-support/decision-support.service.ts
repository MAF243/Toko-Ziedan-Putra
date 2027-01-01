import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Database } from '../database';
import type { TenantContext } from '../security/context';
import {
  CriterionDefinition,
  EvaluateDecisionQueryDto,
  TopsisEvaluationResponse,
} from './decision-support.dto';
import {
  DEFAULT_CRITERIA,
  RawAlternativeInput,
  computeTopsis,
} from './topsis.engine';

@Injectable()
export class DecisionSupportService {
  constructor(private readonly db: Database) {}

  getCriteria(): CriterionDefinition[] {
    return DEFAULT_CRITERIA;
  }

  async evaluate(
    tenant: TenantContext,
    query: EvaluateDecisionQueryDto,
  ): Promise<TopsisEvaluationResponse> {
    const orgId = tenant.organizationId;
    const storeId = query.storeId;
    const customWeights = query.customWeights;

    if (storeId) {
      const storeExists = await this.db.store.findFirst({
        where: { id: storeId, organizationId: orgId },
      });
      if (!storeExists) throw new NotFoundException('Store not found');
    }

    // Convert custom weights array to map (strictly restricted to DEVELOPER with decision-support.configure)
    const weightsMap: Record<string, number> = {};
    if (customWeights && Array.isArray(customWeights) && customWeights.length > 0) {
      if (
        tenant.roleCode !== 'DEVELOPER' ||
        !tenant.permissions.includes('decision-support.configure')
      ) {
        throw new ForbiddenException();
      }
      for (const w of customWeights) {
        weightsMap[w.code] = w.weight;
      }
    }

    // 1. Fetch active products for organization
    const products = await this.db.product.findMany({
      where: {
        organizationId: orgId,
        isActive: true,
      },
      include: {
        suppliers: {
          include: {
            supplier: true,
          },
        },
      },
      take: 500,
    });

    if (products.length === 0) {
      return computeTopsis([], weightsMap);
    }

    const productIds: string[] = products.map((p: { id: string }) => p.id);

    // 2. Fetch inventory balances
    const inventoryWhere: {
      organizationId: string;
      productId: { in: string[] };
      storeId?: string;
    } = {
      organizationId: orgId,
      productId: { in: productIds },
    };
    if (storeId) {
      inventoryWhere.storeId = storeId;
    }

    const inventories = await this.db.inventory.findMany({
      where: inventoryWhere,
    });

    const stockMap = new Map<string, number>();
    for (const inv of inventories) {
      stockMap.set(
        inv.productId,
        (stockMap.get(inv.productId) ?? 0) + inv.quantityOnHand,
      );
    }

    // 3. Fetch sales in the analysis window from operational SaleItem
    const ANALYSIS_WINDOW_DAYS = 60;
    const windowStart = new Date(Date.now() - ANALYSIS_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const saleItemWhere: {
      organizationId: string;
      productId: { in: string[] };
      sale: {
        status: string;
        soldAt: { gte: Date };
        storeId?: string;
      };
    } = {
      organizationId: orgId,
      productId: { in: productIds },
      sale: {
        status: 'POSTED',
        soldAt: { gte: windowStart },
      },
    };
    if (storeId) {
      saleItemWhere.sale.storeId = storeId;
    }

    const saleItems = await this.db.saleItem.findMany({
      where: saleItemWhere,
      select: {
        productId: true,
        quantity: true,
        saleId: true,
        sale: {
          select: {
            soldAt: true,
          },
        },
      },
    });

    // 4. Fetch historical analytical facts within the same analysis window
    const factsWhere: {
      organizationId: string;
      productId: { in: string[] };
      soldAt: { gte: Date };
      storeId?: string;
    } = {
      organizationId: orgId,
      productId: { in: productIds },
      soldAt: { gte: windowStart },
    };
    if (storeId) {
      factsWhere.storeId = storeId;
    }

    const historicalFacts = await this.db.historicalSaleFact.findMany({
      where: factsWhere,
      select: {
        id: true,
        storeId: true,
        sourceId: true,
        productId: true,
        granularity: true,
        transactionId: true,
        quantity: true,
        soldAt: true,
      },
    });

    // Aggregate sales metrics per product
    const volumeMap = new Map<string, number>();
    const transactionSetMap = new Map<string, Set<string>>();
    const recent7DaysVolumeMap = new Map<string, number>();

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    for (const item of saleItems) {
      volumeMap.set(
        item.productId,
        (volumeMap.get(item.productId) ?? 0) + item.quantity,
      );

      if (!transactionSetMap.has(item.productId)) {
        transactionSetMap.set(item.productId, new Set());
      }
      transactionSetMap.get(item.productId)!.add(item.saleId);

      if (item.sale.soldAt >= sevenDaysAgo) {
        recent7DaysVolumeMap.set(
          item.productId,
          (recent7DaysVolumeMap.get(item.productId) ?? 0) + item.quantity,
        );
      }
    }

    // Include historical facts into volume and distinct transaction/activity frequency
    for (const fact of historicalFacts) {
      if (!fact.productId) continue;
      const pid = fact.productId;
      volumeMap.set(pid, (volumeMap.get(pid) ?? 0) + fact.quantity);

      if (!transactionSetMap.has(pid)) {
        transactionSetMap.set(pid, new Set());
      }
      const txKey =
        fact.granularity === 'TRANSACTION_ITEM'
          ? fact.transactionId
            ? `hist-tx-${fact.sourceId}-${fact.transactionId}`
            : `hist-row-${fact.id}`
          : `hist-day-${fact.storeId}-${fact.soldAt.toISOString().slice(0, 10)}`;
      transactionSetMap.get(pid)!.add(txKey);

      if (fact.soldAt >= sevenDaysAgo) {
        recent7DaysVolumeMap.set(
          pid,
          (recent7DaysVolumeMap.get(pid) ?? 0) + fact.quantity,
        );
      }
    }

    // 5. Build raw alternatives for TOPSIS
    const inputs: RawAlternativeInput[] = products.map((prod) => {
      const volume = volumeMap.get(prod.id) ?? 0;
      const stock = stockMap.get(prod.id) ?? 0;
      const txCount = transactionSetMap.get(prod.id)?.size ?? 0;

      // C6: Active Supplier Lead Time (ignore deactivated suppliers)
      const activeSuppliers = prod.suppliers.filter(
        (s: { supplier?: { isActive?: boolean } | null }) =>
          s.supplier?.isActive !== false,
      );
      const preferredSupplier =
        activeSuppliers.find((s: { isPreferred: boolean }) => s.isPreferred) ??
        activeSuppliers[0];
      const leadTime =
        preferredSupplier?.leadTimeDays ??
        preferredSupplier?.supplier?.defaultLeadTimeDays ??
        2;

      // C7: Gross Profit Margin % (fallback to preferred active supplier unitCost when defaultCost is unset)
      const sellingPriceNum = Number(prod.sellingPrice);
      const resolvedCost =
        prod.defaultCost !== null && prod.defaultCost !== undefined
          ? Number(prod.defaultCost)
          : preferredSupplier?.unitCost !== null &&
              preferredSupplier?.unitCost !== undefined
            ? Number(preferredSupplier.unitCost)
            : sellingPriceNum;
      const margin =
        sellingPriceNum > 0
          ? Math.max(
              0,
              ((sellingPriceNum - resolvedCost) / sellingPriceNum) * 100,
            )
          : 0;

      // C5: Stock Criticality (1-5); dead stock with zero 60-day demand must not outrank fast-moving stockouts
      const dailyVelocity = volume > 0 ? volume / ANALYSIS_WINDOW_DAYS : 0;
      let criticality = 2;
      if (volume === 0) {
        criticality = 1;
      } else if (stock <= 0) {
        criticality = 5;
      } else if (stock <= dailyVelocity * 3) {
        criticality = 4;
      } else if (stock <= dailyVelocity * 7) {
        criticality = 3;
      } else if (stock > dailyVelocity * 30) {
        criticality = 1;
      }

      // C4: Seasonal Momentum / Trend (1-5)
      const recentVol = recent7DaysVolumeMap.get(prod.id) ?? 0;
      const expectedWeekly = (volume / ANALYSIS_WINDOW_DAYS) * 7;
      let seasonalityScore = 3;
      if (expectedWeekly > 0) {
        const ratio = recentVol / expectedWeekly;
        if (ratio >= 1.5) seasonalityScore = 5;
        else if (ratio >= 1.2) seasonalityScore = 4;
        else if (ratio <= 0.3) seasonalityScore = 1;
        else if (ratio <= 0.6) seasonalityScore = 2;
      }

      return {
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        unit: prod.unit,
        values: {
          C1: volume,
          C2: stock,
          C3: txCount,
          C4: seasonalityScore,
          C5: criticality,
          C6: leadTime,
          C7: Number(margin.toFixed(2)),
        },
      };
    });

    const result = computeTopsis(inputs, weightsMap);
    result.summary.storeFilter = storeId;
    return result;
  }
}
