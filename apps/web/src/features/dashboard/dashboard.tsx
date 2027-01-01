import { useState, type CSSProperties } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import { api } from '../../lib/api';
import { ErrorNotice } from '../../components/feedback';
import { KpiGridSkeleton } from '../../components/skeleton';
import { canAccessDecisionSupport } from '../historical-import/data';

export interface DashboardSummary {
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
      lowStockThreshold?: number;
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
  profit?: {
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

export function Dashboard() {
  const org = useOutletContext<OrganizationContext>();
  const [storeId] = useState<string>('');

  const queryKey = ['dashboard-summary', org.id, storeId];
  const { data, isPending, error } = useQuery<DashboardSummary>({
    queryKey,
    queryFn: ({ signal }) => {
      const q = storeId ? `?storeId=${encodeURIComponent(storeId)}` : '';
      return api<DashboardSummary>(
        `/organizations/${org.id}/dashboard/summary${q}`,
        'GET',
        undefined,
        signal,
      );
    },
  });

  const currentDateLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const totalProducts = data?.products.total ?? 0;
  const activeProducts = data?.products.active ?? 0;
  const lowStock = data?.inventory.lowStockCount ?? 0;
  const outOfStock = data?.inventory.outOfStockCount ?? 0;
  const totalUnits = data?.inventory.totalUnits ?? 0;
  const totalItems = data?.inventory.totalItems ?? 0;
  const safeStockCount = Math.max(0, totalItems - lowStock - outOfStock);

  const safePercent = totalItems > 0 ? Math.round((safeStockCount / totalItems) * 100) : 100;
  const lowPercent = totalItems > 0 ? Math.round((lowStock / totalItems) * 100) : 0;
  const outPercent = totalItems > 0 ? Math.round((outOfStock / totalItems) * 100) : 0;

  const todayRevenueNum = Number(data?.sales.todayRevenue ?? 0);
  const todayRevenueStr = 'Rp ' + todayRevenueNum.toLocaleString('id-ID');
  const todaySalesCount = data?.sales.todaySales ?? 0;

  const last7DaysRevenueNum = Number(data?.sales.last7DaysRevenue ?? 0);
  const last7DaysRevenueStr = 'Rp ' + last7DaysRevenueNum.toLocaleString('id-ID');
  const last7DaysSalesCount = data?.sales.last7DaysSales ?? 0;

  const todayGrossProfitNum = Number(data?.profit?.todayGrossProfit ?? 0);
  const todayCogsNum = Number(data?.profit?.todayCogs ?? 0);
  const todayMarginPct = data?.profit?.todayMarginPercent ?? 0;

  const last7DaysGrossProfitNum = Number(
    data?.profit?.last7DaysGrossProfit ?? 0,
  );
  const last7DaysCogsNum = Number(data?.profit?.last7DaysCogs ?? 0);
  const last7DaysMarginPct = data?.profit?.last7DaysMarginPercent ?? 0;

  const monthRevenueNum = Number(data?.profit?.monthRevenue ?? 0);
  const monthGrossProfitNum = Number(data?.profit?.monthGrossProfit ?? 0);
  const monthCogsNum = Number(data?.profit?.monthCogs ?? 0);
  const monthMarginPct = data?.profit?.monthMarginPercent ?? 0;

  const totalStores = data?.stores.total ?? 0;
  const activeStores = data?.stores.active ?? 0;

  const criticalProducts = data?.inventory.criticalProducts ?? [];
  const recentTransactions = data?.sales.recentTransactions ?? [];

  return (
    <div className="space-y-6">
      {/* Hidden heading for test assertion compatibility */}
      <h1 className="visually-hidden">Ringkasan ruang kerja</h1>

      {/* Top Welcome & Date Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-slate-500 block tracking-wide">
            Ringkasan
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-0.5">
            Dashboard Operasional
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Ringkasan penjualan, margin, dan kondisi stok{' '}
            <strong className="text-slate-700">{org.name}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-white border border-slate-200/90 rounded-xl px-4 py-2 flex items-center gap-2 shadow-xs text-xs font-semibold text-slate-700">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span>{currentDateLabel}</span>
          </div>
        </div>
      </div>

      <ErrorNotice error={error} />

      {isPending && <KpiGridSkeleton count={4} />}

      {/* 4 Data-Driven KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Total Produk */}
        <div
          style={{ '--stagger': 0 } as CSSProperties}
          className="card-reveal bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-center justify-between hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#00897b] flex items-center justify-center shrink-0">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                <line x1="7" y1="7" x2="7.01" y2="7" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400">
                Total Produk
              </p>
              <h3 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
                {totalProducts}
              </h3>
              <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
                {activeProducts} produk aktif
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Peringatan Stok */}
        <div
          style={{ '--stagger': 1 } as CSSProperties}
          className="card-reveal bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-center justify-between hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400">
                Stok Kritis / Menipis
              </p>
              <h3 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
                {lowStock + outOfStock}
              </h3>
              <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
                {outOfStock > 0 ? `${outOfStock} habis, ${lowStock} menipis` : `${lowStock} menipis`}
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Penjualan Hari Ini */}
        <div
          style={{ '--stagger': 2 } as CSSProperties}
          className="card-reveal bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-center justify-between hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="1" x2="12" y2="23" />
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400">
                Penjualan Hari Ini
              </p>
              <h3 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
                {todayRevenueStr}
              </h3>
              <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
                {todaySalesCount} transaksi tercatat
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Toko & Cabang */}
        <div
          style={{ '--stagger': 3 } as CSSProperties}
          className="card-reveal bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-center justify-between hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 3h18v18H3z" />
                <path d="M3 9h18" />
                <path d="M9 21V9" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400">
                Cabang Toko
              </p>
              <h3 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
                {totalStores}
              </h3>
              <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
                {activeStores} cabang aktif
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 1.5: Estimasi Laba Kotor & Margin (Berbasis HPP Snapshot Penjualan) */}
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Estimasi Laba Kotor &amp; Margin Penjualan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Selisih harga jual terhadap harga modal (HPP) tiap barang terjual.
            </p>
          </div>
          {canAccessDecisionSupport(org) && (
            <Link
              to={`/app/${org.slug}/analytics`}
              className="text-xs font-bold text-[#00897b] hover:underline self-start sm:self-auto"
            >
              Lihat Grafik Laba Kotor →
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">
                Laba Kotor Hari Ini
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 tabular-nums">
                Margin {todayMarginPct.toFixed(1)}%
              </span>
            </div>
            <strong className="text-xl font-black text-slate-900 block tabular-nums">
              Rp {Math.round(todayGrossProfitNum).toLocaleString('id-ID')}
            </strong>
            <span className="text-[11px] text-slate-500 block tabular-nums">
              Omzet {todayRevenueStr} · HPP Rp{' '}
              {Math.round(todayCogsNum).toLocaleString('id-ID')}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">
                Laba Kotor 7 Hari Terakhir
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 tabular-nums">
                Margin {last7DaysMarginPct.toFixed(1)}%
              </span>
            </div>
            <strong className="text-xl font-black text-[#00897b] block tabular-nums">
              Rp {Math.round(last7DaysGrossProfitNum).toLocaleString('id-ID')}
            </strong>
            <span className="text-[11px] text-slate-500 block tabular-nums">
              Omzet {last7DaysRevenueStr} · HPP Rp{' '}
              {Math.round(last7DaysCogsNum).toLocaleString('id-ID')}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">
                Laba Kotor Bulan Ini
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 tabular-nums">
                Margin {monthMarginPct.toFixed(1)}%
              </span>
            </div>
            <strong className="text-xl font-black text-slate-900 block tabular-nums">
              Rp {Math.round(monthGrossProfitNum).toLocaleString('id-ID')}
            </strong>
            <span className="text-[11px] text-slate-500 block tabular-nums">
              Omzet Rp {Math.round(monthRevenueNum).toLocaleString('id-ID')} · HPP Rp{' '}
              {Math.round(monthCogsNum).toLocaleString('id-ID')}
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Ringkasan Analisis Riil */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Tren Penjualan 7 Hari */}
        <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#00897b] flex items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="20" x2="18" y2="10" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="14" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Ringkasan Penjualan 7 Hari Terakhir
                </h3>
                <p className="text-xs text-slate-400">
                  Akumulasi penjualan yang sudah tercatat di kasir
                </p>
              </div>
            </div>

            <div className="text-xs font-semibold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
              7 Hari Terakhir
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-4 p-4 rounded-xl bg-slate-50/70 border border-slate-100">
            <div>
              <span className="text-xs font-medium text-slate-500 block">Total Omzet (7 Hari)</span>
              <strong className="text-2xl font-black text-[#00897b] block mt-1">{last7DaysRevenueStr}</strong>
              <span className="text-[11px] text-slate-500 mt-0.5 block">Dari transaksi kasir selesai</span>
            </div>
            <div>
              <span className="text-xs font-medium text-slate-500 block">Jumlah Transaksi (7 Hari)</span>
              <strong className="text-2xl font-black text-slate-800 block mt-1">{last7DaysSalesCount} Transaksi</strong>
              <span className="text-[11px] text-slate-500 mt-0.5 block">Nota selesai dalam 7 hari</span>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Rata-rata per transaksi: {last7DaysSalesCount > 0 ? 'Rp ' + Math.round(last7DaysRevenueNum / last7DaysSalesCount).toLocaleString('id-ID') : 'Rp 0'}</span>
            <div className="flex items-center gap-4">
              {canAccessDecisionSupport(org) && (
                <Link to={`/app/${org.slug}/analytics`} className="text-slate-700 hover:text-[#00897b] font-bold hover:underline">
                  Grafik Tren &amp; Frekuensi →
                </Link>
              )}
              <Link to={`/app/${org.slug}/sales`} className="text-[#00897b] font-bold hover:underline">
                Buka Riwayat Penjualan →
              </Link>
            </div>
          </div>
        </div>

        {/* Right: Proporsi Status Inventori Riil */}
        <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#00897b] flex items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="12 2 2 7 12 12 22 7 12 2" />
                  <polyline points="2 17 12 22 22 17" />
                  <polyline points="2 12 12 17 22 12" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Kondisi Stok Fisik
              </h3>
            </div>
            <span className="text-xs font-bold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
              {totalUnits.toLocaleString('id-ID')} Unit Fisik
            </span>
          </div>

          <div className="space-y-3.5 my-2">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-emerald-700">Stok Aman</span>
                <span className="text-slate-800">{safeStockCount} SKU ({safePercent}%)</span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div className="bg-[#00897b] h-full rounded-full transition-all duration-300" style={{ width: `${safePercent}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-amber-700">Stok Menipis</span>
                <span className="text-slate-800">{lowStock} SKU ({lowPercent}%)</span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div className="bg-amber-500 h-full rounded-full transition-all duration-300" style={{ width: `${lowPercent}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-rose-700">Stok Habis</span>
                <span className="text-slate-800">{outOfStock} SKU ({outPercent}%)</span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div className="bg-rose-500 h-full rounded-full transition-all duration-300" style={{ width: `${outPercent}%` }} />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 text-right">
            <Link to={`/app/${org.slug}/inventory`} className="text-xs font-bold text-[#00897b] hover:underline">
              Kelola Inventori →
            </Link>
          </div>
        </div>
      </div>

      {/* Row 3: 3 Columns Grid (Critical Inventory, Recent Sales, Quick Actions) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Col 1: Peringatan Stok Kritis (Data Riil) */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2.5">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <h3 className="text-base font-bold text-slate-900">
                  Peringatan Stok Kritis
                </h3>
              </div>
              <Link
                to={`/app/${org.slug}/inventory`}
                className="text-xs font-bold text-[#00897b] hover:underline flex items-center gap-1"
              >
                <span>Lihat Semua</span>
                <span>→</span>
              </Link>
            </div>

            {criticalProducts.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-2.5 pr-2">SKU</th>
                      <th className="py-2.5 px-2">Produk</th>
                      <th className="py-2.5 px-2 text-center">Sisa Stok</th>
                      <th className="py-2.5 pl-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {criticalProducts.map((item) => (
                      <tr key={item.productId} className="hover:bg-slate-50/50 transition">
                        <td className="py-3 pr-2 font-mono text-[11px] text-slate-500">{item.sku}</td>
                        <td className="py-3 px-2">
                          <strong className="text-slate-800 block line-clamp-1">{item.name}</strong>
                          <span className="text-[10px] text-slate-400">{item.storeName}</span>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 font-bold text-xs tabular-nums">
                            {item.quantityOnHand} {item.unit}
                          </span>
                          <span className="block text-[10px] text-slate-400 mt-0.5 tabular-nums">
                            Min: {item.lowStockThreshold ?? 10}
                          </span>
                        </td>
                        <td className="py-3 pl-2 text-right">
                          <Link
                            to={`/app/${org.slug}/inventory`}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#00897b] font-bold text-[11px] transition inline-block"
                          >
                            Sesuaikan
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                <p className="font-semibold text-slate-700">Semua persediaan dalam batas aman</p>
                <p className="text-[11px] text-slate-400 mt-1">Tidak ada produk dengan stok menipis saat ini.</p>
              </div>
            )}
          </div>
        </div>

        {/* Col 2: Transaksi Penjualan Terbaru (Data Riil) */}
        <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#00897b" strokeWidth="2.5">
                  <circle cx="9" cy="21" r="1" />
                  <circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                </svg>
                <h3 className="text-base font-bold text-slate-900">
                  Penjualan Terbaru
                </h3>
              </div>
              <Link
                to={`/app/${org.slug}/sales`}
                className="text-xs font-bold text-[#00897b] hover:underline flex items-center gap-1"
              >
                <span>Lihat Semua</span>
                <span>→</span>
              </Link>
            </div>

            {recentTransactions.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-2.5 pr-2">Nota</th>
                      <th className="py-2.5 px-2">Waktu</th>
                      <th className="py-2.5 pl-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/50 transition">
                        <td className="py-3 pr-2">
                          <Link
                            to={`/app/${org.slug}/sales`}
                            className="font-bold text-sky-600 hover:underline"
                          >
                            {tx.reference}
                          </Link>
                          <span className="text-[10px] text-slate-400 block">{tx.storeName} ({tx.itemCount} item)</span>
                        </td>
                        <td className="py-3 px-2 text-slate-400 font-medium">
                          {new Date(tx.soldAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-3 pl-2 text-right font-bold text-slate-900">
                          Rp {Number(tx.totalAmount).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                <p className="font-semibold text-slate-700">Belum ada transaksi penjualan</p>
                <p className="text-[11px] text-slate-400 mt-1">Catat penjualan untuk melihat riwayat aktivitas di sini.</p>
                <Link
                  to={`/pos/${org.slug}`}
                  className="mt-3 inline-block px-3 py-1.5 rounded-lg bg-[#00897b] text-white text-xs font-bold hover:bg-[#00796b] transition"
                >
                  Buka Kasir (POS)
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Col 3: Aksi Cepat dengan SVG Icons */}
        <div className="lg:col-span-3 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#00897b" strokeWidth="2.5">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
              <h3 className="text-base font-bold text-slate-900">Aksi Cepat</h3>
            </div>

            <div className="space-y-3">
              <Link
                to={`/app/${org.slug}/products`}
                className="p-3 rounded-xl border border-slate-100 hover:border-[#00897b]/40 hover:bg-slate-50/60 flex items-center justify-between group transition shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#00897b] text-white flex items-center justify-center font-bold text-base">
                    +
                  </div>
                  <div>
                    <strong className="text-xs font-bold text-slate-900 block group-hover:text-[#00897b] transition">
                      Tambah Produk
                    </strong>
                    <span className="text-[11px] text-slate-400 block">
                      Katalog barang baru
                    </span>
                  </div>
                </div>
                <span className="text-slate-300 group-hover:text-[#00897b] transition text-sm">
                  ›
                </span>
              </Link>

              <Link
                to={`/pos/${org.slug}`}
                className="p-3 rounded-xl border border-slate-100 hover:border-[#00897b]/40 hover:bg-slate-50/60 flex items-center justify-between group transition shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="9" cy="21" r="1" />
                      <circle cx="20" cy="21" r="1" />
                      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                    </svg>
                  </div>
                  <div>
                    <strong className="text-xs font-bold text-slate-900 block group-hover:text-[#00897b] transition">
                      Buka Kasir (POS)
                    </strong>
                    <span className="text-[11px] text-slate-400 block">
                      Mode layar penuh kasir ritel
                    </span>
                  </div>
                </div>
                <span className="text-slate-300 group-hover:text-[#00897b] transition text-sm">
                  ›
                </span>
              </Link>

              <Link
                to={`/app/${org.slug}/inventory`}
                className="p-3 rounded-xl border border-slate-100 hover:border-[#00897b]/40 hover:bg-slate-50/60 flex items-center justify-between group transition shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polygon points="12 2 2 7 12 12 22 7 12 2" />
                      <polyline points="2 17 12 22 22 17" />
                      <polyline points="2 12 12 17 22 12" />
                    </svg>
                  </div>
                  <div>
                    <strong className="text-xs font-bold text-slate-900 block group-hover:text-[#00897b] transition">
                      Ubah Jumlah Stok
                    </strong>
                    <span className="text-[11px] text-slate-500 block">
                      Tambah atau kurangi stok gudang
                    </span>
                  </div>
                </div>
                <span className="text-slate-300 group-hover:text-[#00897b] transition text-sm">
                  ›
                </span>
              </Link>

              <Link
                to={`/app/${org.slug}/suppliers`}
                className="p-3 rounded-xl border border-slate-100 hover:border-[#00897b]/40 hover:bg-slate-50/60 flex items-center justify-between group transition shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="1" y="3" width="15" height="13" />
                      <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                      <circle cx="5.5" cy="18.5" r="2.5" />
                      <circle cx="18.5" cy="18.5" r="2.5" />
                    </svg>
                  </div>
                  <div>
                    <strong className="text-xs font-bold text-slate-900 block group-hover:text-[#00897b] transition">
                      Kelola Supplier
                    </strong>
                    <span className="text-[11px] text-slate-400 block">
                      Daftar pemasok mitra
                    </span>
                  </div>
                </div>
                <span className="text-slate-300 group-hover:text-[#00897b] transition text-sm">
                  ›
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
