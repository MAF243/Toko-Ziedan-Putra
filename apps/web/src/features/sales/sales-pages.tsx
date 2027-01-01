import { useEffect, useState } from 'react';
import {
  Link,
  useOutletContext,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import { ErrorNotice } from '../../components/feedback';
import { useIsMobile } from '../../components/use-is-mobile';
import { api } from '../../lib/api';
import { downloadCsv } from '../../lib/csv';
import { useBusinessList, tenantQueryKey } from '../business/data';
import type { SaleSummary, SaleDetailData } from './data';

export function SalesPage() {
  const org = useOutletContext<OrganizationContext>();
  const isMobile = useIsMobile();
  const [urlParams, setUrlParams] = useSearchParams();
  const initialRef = urlParams.get('search') ?? '';
  const [page, setPage] = useState(1),
    [resetKey, setResetKey] = useState(0),
    [filters, setFilters] = useState({
      storeId: '',
      reference: initialRef,
      from: '',
      to: '',
    }),
    [selectedSaleId, setSelectedSaleId] = useState<string>('');

  useEffect(() => {
    const q = urlParams.get('search') ?? '';
    setFilters((prev) =>
      prev.reference === q ? prev : { ...prev, reference: q },
    );
    setResetKey((k) => k + 1);
    setPage(1);
  }, [urlParams]);

  const params = new URLSearchParams({ page: String(page), pageSize: '25' });
  for (const key of ['storeId', 'reference', 'from'] as const)
    if (filters[key]) params.set(key, filters[key]);
  if (filters.to) params.set('to', filters.to + 'T23:59:59.999Z');

  const allowed = org.permissions.includes('sale.read');
  const list = useBusinessList<SaleSummary>(org.id, 'sales', params, allowed);
  const stores = useBusinessList<{ id: string; name: string }>(
    org.id,
    'stores',
    new URLSearchParams({ pageSize: '100' }),
    org.permissions.includes('store.read'),
  );
  const base = `/app/${org.slug}/sales`;

  const activeSale =
    list.data?.items.find((s) => s.id === selectedSaleId) ??
    list.data?.items[0];

  const currentDateLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  if (!allowed)
    return <h1 className="text-xl font-bold p-6">Akses tidak tersedia</h1>;

  function exportSalesCsv() {
    const items = list.data?.items ?? [];
    if (items.length === 0) return;
    downloadCsv(
      `${org.slug}-riwayat-penjualan.csv`,
      [
        'No. Referensi',
        'Tanggal & Waktu',
        'Toko',
        'Kasir / Petugas',
        'Jumlah Item',
        'Total',
        'Mata Uang',
        'Status',
      ],
      items.map((s) => [
        s.reference,
        new Date(s.soldAt).toLocaleString('id-ID'),
        s.storeNameSnapshot,
        s.actorNameSnapshot,
        s.itemCount,
        s.totalAmount,
        s.currencyCode || org.currencyCode,
        'Selesai',
      ]),
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-slate-400 block tracking-wide">
            Transaksi Kasir
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-0.5">
            Riwayat Penjualan
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Daftar nota kasir, total belanja, dan rincian barang terjual.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-500 hidden sm:block">
            {currentDateLabel}
          </span>
          {org.permissions.includes('sale.create') && (
            <Link
              className="bg-[#00897b] hover:bg-[#00796b] text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm shadow-[#00897b]/30 flex items-center gap-2 transition cursor-pointer"
              to={`/pos/${org.slug}`}
            >
              <span>+</span>
              <span>Buka Kasir (POS)</span>
            </Link>
          )}
        </div>
      </div>

      <ErrorNotice error={list.error} />

      {/* FILTER ROW */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
        <form
          key={resetKey}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const ref = String(f.get('reference') ?? '').trim();
            setFilters({
              storeId: String(f.get('storeId') ?? ''),
              reference: ref,
              from: String(f.get('from') ?? ''),
              to: String(f.get('to') ?? ''),
            });
            setUrlParams(ref ? { search: ref } : {}, { replace: true });
            setPage(1);
          }}
        >
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Toko
            </label>
            <select
              name="storeId"
              defaultValue={filters.storeId}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <option value="">Semua Toko</option>
              {stores.data?.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Dari Tanggal
            </label>
            <input
              type="date"
              name="from"
              defaultValue={filters.from}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Sampai Tanggal
            </label>
            <input
              type="date"
              name="to"
              defaultValue={filters.to}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              No. Referensi
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                name="reference"
                maxLength={38}
                defaultValue={filters.reference}
                placeholder="Cari no. transaksi…"
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 px-3 py-2 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer"
            >
              Terapkan
            </button>
            <button
              type="button"
              onClick={() => {
                setFilters({ storeId: '', reference: '', from: '', to: '' });
                setUrlParams({}, { replace: true });
                setResetKey((k) => k + 1);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold transition cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div>
            <button
              type="button"
              disabled={!list.data?.items.length}
              onClick={exportSalesCsv}
              className="w-full px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Ekspor CSV</span>
            </button>
          </div>
        </form>
      </div>

      {/* SPLIT LAYOUT: Left Daftar Penjualan & Right Detail Penjualan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Daftar Penjualan Table */}
        <div className="lg:col-span-8 bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#00897b] flex items-center justify-center font-bold">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <line x1="18" y1="20" x2="18" y2="10" />
                    <line x1="12" y1="20" x2="12" y2="4" />
                    <line x1="6" y1="20" x2="6" y2="14" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Daftar Penjualan
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Menampilkan {list.data?.items.length ?? 0} dari{' '}
                    {list.data?.total ?? 0} transaksi
                  </p>
                </div>
              </div>
            </div>

            {isMobile ? (
              <div className="space-y-2.5">
                {list.data?.items.map((s) => {
                  const isSelected = selectedSaleId
                    ? selectedSaleId === s.id
                    : s === activeSale;
                  return (
                    <div
                      key={s.id}
                      onClick={() => setSelectedSaleId(s.id)}
                      className={`p-3.5 rounded-2xl border transition cursor-pointer space-y-2 ${
                        isSelected
                          ? 'bg-emerald-50/50 border-emerald-300 shadow-2xs'
                          : 'bg-slate-50/60 border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            to={base + '/' + s.id}
                            className="font-black text-sm text-sky-700 hover:underline block font-mono"
                          >
                            {s.reference}
                          </Link>
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            {new Date(s.soldAt).toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}{' '}
                            ·{' '}
                            {new Date(s.soldAt).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 shrink-0">
                          Selesai
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 text-xs">
                        <span className="text-slate-600 truncate">
                          {s.actorNameSnapshot} · {s.itemCount} item
                        </span>
                        <strong className="font-black text-sm text-slate-900 tabular-nums shrink-0">
                          {s.currencyCode || 'Rp'}{' '}
                          {Number(s.totalAmount || 0).toLocaleString('id-ID')}
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">No. Referensi</th>
                    <th className="py-2.5 px-3">Tanggal &amp; Waktu</th>
                    <th className="py-2.5 px-3">Toko</th>
                    <th className="py-2.5 px-3">Kasir / Petugas</th>
                    <th className="py-2.5 px-3 text-center">Jumlah Item</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {list.data?.items.map((s) => {
                    const isSelected = selectedSaleId
                      ? selectedSaleId === s.id
                      : s === activeSale;
                    return (
                      <tr
                        key={s.id}
                        onClick={() => setSelectedSaleId(s.id)}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? 'bg-emerald-50/40 font-semibold'
                            : 'hover:bg-slate-50/60'
                        }`}
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-3 h-3 rounded-full border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'border-[#00897b] bg-[#00897b]'
                                  : 'border-slate-300'
                              }`}
                            >
                              {isSelected && (
                                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              )}
                            </span>
                            <Link
                              to={base + '/' + s.id}
                              className="font-bold text-sky-600 hover:underline"
                            >
                              {s.reference}
                            </Link>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                          {new Date(s.soldAt).toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          <span className="text-[10px] text-slate-400">
                            {new Date(s.soldAt).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600 font-medium">
                          {s.storeNameSnapshot}
                        </td>
                        <td className="py-3 px-3 text-slate-700 font-medium">
                          {s.actorNameSnapshot}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-900">
                          {s.itemCount}
                        </td>
                        <td className="py-3 px-3 text-right font-black text-slate-900">
                          {s.currencyCode || 'Rp'}{' '}
                          {Number(s.totalAmount || 0).toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                            Selesai
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </div>

          <div className="pt-4 mt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              Menampilkan 1 - {list.data?.items.length ?? 0} dari{' '}
              {list.data?.total ?? 0} transaksi
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="px-2 py-1 border border-slate-200 rounded text-slate-600 disabled:opacity-40"
              >
                ‹
              </button>
              <span className="px-2 py-1 bg-[#00897b] text-white rounded font-bold">
                {page}
              </span>
              <button
                disabled={(list.data?.total ?? 0) <= page * 25}
                onClick={() => setPage(page + 1)}
                className="px-2 py-1 border border-slate-200 rounded text-slate-600 disabled:opacity-40"
              >
                ›
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Detail Penjualan matching Riwayat Penjualan.png */}
        <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div className="space-y-5">
            {activeSale ? (
              <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#00897b] flex items-center justify-center font-bold">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    Detail Penjualan
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                  Selesai
                </span>
              </div>

              <div>
                <h2 className="text-xl font-black text-slate-900">
                  {activeSale.reference}
                </h2>
                <span className="text-xs text-slate-400 block mt-0.5">
                  {new Date(activeSale.soldAt).toLocaleString('id-ID')}
                </span>
              </div>

              <div className="space-y-3 text-xs divide-y divide-slate-100 text-slate-700">
                <div className="flex items-center justify-between pt-2">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                      <line x1="8" y1="21" x2="16" y2="21" />
                      <line x1="12" y1="17" x2="12" y2="21" />
                    </svg>
                    <span>Toko</span>
                  </span>
                  <strong className="text-slate-800">
                    {activeSale.storeNameSnapshot}
                  </strong>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    <span>Kasir / Petugas</span>
                  </span>
                  <strong className="text-slate-800">
                    {activeSale.actorNameSnapshot}
                  </strong>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-slate-400 flex items-center gap-1.5">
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
                    <span>Tanggal &amp; Waktu</span>
                  </span>
                  <strong className="text-slate-800">
                    {new Date(activeSale.soldAt).toLocaleString('id-ID')}
                  </strong>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-slate-400 font-medium">
                    Metode Pembayaran
                  </span>
                  <strong className="text-slate-800">
                    {activeSale.paymentMethod === 'NON_CASH'
                      ? 'QRIS / Transfer'
                      : 'Tunai (Cash)'}
                  </strong>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-slate-400 font-medium">
                    Jumlah Item
                  </span>
                  <strong className="text-slate-800">
                    {activeSale.itemCount} item
                  </strong>
                </div>

                <div className="flex items-center justify-between pt-3">
                  <span className="text-slate-500 font-bold">
                    Total Pembayaran
                  </span>
                  <strong className="text-xl font-black text-slate-900">
                    {activeSale.currencyCode || 'Rp'}{' '}
                    {Number(activeSale.totalAmount || 0).toLocaleString('id-ID')}
                  </strong>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2.5">
                  Rincian Transaksi Terpilih
                </h4>
                <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 text-xs space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Cabang Penjualan:</span>
                    <strong className="text-slate-800">
                      {activeSale.storeNameSnapshot}
                    </strong>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Waktu Transaksi:</span>
                    <span className="text-slate-700">
                      {new Date(activeSale.soldAt).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Status Catatan:</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                      Tersimpan Permanen
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 text-right">
                    <Link
                      to={`${base}/${activeSale.id}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#00897b] hover:underline"
                    >
                      <span>Buka Faktur &amp; Rincian Produk</span>
                      <span>→</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 my-auto">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
              </div>
              <p className="font-semibold text-slate-600 mb-1">
                Pilih Transaksi
              </p>
              <p className="text-[11px] text-slate-400">
                Klik salah satu baris transaksi pada tabel untuk melihat detail
                faktur dan rincian produk.
              </p>
            </div>
          )}

            {/* Informational Alert Box */}
            <div className="p-3 bg-sky-50 border border-sky-100 rounded-xl text-sky-800 text-[11.5px] flex items-center gap-2">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-sky-600 shrink-0">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              <span>
                Data penjualan tersimpan permanen di riwayat toko dan tidak dapat diubah sepihak.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SaleDetail() {
  const org = useOutletContext<OrganizationContext>(),
    { saleId } = useParams();
  const allowed = org.permissions.includes('sale.read');
  const detail = useQuery({
    queryKey: tenantQueryKey(org.id, 'sales', saleId ?? ''),
    queryFn: ({ signal }) =>
      api<SaleDetailData>(
        `/organizations/${org.id}/sales/${saleId}`,
        'GET',
        undefined,
        signal,
      ),
    enabled: allowed && !!saleId,
    retry: false,
  });

  if (!allowed)
    return <h1 className="text-xl font-bold p-6">Akses tidak tersedia</h1>;
  const sale = detail.data;

  return (
    <div className="space-y-6">
      <Link
        to={`/app/${org.slug}/sales`}
        className="text-xs font-bold text-[#00897b] hover:underline flex items-center gap-1"
      >
        <span>←</span>
        <span>Kembali ke penjualan</span>
      </Link>

      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-100 shadow-sm max-w-3xl space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Detail Penjualan
            </span>
            <h1 className="text-2xl font-black text-slate-900 mt-1">
              {sale?.reference ?? 'Transaksi'}
            </h1>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
            Tercatat
          </span>
        </div>

        <ErrorNotice error={detail.error} />

        {detail.isPending && (
          <p role="status" className="text-xs text-slate-500">
            Memuat transaksi…
          </p>
        )}

        {sale && (
          <>
            <div
              className="p-3.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-800 text-xs flex items-center gap-2"
              role="status"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-emerald-600 shrink-0">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>
                Tercatat. Stok telah dikurangi. Transaksi ini tidak dapat diubah
                atau dihapus.
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-2xl border border-slate-100 text-xs">
              <div>
                <span className="text-slate-400 block font-semibold">Toko</span>
                <strong className="text-slate-800 block mt-0.5">
                  {sale.storeNameSnapshot}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold">
                  Waktu
                </span>
                <strong className="text-slate-800 block mt-0.5">
                  {new Date(sale.soldAt).toLocaleString('id-ID')}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold">
                  Kasir
                </span>
                <strong className="text-slate-800 block mt-0.5">
                  {sale.actorNameSnapshot}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold">
                  Metode Bayar
                </span>
                <strong className="text-slate-800 block mt-0.5">
                  {sale.paymentMethod === 'NON_CASH'
                    ? 'QRIS / Transfer'
                    : 'Tunai (Cash)'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold">
                  Uang Diterima / Kembalian
                </span>
                <strong className="text-slate-800 block mt-0.5 tabular-nums">
                  {sale.cashPaid
                    ? `Rp ${Number(sale.cashPaid).toLocaleString('id-ID')} / Rp ${Number(sale.changeAmount ?? 0).toLocaleString('id-ID')}`
                    : 'Tercatat sebelum fitur kasir'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold">
                  Total
                </span>
                <strong className="text-emerald-700 block mt-0.5 text-sm font-black tabular-nums">
                  Rp {Number(sale.totalAmount).toLocaleString('id-ID')}
                </strong>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-3">
                Rincian Produk
              </h3>
              <div className="border border-slate-200/80 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
                    <tr>
                      <th className="py-2.5 px-3">Produk / SKU</th>
                      <th className="py-2.5 px-3 text-center">Jumlah</th>
                      <th className="py-2.5 px-3 text-right">Harga Satuan</th>
                      <th className="py-2.5 px-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {sale.items.map((it) => {
                      const soldQty = it.soldQuantity ?? it.quantity;
                      const conv = it.conversionQty ?? 1;
                      return (
                        <tr key={it.id}>
                          <td className="py-3 px-3">
                            <strong className="font-bold text-slate-900 block">
                              {it.nameSnapshot}
                            </strong>
                            <span className="text-[10px] text-slate-400 block">
                              {it.skuSnapshot}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="font-bold text-slate-900 block tabular-nums">
                              {soldQty} {it.unitSnapshot}
                            </span>
                            {conv > 1 && (
                              <span className="text-[10px] text-slate-500 block tabular-nums">
                                Potong stok: {it.quantity} unit dasar
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {sale.currencyCode} {it.unitPrice}
                          </td>
                          <td className="py-3 px-3 text-right font-black tabular-nums">
                            {sale.currencyCode} {it.lineTotal}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
