import { useEffect, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import type { OrganizationContext } from '../../app/shell';
import { ErrorNotice } from '../../components/feedback';
import { useBusinessList, type Movement } from './data';
import { Pagination, RelationSelect } from './components';

const labels: Record<string, string> = {
  OPENING: 'Stok Awal',
  ADJUSTMENT_IN: 'Stok Masuk',
  ADJUSTMENT_OUT: 'Stok Keluar',
  SALE_OUT: 'Penjualan',
};

export function MovementsPage() {
  const org = useOutletContext<OrganizationContext>();
  const [urlParams, setUrlParams] = useSearchParams();
  const initialSearch = urlParams.get('search') ?? '';
  const [page, setPage] = useState(1);
  const [resetKey, setResetKey] = useState(0);
  const [filters, setFilters] = useState({
    search: initialSearch,
    from: '',
    to: '',
    storeId: '',
    productId: '',
    movementType: '',
  });

  useEffect(() => {
    const q = urlParams.get('search') ?? '';
    setFilters((prev) => (prev.search === q ? prev : { ...prev, search: q }));
    setResetKey((k) => k + 1);
    setPage(1);
  }, [urlParams]);

  const params = new URLSearchParams({
    page: String(page),
    pageSize: '25',
    search: filters.search,
  });
  if (filters.from) params.set('from', filters.from);
  for (const key of ['storeId', 'productId', 'movementType'] as const) {
    if (filters[key]) params.set(key, filters[key]);
  }
  if (filters.to) params.set('to', filters.to + 'T23:59:59.999Z');

  const read = org.permissions.includes('stock_movement.read');
  const list = useBusinessList<Movement>(
    org.id,
    'stock-movements',
    params,
    read,
  );

  if (!read) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center max-w-lg mx-auto mt-12">
        <h1 className="text-xl font-bold text-slate-800">Akses tidak tersedia</h1>
        <p className="text-sm text-slate-500 mt-2">
          Anda tidak memiliki izin untuk membaca riwayat pergerakan stok.
        </p>
      </div>
    );
  }

  const items = list.data?.items ?? [];
  const totalCount = list.data?.total ?? 0;
  const inCount = items.filter((m) => m.quantityDelta > 0).length;
  const outCount = items.filter((m) => m.quantityDelta < 0).length;

  const currentDateLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  function handleFilterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setFilters({
      search: String(form.get('search') ?? ''),
      from: String(form.get('from') ?? ''),
      to: String(form.get('to') ?? ''),
      storeId: String(form.get('storeId') ?? ''),
      productId: String(form.get('productId') ?? ''),
      movementType: String(form.get('movementType') ?? ''),
    });
    setPage(1);
  }

  function handleReset() {
    setFilters({
      search: '',
      from: '',
      to: '',
      storeId: '',
      productId: '',
      movementType: '',
    });
    setUrlParams({}, { replace: true });
    setResetKey((k) => k + 1);
    setPage(1);
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <span>Inventori</span>
        <span>›</span>
        <span className="text-[#00897b] font-bold">Pergerakan Stok</span>
      </div>

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Pergerakan Stok
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Riwayat keluar-masuk barang tersimpan permanen. Koreksi jumlah stok
            dilakukan melalui penyesuaian baru.
          </p>
        </div>

        <span className="text-xs font-medium text-slate-500 hidden sm:block">
          {currentDateLabel}
        </span>
      </div>

      {/* 3 Honest Metric Cards (Removed invented "Integritas Audit: 100%" filler card) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#00897b] flex items-center justify-center shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="17 1 21 5 17 9" />
              <path d="M3 11V9a4 4 0 0 1 4-4h14" />
              <polyline points="7 23 3 19 7 15" />
              <path d="M21 13v2a4 4 0 0 1-4 4H3" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 block">Total Catatan</span>
            <strong className="text-2xl font-black text-slate-900 block mt-0.5 tabular-nums">
              {totalCount}
            </strong>
            <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
              Riwayat perubahan stok
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="5 12 12 5 19 12" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 block">Stok Masuk (+)</span>
            <strong className="text-2xl font-black text-slate-900 block mt-0.5 tabular-nums">
              {inCount}
            </strong>
            <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
              Penambahan / stok awal di halaman ini
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19" />
              <polyline points="19 12 12 19 5 12" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 block">Stok Keluar (-)</span>
            <strong className="text-2xl font-black text-slate-900 block mt-0.5 tabular-nums">
              {outCount}
            </strong>
            <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
              Penjualan / pengurangan di halaman ini
            </span>
          </div>
        </div>
      </div>

      <ErrorNotice error={list.error} />

      {/* Filter Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#00897b" strokeWidth="2">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Filter Pencarian Mutasi
            </h2>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
          >
            Reset filter
          </button>
        </div>

        <form key={resetKey} className="business-filters space-y-4" onSubmit={handleFilterSubmit}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="search" className="block text-xs font-bold text-slate-700 mb-1">
                Nama Produk
              </label>
              <input
                id="search"
                name="search"
                maxLength={120}
                defaultValue={filters.search}
                placeholder="Cari berdasarkan nama produk…"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-emerald-600 focus:bg-white transition"
              />
            </div>

            <div>
              <label htmlFor="movementType" className="block text-xs font-bold text-slate-700 mb-1">
                Jenis Perubahan
              </label>
              <select
                id="movementType"
                name="movementType"
                defaultValue={filters.movementType}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-emerald-600 focus:bg-white transition cursor-pointer"
              >
                <option value="">Semua jenis perubahan</option>
                {Object.entries(labels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <RelationSelect
              orgId={org.id}
              resource="stores"
              name="storeId"
              label="Toko"
              selected={filters.storeId}
              required={false}
              activeOnly={false}
            />

            <RelationSelect
              orgId={org.id}
              resource="products"
              name="productId"
              label="Produk"
              selected={filters.productId}
              required={false}
              activeOnly={false}
            />

            <div>
              <label htmlFor="from" className="block text-xs font-bold text-slate-700 mb-1">
                Dari Tanggal
              </label>
              <input
                id="from"
                name="from"
                type="date"
                defaultValue={filters.from}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-emerald-600 focus:bg-white transition"
              />
            </div>

            <div>
              <label htmlFor="to" className="block text-xs font-bold text-slate-700 mb-1">
                Sampai Tanggal
              </label>
              <input
                id="to"
                name="to"
                type="date"
                defaultValue={filters.to}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-emerald-600 focus:bg-white transition"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <small className="text-[11px] text-slate-500">
              Menampilkan 30 hari terakhir secara default (maksimal 366 hari ·{' '}
              {org.timezone}).
            </small>

            <button
              type="submit"
              className="bg-[#00897b] hover:bg-[#00796b] text-white font-bold text-xs px-5 py-2.5 rounded-xl transition shadow-xs cursor-pointer self-end sm:self-auto"
            >
              Terapkan Filter
            </button>
          </div>
        </form>
      </div>

      {/* Main Content Area */}
      {list.isPending ? (
        <div
          role="status"
          className="business-loading bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-slate-500 text-xs font-medium"
        >
          <div className="w-6 h-6 border-2 border-[#00897b] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          Memuat riwayat…
        </div>
      ) : list.isError ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-rose-700">
            Gagal memuat catatan pergerakan stok.
          </p>
          <button
            onClick={() => void list.refetch()}
            className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
          >
            Coba lagi
          </button>
        </div>
      ) : !list.data?.items.length ? (
        <section className="empty-state bg-white rounded-2xl border border-slate-200/80 p-12 text-center max-w-lg mx-auto space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="17 1 21 5 17 9" />
              <path d="M3 11V9a4 4 0 0 1 4-4h14" />
              <polyline points="7 23 3 19 7 15" />
              <path d="M21 13v2a4 4 0 0 1-4 4H3" />
            </svg>
          </div>
          <h2 className="text-base font-bold text-slate-800">
            Belum ada pergerakan stok pada periode ini
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Setiap penjualan, restock, dan penyesuaian akan tercatat otomatis di
            sini.
          </p>
        </section>
      ) : (
        <div className="table-scroll bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <caption className="sr-only">Riwayat stok · {org.name}</caption>
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="px-5 py-3.5 whitespace-nowrap">Waktu</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Produk &amp; Toko</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Jenis</th>
                  <th className="px-5 py-3.5 text-right whitespace-nowrap">Perubahan</th>
                  <th className="px-5 py-3.5 text-right whitespace-nowrap">Sebelum</th>
                  <th className="px-5 py-3.5 text-right whitespace-nowrap">Sesudah</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Petugas &amp; Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {list.data.items.map((m) => {
                  const isPositive = m.quantityDelta > 0;
                  const isNegative = m.quantityDelta < 0;

                  return (
                    <tr
                      key={m.id}
                      className="hover:bg-slate-50/70 transition-colors duration-150"
                    >
                      {/* Waktu & Urutan */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 text-xs">
                          {new Date(m.createdAt).toLocaleString('id-ID', {
                            timeZone: org.timezone,
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                        <span className="inline-block mt-1 text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200/60">
                          #{m.sequence}
                        </span>
                      </td>

                      {/* Produk & Toko */}
                      <td className="px-5 py-4">
                        <strong className="text-slate-900 font-bold text-xs block">
                          {m.inventory.product.name}
                        </strong>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono bg-slate-50 text-slate-600 px-1.5 py-0.5 rounded border border-slate-100">
                            {m.inventory.product.sku}
                          </span>
                          <span>·</span>
                          <span className="font-medium text-slate-600">
                            {m.inventory.store.name}
                          </span>
                        </div>
                      </td>

                      {/* Jenis Movement Badge */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            m.movementType === 'OPENING'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : m.movementType === 'ADJUSTMENT_IN'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : m.movementType === 'ADJUSTMENT_OUT'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-purple-50 text-purple-700 border-purple-200'
                          }`}
                        >
                          {labels[m.movementType] ?? m.movementType}
                        </span>
                      </td>

                      {/* Perubahan (Delta) */}
                      <td className="quantity-cell px-5 py-4 text-right whitespace-nowrap">
                        <span
                          className={`font-black text-xs ${
                            isPositive
                              ? 'text-emerald-700'
                              : isNegative
                                ? 'text-rose-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {isPositive ? '+' : ''}
                          {m.quantityDelta}
                        </span>
                      </td>

                      {/* Sebelum */}
                      <td className="quantity-cell px-5 py-4 text-right whitespace-nowrap text-xs text-slate-500 font-medium">
                        {m.quantityBefore}
                      </td>

                      {/* Sesudah */}
                      <td className="quantity-cell px-5 py-4 text-right whitespace-nowrap text-xs font-bold text-slate-900">
                        {m.quantityAfter}
                      </td>

                      {/* Pelaku & Alasan (Inert text for security) */}
                      <td className="px-5 py-4 min-w-[200px]">
                        <div className="font-bold text-slate-900 text-xs">
                          {m.createdBy.displayName}
                        </div>
                        {m.reason ? (
                          <div className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1 border border-slate-100 mt-1 leading-snug">
                            {m.reason}
                          </div>
                        ) : (
                          <small className="text-[11px] text-slate-400 italic block mt-0.5">
                            Tanpa catatan tambahan
                          </small>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {list.data && (
        <Pagination page={page} total={list.data.total} onChange={setPage} />
      )}
    </div>
  );
}
