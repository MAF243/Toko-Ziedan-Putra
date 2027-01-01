import { useEffect, useState, type FormEvent } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import { api } from '../../lib/api';
import { downloadCsv } from '../../lib/csv';
import { ErrorNotice } from '../../components/feedback';
import { FloatingToast } from '../../components/floating-toast';
import { useConfirm } from '../../components/confirm';
import { useOverlayDismiss } from '../../components/use-overlay-dismiss';
import { OverlayPortal } from '../../components/portal';
import { useIsMobile } from '../../components/use-is-mobile';
import {
  stockPreview,
  useBusinessList,
  type Balance,
  type BusinessRecord,
  type Movement,
} from './data';
import { RelationSelect } from './components';
import { refreshBusinessQueries } from './refresh';
import { RestockModal } from './restock-modal';

const MOVEMENT_LABELS: Record<string, string> = {
  OPENING: 'Stok Awal',
  ADJUSTMENT_IN: 'Stok Masuk',
  ADJUSTMENT_OUT: 'Stok Keluar',
  SALE_OUT: 'Penjualan',
};

export function InventoryPage() {
  const org = useOutletContext<OrganizationContext>(),
    client = useQueryClient(),
    confirm = useConfirm(),
    isMobile = useIsMobile();
  const [urlParams, setUrlParams] = useSearchParams();
  const initialSearch = urlParams.get('search') ?? '';
  const [page, setPage] = useState(1),
    [movementPage] = useState(1),
    [storeId, setStoreId] = useState(''),
    [search, setSearch] = useState(initialSearch),
    [searchInput, setSearchInput] = useState(initialSearch),
    [stock, setStock] = useState(''),
    [creating, setCreating] = useState(false),
    [restockTarget, setRestockTarget] = useState<
      { storeId?: string; productId?: string; label?: string } | null
    >(null),
    [selected, setSelected] = useState<Balance>(),
    [delta, setDelta] = useState(''),
    [opening, setOpening] = useState(false),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');

  useEffect(() => {
    const q = urlParams.get('search') ?? '';
    setSearch(q);
    setSearchInput(q);
    setPage(1);
  }, [urlParams]);

  const read = org.permissions.includes('inventory.read'),
    adjust = org.permissions.includes('inventory.adjust'),
    readMovements = org.permissions.includes('stock_movement.read');

  const params = new URLSearchParams({
    page: String(page),
    pageSize: '25',
    search,
  });
  if (storeId) params.set('storeId', storeId);
  if (stock) params.set('stock', stock);

  const balances = useBusinessList<Balance>(org.id, 'inventory', params, read);
  const movements = useBusinessList<Movement>(
    org.id,
    'stock-movements',
    new URLSearchParams({ page: String(movementPage), pageSize: '10' }),
    readMovements,
  );
  const stores = useBusinessList<BusinessRecord>(
    org.id,
    'stores',
    new URLSearchParams({ pageSize: '100' }),
    org.permissions.includes('store.read'),
  );

  const preview = selected
    ? stockPreview(selected.quantityOnHand, delta)
    : null;

  const adjustDismiss = useOverlayDismiss(
    !!selected && adjust,
    () => setSelected(undefined),
    busy,
  );
  const createDismiss = useOverlayDismiss(
    creating && adjust,
    () => setCreating(false),
    busy,
  );

  if (!read)
    return <h1 className="text-xl font-bold p-6">Akses tidak tersedia</h1>;

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      await api(`/organizations/${org.id}/inventory`, 'POST', {
        storeId: form.get('storeId'),
        productId: form.get('productId'),
      });
      setCreating(false);
      setNotice(
        'Persediaan dibuat dengan saldo nol. Gunakan penyesuaian untuk mencatat stok.',
      );
      await refreshBusinessQueries(client, org.id, ['inventory']);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !preview) return;
    const reason = String(
      new FormData(event.currentTarget).get('reason') ?? '',
    ).trim();
    if (!reason) return;
    const deltaLabel = `${preview.delta > 0 ? '+' : ''}${preview.delta} ${selected.product.unit}`;
    const isConfirmed = await confirm({
      title: 'Konfirmasi Penyesuaian Stok',
      message: `Catat perubahan ${deltaLabel} untuk ${selected.product.name} di ${selected.store.name}? Perubahan ini membuat catatan buku besar stok permanen.`,
      confirmText: 'Ya, Catat Stok',
      cancelText: 'Batal',
      variant: preview.delta < 0 ? 'warning' : 'primary',
    });
    if (!isConfirmed) return;
    setBusy(true);
    setError(undefined);
    try {
      await api(`/organizations/${org.id}/inventory/adjustments`, 'POST', {
        inventoryId: selected.id,
        quantityDelta: preview.delta,
        movementType: opening
          ? 'OPENING'
          : preview.delta > 0
            ? 'ADJUSTMENT_IN'
            : 'ADJUSTMENT_OUT',
        reason,
      });
      setSelected(undefined);
      setDelta('');
      setNotice(
        'Penyesuaian berhasil dicatat. Saldo dan riwayat stok diperbarui.',
      );
      await refreshBusinessQueries(client, org.id, [
        'inventory',
        'stock-movements',
      ]);
    } catch (e) {
      setError(e);
      await balances.refetch();
    } finally {
      setBusy(false);
    }
  }

  const currentDateLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const totalSku = balances.data?.total ?? 0;
  const totalPhysicalUnits =
    balances.data?.items.reduce((acc, b) => acc + (b.quantityOnHand || 0), 0) ?? 0;
  const lowStockCount =
    balances.data?.items.filter((b) => {
      const minThreshold = b.product.lowStockThreshold ?? 10;
      return b.quantityOnHand > 0 && b.quantityOnHand <= minThreshold;
    }).length ?? 0;
  const outOfStockCount =
    balances.data?.items.filter((b) => b.quantityOnHand <= 0).length ?? 0;

  function exportBalancesCsv() {
    const items = balances.data?.items ?? [];
    if (items.length === 0) return;
    downloadCsv(
      `${org.slug}-saldo-inventori.csv`,
      ['SKU', 'Produk', 'Toko', 'Stok Saat Ini', 'Batas Min', 'Satuan', 'Status'],
      items.map((b) => {
        const minThreshold = b.product.lowStockThreshold ?? 10;
        return [
          b.product.sku,
          b.product.name,
          b.store.name,
          b.quantityOnHand,
          minThreshold,
          b.product.unit,
          b.quantityOnHand <= 0
            ? 'Habis'
            : b.quantityOnHand <= minThreshold
              ? 'Menipis'
              : 'Aman',
        ];
      }),
    );
    setNotice(`${items.length} baris saldo inventori berhasil diekspor ke CSV.`);
  }

  function exportMovementsCsv() {
    const items = movements.data?.items ?? [];
    if (items.length === 0) return;
    downloadCsv(
      `${org.slug}-pergerakan-stok.csv`,
      [
        'Waktu',
        'Urutan',
        'SKU',
        'Produk',
        'Tipe',
        'Sebelum',
        'Perubahan',
        'Sesudah',
        'Dibuat Oleh',
        'Alasan',
      ],
      items.map((m) => [
        new Date(m.createdAt).toLocaleString('id-ID'),
        m.sequence,
        m.inventory?.product?.sku ?? '-',
        m.inventory?.product?.name ?? 'Produk',
        m.movementType,
        m.quantityBefore,
        m.quantityDelta,
        m.quantityAfter,
        m.createdBy?.displayName ?? 'Staf',
        m.reason ?? '',
      ]),
    );
    setNotice(`${items.length} baris riwayat pergerakan stok berhasil diekspor ke CSV.`);
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <span>Inventori</span>
        <span>›</span>
        <span className="text-[#00897b] font-bold">
          Inventori &amp; Pergerakan Stok
        </span>
      </div>

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Inventori &amp; Pergerakan Stok
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Pantau saldo barang, catat penerimaan restock, dan telusuri mutasi
            stok.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <span className="text-xs font-bold text-slate-500 hidden sm:block">
            {currentDateLabel}
          </span>
          {adjust && (
            <button
              type="button"
              onClick={() => {
                setRestockTarget({ storeId: storeId || undefined });
                setSelected(undefined);
                setCreating(false);
              }}
              className="bg-[#00897b] hover:bg-[#00796b] text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm shadow-[#00897b]/30 flex items-center gap-2 transition cursor-pointer"
            >
              <span aria-hidden="true">+</span>
              <span>Terima Barang (Restock)</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Data-Driven Metric Cards with Clean SVG Icons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#00897b] flex items-center justify-center shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
              <line x1="7" y1="7" x2="7.01" y2="7" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-400 block">
              Total SKU
            </span>
            <strong className="text-2xl font-black text-slate-900 block mt-0.5">
              {totalSku}
            </strong>
            <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
              Tercatat di katalog
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="12 2 2 7 12 12 22 7 12 2" />
              <polyline points="2 17 12 22 22 17" />
              <polyline points="2 12 12 17 22 12" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-400 block">
              Total Unit Fisik
            </span>
            <strong className="text-2xl font-black text-slate-900 block mt-0.5">
              {totalPhysicalUnits.toLocaleString('id-ID')}
            </strong>
            <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
              Total unit di semua lokasi
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-400 block">
              Stok Menipis
            </span>
            <strong className="text-2xl font-black text-slate-900 block mt-0.5">
              {lowStockCount}
            </strong>
            <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
              Sesuai batas minimum per produk
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-400 block">
              Stok Habis
            </span>
            <strong className="text-2xl font-black text-slate-900 block mt-0.5">
              {outOfStockCount}
            </strong>
            <span className="text-[11px] font-medium text-slate-500 block mt-0.5">
              Perlu restock segera
            </span>
          </div>
        </div>
      </div>

      <ErrorNotice error={error ?? balances.error ?? stores.error} />
      <FloatingToast message={notice} onDismiss={() => setNotice('')} />

      {/* FILTER BAR matching Inventori & Pergerakan Stok.png */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
        <form
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = searchInput.trim();
            setSearch(trimmed);
            setUrlParams(trimmed ? { search: trimmed } : {}, { replace: true });
            setPage(1);
          }}
        >
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Pilih Toko
            </label>
            <select
              value={storeId}
              onChange={(e) => {
                setStoreId(e.target.value);
                setPage(1);
              }}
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
            <label
              htmlFor="inventory-search"
              className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1"
            >
              Cari Produk / SKU
            </label>
            <input
              id="inventory-search"
              name="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Ketik nama produk atau SKU…"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Status Stok
            </label>
            <select
              value={stock}
              onChange={(e) => {
                setStock(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <option value="">Semua Status</option>
              <option value="available">Tersedia (&gt; 0)</option>
              <option value="zero">Stok Habis (0)</option>
            </select>
          </div>

          <div>
            <button
              type="button"
              onClick={() => {
                setStoreId('');
                setStock('');
                setSearch('');
                setSearchInput('');
                setUrlParams({}, { replace: true });
                setPage(1);
              }}
              className="w-full px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>↺</span>
              <span>Reset</span>
            </button>
          </div>

          <div>
            <button
              type="submit"
              className="w-full px-4 py-2 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer shadow-xs shadow-[#00897b]/30 flex items-center justify-center gap-1.5"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <span>Terapkan Filter</span>
            </button>
          </div>
        </form>
      </div>

      {/* MODAL PENYESUAIAN STOK */}
      {selected && adjust && (
        <OverlayPortal>
          <div
            style={{ margin: 0 }}
            onMouseDown={adjustDismiss.onBackdropMouseDown}
            className={`fixed inset-0 z-50 overflow-hidden bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 ${adjustDismiss.backdropMotionClass}`}
          >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Penyesuaian stok"
            style={adjustDismiss.sheetDragStyle}
            className={`bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-8 shadow-2xl border border-slate-100 pb-safe ${adjustDismiss.sheetMotionClass}`}
          >
            <div {...adjustDismiss.dragHandleProps} className="touch-none sm:touch-auto">
              <div className="sm:hidden pb-3 flex justify-center">
                <span className="w-10 h-1.5 rounded-full bg-slate-300" />
              </div>
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-xl font-black text-slate-900">
                    Penyesuaian Stok
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    <strong>{selected.product.name}</strong> ·{' '}
                    {selected.product.sku} · {selected.store.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={adjustDismiss.requestClose}
                  className="w-8 h-8 rounded-full border border-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <form onSubmit={(e) => void submit(e)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                <div>
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    Saldo saat dibuka
                  </span>
                  <strong className="text-sm font-bold text-slate-800">
                    {selected.quantityOnHand} {selected.product.unit}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    Perkiraan hasil
                  </span>
                  <strong
                    className={`text-sm font-bold ${preview && preview.after < 0 ? 'text-rose-600' : 'text-emerald-700'}`}
                  >
                    {preview?.after ?? '-'} {selected.product.unit}
                  </strong>
                </div>
              </div>

              <div>
                <label
                  htmlFor="delta"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
                >
                  Perubahan stok (+/−)
                </label>
                <input
                  id="delta"
                  value={delta}
                  onChange={(e) => setDelta(e.target.value)}
                  inputMode="numeric"
                  maxLength={11}
                  required
                  aria-invalid={delta !== '' && !preview}
                  placeholder="misalnya: +5 atau -3"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Contoh: +4 untuk menambah atau -8 untuk mengurangi stok.
                </span>
                {delta !== '' && !preview && (
                  <span
                    className="text-xs text-rose-600 font-bold mt-1 block"
                    role="alert"
                  >
                    Masukkan angka bulat selain nol. Saldo tidak boleh negatif
                    atau melebihi batas.
                  </span>
                )}
              </div>

              <div>
                <label
                  htmlFor="reason"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
                >
                  Catatan Penyesuaian
                </label>
                <input
                  id="reason"
                  name="reason"
                  required
                  maxLength={500}
                  placeholder="Contoh: hasil stok opname atau barang rusak"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
                />
              </div>

              {selected.quantityOnHand === 0 && (
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={opening}
                    onChange={(e) => setOpening(e.target.checked)}
                    className="rounded text-[#00897b] focus:ring-[#00897b]"
                  />
                  <span>
                    Catat sebagai stok awal (khusus barang tanpa riwayat mutasi)
                  </span>
                </label>
              )}

              <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={adjustDismiss.requestClose}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy || !preview || (opening && preview.delta < 0)}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer shadow-sm shadow-[#00897b]/30 disabled:opacity-50"
                >
                  Konfirmasi penyesuaian
                </button>
              </div>
            </form>
          </div>
        </div>
        </OverlayPortal>
      )}

      {/* MODAL TERIMA BARANG (RESTOCK MULTI-SATUAN) */}
      {restockTarget && adjust && (
        <RestockModal
          orgId={org.id}
          initialStoreId={restockTarget.storeId}
          initialProductId={restockTarget.productId}
          initialProductLabel={restockTarget.label}
          onClose={() => setRestockTarget(null)}
          onSuccess={(msg) => setNotice(msg)}
        />
      )}

      {/* MODAL TAMBAH PERSEDIAAN */}
      {creating && adjust && (
        <OverlayPortal>
          <div
            style={{ margin: 0 }}
            onMouseDown={createDismiss.onBackdropMouseDown}
            className={`fixed inset-0 z-50 overflow-hidden bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 ${createDismiss.backdropMotionClass}`}
          >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Daftarkan Produk ke Toko"
            style={createDismiss.sheetDragStyle}
            className={`bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-7 shadow-2xl border border-slate-100 pb-safe ${createDismiss.sheetMotionClass}`}
          >
            <div {...createDismiss.dragHandleProps} className="touch-none sm:touch-auto">
              <div className="sm:hidden pb-3 flex justify-center">
                <span className="w-10 h-1.5 rounded-full bg-slate-300" />
              </div>
              <div className="flex items-start justify-between gap-3 mb-5 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-lg font-black text-slate-900">
                    Daftarkan Produk ke Toko
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Produk baru didaftarkan dengan stok awal 0. Setelah terdaftar,
                    isi jumlah barang lewat tombol <strong>Sesuaikan stok</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Tutup jendela"
                  onClick={createDismiss.requestClose}
                  className="w-8 h-8 rounded-full border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <form onSubmit={(e) => void create(e)} className="space-y-4">
              <div className="space-y-4">
                <RelationSelect
                  orgId={org.id}
                  resource="stores"
                  name="storeId"
                  label="Toko"
                />
                <RelationSelect
                  orgId={org.id}
                  resource="products"
                  name="productId"
                  label="Produk"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={createDismiss.requestClose}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer shadow-sm shadow-[#00897b]/30 disabled:opacity-50"
                >
                  Daftarkan produk
                </button>
              </div>
            </form>
          </div>
        </div>
        </OverlayPortal>
      )}

      {/* TWO SIDE-BY-SIDE TABLES: Saldo Inventori & Riwayat Pergerakan Stok */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Table: Saldo Inventori */}
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between">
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
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                    <line x1="12" y1="22.08" x2="12" y2="12" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Saldo Inventori
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Daftar stok produk di setiap toko.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {adjust && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreating(true);
                      setSelected(undefined);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer"
                  >
                    Tambah persediaan
                  </button>
                )}
                <button
                  type="button"
                  disabled={!balances.data?.items.length}
                  onClick={exportBalancesCsv}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  Ekspor CSV
                </button>
              </div>
            </div>

            {isMobile ? (
              <div className="space-y-2.5">
                {balances.data?.items.map((b) => {
                  const minThreshold = b.product.lowStockThreshold ?? 10;
                  const status =
                    b.quantityOnHand <= 0
                      ? 'Habis'
                      : b.quantityOnHand <= minThreshold
                        ? 'Menipis'
                        : 'Aman';
                  return (
                    <div
                      key={b.id}
                      className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <strong className="font-bold text-sm text-slate-900 block leading-snug">
                            {b.product.name}
                          </strong>
                          <span className="text-[11px] font-mono text-slate-500 block mt-0.5">
                            {b.product.sku} · {b.store.name}
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            status === 'Aman'
                              ? 'bg-emerald-50 text-emerald-700'
                              : status === 'Menipis'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs bg-white px-3 py-2 rounded-xl border border-slate-100">
                        <span className="text-slate-500">
                          Stok:{' '}
                          <strong className="text-slate-900 font-black tabular-nums">
                            {b.quantityOnHand} {b.product.unit}
                          </strong>
                        </span>
                        <span className="text-slate-400 font-semibold tabular-nums">
                          Min: {minThreshold}
                        </span>
                      </div>
                      {adjust && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            className="min-h-[44px] px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer active:scale-[0.98] transition"
                            onClick={() => {
                              setRestockTarget({
                                storeId: b.storeId,
                                productId: b.productId,
                                label: `${b.product.name} (${b.product.sku})`,
                              });
                              setSelected(undefined);
                              setCreating(false);
                            }}
                          >
                            Restock
                          </button>
                          <button
                            type="button"
                            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer active:scale-[0.98] transition"
                            onClick={() => {
                              setSelected(b);
                              setDelta('');
                              setOpening(false);
                              setCreating(false);
                              setError(undefined);
                            }}
                          >
                            Sesuaikan stok
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Produk</th>
                    <th className="py-2.5 px-3">Toko</th>
                    <th className="py-2.5 px-3 text-center">Stok Saat Ini</th>
                    <th className="py-2.5 px-3 text-center">Min</th>
                    <th className="py-2.5 px-3">Status</th>
                    {adjust && <th className="py-2.5 px-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {balances.data?.items.map((b, idx) => {
                    const minThreshold = b.product.lowStockThreshold ?? 10;
                    const status =
                      b.quantityOnHand <= 0
                        ? 'Habis'
                        : b.quantityOnHand <= minThreshold
                          ? 'Menipis'
                          : 'Aman';
                    return (
                      <tr
                        key={b.id}
                        className="hover:bg-slate-50/60 transition"
                      >
                        <td className="py-3 px-3 text-slate-400 font-medium">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3">
                          <strong className="font-bold text-slate-900 block">
                            {b.product.name}
                          </strong>
                          <span className="text-[10px] text-slate-400 block">
                            {b.product.sku}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600 font-medium">
                          {b.store.name}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-900 tabular-nums">
                          {b.quantityOnHand}
                        </td>
                        <td className="py-3 px-3 text-center text-slate-500 font-semibold tabular-nums">
                          {minThreshold}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              status === 'Aman'
                                ? 'bg-emerald-50 text-emerald-700'
                                : status === 'Menipis'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {status}
                          </span>
                        </td>
                        {adjust && (
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                className="px-2 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold cursor-pointer"
                                onClick={() => {
                                  setRestockTarget({
                                    storeId: b.storeId,
                                    productId: b.productId,
                                    label: `${b.product.name} (${b.product.sku})`,
                                  });
                                  setSelected(undefined);
                                  setCreating(false);
                                }}
                              >
                                Restock
                              </button>
                              <button
                                type="button"
                                className="px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                onClick={() => {
                                  setSelected(b);
                                  setDelta('');
                                  setOpening(false);
                                  setCreating(false);
                                  setError(undefined);
                                }}
                              >
                                Sesuaikan stok
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </div>

          <div className="pt-4 mt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
            <span>
              Menampilkan 1 - {balances.data?.items.length ?? 0} dari{' '}
              {balances.data?.total ?? 0} produk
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
                disabled={(balances.data?.total ?? 0) <= page * 25}
                onClick={() => setPage(page + 1)}
                className="px-2 py-1 border border-slate-200 rounded text-slate-600 disabled:opacity-40"
              >
                ›
              </button>
            </div>
          </div>
        </div>

        {/* Right Table: Riwayat Pergerakan Stok */}
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center font-bold">
                  ⇆
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Riwayat Pergerakan Stok
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Semua perubahan stok produk secara kronologis.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  to={`/app/${org.slug}/inventory/movements`}
                  className="text-xs font-bold text-[#00897b] hover:underline"
                >
                  Semua
                </Link>
                <button
                  type="button"
                  disabled={!movements.data?.items.length}
                  onClick={exportMovementsCsv}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  Ekspor CSV
                </button>
              </div>
            </div>

            {isMobile ? (
              <div className="space-y-2.5">
                {movements.data?.items.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                          {MOVEMENT_LABELS[m.movementType] ?? m.movementType}
                        </span>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {new Date(m.createdAt).toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                          })}
                        </span>
                      </div>
                      <strong className="font-bold text-xs text-slate-900 block truncate">
                        {m.inventory?.product?.name ?? 'Produk'}
                      </strong>
                      <span className="text-[10px] text-slate-400 block truncate">
                        {m.inventory?.product?.sku ?? '-'} ·{' '}
                        {m.createdBy?.displayName ?? 'Staf'}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <strong
                        className={`text-sm font-black block tabular-nums ${
                          m.quantityDelta > 0
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                        }`}
                      >
                        {m.quantityDelta > 0
                          ? `+${m.quantityDelta}`
                          : m.quantityDelta}
                      </strong>
                      <span className="text-[10px] text-slate-500 block tabular-nums">
                        {m.quantityBefore} → <strong>{m.quantityAfter}</strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
            <div className="overflow-x-auto">
              <div className="w-full text-left text-xs table">
                <div className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider table-header-group">
                  <div className="table-row">
                    <div className="py-2.5 px-2.5 table-cell">Waktu</div>
                    <div className="py-2.5 px-2.5 table-cell">Produk</div>
                    <div className="py-2.5 px-2.5 table-cell">Tipe</div>
                    <div className="py-2.5 px-2.5 text-center table-cell">
                      Ubah
                    </div>
                    <div className="py-2.5 px-2.5 text-right table-cell">
                      Saldo Akhir
                    </div>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 text-slate-700 table-row-group">
                  {movements.data?.items.map((m) => (
                    <div
                      key={m.id}
                      className="hover:bg-slate-50/60 transition table-row"
                    >
                      <div className="py-3 px-2.5 text-slate-500 font-medium whitespace-nowrap table-cell tabular-nums">
                        {new Date(m.createdAt).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </div>
                      <div className="py-3 px-2.5 table-cell">
                        <strong className="font-bold text-slate-900 block leading-snug">
                          {m.inventory?.product?.name ?? 'Produk'}
                        </strong>
                        <span className="text-[10px] text-slate-400 block">
                          {m.inventory?.product?.sku ?? '-'} ·{' '}
                          {m.createdBy?.displayName ?? 'Staf'}
                        </span>
                      </div>
                      <div className="py-3 px-2.5 table-cell">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 whitespace-nowrap">
                          {MOVEMENT_LABELS[m.movementType] ?? m.movementType}
                        </span>
                      </div>
                      <div
                        className={`py-3 px-2.5 text-center font-bold table-cell tabular-nums ${m.quantityDelta > 0 ? 'text-emerald-600' : 'text-rose-600'}`}
                      >
                        {m.quantityDelta > 0
                          ? `+${m.quantityDelta}`
                          : m.quantityDelta}
                      </div>
                      <div className="py-3 px-2.5 text-right font-bold text-slate-900 table-cell tabular-nums">
                        {m.quantityAfter}
                        <span className="text-[10px] font-normal text-slate-400 block">
                          dari {m.quantityBefore}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            )}

            {!movements.data?.items.length && (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50/50 rounded-xl border border-dashed border-slate-200 mt-2">
                <p className="font-semibold text-slate-700">Belum ada riwayat pergerakan stok</p>
                <p className="text-[11px] text-slate-400 mt-1">Lakukan penyesuaian stok atau catat penjualan untuk memulai mutasi.</p>
              </div>
            )}
          </div>

          <div className="pt-4 mt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
            <span>
              Menampilkan {movements.data?.items.length ?? 0} dari {movements.data?.total ?? 0} pergerakan tercatat
            </span>
            <div className="flex items-center gap-1">
              <Link
                to={`/app/${org.slug}/inventory/movements`}
                className="px-2.5 py-1 rounded bg-[#00897b] text-white font-bold text-xs hover:bg-[#00796b] transition"
              >
                Buku Besar Lengkap
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
