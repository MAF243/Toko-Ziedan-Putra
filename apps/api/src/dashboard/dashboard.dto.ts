import { IsIn, IsOptional, IsUUID } from 'class-validator';

export class DashboardQueryDto {
  @IsOptional()
  @IsUUID()
  storeId?: string;
}

export type AnalyticsSourceFilter = 'ALL' | 'POS' | 'HISTORICAL';

export class SalesAnalyticsQueryDto extends DashboardQueryDto {
  @IsOptional()
  @IsIn(['ALL', 'POS', 'HISTORICAL'])
  source?: AnalyticsSourceFilter;
}

export interface TimeSeriesPoint {
  key: string;
  label: string;
  transactions: number;
  units: number;
  revenue: number;
  cogs: number;
  profit: number;
}

export interface HourlyBucket {
  hour: number;
  label: string;
  rangeLabel: string;
  transactions: number;
  units: number;
  revenue: number;
  cogs: number;
  profit: number;
  sharePercent: number;
}

export interface WeekdayBucket {
  dayIndex: number;
  dayName: string;
  shortName: string;
  transactions: number;
  units: number;
  revenue: number;
  cogs: number;
  profit: number;
  sharePercent: number;
}

export interface WeekOfMonthBucket {
  weekOfMonth: number;
  label: string;
  dayRange: string;
  transactions: number;
  units: number;
  revenue: number;
  cogs: number;
  profit: number;
  sharePercent: number;
}

export interface MlFeatureRecord {
  date: string;
  year: number;
  month: number;
  dayOfMonth: number;
  weekOfMonth: number;
  dayOfWeek: number;
  dayName: string;
  hour: number | null;
  source: 'POS' | 'HISTORICAL_TX' | 'HISTORICAL_DAILY';
  transactions: number;
  units: number;
  revenue: number;
}

export interface SalesAnalyticsResponse {
  timezone: string;
  source: AnalyticsSourceFilter;
  summary: {
    totalTransactions: number;
    totalUnits: number;
    totalRevenue: number;
    totalCogs: number;
    totalGrossProfit: number;
    grossMarginPercent: number;
    posTransactionCount: number;
    historicalFactCount: number;
    hourlyEligibleCount: number;
    dateRange: { from: string | null; to: string | null };
  };
  peaks: {
    busiestHour: {
      hour: number;
      label: string;
      rangeLabel: string;
      transactions: number;
      units: number;
      sharePercent: number;
    } | null;
    busiestWeekday: {
      dayIndex: number;
      dayName: string;
      transactions: number;
      units: number;
      revenue: number;
      sharePercent: number;
    } | null;
    busiestWeekOfMonth: {
      weekOfMonth: number;
      label: string;
      dayRange: string;
      transactions: number;
      units: number;
      revenue: number;
      sharePercent: number;
    } | null;
  };
  trends: {
    daily: TimeSeriesPoint[];
    weekly: TimeSeriesPoint[];
    monthly: TimeSeriesPoint[];
  };
  frequency: {
    hourly: HourlyBucket[];
    weekday: WeekdayBucket[];
    weekOfMonth: WeekOfMonthBucket[];
  };
  mlDataset: MlFeatureRecord[];
}

export interface DashboardSummaryResponse {
  stores: {
    total: number;
    active: number;
  };
  products: {
    total: number;
    active: number;
    totalCategories: number;
  };
  inventory: {
    totalItems: number;
    totalUnits: number;
    outOfStockCount: number;
    lowStockCount: number;
    criticalProducts: {
      productId: string;
      sku: string;
      name: string;
      unit: string;
      storeName: string;
      quantityOnHand: number;
      lowStockThreshold: number;
    }[];
  };
  sales: {
    totalSales: number;
    totalRevenue: string;
    todaySales: number;
    todayRevenue: string;
    last7DaysSales: number;
    last7DaysRevenue: string;
    recentTransactions: {
      id: string;
      reference: string;
      storeName: string;
      soldAt: string;
      totalAmount: string;
      itemCount: number;
    }[];
  };
  profit: {
    todayCogs: string;
    todayGrossProfit: string;
    todayMarginPercent: number;
    last7DaysCogs: string;
    last7DaysGrossProfit: string;
    last7DaysMarginPercent: number;
    monthRevenue: string;
    monthCogs: string;
    monthGrossProfit: string;
    monthMarginPercent: number;
  };
  historical: {
    totalBatches: number;
    confirmedFacts: number;
  };
}
