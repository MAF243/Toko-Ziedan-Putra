import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import type { Session } from '../auth/session';
import { api, ApiError } from '../../lib/api';
import { ErrorNotice } from '../../components/feedback';
import { useConfirm } from '../../components/confirm';
import {
  useBusinessList,
  type Balance,
  type BusinessRecord,
} from '../business/data';
import {
  createIntent,
  pendingIntents,
  estimate,
  type CartLine,
  type SaleIntent,
  type SaleDetailData,
} from './data';

interface Product extends BusinessRecord {
  sku: string;
  unit: string;
  sellingPrice: string;
}

export function CreateSale() {
  const org = useOutletContext<OrganizationContext>();
  const client = useQueryClient(),
    navigate = useNavigate(),
    confirm = useConfirm();
  const userId = client.getQueryData<Session>(['session'])?.user.id;
  const intentScope = `${userId ?? 'unavailable'}:${org.id}`;
  const [intent, setIntent] = useState<SaleIntent | null>(
    () => pendingIntents.get(intentScope) ?? null,
  );
  const [storeId, setStoreId] = useState(intent?.body.storeId ?? '');
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(1);
  const [cart, setCart] = useState<CartLine[]>([]),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(),
    [message, setMessage] = useState('');
  const submitting = useRef(false),
    confirming = useRef(false),
    adding = useRef(false),
    mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const allowed = !!userId && org.permissions.includes('sale.create');
  const stores = useBusinessList<BusinessRecord>(
    org.id,
    'stores',
    new URLSearchParams({ pageSize: '100', active: 'true' }),
    allowed,
  );
  const products = useBusinessList<Product>(
    org.id,
    'products',
    new URLSearchParams({
      pageSize: '25',
      page: String(page),
      search,
      active: 'true',
    }),
    allowed && !!storeId && !intent,
  );
  const inventory = useBusinessList<Balance>(
    org.id,
    'inventory',
    new URLSearchParams({ pageSize: '100', storeId, search }),
    allowed && !!storeId && !intent,
  );

  const locked = busy || !!intent;
  const totalUnits = cart.reduce((sum, line) => sum + line.quantity, 0);
  const valid =
    !!storeId &&
    cart.length > 0 &&
    cart.length <= 50 &&
    totalUnits <= 1000000000 &&
    cart.every(
      (l) =>
        Number.isInteger(l.quantity) &&
        l.quantity >= 1 &&
        l.quantity <= l.available,
    );

  if (!allowed)
    return <h1 className="text-xl font-bold p-6">Akses tidak tersedia</h1>;

  async function add(product: Product) {
    if (
      locked ||
      adding.current ||
      cart.length >= 50 ||
      cart.some((l) => l.productId === product.id)
    )
      return;
    adding.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const list = await api<{ items: Balance[] }>(
        `/organizations/${org.id}/inventory?storeId=${encodeURIComponent(storeId)}&productId=${encodeURIComponent(product.id)}&pageSize=1`,
      );
      if (!mounted.current) return;
      const balance = list.items[0];
      if (!balance || balance.quantityOnHand < 1) {
        setMessage(
          'Produk ini tidak memiliki stok tersedia di toko yang dipilih.',
        );
        return;
      }
      setCart((old) =>
        old.some((l) => l.productId === product.id)
          ? old
          : [
              ...old,
              {
                productId: product.id,
                name: product.name,
                sku: product.sku,
                unit: product.unit,
                price: product.sellingPrice,
                available: balance.quantityOnHand,
                quantity: 1,
              },
            ],
      );
      setMessage('');
    } catch (e) {
      if (mounted.current) setError(e);
    } finally {
      adding.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (
      submitting.current ||
      confirming.current ||
      adding.current ||
      (!intent && !valid)
    )
      return;
    if (!intent) {
      confirming.current = true;
      const isConfirmed = await confirm({
        title: 'Catat Penjualan & Kurangi Stok?',
        message:
          'Harga final mengikuti katalog server dan stok akan langsung dikurangi. Transaksi yang sudah tercatat tidak dapat diubah atau dibatalkan.',
        confirmText: 'Ya, Catat Penjualan',
        cancelText: 'Batal',
        variant: 'primary',
      });
      confirming.current = false;
      if (!mounted.current || !isConfirmed) return;
    }
    const current = intent ?? createIntent(storeId, cart),
      replay = !!intent;
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    setMessage('');
    try {
      pendingIntents.set(intentScope, current);
      setIntent(current);
      const sale = await api<SaleDetailData>(
        `/organizations/${org.id}/sales`,
        'POST',
        current.body,
        AbortSignal.timeout(20000),
        current.key,
      );
      pendingIntents.delete(intentScope);
      if (!mounted.current) return;
      client.removeQueries({ queryKey: ['business', org.id] });
      setIntent(null);
      navigate(`/app/${org.slug}/sales/${sale.id}`, { replace: true });
    } catch (e) {
      if (!mounted.current) return;
      setError(e);
      if (
        !replay &&
        e instanceof ApiError &&
        e.status >= 400 &&
        e.status < 500 &&
        ![408, 429].includes(e.status)
      ) {
        pendingIntents.delete(intentScope);
        setIntent(null);
        setMessage(
          e.status === 409
            ? 'Penjualan belum tercatat. Stok atau status produk berubah. Periksa stok terbaru dan sesuaikan jumlah sebelum mengirim kembali.'
            : 'Permintaan ditolak. Periksa isian dan akses Anda sebelum mengirim kembali.',
        );
        await client.invalidateQueries({ queryKey: ['business', org.id] });
      } else
        setMessage(
          'Hasil transaksi belum dapat dipastikan. Jangan membuat transaksi baru. Gunakan Periksa / kirim ulang untuk mengambil hasil dengan permintaan yang sama.',
        );
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb matching Buat Penjualan.png */}
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <span>Penjualan</span>
        <span>›</span>
        <span className="text-[#00897b] font-bold">Buat Penjualan</span>
      </div>

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Buat Penjualan
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Pilih cabang toko dan tambahkan produk untuk mencatat transaksi
            penjualan langsung ke buku besar.
          </p>
        </div>

        <div className="px-3 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>Draft transaksi lokal</span>
        </div>
      </div>

      <ErrorNotice
        error={error ?? stores.error ?? products.error ?? inventory.error}
      />
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}

      {intent && (
        <div className="p-6 bg-amber-50 border border-amber-200 rounded-3xl space-y-3">
          <h2 className="text-base font-black text-amber-900">
            Permintaan menunggu kepastian
          </h2>
          <p className="text-xs text-amber-800 leading-relaxed">
            Permintaan tersimpan untuk akun dan organisasi ini. Isian dikunci
            agar pengiriman ulang tidak menggandakan transaksi. Terdapat{' '}
            {intent.body.items.length} produk.
          </p>
          <form onSubmit={(e) => void submit(e)}>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer shadow-sm shadow-[#00897b]/30"
            >
              {busy ? 'Memeriksa transaksi…' : 'Periksa / kirim ulang'}
            </button>
          </form>
        </div>
      )}

      {/* POS 2-Column Split matching Buat Penjualan.png */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (col-span-8): Form Info, Picker, and Cart */}
        <div className="lg:col-span-8 space-y-6">
          {/* Card 1: Informasi Transaksi */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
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
              <h3 className="text-base font-bold text-slate-900">
                Informasi Transaksi
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="storeSelect"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
                >
                  Toko penjualan{' '}
                  {
                    <span aria-hidden="true" className="text-rose-500">
                      *
                    </span>
                  }
                </label>
                <select
                  id="storeSelect"
                  aria-label="Toko penjualan"
                  value={storeId}
                  disabled={locked || stores.isPending}
                  onChange={(e) => {
                    setStoreId(e.target.value);
                    setCart([]);
                    setSearch('');
                    setPage(1);
                    setMessage('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
                >
                  <option value="">Pilih toko</option>
                  {stores.data?.items.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  No. Referensi
                </label>
                <input
                  type="text"
                  placeholder="Dibuat otomatis oleh sistem"
                  disabled
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Nomor nota dibuat otomatis saat transaksi disimpan.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Tanggal Penjualan <span className="text-rose-500">*</span>
                </label>
                <div className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 flex items-center justify-between">
                  <span>
                    {new Date().toLocaleDateString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="text-slate-400"
                  >
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Tambah Produk with Barcode & Quick Picker List */}
          {storeId && (
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-teal-50 text-[#00897b] flex items-center justify-center font-bold">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                    >
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    Tambah Produk
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="relative flex-1">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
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
                  </span>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari produk berdasarkan nama, kategori, atau kode…"
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
                  />
                </div>
              </div>

              {/* Quick Product Results List */}
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {products.data?.items.map((p) => {
                  const balance = inventory.data?.items.find(
                    (i) => i.productId === p.id,
                  );
                  const isAdded = cart.some((l) => l.productId === p.id);
                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl border border-slate-100 hover:border-slate-200 bg-slate-50/50 flex items-center justify-between transition"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/60 flex items-center justify-center text-slate-500 shrink-0">
                          <svg
                            width="18"
                            height="18"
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
                          <strong className="text-xs font-bold text-slate-900 block">
                            {p.name}
                          </strong>
                          <span className="text-[10px] text-slate-400 block">
                            {p.sku} · Stok:{' '}
                            {balance?.quantityOnHand !== undefined
                              ? balance.quantityOnHand
                              : '0'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <span className="text-xs font-bold text-slate-900">
                          Rp {p.sellingPrice}
                        </span>
                        <button
                          type="button"
                          disabled={
                            locked || isAdded || balance?.quantityOnHand === 0
                          }
                          aria-label={`Tambah ${p.name}`}
                          onClick={() => void add(p)}
                          className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm transition cursor-pointer ${
                            isAdded
                              ? 'bg-slate-200 text-slate-400'
                              : 'bg-[#00897b] hover:bg-[#00796b] text-white shadow-xs'
                          }`}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Card 3: Daftar Produk (Cart Table) matching Buat Penjualan.png */}
          {storeId && (
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-teal-50 text-[#00897b] flex items-center justify-center font-bold">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <circle cx="9" cy="21" r="1" />
                      <circle cx="20" cy="21" r="1" />
                      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                    </svg>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    Daftar Produk
                  </h3>
                </div>
                <span className="text-xs text-slate-400">
                  {cart.length} item dipilih
                </span>
              </div>

              {cart.length === 0 ? (
                <div className="p-8 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <circle cx="9" cy="21" r="1" />
                      <circle cx="20" cy="21" r="1" />
                      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                    </svg>
                  </div>
                  <p className="text-xs text-slate-400">
                    Tambahkan produk dari daftar di atas untuk mulai mencatat
                    penjualan.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Produk</th>
                        <th className="py-2.5 px-3 text-center">
                          Stok Saat Ini
                        </th>
                        <th className="py-2.5 px-3 text-center">Jumlah</th>
                        <th className="py-2.5 px-3 text-right">Harga Satuan</th>
                        <th className="py-2.5 px-3 text-right">Total</th>
                        <th className="py-2.5 px-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {cart.map((line, idx) => (
                        <tr
                          key={line.productId}
                          className="hover:bg-slate-50/60 transition"
                        >
                          <td className="py-3 px-3 text-slate-400 font-medium">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-3">
                            <strong className="font-bold text-slate-900 block">
                              {line.name}
                            </strong>
                            <span className="text-[10px] text-slate-400 block">
                              {line.sku}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center text-slate-500 font-medium">
                            {line.available}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white">
                              <button
                                type="button"
                                disabled={locked || line.quantity <= 1}
                                onClick={() =>
                                  setCart((old) =>
                                    old.map((l) =>
                                      l.productId === line.productId
                                        ? { ...l, quantity: l.quantity - 1 }
                                        : l,
                                    ),
                                  )
                                }
                                className="px-2.5 py-1 text-slate-500 hover:bg-slate-50 text-xs font-bold disabled:opacity-30 cursor-pointer"
                              >
                                −
                              </button>
                              <input
                                aria-label={`Jumlah ${line.name}`}
                                type="number"
                                min="1"
                                max={line.available}
                                step="1"
                                required
                                value={line.quantity || ''}
                                disabled={locked}
                                onChange={(e) =>
                                  setCart((old) =>
                                    old.map((l) =>
                                      l.productId === line.productId
                                        ? {
                                            ...l,
                                            quantity: Number(e.target.value),
                                          }
                                        : l,
                                    ),
                                  )
                                }
                                className="w-12 text-center text-xs font-bold text-slate-900 border-x border-slate-200 py-1 focus:outline-hidden"
                              />
                              <button
                                type="button"
                                disabled={
                                  locked || line.quantity >= line.available
                                }
                                onClick={() =>
                                  setCart((old) =>
                                    old.map((l) =>
                                      l.productId === line.productId
                                        ? { ...l, quantity: l.quantity + 1 }
                                        : l,
                                    ),
                                  )
                                }
                                className="px-2.5 py-1 text-slate-500 hover:bg-slate-50 text-xs font-bold disabled:opacity-30 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-medium text-slate-600">
                            Rp {line.price}
                          </td>
                          <td className="py-3 px-3 text-right font-black text-slate-900">
                            Rp {estimate([line])}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              disabled={locked}
                              aria-label={`Hapus ${line.name}`}
                              onClick={() =>
                                setCart((old) =>
                                  old.filter(
                                    (l) => l.productId !== line.productId,
                                  ),
                                )
                              }
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded transition cursor-pointer"
                            >
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                              >
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column (col-span-4): Ringkasan Penjualan, Peringatan Stok, Info */}
        <div className="lg:col-span-4 space-y-5">
          {/* Card 1: Ringkasan Penjualan */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-[#00897b] flex items-center justify-center font-bold">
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
              <h3 className="text-base font-bold text-slate-900">
                Ringkasan Penjualan
              </h3>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span>Jumlah Item</span>
                <strong className="text-slate-800">{cart.length}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Total Produk (pcs)</span>
                <strong className="text-slate-800">{totalUnits}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Subtotal</span>
                <strong className="text-slate-800">Rp {estimate(cart)}</strong>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                Total Penjualan
              </span>
              <strong className="text-2xl font-black text-emerald-600">
                Rp {estimate(cart)}
              </strong>
            </div>

            <form onSubmit={(e) => void submit(e)} className="space-y-2.5 pt-2">
              <button
                type="submit"
                aria-label="Konfirmasi penjualan"
                disabled={locked || !valid}
                className="w-full bg-[#00897b] hover:bg-[#00796b] text-white font-bold py-3 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-sm shadow-[#00897b]/30 disabled:opacity-50"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Konfirmasi penjualan</span>
              </button>
            </form>
          </div>

          {/* Card 2: Peringatan Stok Rendah (Data-driven) */}
          {(() => {
            const balanceMap = new Map(
              (inventory.data?.items ?? []).map((b) => [b.productId, b]),
            );
            const lowStockItems = cart
              .map((c) => {
                const bal = balanceMap.get(c.productId);
                const remaining = (bal?.quantityOnHand ?? 0) - c.quantity;
                return { name: c.name, remaining };
              })
              .filter((x) => x.remaining <= 5);

            if (lowStockItems.length === 0) return null;

            return (
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="text-amber-600"
                  >
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                  <span>Peringatan Stok Rendah</span>
                </div>
                <p className="text-[11.5px] text-amber-800 leading-relaxed">
                  Produk berikut akan menyisakan saldo kritis (&le; 5 unit)
                  setelah penjualan:
                </p>
                <div className="space-y-2 text-xs">
                  {lowStockItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="bg-white p-2.5 rounded-xl border border-amber-200 flex items-center justify-between"
                    >
                      <div>
                        <strong className="text-[11px] text-slate-800 block">
                          {item.name}
                        </strong>
                        <span className="text-[10px] text-slate-400 block">
                          Sisa estimasi: {item.remaining} unit
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700">
                        Kritis
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Card 3: Informasi Transaksi */}
          <div className="bg-sky-50/70 border border-sky-200/80 rounded-2xl p-5 space-y-2 text-xs text-sky-900">
            <div className="flex items-center gap-2 font-bold text-xs text-sky-900">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              <span>Informasi Transaksi</span>
            </div>
            <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-sky-800">
              <li>Harga produk diambil dari server secara real-time.</li>
              <li>
                Transaksi akan diposting dengan mekanisme idempotency untuk
                menghindari duplikasi.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
