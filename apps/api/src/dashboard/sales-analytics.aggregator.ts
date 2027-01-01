import type {
  AnalyticsSourceFilter,
  HourlyBucket,
  MlFeatureRecord,
  SalesAnalyticsResponse,
  TimeSeriesPoint,
  WeekdayBucket,
  WeekOfMonthBucket,
} from './dashboard.dto';

export interface PosSaleRecord {
  soldAt: Date;
  totalAmount: number;
  units: number;
  cogs?: number;
}

export interface HistoricalFactRecord {
  soldAt: Date;
  granularity: string;
  transactionId: string | null;
  sourceId: string;
  quantity: number;
  revenue: number;
  cogs?: number;
}

interface LocalDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  dayOfWeek: number; // 1=Mon .. 7=Sun
  dateKey: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  isoWeekKey: string; // YYYY-Www
  isoWeekLabel: string;
  weekOfMonth: number; // 1..5
}

const WEEKDAY_NAMES: Record<number, { full: string; short: string }> = {
  1: { full: 'Senin', short: 'Sen' },
  2: { full: 'Selasa', short: 'Sel' },
  3: { full: 'Rabu', short: 'Rab' },
  4: { full: 'Kamis', short: 'Kam' },
  5: { full: 'Jumat', short: 'Jum' },
  6: { full: 'Sabtu', short: 'Sab' },
  7: { full: 'Minggu', short: 'Min' },
};

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const WEEK_OF_MONTH_RANGES: Record<number, string> = {
  1: 'Tgl 1-7',
  2: 'Tgl 8-14',
  3: 'Tgl 15-21',
  4: 'Tgl 22-28',
  5: 'Tgl 29-31',
};

const EN_WEEKDAY_TO_ISO: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getIsoWeek(year: number, month: number, day: number): {
  isoYear: number;
  isoWeek: number;
  weekStartLabel: string;
} {
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNum = date.getUTCDay() || 7; // 1=Mon..7=Sun
  const monday = new Date(date.getTime());
  monday.setUTCDate(date.getUTCDate() - (dayNum - 1));

  const thursday = new Date(date.getTime());
  thursday.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const isoYear = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil(
    ((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );

  const monDay = monday.getUTCDate();
  const monMonth = MONTH_SHORT_ID[monday.getUTCMonth()] ?? '';
  return {
    isoYear,
    isoWeek,
    weekStartLabel: `Mgg ${isoWeek} (${monDay} ${monMonth})`,
  };
}

export function extractLocalParts(
  date: Date,
  timezone: string,
): LocalDateParts {
  let year: number;
  let month: number;
  let day: number;
  let hour: number;
  let dayOfWeek: number;

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      weekday: 'short',
      hour12: false,
    }).formatToParts(date);

    const getNum = (t: string) =>
      Number(parts.find((p) => p.type === t)?.value ?? '0');
    const wdStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';

    year = getNum('year');
    month = getNum('month');
    day = getNum('day');
    hour = getNum('hour') % 24;
    dayOfWeek = EN_WEEKDAY_TO_ISO[wdStr] ?? 1;
  } catch {
    year = date.getUTCFullYear();
    month = date.getUTCMonth() + 1;
    day = date.getUTCDate();
    hour = date.getUTCHours();
    dayOfWeek = date.getUTCDay() || 7;
  }

  const dateKey = `${year}-${pad2(month)}-${pad2(day)}`;
  const monthKey = `${year}-${pad2(month)}`;
  const { isoYear, isoWeek, weekStartLabel } = getIsoWeek(year, month, day);
  const isoWeekKey = `${isoYear}-W${pad2(isoWeek)}`;
  const weekOfMonth = Math.min(5, Math.floor((day - 1) / 7) + 1);

  return {
    year,
    month,
    day,
    hour,
    dayOfWeek,
    dateKey,
    monthKey,
    isoWeekKey,
    isoWeekLabel: weekStartLabel,
    weekOfMonth,
  };
}

function formatDayLabel(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  const monthIdx = Number(m) - 1;
  return `${Number(d)} ${MONTH_SHORT_ID[monthIdx] ?? m}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const monthIdx = Number(m) - 1;
  return `${MONTH_SHORT_ID[monthIdx] ?? m} ${y}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function aggregateSalesAnalytics(params: {
  timezone: string;
  source: AnalyticsSourceFilter;
  posSales: PosSaleRecord[];
  historicalFacts: HistoricalFactRecord[];
}): SalesAnalyticsResponse {
  const { timezone, source, posSales, historicalFacts } = params;

  const includePos = source === 'ALL' || source === 'POS';
  const includeHistorical = source === 'ALL' || source === 'HISTORICAL';

  const dailyMap = new Map<string, TimeSeriesPoint>();
  const weeklyMap = new Map<string, TimeSeriesPoint>();
  const monthlyMap = new Map<string, TimeSeriesPoint>();

  const hourlyBuckets: HourlyBucket[] = Array.from({ length: 24 }, (_, h) => ({
    hour: h,
    label: `${pad2(h)}:00`,
    rangeLabel: `${pad2(h)}:00-${pad2(h)}:59`,
    transactions: 0,
    units: 0,
    revenue: 0,
    cogs: 0,
    profit: 0,
    sharePercent: 0,
  }));

  const weekdayBuckets: WeekdayBucket[] = Array.from({ length: 7 }, (_, i) => {
    const idx = i + 1;
    const names = WEEKDAY_NAMES[idx]!;
    return {
      dayIndex: idx,
      dayName: names.full,
      shortName: names.short,
      transactions: 0,
      units: 0,
      revenue: 0,
      cogs: 0,
      profit: 0,
      sharePercent: 0,
    };
  });

  const weekOfMonthBuckets: WeekOfMonthBucket[] = Array.from(
    { length: 5 },
    (_, i) => {
      const w = i + 1;
      return {
        weekOfMonth: w,
        label: `Minggu ${w}`,
        dayRange: WEEK_OF_MONTH_RANGES[w]!,
        transactions: 0,
        units: 0,
        revenue: 0,
        cogs: 0,
        profit: 0,
        sharePercent: 0,
      };
    },
  );

  const mlMap = new Map<string, MlFeatureRecord>();

  let totalTransactions = 0;
  let totalUnits = 0;
  let totalRevenue = 0;
  let totalCogs = 0;
  let hourlyEligibleCount = 0;
  let minDate: string | null = null;
  let maxDate: string | null = null;

  function recordDateBounds(dateKey: string) {
    if (!minDate || dateKey < minDate) minDate = dateKey;
    if (!maxDate || dateKey > maxDate) maxDate = dateKey;
  }

  function addToMaps(
    parts: LocalDateParts,
    txCount: number,
    units: number,
    revenue: number,
    cogs: number,
    hasExactHour: boolean,
    mlSource: MlFeatureRecord['source'],
  ) {
    recordDateBounds(parts.dateKey);
    const profit = revenue - cogs;

    totalTransactions += txCount;
    totalUnits += units;
    totalRevenue += revenue;
    totalCogs += cogs;

    // Daily trend
    const dEntry = dailyMap.get(parts.dateKey) ?? {
      key: parts.dateKey,
      label: formatDayLabel(parts.dateKey),
      transactions: 0,
      units: 0,
      revenue: 0,
      cogs: 0,
      profit: 0,
    };
    dEntry.transactions += txCount;
    dEntry.units += units;
    dEntry.revenue = round2(dEntry.revenue + revenue);
    dEntry.cogs = round2(dEntry.cogs + cogs);
    dEntry.profit = round2(dEntry.profit + profit);
    dailyMap.set(parts.dateKey, dEntry);

    // Weekly trend
    const wEntry = weeklyMap.get(parts.isoWeekKey) ?? {
      key: parts.isoWeekKey,
      label: parts.isoWeekLabel,
      transactions: 0,
      units: 0,
      revenue: 0,
      cogs: 0,
      profit: 0,
    };
    wEntry.transactions += txCount;
    wEntry.units += units;
    wEntry.revenue = round2(wEntry.revenue + revenue);
    wEntry.cogs = round2(wEntry.cogs + cogs);
    wEntry.profit = round2(wEntry.profit + profit);
    weeklyMap.set(parts.isoWeekKey, wEntry);

    // Monthly trend
    const mEntry = monthlyMap.get(parts.monthKey) ?? {
      key: parts.monthKey,
      label: formatMonthLabel(parts.monthKey),
      transactions: 0,
      units: 0,
      revenue: 0,
      cogs: 0,
      profit: 0,
    };
    mEntry.transactions += txCount;
    mEntry.units += units;
    mEntry.revenue = round2(mEntry.revenue + revenue);
    mEntry.cogs = round2(mEntry.cogs + cogs);
    mEntry.profit = round2(mEntry.profit + profit);
    monthlyMap.set(parts.monthKey, mEntry);

    // Hourly frequency (only exact timestamped transactions so midnight daily aggregates never bias 00:00)
    if (hasExactHour) {
      hourlyEligibleCount += txCount;
      const hb = hourlyBuckets[parts.hour]!;
      hb.transactions += txCount;
      hb.units += units;
      hb.revenue = round2(hb.revenue + revenue);
      hb.cogs = round2(hb.cogs + cogs);
      hb.profit = round2(hb.profit + profit);
    }

    // Weekday frequency (1=Senin..7=Minggu)
    const wb = weekdayBuckets[parts.dayOfWeek - 1]!;
    wb.transactions += txCount;
    wb.units += units;
    wb.revenue = round2(wb.revenue + revenue);
    wb.cogs = round2(wb.cogs + cogs);
    wb.profit = round2(wb.profit + profit);

    // Week of Month frequency (1..5)
    const wom = weekOfMonthBuckets[parts.weekOfMonth - 1]!;
    wom.transactions += txCount;
    wom.units += units;
    wom.revenue = round2(wom.revenue + revenue);
    wom.cogs = round2(wom.cogs + cogs);
    wom.profit = round2(wom.profit + profit);

    // ML feature row aggregation (date + hour + source)
    const mlHour = hasExactHour ? parts.hour : null;
    const mlKey = `${parts.dateKey}|${mlHour ?? 'NA'}|${mlSource}`;
    const existingMl = mlMap.get(mlKey) ?? {
      date: parts.dateKey,
      year: parts.year,
      month: parts.month,
      dayOfMonth: parts.day,
      weekOfMonth: parts.weekOfMonth,
      dayOfWeek: parts.dayOfWeek,
      dayName: WEEKDAY_NAMES[parts.dayOfWeek]!.full,
      hour: mlHour,
      source: mlSource,
      transactions: 0,
      units: 0,
      revenue: 0,
    };
    existingMl.transactions += txCount;
    existingMl.units += units;
    existingMl.revenue = round2(existingMl.revenue + revenue);
    mlMap.set(mlKey, existingMl);
  }

  // 1. Live POS transactions (exact timestamp)
  if (includePos) {
    for (const sale of posSales) {
      const parts = extractLocalParts(sale.soldAt, timezone);
      addToMaps(parts, 1, sale.units, sale.totalAmount, sale.cogs ?? 0, true, 'POS');
    }
  }

  // 2. Confirmed Historical Sale Facts
  if (includeHistorical) {
    const seenHistoricalTx = new Set<string>();
    for (const fact of historicalFacts) {
      const parts = extractLocalParts(fact.soldAt, timezone);
      const isTxLevel = fact.granularity === 'TRANSACTION_ITEM';
      let txCount = 0;

      if (isTxLevel) {
        if (fact.transactionId) {
          const txKey = `${fact.sourceId}:${fact.transactionId}`;
          if (!seenHistoricalTx.has(txKey)) {
            seenHistoricalTx.add(txKey);
            txCount = 1;
          }
        } else {
          txCount = 1;
        }
      }

      addToMaps(
        parts,
        txCount,
        fact.quantity,
        fact.revenue,
        fact.cogs ?? 0,
        isTxLevel,
        isTxLevel ? 'HISTORICAL_TX' : 'HISTORICAL_DAILY',
      );
    }
  }

  // Compute share percentages cleanly
  const totalHourlyMetric = hourlyBuckets.reduce(
    (s, b) => s + (hourlyEligibleCount > 0 ? b.transactions : b.units),
    0,
  );
  for (const hb of hourlyBuckets) {
    const val = hourlyEligibleCount > 0 ? hb.transactions : hb.units;
    hb.sharePercent =
      totalHourlyMetric > 0 ? round2((val / totalHourlyMetric) * 100) : 0;
  }

  const useUnitsForShare = totalTransactions === 0;
  const totalWeekdayMetric = weekdayBuckets.reduce(
    (s, b) => s + (useUnitsForShare ? b.units : b.units),
    0,
  );
  for (const wb of weekdayBuckets) {
    const val = useUnitsForShare ? wb.units : wb.units;
    wb.sharePercent =
      totalWeekdayMetric > 0 ? round2((val / totalWeekdayMetric) * 100) : 0;
  }

  const totalWomMetric = weekOfMonthBuckets.reduce((s, b) => s + b.units, 0);
  for (const wom of weekOfMonthBuckets) {
    wom.sharePercent =
      totalWomMetric > 0 ? round2((wom.units / totalWomMetric) * 100) : 0;
  }

  // Peak detection
  const topHour = [...hourlyBuckets]
    .filter((b) => b.transactions > 0 || b.units > 0)
    .sort((a, b) => b.transactions - a.transactions || b.units - a.units)[0];

  const topWeekday = [...weekdayBuckets]
    .filter((b) => b.units > 0 || b.transactions > 0)
    .sort(
      (a, b) =>
        (source === 'POS'
          ? b.transactions - a.transactions || b.units - a.units
          : b.units - a.units || b.transactions - a.transactions),
    )[0];

  const topWeekOfMonth = [...weekOfMonthBuckets]
    .filter((b) => b.units > 0 || b.transactions > 0)
    .sort(
      (a, b) =>
        (source === 'POS'
          ? b.transactions - a.transactions || b.units - a.units
          : b.units - a.units || b.transactions - a.transactions),
    )[0];

  const daily = Array.from(dailyMap.values()).sort((a, b) =>
    a.key.localeCompare(b.key),
  );
  const weekly = Array.from(weeklyMap.values()).sort((a, b) =>
    a.key.localeCompare(b.key),
  );
  const monthly = Array.from(monthlyMap.values()).sort((a, b) =>
    a.key.localeCompare(b.key),
  );

  const mlDataset = Array.from(mlMap.values()).sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.hour ?? -1) - (b.hour ?? -1) ||
      a.source.localeCompare(b.source),
  );

  const totalGrossProfit = round2(totalRevenue - totalCogs);
  const grossMarginPercent =
    totalRevenue > 0 ? round2((totalGrossProfit / totalRevenue) * 100) : 0;

  return {
    timezone,
    source,
    summary: {
      totalTransactions,
      totalUnits,
      totalRevenue: round2(totalRevenue),
      totalCogs: round2(totalCogs),
      totalGrossProfit,
      grossMarginPercent,
      posTransactionCount: includePos ? posSales.length : 0,
      historicalFactCount: includeHistorical ? historicalFacts.length : 0,
      hourlyEligibleCount,
      dateRange: { from: minDate, to: maxDate },
    },
    peaks: {
      busiestHour: topHour
        ? {
            hour: topHour.hour,
            label: topHour.label,
            rangeLabel: topHour.rangeLabel,
            transactions: topHour.transactions,
            units: topHour.units,
            sharePercent: topHour.sharePercent,
          }
        : null,
      busiestWeekday: topWeekday
        ? {
            dayIndex: topWeekday.dayIndex,
            dayName: topWeekday.dayName,
            transactions: topWeekday.transactions,
            units: topWeekday.units,
            revenue: topWeekday.revenue,
            sharePercent: topWeekday.sharePercent,
          }
        : null,
      busiestWeekOfMonth: topWeekOfMonth
        ? {
            weekOfMonth: topWeekOfMonth.weekOfMonth,
            label: topWeekOfMonth.label,
            dayRange: topWeekOfMonth.dayRange,
            transactions: topWeekOfMonth.transactions,
            units: topWeekOfMonth.units,
            revenue: topWeekOfMonth.revenue,
            sharePercent: topWeekOfMonth.sharePercent,
          }
        : null,
    },
    trends: {
      daily,
      weekly,
      monthly,
    },
    frequency: {
      hourly: hourlyBuckets,
      weekday: weekdayBuckets,
      weekOfMonth: weekOfMonthBuckets,
    },
    mlDataset,
  };
}
