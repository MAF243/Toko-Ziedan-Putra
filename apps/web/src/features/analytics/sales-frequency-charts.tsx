import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import { api } from '../../lib/api';
import { downloadCsv } from '../../lib/csv';
import { ErrorNotice } from '../../components/feedback';
import { AnalyticsSkeleton } from '../../components/skeleton';
import {
  canAccessDecisionSupport,
  canConfigureTopsisWeights,
} from '../historical-import/data';

export type AnalyticsSourceFilter = 'ALL' | 'POS' | 'HISTORICAL';
export type TrendGranularity = 'daily' | 'weekly' | 'monthly';
export type ChartMetric = 'transactions' | 'units' | 'revenue' | 'profit';

export interface TimeSeriesPoint {
  key: string;
  label: string;
  transactions: number;
  units: number;
  revenue: number;
  cogs?: number;
  profit?: number;
}

export interface HourlyBucket {
  hour: number;
  label: string;
  rangeLabel: string;
  transactions: number;
  units: number;
  revenue: number;
  cogs?: number;
  profit?: number;
  sharePercent: number;
}

export interface WeekdayBucket {
  dayIndex: number;
  dayName: string;
  shortName: string;
  transactions: number;
  units: number;
  revenue: number;
  cogs?: number;
  profit?: number;
  sharePercent: number;
}

export interface WeekOfMonthBucket {
  weekOfMonth: number;
  label: string;
  dayRange: string;
  transactions: number;
  units: number;
  revenue: number;
  cogs?: number;
  profit?: number;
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
  cogs?: number;
  profit?: number;
}

export interface SalesAnalyticsResponse {
  timezone: string;
  source: AnalyticsSourceFilter;
  summary: {
    totalTransactions: number;
    totalUnits: number;
    totalRevenue: number;
    totalCogs?: number;
    totalGrossProfit?: number;
    grossMarginPercent?: number;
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

export type TrafficLevel = 'high' | 'medium' | 'low' | 'empty';

export function getTrafficLevel(value: number, maxValue: number): TrafficLevel {
  if (value <= 0 || maxValue <= 0) return 'empty';
  const ratio = value / maxValue;
  if (ratio >= 0.7) return 'high';
  if (ratio >= 0.35) return 'medium';
  return 'low';
}

function trafficBarClasses(level: TrafficLevel, selected = false): string {
  const ring = selected ? ' ring-2 ring-slate-900/40 ring-offset-1' : '';
  switch (level) {
    case 'high':
      return `bg-emerald-500 group-hover:bg-emerald-600${ring}`;
    case 'medium':
      return `bg-amber-400 group-hover:bg-amber-500${ring}`;
    case 'low':
      return `bg-rose-500 group-hover:bg-rose-600${ring}`;
    default:
      return 'bg-slate-200';
  }
}

function trafficProgressColor(level: TrafficLevel): string {
  switch (level) {
    case 'high':
      return 'bg-emerald-500';
    case 'medium':
      return 'bg-amber-400';
    case 'low':
      return 'bg-rose-500';
    default:
      return 'bg-slate-200';
  }
}

function trafficBadgeMeta(level: TrafficLevel): {
  label: string;
  classes: string;
} {
  switch (level) {
    case 'high':
      return {
        label: 'Ramai',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'medium':
      return {
        label: 'Sedang',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'low':
      return {
        label: 'Sepi',
        classes: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    default:
      return {
        label: 'Kosong',
        classes: 'bg-slate-100 text-slate-500 border-slate-200',
      };
  }
}

function formatRupiah(value: number): string {
  return 'Rp ' + Math.round(value).toLocaleString('id-ID');
}

function formatCompactRupiah(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} M`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} jt`;
  if (value >= 1_000) return `${Math.round(value / 1_000)} rb`;
  return String(Math.round(value));
}

function formatMetricValue(metric: ChartMetric, value: number): string {
  if (metric === 'revenue' || metric === 'profit') return formatRupiah(value);
  if (metric === 'transactions') return `${value.toLocaleString('id-ID')} trx`;
  return `${value.toLocaleString('id-ID')} unit`;
}

function formatCompactMetric(metric: ChartMetric, value: number): string {
  if (metric === 'revenue' || metric === 'profit')
    return formatCompactRupiah(value);
  return value.toLocaleString('id-ID');
}

function metricOf(
  item: { units: number; revenue: number; transactions: number; profit?: number },
  metric: ChartMetric,
): number {
  if (metric === 'profit') return item.profit ?? 0;
  return item[metric];
}

interface SalesFrequencyChartsProps {
  org: OrganizationContext;
  showMlPreviewTable?: boolean;
}

export function SalesFrequencyCharts({
  org,
  showMlPreviewTable = false,
}: SalesFrequencyChartsProps) {
  const [source, setSource] = useState<AnalyticsSourceFilter>('ALL');
  const [granularity, setGranularity] = useState<TrendGranularity>('daily');
  const [metric, setMetric] = useState<ChartMetric>('transactions');
  const [selectedTrendKey, setSelectedTrendKey] = useState<string | null>(null);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const [hourlyView, setHourlyView] = useState<'active' | 'all'>('active');

  const canReadAnalytics = canAccessDecisionSupport(org);
  const isDeveloper = canConfigureTopsisWeights(org);

  const query = useQuery<SalesAnalyticsResponse>({
    queryKey: ['dashboard-sales-analytics', org.id, source],
    queryFn: ({ signal }) =>
      api<SalesAnalyticsResponse>(
        `/organizations/${org.id}/dashboard/sales-analytics?source=${source}`,
        'GET',
        undefined,
        signal,
      ),
    enabled: canReadAnalytics,
  });

  const data = query.data;

  const activeSeries = useMemo<TimeSeriesPoint[]>(() => {
    if (!data) return [];
    return data.trends[granularity];
  }, [data, granularity]);

  const maxTrendVal = useMemo(() => {
    const m = activeSeries.reduce(
      (acc, pt) => Math.max(acc, metricOf(pt, metric)),
      0,
    );
    return m > 0 ? m : 1;
  }, [activeSeries, metric]);

  const peakTrendPoint = useMemo(() => {
    if (activeSeries.length === 0) return null;
    return [...activeSeries].sort(
      (a, b) => metricOf(b, metric) - metricOf(a, metric),
    )[0]!;
  }, [activeSeries, metric]);

  const lowestTrendPoint = useMemo(() => {
    const nonZero = activeSeries.filter((p) => metricOf(p, metric) > 0);
    const pool = nonZero.length > 0 ? nonZero : activeSeries;
    if (pool.length === 0) return null;
    return [...pool].sort(
      (a, b) => metricOf(a, metric) - metricOf(b, metric),
    )[0]!;
  }, [activeSeries, metric]);

  const avgTrendVal = useMemo(() => {
    if (activeSeries.length === 0) return 0;
    const sum = activeSeries.reduce((acc, pt) => acc + metricOf(pt, metric), 0);
    return sum / activeSeries.length;
  }, [activeSeries, metric]);

  const inspectedTrend =
    activeSeries.find((p) => p.key === selectedTrendKey) ?? peakTrendPoint;

  const hourlyBuckets = data?.frequency.hourly ?? [];
  const displayedHourlyBuckets = useMemo(() => {
    if (hourlyView === 'all') return hourlyBuckets;
    const active = hourlyBuckets.filter((h) => metricOf(h, metric) > 0);
    if (active.length === 0) return hourlyBuckets;
    // Include active hours directly so there are no giant empty gaps from closed midnight hours
    return active;
  }, [hourlyBuckets, hourlyView, metric]);

  const maxHourlyVal = useMemo(() => {
    const m = hourlyBuckets.reduce(
      (acc, h) => Math.max(acc, metricOf(h, metric)),
      0,
    );
    return m > 0 ? m : 1;
  }, [hourlyBuckets, metric]);

  const avgHourlyActiveVal = useMemo(() => {
    const active = hourlyBuckets.filter((h) => metricOf(h, metric) > 0);
    if (active.length === 0) return 0;
    const sum = active.reduce((acc, h) => acc + metricOf(h, metric), 0);
    return sum / active.length;
  }, [hourlyBuckets, metric]);

  const peakHourBucket = useMemo(() => {
    const nonZero = hourlyBuckets.filter((h) => metricOf(h, metric) > 0);
    if (nonZero.length === 0) return null;
    return [...nonZero].sort(
      (a, b) =>
        metricOf(b, metric) - metricOf(a, metric) ||
        b.transactions - a.transactions,
    )[0]!;
  }, [hourlyBuckets, metric]);

  const inspectedHour =
    selectedHour !== null
      ? (hourlyBuckets.find((h) => h.hour === selectedHour) ?? peakHourBucket)
      : peakHourBucket;

  const weekdayBuckets = data?.frequency.weekday ?? [];
  const maxWeekdayVal = useMemo(() => {
    const m = weekdayBuckets.reduce(
      (acc, d) => Math.max(acc, metricOf(d, metric)),
      0,
    );
    return m > 0 ? m : 1;
  }, [weekdayBuckets, metric]);
  const totalWeekdayVal = useMemo(
    () => weekdayBuckets.reduce((acc, d) => acc + metricOf(d, metric), 0),
    [weekdayBuckets, metric],
  );
  const peakWeekday = useMemo(() => {
    const nonZero = weekdayBuckets.filter((d) => metricOf(d, metric) > 0);
    if (nonZero.length === 0) return null;
    return [...nonZero].sort(
      (a, b) => metricOf(b, metric) - metricOf(a, metric),
    )[0]!;
  }, [weekdayBuckets, metric]);
  const quietestWeekday = useMemo(() => {
    const nonZero = weekdayBuckets.filter((d) => metricOf(d, metric) > 0);
    if (nonZero.length < 2) return null;
    return [...nonZero].sort(
      (a, b) => metricOf(a, metric) - metricOf(b, metric),
    )[0]!;
  }, [weekdayBuckets, metric]);

  const womBuckets = data?.frequency.weekOfMonth ?? [];
  const maxWomVal = useMemo(() => {
    const m = womBuckets.reduce(
      (acc, w) => Math.max(acc, metricOf(w, metric)),
      0,
    );
    return m > 0 ? m : 1;
  }, [womBuckets, metric]);
  const totalWomVal = useMemo(
    () => womBuckets.reduce((acc, w) => acc + metricOf(w, metric), 0),
    [womBuckets, metric],
  );
  const peakWom = useMemo(() => {
    const nonZero = womBuckets.filter((w) => metricOf(w, metric) > 0);
    if (nonZero.length === 0) return null;
    return [...nonZero].sort(
      (a, b) => metricOf(b, metric) - metricOf(a, metric),
    )[0]!;
  }, [womBuckets, metric]);
  const quietestWom = useMemo(() => {
    const nonZero = womBuckets.filter((w) => metricOf(w, metric) > 0);
    if (nonZero.length < 2) return null;
    return [...nonZero].sort(
      (a, b) => metricOf(a, metric) - metricOf(b, metric),
    )[0]!;
  }, [womBuckets, metric]);

  function handleSourceChange(nextSource: AnalyticsSourceFilter) {
    setSource(nextSource);
    setSelectedTrendKey(null);
    setSelectedHour(null);
    if (nextSource === 'HISTORICAL' && metric === 'transactions') {
      setMetric('units');
    }
  }

  function handleExportMlCsv() {
    if (!isDeveloper || !data || data.mlDataset.length === 0) return;
    downloadCsv(
      `${org.slug}-dataset-frekuensi-penjualan-ml.csv`,
      [
        'tanggal',
        'tahun',
        'bulan',
        'tanggal_bulan',
        'minggu_ke_dalam_bulan',
        'hari_ke_dalam_minggu',
        'nama_hari',
        'jam_lokal',
        'sumber_data',
        'frekuensi_transaksi',
        'unit_terjual',
        'total_omzet_rp',
      ],
      data.mlDataset.map((row) => [
        row.date,
        row.year,
        row.month,
        row.dayOfMonth,
        row.weekOfMonth,
        row.dayOfWeek,
        row.dayName,
        row.hour === null ? '' : row.hour,
        row.source,
        row.transactions,
        row.units,
        row.revenue,
      ]),
    );
  }

  if (!canReadAnalytics) return null;

  const isHistoricalAggregateZeroTx =
    source === 'HISTORICAL' &&
    metric === 'transactions' &&
    (data?.summary.totalTransactions ?? 0) === 0 &&
    (data?.summary.totalUnits ?? 0) > 0;

  return (
    <section
      aria-label="Analisis tren dan frekuensi penjualan"
      className="space-y-6"
    >
      {/* Filter, Legend & Developer Export Bar */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {isDeveloper && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#00897b] bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-full">
                  Data Science &amp; ML Ready
                </span>
              )}
              {data?.summary.dateRange.from && data?.summary.dateRange.to && (
                <span className="text-xs text-slate-500 font-semibold tabular-nums">
                  Periode data: {data.summary.dateRange.from} s.d.{' '}
                  {data.summary.dateRange.to}
                </span>
              )}
            </div>

            {/* Traffic-light Color Legend */}
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-slate-600"
              aria-label="Legenda indikator warna grafik"
            >
              <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                Indikator Warna:
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                <span>Hijau = Ramai / Tinggi (&ge; 70%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
                <span>Kuning = Sedang (35% - 69%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                <span>Merah = Sepi / Rendah (&lt; 35%)</span>
              </span>
            </div>
          </div>

          {isDeveloper && (
            <button
              type="button"
              disabled={!data || data.mlDataset.length === 0}
              onClick={handleExportMlCsv}
              className="px-3.5 py-2 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer disabled:opacity-40 flex items-center gap-1.5 shadow-xs self-start lg:self-auto"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Ekspor Dataset ML (.csv)</span>
            </button>
          )}
        </div>

        {/* Source & Metric Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
              Sumber Data:
            </span>
            {(
              [
                { key: 'ALL', label: 'Gabungan (POS + Historis)' },
                { key: 'POS', label: 'Kasir POS' },
                { key: 'HISTORICAL', label: 'Impor Historis' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={source === opt.key}
                onClick={() => handleSourceChange(opt.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  source === opt.key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
              Dasar Hitung:
            </span>
            {(
              [
                { key: 'transactions', label: 'Frekuensi Transaksi' },
                { key: 'units', label: 'Unit Terjual' },
                { key: 'revenue', label: 'Omzet (Rp)' },
                { key: 'profit', label: 'Laba Kotor (Rp)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={metric === opt.key}
                onClick={() => setMetric(opt.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  metric === opt.key
                    ? 'bg-[#00897b] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {isHistoricalAggregateZeroTx && (
          <div
            role="status"
            className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs"
          >
            Data impor historis saat ini berformat rekap harian (tanpa nomor
            nota transaksi). Pilih dasar hitung <strong>Unit Terjual</strong>{' '}
            atau <strong>Omzet (Rp)</strong> untuk melihat distribusinya.
          </div>
        )}
      </div>

      <ErrorNotice error={query.error} />

      {query.isPending && <AnalyticsSkeleton />}

      {data && (
        <>
          {/* Gross Profit & Margin Summary Strip */}
          {typeof data.summary.totalGrossProfit === 'number' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Total Omzet ({source === 'ALL' ? 'Gabungan' : source})
                </span>
                <p className="text-xl font-black text-slate-900 mt-1 tabular-nums">
                  {formatRupiah(data.summary.totalRevenue)}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Total HPP (Biaya Pokok)
                </span>
                <p className="text-xl font-black text-slate-700 mt-1 tabular-nums">
                  {formatRupiah(data.summary.totalCogs ?? 0)}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 bg-emerald-50/30 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Estimasi Laba Kotor
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 tabular-nums">
                    Margin {(data.summary.grossMarginPercent ?? 0).toFixed(1)}%
                  </span>
                </div>
                <p className="text-xl font-black text-[#00897b] mt-1 tabular-nums">
                  {formatRupiah(data.summary.totalGrossProfit)}
                </p>
              </div>
            </div>
          )}

          {/* 3 Peak Highlight Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl p-5 border-l-4 border-l-emerald-500 border border-slate-100 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Jam Paling Ramai (1 Hari)
              </span>
              <p className="text-xl font-black text-slate-900 mt-1 tabular-nums">
                {peakHourBucket
                  ? `${peakHourBucket.rangeLabel} WIB`
                  : 'Belum ada data jam'}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {peakHourBucket
                  ? `${peakHourBucket.transactions} transaksi · ${peakHourBucket.units.toLocaleString('id-ID')} unit (${peakHourBucket.sharePercent}%)`
                  : 'Catat transaksi di Kasir POS untuk merekam pola jam.'}
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border-l-4 border-l-emerald-500 border border-slate-100 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Hari Paling Ramai (1 Minggu)
              </span>
              <p className="text-xl font-black text-slate-900 mt-1">
                {peakWeekday ? peakWeekday.dayName : 'Belum ada data'}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {peakWeekday
                  ? `${formatMetricValue(metric, metricOf(peakWeekday, metric))} (${
                      totalWeekdayVal > 0
                        ? Math.round(
                            (metricOf(peakWeekday, metric) / totalWeekdayVal) *
                              100,
                          )
                        : 0
                    }% dari total mingguan)`
                  : 'Belum ada data pada sumber terpilih.'}
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border-l-4 border-l-emerald-500 border border-slate-100 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Minggu Paling Ramai (1 Bulan)
              </span>
              <p className="text-xl font-black text-slate-900 mt-1">
                {peakWom
                  ? `${peakWom.label} (${peakWom.dayRange})`
                  : 'Belum ada data'}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {peakWom
                  ? `${formatMetricValue(metric, metricOf(peakWom, metric))} (${
                      totalWomVal > 0
                        ? Math.round(
                            (metricOf(peakWom, metric) / totalWomVal) * 100,
                          )
                        : 0
                    }% dari total bulanan)`
                  : 'Belum ada data pada sumber terpilih.'}
              </p>
            </div>
          </div>

          {/* Chart 1: Sales Trend (Per Hari / Per Minggu / Per Bulan) */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Grafik Tren Penjualan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih tampilan per hari, per minggu, atau per bulan lalu klik
                  batang grafik untuk melihat rincian periode.
                </p>
              </div>

              <div
                className="inline-flex bg-slate-100 p-1 rounded-xl self-start sm:self-auto"
                role="tablist"
                aria-label="Periode grafik penjualan"
              >
                {(
                  [
                    { key: 'daily', label: 'Per Hari' },
                    { key: 'weekly', label: 'Per Minggu' },
                    { key: 'monthly', label: 'Per Bulan' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={granularity === tab.key}
                    onClick={() => {
                      setGranularity(tab.key);
                      setSelectedTrendKey(null);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      granularity === tab.key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {inspectedTrend && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs">
                <div>
                  <span className="text-slate-400 font-semibold block">
                    Periode Terpilih
                  </span>
                  <strong className="text-slate-900 font-bold block mt-0.5">
                    {inspectedTrend.label}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">
                    Frekuensi Transaksi
                  </span>
                  <strong className="text-slate-900 font-bold block mt-0.5 tabular-nums">
                    {inspectedTrend.transactions.toLocaleString('id-ID')}{' '}
                    transaksi
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">
                    Unit Terjual
                  </span>
                  <strong className="text-slate-900 font-bold block mt-0.5 tabular-nums">
                    {inspectedTrend.units.toLocaleString('id-ID')} unit
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">
                    Total Omzet
                  </span>
                  <strong className="text-slate-900 font-black block mt-0.5 tabular-nums">
                    {formatRupiah(inspectedTrend.revenue)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">
                    Estimasi Laba Kotor
                  </span>
                  <strong className="text-emerald-700 font-black block mt-0.5 tabular-nums">
                    {formatRupiah(inspectedTrend.profit ?? 0)}
                  </strong>
                </div>
              </div>
            )}

            {activeSeries.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                Belum ada data penjualan pada sumber terpilih.
              </div>
            ) : (
              (() => {
                const count = activeSeries.length;
                const colClass =
                  count <= 4
                    ? 'w-24 sm:w-28'
                    : count <= 10
                      ? 'w-16 sm:w-20'
                      : count <= 18
                        ? 'w-12 sm:w-14'
                        : 'w-10';
                const barClass =
                  count <= 4
                    ? 'w-14 sm:w-16'
                    : count <= 10
                      ? 'w-10 sm:w-12'
                      : count <= 18
                        ? 'w-8 sm:w-9'
                        : 'w-7';
                const gapClass =
                  count <= 4
                    ? 'gap-4'
                    : count <= 10
                      ? 'gap-3'
                      : 'gap-1.5';
                const yTicks = [1, 0.75, 0.5, 0.25, 0];
                const avgPct = Math.min(
                  98,
                  Math.max(2, Math.round((avgTrendVal / maxTrendVal) * 100)),
                );
                const peakVal = peakTrendPoint
                  ? metricOf(peakTrendPoint, metric)
                  : 0;
                const lowVal = lowestTrendPoint
                  ? metricOf(lowestTrendPoint, metric)
                  : 0;
                const pctAboveAvg =
                  avgTrendVal > 0
                    ? Math.round(((peakVal - avgTrendVal) / avgTrendVal) * 100)
                    : 0;

                return (
                  <div className="space-y-4">
                    {/* Plain-language Owner Insight Banner */}
                    {peakTrendPoint && (
                      <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-slate-700 leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <strong className="text-emerald-900">
                            Kesimpulan untuk Pemilik:{' '}
                          </strong>
                          <span>
                            Penjualan paling tinggi terjadi pada{' '}
                            <strong className="text-slate-900">
                              {peakTrendPoint.label}
                            </strong>{' '}
                            ({formatMetricValue(metric, peakVal)}), sekitar{' '}
                            <strong className="text-emerald-800">
                              +{pctAboveAvg}% di atas rata-rata
                            </strong>{' '}
                            ({formatMetricValue(metric, Math.round(avgTrendVal))}).
                            {lowestTrendPoint &&
                            lowestTrendPoint.key !== peakTrendPoint.key ? (
                              <>
                                {' '}
                                Periode paling sepi pada{' '}
                                <strong className="text-slate-900">
                                  {lowestTrendPoint.label}
                                </strong>{' '}
                                ({formatMetricValue(metric, lowVal)}).
                              </>
                            ) : null}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-emerald-800 shrink-0">
                          Makin tinggi batang = makin ramai
                        </span>
                      </div>
                    )}

                    {/* Scaled Bar Chart with Tight Grouping + Y-Axis + Average Line */}
                    <div className="flex items-stretch gap-2">
                      {/* Left Y-Axis Scale */}
                      <div
                        aria-hidden="true"
                        className="w-12 sm:w-14 shrink-0 flex flex-col justify-between text-right pr-1.5 pt-6 pb-8 text-[10px] font-semibold text-slate-400 tabular-nums select-none"
                      >
                        {yTicks.map((ratio) => (
                          <span key={ratio}>
                            {formatCompactMetric(
                              metric,
                              Math.round(maxTrendVal * ratio),
                            )}
                          </span>
                        ))}
                      </div>

                      {/* Scrollable Plot Area */}
                      <div className="flex-1 overflow-x-auto pb-2">
                        <div className="relative min-w-fit pt-6">
                          {/* Background Plot Grid & Average Line aligned to the 192px (h-48) bar zone */}
                          <div className="relative h-48 border-l border-b border-slate-300/90 px-3">
                            {/* Horizontal Reference Gridlines */}
                            {yTicks.slice(0, 4).map((ratio) => (
                              <div
                                key={ratio}
                                aria-hidden="true"
                                className="absolute inset-x-0 border-t border-dashed border-slate-200 pointer-events-none"
                                style={{ bottom: `${ratio * 100}%` }}
                              />
                            ))}

                            {/* Average Reference Line */}
                            {avgTrendVal > 0 && (
                              <div
                                aria-hidden="true"
                                className="absolute inset-x-0 border-t-2 border-dashed border-slate-500/70 pointer-events-none z-10"
                                style={{ bottom: `${avgPct}%` }}
                              >
                                <span className="absolute right-1 -top-5 px-1.5 py-0.5 rounded bg-slate-800 text-white text-[9px] font-bold tabular-nums shadow-2xs">
                                  Rata-rata:{' '}
                                  {formatCompactMetric(
                                    metric,
                                    Math.round(avgTrendVal),
                                  )}
                                </span>
                              </div>
                            )}

                            {/* Tightly-Grouped Bars */}
                            <div
                              className={`relative z-20 flex items-end justify-start h-full ${gapClass}`}
                            >
                              {activeSeries.map((pt, idx) => {
                                const val = metricOf(pt, metric);
                                const pct =
                                  val > 0
                                    ? Math.max(
                                        6,
                                        Math.round((val / maxTrendVal) * 92),
                                      )
                                    : 2;
                                const level = getTrafficLevel(val, maxTrendVal);
                                const isSelected =
                                  inspectedTrend?.key === pt.key;
                                return (
                                  <button
                                    key={`${granularity}-${metric}-${pt.key}`}
                                    type="button"
                                    onClick={() => setSelectedTrendKey(pt.key)}
                                    title={`${pt.label}: ${formatMetricValue(metric, val)} (${pt.transactions} trx, ${pt.units} unit, ${formatRupiah(pt.revenue)})`}
                                    className={`${colClass} shrink-0 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-hidden`}
                                  >
                                    <span
                                      className={`text-[10px] font-bold mb-1 tabular-nums transition ${
                                        isSelected
                                          ? 'text-slate-900 scale-105'
                                          : 'text-slate-600 group-hover:text-slate-900'
                                      }`}
                                    >
                                      {val > 0
                                        ? formatCompactMetric(metric, val)
                                        : '0'}
                                    </span>
                                    <div
                                      data-level={level}
                                      className={`${barClass} rounded-t-lg transition-all duration-200 bar-grow-y ${trafficBarClasses(level, isSelected)}`}
                                      style={{
                                        height: `${pct}%`,
                                        animationDelay: `${Math.min(idx * 22, 240)}ms`,
                                      }}
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* X-Axis Labels aligned strictly below each bar column */}
                          <div
                            className={`flex items-start justify-start px-3 pt-2 ${gapClass}`}
                          >
                            {activeSeries.map((pt) => {
                              const isSelected = inspectedTrend?.key === pt.key;
                              return (
                                <button
                                  key={`lbl-${pt.key}`}
                                  type="button"
                                  onClick={() => setSelectedTrendKey(pt.key)}
                                  className={`${colClass} shrink-0 text-center text-[10px] leading-tight cursor-pointer ${
                                    isSelected
                                      ? 'text-slate-900 font-bold'
                                      : 'text-slate-500 font-semibold hover:text-slate-800'
                                  }`}
                                >
                                  {pt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </div>

          {/* Chart 2: Peak Hours in 1 Day (00:00 - 23:00 WIB) */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Distribusi Keramaian per Jam dalam 1 Hari (WIB)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Membandingkan jam paling ramai pelanggan berdasarkan{' '}
                  {data.summary.hourlyEligibleCount} transaksi bertanda waktu
                  jam akurat.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
                <div
                  className="inline-flex bg-slate-100 p-1 rounded-xl"
                  role="group"
                  aria-label="Tampilan jam grafik"
                >
                  <button
                    type="button"
                    aria-pressed={hourlyView === 'active'}
                    onClick={() => setHourlyView('active')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      hourlyView === 'active'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Jam Aktif Saja
                  </button>
                  <button
                    type="button"
                    aria-pressed={hourlyView === 'all'}
                    onClick={() => setHourlyView('all')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      hourlyView === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Semua 24 Jam
                  </button>
                </div>
                {inspectedHour && (
                  <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold tabular-nums">
                    Jam {inspectedHour.rangeLabel}: {inspectedHour.transactions}{' '}
                    trx · {inspectedHour.units} unit (
                    {formatRupiah(inspectedHour.revenue)})
                  </div>
                )}
              </div>
            </div>

            {data.summary.hourlyEligibleCount === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Data impor historis saat ini berformat rekap harian (tanpa jam
                transaksi). Pilih sumber <strong>Gabungan</strong> atau{' '}
                <strong>Kasir POS</strong> untuk melihat pola jam paling ramai.
              </div>
            ) : (
              (() => {
                const count = displayedHourlyBuckets.length;
                const isCompact = hourlyView === 'active';
                const colClass = isCompact
                  ? count <= 6
                    ? 'w-20 sm:w-24'
                    : count <= 12
                      ? 'w-14 sm:w-16'
                      : 'w-11 sm:w-12'
                  : 'w-9 sm:w-10';
                const barClass = isCompact
                  ? count <= 6
                    ? 'w-12 sm:w-14'
                    : count <= 12
                      ? 'w-9 sm:w-11'
                      : 'w-7 sm:w-8'
                  : 'w-6 sm:w-7';
                const gapClass = isCompact
                  ? count <= 6
                    ? 'gap-3.5'
                    : 'gap-2.5'
                  : 'gap-1';
                const yTicks = [1, 0.5, 0];
                const avgPct = Math.min(
                  96,
                  Math.max(4, Math.round((avgHourlyActiveVal / maxHourlyVal) * 100)),
                );

                return (
                  <div className="space-y-3">
                    {peakHourBucket && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">
                          Panduan Pemilik:{' '}
                        </strong>
                        Jam belanja paling padat berada pada{' '}
                        <strong className="text-emerald-700">
                          pukul {peakHourBucket.rangeLabel} WIB
                        </strong>{' '}
                        ({peakHourBucket.transactions} transaksi,{' '}
                        {peakHourBucket.sharePercent}% dari total harian).
                        Pastikan stok barang cepat laku dan kasir sudah siap
                        sebelum jam tersebut.
                      </div>
                    )}

                    <div className="flex items-stretch gap-2">
                      {/* Left Y-Axis */}
                      <div
                        aria-hidden="true"
                        className="w-11 sm:w-12 shrink-0 flex flex-col justify-between text-right pr-1.5 pt-6 pb-8 text-[10px] font-semibold text-slate-400 tabular-nums select-none"
                      >
                        {yTicks.map((ratio) => (
                          <span key={ratio}>
                            {formatCompactMetric(
                              metric,
                              Math.round(maxHourlyVal * ratio),
                            )}
                          </span>
                        ))}
                      </div>

                      <div className="flex-1 overflow-x-auto pb-1">
                        <div className="relative min-w-fit pt-6">
                          <div className="relative h-40 border-l border-b border-slate-300/90 px-3">
                            {yTicks.slice(0, 2).map((ratio) => (
                              <div
                                key={ratio}
                                aria-hidden="true"
                                className="absolute inset-x-0 border-t border-dashed border-slate-200 pointer-events-none"
                                style={{ bottom: `${ratio * 100}%` }}
                              />
                            ))}

                            {avgHourlyActiveVal > 0 && (
                              <div
                                aria-hidden="true"
                                className="absolute inset-x-0 border-t-2 border-dashed border-slate-500/70 pointer-events-none z-10"
                                style={{ bottom: `${avgPct}%` }}
                              >
                                <span className="absolute right-1 -top-5 px-1.5 py-0.5 rounded bg-slate-800 text-white text-[9px] font-bold tabular-nums">
                                  Rata-rata jam aktif:{' '}
                                  {formatCompactMetric(
                                    metric,
                                    Math.round(avgHourlyActiveVal),
                                  )}
                                </span>
                              </div>
                            )}

                            <div
                              className={`relative z-20 flex items-end justify-start h-full ${gapClass}`}
                            >
                              {displayedHourlyBuckets.map((hb, idx) => {
                                const val = metricOf(hb, metric);
                                const pct =
                                  val > 0
                                    ? Math.max(
                                        8,
                                        Math.round((val / maxHourlyVal) * 90),
                                      )
                                    : 2;
                                const level = getTrafficLevel(
                                  val,
                                  maxHourlyVal,
                                );
                                const isSelected =
                                  inspectedHour?.hour === hb.hour;
                                return (
                                  <button
                                    key={`${hourlyView}-${metric}-${hb.hour}`}
                                    type="button"
                                    onClick={() => setSelectedHour(hb.hour)}
                                    title={`Jam ${hb.rangeLabel}: ${hb.transactions} transaksi, ${hb.units} unit, ${formatRupiah(hb.revenue)}`}
                                    className={`${colClass} shrink-0 h-full flex flex-col justify-end items-center group cursor-pointer`}
                                  >
                                    <span className="text-[10px] font-bold text-slate-600 mb-1 tabular-nums">
                                      {val > 0
                                        ? formatCompactMetric(metric, val)
                                        : ''}
                                    </span>
                                    <div
                                      data-level={level}
                                      className={`${barClass} rounded-t-md transition-all bar-grow-y ${trafficBarClasses(level, isSelected)}`}
                                      style={{
                                        height: `${pct}%`,
                                        animationDelay: `${Math.min(idx * 20, 240)}ms`,
                                      }}
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div
                            className={`flex items-start justify-start px-3 pt-2 ${gapClass}`}
                          >
                            {displayedHourlyBuckets.map((hb) => {
                              const val = metricOf(hb, metric);
                              const level = getTrafficLevel(val, maxHourlyVal);
                              const isSelected =
                                inspectedHour?.hour === hb.hour;
                              return (
                                <button
                                  key={`hr-lbl-${hb.hour}`}
                                  type="button"
                                  onClick={() => setSelectedHour(hb.hour)}
                                  className={`${colClass} shrink-0 text-center text-[10px] tabular-nums cursor-pointer ${
                                    level === 'high' || isSelected
                                      ? 'text-emerald-700 font-black'
                                      : 'text-slate-500 font-semibold'
                                  }`}
                                >
                                  {isCompact
                                    ? `${String(hb.hour).padStart(2, '0')}:00`
                                    : String(hb.hour).padStart(2, '0')}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()
            )}

            <p className="text-[11px] text-slate-400">
              Catatan: Secara default menampilkan jam yang memiliki transaksi
              agar batang berdekatan dan mudah dibandingkan. Klik &ldquo;Semua
              24 Jam&rdquo; untuk melihat rentang penuh 00:00 sampai 23:00 WIB.
            </p>
          </div>

          {/* Chart 3 & Chart 4: Peak Day in 1 Week & Peak Week in 1 Month */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Peak Day of Week (Senin - Minggu) */}
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Hari Paling Ramai dalam 1 Minggu
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perbandingan keramaian penjualan dari Senin sampai Minggu.
                  </p>
                </div>
                {peakWeekday && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold shrink-0">
                    Puncak: {peakWeekday.dayName}
                  </span>
                )}
              </div>

              <div className="space-y-3 pt-1">
                {weekdayBuckets.map((day) => {
                  const val = metricOf(day, metric);
                  const pct =
                    val > 0
                      ? Math.max(4, Math.round((val / maxWeekdayVal) * 100))
                      : 0;
                  const share =
                    totalWeekdayVal > 0
                      ? Math.round((val / totalWeekdayVal) * 100)
                      : 0;
                  const level = getTrafficLevel(val, maxWeekdayVal);
                  const badge = trafficBadgeMeta(level);
                  return (
                    <div key={day.dayIndex} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 flex items-center gap-2">
                          <span>{day.dayName}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </span>
                        <span className="text-slate-700 font-bold tabular-nums">
                          {formatMetricValue(metric, val)}{' '}
                          <span className="text-slate-400 font-medium">
                            ({share}%)
                          </span>
                        </span>
                      </div>
                      <div className="relative w-full h-3.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          aria-hidden="true"
                          className="absolute inset-y-0 left-1/4 border-l border-white/70 z-10 pointer-events-none"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-y-0 left-1/2 border-l border-white/70 z-10 pointer-events-none"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-y-0 left-3/4 border-l border-white/70 z-10 pointer-events-none"
                        />
                        <div
                          data-level={level}
                          className={`h-full rounded-full transition-all duration-300 ${trafficProgressColor(level)}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {peakWeekday && (
                <p className="pt-2 border-t border-slate-100 text-[11px] text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">Arti grafik:</strong> Hari{' '}
                  <strong className="text-emerald-700">
                    {peakWeekday.dayName}
                  </strong>{' '}
                  menjadi hari belanja paling ramai
                  {quietestWeekday ? (
                    <>
                      , sedangkan{' '}
                      <strong className="text-rose-700">
                        {quietestWeekday.dayName}
                      </strong>{' '}
                      paling sepi (cocok untuk waktu restock atau stok opname)
                    </>
                  ) : null}
                  .
                </p>
              )}
            </div>

            {/* Peak Week of Month (Minggu 1 - Minggu 5) */}
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Minggu Paling Ramai dalam 1 Bulan
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perbandingan frekuensi penjualan Minggu ke-1 hingga Minggu
                    ke-5 setiap bulan.
                  </p>
                </div>
                {peakWom && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold shrink-0">
                    Puncak: {peakWom.label}
                  </span>
                )}
              </div>

              <div className="space-y-3 pt-1">
                {womBuckets.map((wom) => {
                  const val = metricOf(wom, metric);
                  const pct =
                    val > 0
                      ? Math.max(4, Math.round((val / maxWomVal) * 100))
                      : 0;
                  const share =
                    totalWomVal > 0 ? Math.round((val / totalWomVal) * 100) : 0;
                  const level = getTrafficLevel(val, maxWomVal);
                  const badge = trafficBadgeMeta(level);
                  return (
                    <div key={wom.weekOfMonth} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 flex items-center gap-2">
                          <span>
                            {wom.label}{' '}
                            <span className="text-slate-400 font-normal">
                              ({wom.dayRange})
                            </span>
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </span>
                        <span className="text-slate-700 font-bold tabular-nums">
                          {formatMetricValue(metric, val)}{' '}
                          <span className="text-slate-400 font-medium">
                            ({share}%)
                          </span>
                        </span>
                      </div>
                      <div className="relative w-full h-3.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          aria-hidden="true"
                          className="absolute inset-y-0 left-1/4 border-l border-white/70 z-10 pointer-events-none"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-y-0 left-1/2 border-l border-white/70 z-10 pointer-events-none"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-y-0 left-3/4 border-l border-white/70 z-10 pointer-events-none"
                        />
                        <div
                          data-level={level}
                          className={`h-full rounded-full transition-all duration-300 ${trafficProgressColor(level)}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {peakWom && (
                <p className="pt-2 border-t border-slate-100 text-[11px] text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">Arti grafik:</strong>{' '}
                  Belanja pelanggan memuncak di{' '}
                  <strong className="text-emerald-700">
                    {peakWom.label} ({peakWom.dayRange})
                  </strong>
                  {quietestWom ? (
                    <>
                      {' '}
                      dan paling landai pada{' '}
                      <strong className="text-rose-700">
                        {quietestWom.label} ({quietestWom.dayRange})
                      </strong>
                    </>
                  ) : null}
                  . Jadwalkan belanja kulakan besar sebelum periode puncak.
                </p>
              )}

              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                <span>
                  {isDeveloper ? (
                    <>
                      Total baris fitur ML tersedia:{' '}
                      <strong className="text-slate-800 tabular-nums">
                        {data.mlDataset.length} baris
                      </strong>
                    </>
                  ) : (
                    <>
                      Total data terhitung:{' '}
                      <strong className="text-slate-800 tabular-nums">
                        {data.summary.totalTransactions} transaksi ·{' '}
                        {data.summary.totalUnits.toLocaleString('id-ID')} unit
                      </strong>
                    </>
                  )}
                </span>
                <span>Zona waktu: {data.timezone}</span>
              </div>
            </div>
          </div>

          {/* Developer-Only Structured ML Feature Preview Table */}
          {isDeveloper && showMlPreviewTable && (
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pratinjau Fitur Dataset Temporal (Khusus Developer - Data
                  Science &amp; Machine Learning)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menampilkan maksimal 15 baris terbaru dari{' '}
                  {data.mlDataset.length} baris fitur terstruktur yang dapat
                  diekspor ke CSV untuk pelatihan model ML.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Tanggal</th>
                      <th className="py-2.5 px-3">Hari</th>
                      <th className="py-2.5 px-3 text-center">Minggu ke-</th>
                      <th className="py-2.5 px-3 text-center">Jam (WIB)</th>
                      <th className="py-2.5 px-3">Sumber</th>
                      <th className="py-2.5 px-3 text-right">Transaksi</th>
                      <th className="py-2.5 px-3 text-right">Unit</th>
                      <th className="py-2.5 px-3 text-right">Omzet (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {[...data.mlDataset]
                      .reverse()
                      .slice(0, 15)
                      .map((row, idx) => (
                        <tr
                          key={`${row.date}-${row.hour ?? 'na'}-${row.source}-${idx}`}
                        >
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            {row.date}
                          </td>
                          <td className="py-2.5 px-3 font-semibold">
                            {row.dayName}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            Minggu {row.weekOfMonth}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono">
                            {row.hour === null
                              ? 'Harian'
                              : `${String(row.hour).padStart(2, '0')}:00`}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                              {row.source}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums">
                            {row.transactions}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                            {row.units}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                            {formatRupiah(row.revenue)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
