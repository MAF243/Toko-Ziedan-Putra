import { describe, expect, it } from 'vitest';
import {
  aggregateSalesAnalytics,
  extractLocalParts,
} from '../src/dashboard/sales-analytics.aggregator';

describe('Sales analytics temporal aggregation (Asia/Jakarta)', () => {
  it('converts UTC timestamps accurately to Asia/Jakarta local hour, weekday, and week-of-month', () => {
    // 2026-12-14T11:30:00Z => 2026-12-14 18:30 WIB (Monday, Week 2: day 14)
    const parts = extractLocalParts(
      new Date('2026-12-14T11:30:00.000Z'),
      'Asia/Jakarta',
    );
    expect(parts.dateKey).toBe('2026-12-14');
    expect(parts.monthKey).toBe('2026-12');
    expect(parts.hour).toBe(18);
    expect(parts.dayOfWeek).toBe(1); // Senin
    expect(parts.weekOfMonth).toBe(2); // Tgl 8-14

    // 2026-12-14T18:15:00Z => 2026-12-15 01:15 WIB (Tuesday, Week 3: day 15)
    const nextDay = extractLocalParts(
      new Date('2026-12-14T18:15:00.000Z'),
      'Asia/Jakarta',
    );
    expect(nextDay.dateKey).toBe('2026-12-15');
    expect(nextDay.hour).toBe(1);
    expect(nextDay.dayOfWeek).toBe(2); // Selasa
    expect(nextDay.weekOfMonth).toBe(3); // Tgl 15-21
  });

  it('aggregates daily, weekly, monthly trends and peak hour/weekday/week-of-month without midnight bias from daily historical facts', () => {
    const result = aggregateSalesAnalytics({
      timezone: 'Asia/Jakarta',
      source: 'ALL',
      posSales: [
        // 2 sales at 18:xx WIB on Monday 2026-12-14 (Week 2)
        {
          soldAt: new Date('2026-12-14T11:10:00.000Z'),
          totalAmount: 50000,
          units: 4,
        },
        {
          soldAt: new Date('2026-12-14T11:45:00.000Z'),
          totalAmount: 75000,
          units: 6,
        },
        // 1 sale at 09:xx WIB on Tuesday 2026-12-15 (Week 3)
        {
          soldAt: new Date('2026-12-15T02:20:00.000Z'),
          totalAmount: 25000,
          units: 2,
        },
      ],
      historicalFacts: [
        // Daily aggregate on Friday 2026-11-20 (Week 3, midnight UTC/WIB) — must NOT enter hourly chart!
        {
          soldAt: new Date('2026-11-20T00:00:00.000Z'),
          granularity: 'DAILY_PRODUCT_AGGREGATE',
          transactionId: null,
          sourceId: 'src-1',
          quantity: 120,
          revenue: 1200000,
        },
      ],
    });

    // Monthly spans Nov 2026 & Dec 2026
    expect(result.trends.monthly).toHaveLength(2);
    expect(result.trends.monthly[0]!.key).toBe('2026-11');
    expect(result.trends.monthly[1]!.key).toBe('2026-12');

    // Daily has 3 distinct dates
    expect(result.trends.daily).toHaveLength(3);
    expect(result.trends.weekly.length).toBeGreaterThanOrEqual(2);

    // Hourly excludes midnight daily aggregate -> only 3 POS transactions counted
    expect(result.summary.hourlyEligibleCount).toBe(3);
    expect(result.frequency.hourly[0]!.transactions).toBe(0);
    expect(result.frequency.hourly[18]!.transactions).toBe(2);
    expect(result.frequency.hourly[9]!.transactions).toBe(1);
    expect(result.peaks.busiestHour?.hour).toBe(18);
    expect(result.peaks.busiestHour?.rangeLabel).toBe('18:00-18:59');

    // Weekday peak by units: Friday (Jumat = 120 units)
    expect(result.peaks.busiestWeekday?.dayName).toBe('Jumat');
    expect(result.peaks.busiestWeekday?.units).toBe(120);

    // Week of Month peak by units: Minggu 3 (20 Nov + 15 Des = 122 units)
    expect(result.peaks.busiestWeekOfMonth?.weekOfMonth).toBe(3);
    expect(result.peaks.busiestWeekOfMonth?.units).toBe(122);

    // ML Dataset separates exact hour rows from daily aggregate rows (hour = null)
    const histRow = result.mlDataset.find(
      (r) => r.source === 'HISTORICAL_DAILY',
    );
    expect(histRow?.hour).toBeNull();
    expect(histRow?.weekOfMonth).toBe(3);
    expect(histRow?.dayName).toBe('Jumat');

    const posRow = result.mlDataset.find(
      (r) => r.source === 'POS' && r.hour === 18,
    );
    expect(posRow?.transactions).toBe(2);
    expect(posRow?.units).toBe(10);
  });

  it('respects POS-only source filter cleanly', () => {
    const result = aggregateSalesAnalytics({
      timezone: 'Asia/Jakarta',
      source: 'POS',
      posSales: [
        {
          soldAt: new Date('2026-12-14T11:10:00.000Z'),
          totalAmount: 50000,
          units: 4,
        },
      ],
      historicalFacts: [
        {
          soldAt: new Date('2026-11-20T00:00:00.000Z'),
          granularity: 'DAILY_PRODUCT_AGGREGATE',
          transactionId: null,
          sourceId: 'src-1',
          quantity: 120,
          revenue: 1200000,
        },
      ],
    });

    expect(result.summary.historicalFactCount).toBe(0);
    expect(result.summary.totalUnits).toBe(4);
    expect(result.peaks.busiestWeekday?.dayName).toBe('Senin');
  });
});
