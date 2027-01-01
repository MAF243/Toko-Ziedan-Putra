import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../auth/session';
import { api, ApiError, resetCsrf } from '../../lib/api';
import { ErrorNotice } from '../../components/feedback';
import { FloatingToast } from '../../components/floating-toast';
import {
  tenantQueryKey,
  useBusinessList,
  type Balance,
  type Page,
} from '../business/data';
import {
  createIntent,
  estimate,
  pendingIntents,
  type CartLine,
  type SaleDetailData,
  type SaleIntent,
} from '../sales/data';
import { PosHeader } from './pos-header';
import { PosCategoryFilter } from './pos-category-filter';
import { PosProductGrid } from './pos-product-grid';
import { PosCartSidebar } from './pos-cart-sidebar';
import { PosPaymentModal } from './pos-payment-modal';
import { playErrorBeep, playScanBeep } from './pos-audio';
import {
  formatRupiah,
  type PosCategory,
  type PosPaymentMethod,
  type PosProduct,
  type PosProductUnit,
  type PosStore,
} from './types';

export function PosPage() {
  const session = useSession();
  const { orgSlug } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();

  const org = session.data?.organizations.find(
    (o) => o.id === session.data.activeOrganizationId,
  );
  const userId = session.data?.user.id;
  const intentScope = `${userId ?? 'unavailable'}:${org?.id ?? 'none'}`;

  const [intent, setIntent] = useState<SaleIntent | null>(
    () => pendingIntents.get(intentScope) ?? null,
  );
  const [selectedStoreId, setSelectedStoreId] = useState<string>(
    intent?.body.storeId ?? '',
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [mobileView, setMobileView] = useState<'menu' | 'cart'>('menu');
  const [paymentOpen, setPaymentOpen] = useState<boolean>(false);
  const [paymentPreset, setPaymentPreset] = useState<{
    step: 'SELECT' | 'INPUT_CASH';
    cashValue: string;
  }>({ step: 'SELECT', cashValue: '' });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('pos:soundEnabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<unknown>();
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [toast, setToast] = useState<string>('');
  const [completedSale, setCompletedSale] = useState<SaleDetailData | null>(
    null,
  );
  const [completedMethod, setCompletedMethod] =
    useState<PosPaymentMethod>('CASH');
  const [completedCashPaid, setCompletedCashPaid] = useState<number>(0);

  const submitting = useRef(false);
  const mounted = useRef(true);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scanBufferRef = useRef<{ value: string; lastTime: number }>({
    value: '',
    lastTime: 0,
  });
  const keydownHandlerRef = useRef<((e: KeyboardEvent) => void) | null>(null);

  useEffect(() => {
    function listener(e: KeyboardEvent) {
      keydownHandlerRef.current?.(e);
    }
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const existing = pendingIntents.get(intentScope) ?? null;
    setIntent(existing);
    if (existing) {
      setSelectedStoreId(existing.body.storeId);
      setPaymentOpen(true);
    }
  }, [intentScope]);

  const orgId = org?.id ?? '';
  const allowed =
    !!org &&
    org.slug === orgSlug &&
    !!userId &&
    org.permissions.includes('sale.create');

  const stores = useBusinessList<PosStore>(
    orgId,
    'stores',
    new URLSearchParams({ pageSize: '100', active: 'true' }),
    allowed,
  );

  useEffect(() => {
    const firstStore = stores.data?.items[0];
    if (!selectedStoreId && firstStore) {
      setSelectedStoreId(firstStore.id);
    }
  }, [selectedStoreId, stores.data?.items]);

  const canReadCategories =
    allowed && !!org && org.permissions.includes('category.read');

  const categories = useBusinessList<PosCategory>(
    orgId,
    'categories',
    new URLSearchParams({ pageSize: '100', active: 'true' }),
    canReadCategories,
  );

  const products = useQuery({
    queryKey: tenantQueryKey(orgId, 'products', 'pos-all-active'),
    queryFn: async ({ signal }) => {
      const collected: PosProduct[] = [];
      let pageNum = 1;
      let total = 0;
      do {
        const res = await api<Page<PosProduct>>(
          `/organizations/${orgId}/products?pageSize=100&page=${pageNum}&active=true`,
          'GET',
          undefined,
          signal,
        );
        collected.push(...res.items);
        total = res.total;
        pageNum += 1;
      } while (collected.length < total && pageNum <= 50);
      return { items: collected, total, page: 1, pageSize: collected.length };
    },
    enabled: allowed && !!selectedStoreId,
  });

  const inventory = useQuery({
    queryKey: tenantQueryKey(orgId, 'inventory', `pos-all-${selectedStoreId}`),
    queryFn: async ({ signal }) => {
      const collected: Balance[] = [];
      let pageNum = 1;
      let total = 0;
      do {
        const res = await api<Page<Balance>>(
          `/organizations/${orgId}/inventory?pageSize=100&page=${pageNum}&storeId=${encodeURIComponent(selectedStoreId)}`,
          'GET',
          undefined,
          signal,
        );
        collected.push(...res.items);
        total = res.total;
        pageNum += 1;
      } while (collected.length < total && pageNum <= 50);
      return { items: collected, total, page: 1, pageSize: collected.length };
    },
    enabled: allowed && !!selectedStoreId,
  });

  const stockByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const bal of inventory.data?.items ?? []) {
      map.set(bal.productId, bal.quantityOnHand);
    }
    return map;
  }, [inventory.data?.items]);

  const allProducts = products.data?.items ?? [];

  const resolvedCategories = useMemo<PosCategory[]>(() => {
    if (categories.data?.items && categories.data.items.length > 0) {
      return categories.data.items;
    }
    const seen = new Map<string, PosCategory>();
    for (const p of allProducts) {
      if (p.category && !seen.has(p.category.id)) {
        seen.set(p.category.id, {
          id: p.category.id,
          name: p.category.name,
          isActive: true,
        });
      }
    }
    return Array.from(seen.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'id-ID'),
    );
  }, [categories.data?.items, allProducts]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allProducts) {
      if (p.categoryId) {
        counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
      }
    }
    return counts;
  }, [allProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allProducts.filter((p) => {
      if (selectedCategoryId !== 'ALL' && p.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode ? p.barcode.toLowerCase().includes(q) : false)
      );
    });
  }, [allProducts, selectedCategoryId, searchQuery]);

  if (!org || org.slug !== orgSlug) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-xs max-w-md w-full">
          <h1 className="text-xl font-bold text-slate-900 mb-2">
            Pilih ruang kerja toko
          </h1>
          <p className="text-sm text-slate-500 mb-6">
            Tautan Kasir POS tidak sesuai dengan ruang kerja aktif Anda.
          </p>
          <Link
            to="/onboarding"
            className="inline-flex items-center justify-center w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition"
          >
            Kembali ke ruang kerja
          </Link>
        </div>
      </main>
    );
  }

  if (!allowed) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-xs max-w-md w-full">
          <h1 className="text-xl font-bold text-slate-900 mb-2">
            Akses Kasir POS Tidak Tersedia
          </h1>
          <p className="text-sm text-slate-500 mb-6">
            Akun Anda tidak memiliki izin mencatat transaksi penjualan.
          </p>
          <Link
            to={`/app/${org.slug}/dashboard`}
            className="inline-flex items-center justify-center w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </main>
    );
  }

  const locked = busy || !!intent;
  const totalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);
  const grandTotalNum = Number(estimate(cart)) || 0;

  function toggleSound() {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('pos:soundEnabled', String(next));
      } catch {
        // ignore storage errors
      }
      if (next) playScanBeep(true);
      return next;
    });
  }

  function openPaymentModal(preset: 'SELECT' | 'EXACT_CASH' = 'SELECT') {
    if (locked || cart.length === 0) return;
    setError(undefined);
    setStatusMessage('');
    setCompletedSale(null);
    setPaymentPreset(
      preset === 'EXACT_CASH'
        ? { step: 'INPUT_CASH', cashValue: String(Math.round(grandTotalNum)) }
        : { step: 'SELECT', cashValue: '' },
    );
    setPaymentOpen(true);
  }

  function addByScannedCode(rawCode: string) {
    const q = rawCode.trim().toLowerCase();
    if (!q) return;

    const exact = allProducts.find(
      (p) =>
        p.sku.toLowerCase() === q ||
        (p.barcode ? p.barcode.toLowerCase() === q : false),
    );
    const target =
      exact ?? (filteredProducts.length === 1 ? filteredProducts[0] : undefined);

    if (!target) {
      playErrorBeep(soundEnabled);
      setToast('Kode SKU atau barcode tidak ditemukan.');
      return;
    }

    const stock = stockByProductId.get(target.id) ?? 0;
    const added = handleAddToCart(target, stock);
    if (added) {
      setToast(`${target.name} ditambahkan ke keranjang.`);
      setSearchQuery('');
    }
  }

  keydownHandlerRef.current = (e: KeyboardEvent) => {
    if (!allowed) return;
    if (e.key === 'F2') {
      e.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
      return;
    }
    if (e.key === 'F8') {
      if (!paymentOpen && !locked && cart.length > 0) {
        e.preventDefault();
        openPaymentModal('SELECT');
      }
      return;
    }
    if (e.key === 'F9') {
      if (!paymentOpen && !locked && cart.length > 0) {
        e.preventDefault();
        openPaymentModal('EXACT_CASH');
      }
      return;
    }

    // Hardware USB/Bluetooth barcode scanner capture outside text fields
    const targetEl = e.target as HTMLElement | null;
    const isFormField =
      targetEl &&
      (targetEl.tagName === 'INPUT' ||
        targetEl.tagName === 'TEXTAREA' ||
        targetEl.tagName === 'SELECT' ||
        targetEl.isContentEditable);
    if (isFormField || paymentOpen || locked) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const now = Date.now();
    if (e.key === 'Enter') {
      const buf = scanBufferRef.current.value;
      const lastTime = scanBufferRef.current.lastTime;
      scanBufferRef.current = { value: '', lastTime: 0 };
      if (buf.length >= 4 && now - lastTime <= 1000) {
        e.preventDefault();
        addByScannedCode(buf);
      }
      return;
    }

    if (e.key.length === 1) {
      const delta = now - scanBufferRef.current.lastTime;
      const nextVal = delta <= 65 ? scanBufferRef.current.value + e.key : e.key;
      scanBufferRef.current = { value: nextVal, lastTime: now };
    }
  };

  function handleAddToCart(
    product: PosProduct,
    stock: number,
    selectedUnit?: PosProductUnit,
  ): boolean {
    if (locked) return false;
    if (stock <= 0) {
      playErrorBeep(soundEnabled);
      setToast(`Stok ${product.name} sedang habis.`);
      return false;
    }

    const conversionQty = selectedUnit?.conversionQty ?? 1;
    const unitName = selectedUnit?.unitName ?? product.unit;
    const unitPrice = selectedUnit?.sellingPrice ?? product.sellingPrice;
    const productUnitId = selectedUnit?.id;
    const lineKey = `${product.id}::${productUnitId ?? 'base'}`;
    const availableUnits = [
      {
        id: undefined,
        unitName: product.unit,
        conversionQty: 1,
        sellingPrice: product.sellingPrice,
      },
      ...(product.unitPrices ?? []).map((u) => ({
        id: u.id,
        unitName: u.unitName,
        conversionQty: u.conversionQty,
        sellingPrice: u.sellingPrice,
      })),
    ];

    const usedBase = cart
      .filter((item) => item.productId === product.id)
      .reduce(
        (sum, item) => sum + item.quantity * (item.conversionQty ?? 1),
        0,
      );
    if (usedBase + conversionQty > stock) {
      playErrorBeep(soundEnabled);
      setToast(
        `Stok ${product.name} tidak mencukupi (tersisa ${Math.max(0, stock - usedBase)} ${product.unit}).`,
      );
      return false;
    }

    const existing = cart.find(
      (item) => (item.lineKey ?? item.productId) === lineKey,
    );
    if (!existing && cart.length >= 50) {
      playErrorBeep(soundEnabled);
      setToast('Maksimal 50 baris item dalam satu transaksi.');
      return false;
    }

    playScanBeep(soundEnabled);
    setCart((prev) => {
      const prevExisting = prev.find(
        (item) => (item.lineKey ?? item.productId) === lineKey,
      );
      if (prevExisting) {
        return prev.map((item) =>
          (item.lineKey ?? item.productId) === lineKey
            ? { ...item, available: stock, quantity: item.quantity + 1 }
            : item,
        );
      }

      return [
        ...prev,
        {
          lineKey,
          productId: product.id,
          productUnitId,
          name: product.name,
          sku: product.sku,
          unit: unitName,
          baseUnit: product.unit,
          conversionQty,
          price: unitPrice,
          available: stock,
          quantity: 1,
          availableUnits,
        },
      ];
    });
    return true;
  }

  function handleBarcodeSubmit() {
    addByScannedCode(searchQuery);
  }

  function handleUpdateQty(lineKey: string, delta: number) {
    if (locked) return;
    setCart((prev) =>
      prev
        .map((item) => {
          if ((item.lineKey ?? item.productId) !== lineKey) return item;
          const next = item.quantity + delta;
          if (next <= 0) return null;
          const conv = item.conversionQty ?? 1;
          const usedBaseByOthers = prev
            .filter(
              (other) =>
                other.productId === item.productId &&
                (other.lineKey ?? other.productId) !== lineKey,
            )
            .reduce(
              (sum, other) =>
                sum + other.quantity * (other.conversionQty ?? 1),
              0,
            );
          const maxQty = Math.max(
            0,
            Math.floor((item.available - usedBaseByOthers) / conv),
          );
          return { ...item, quantity: Math.min(next, maxQty) };
        })
        .filter((x): x is CartLine => x !== null && x.quantity > 0),
    );
  }

  function handleChangeCartUnit(lineKey: string, nextProductUnitId: string) {
    if (locked) return;
    setCart((prev) => {
      const target = prev.find(
        (item) => (item.lineKey ?? item.productId) === lineKey,
      );
      if (!target || !target.availableUnits) return prev;
      const chosen = target.availableUnits.find(
        (u) => (u.id ?? '') === nextProductUnitId,
      );
      if (!chosen) return prev;
      const nextKey = `${target.productId}::${chosen.id ?? 'base'}`;
      if (nextKey === lineKey) return prev;

      const usedBaseByOthers = prev
        .filter(
          (other) =>
            other.productId === target.productId &&
            (other.lineKey ?? other.productId) !== lineKey,
        )
        .reduce(
          (sum, other) => sum + other.quantity * (other.conversionQty ?? 1),
          0,
        );
      const maxQty = Math.floor(
        (target.available - usedBaseByOthers) / chosen.conversionQty,
      );
      if (maxQty < 1) {
        setToast(
          `Stok ${target.name} tidak cukup untuk satuan ${chosen.unitName}.`,
        );
        return prev;
      }

      const existingSameUnit = prev.find(
        (item) => (item.lineKey ?? item.productId) === nextKey,
      );
      if (existingSameUnit) {
        const mergedQty = Math.min(
          existingSameUnit.quantity + target.quantity,
          maxQty + existingSameUnit.quantity,
        );
        return prev
          .filter((item) => (item.lineKey ?? item.productId) !== lineKey)
          .map((item) =>
            (item.lineKey ?? item.productId) === nextKey
              ? { ...item, quantity: mergedQty }
              : item,
          );
      }

      return prev.map((item) =>
        (item.lineKey ?? item.productId) === lineKey
          ? {
              ...item,
              lineKey: nextKey,
              productUnitId: chosen.id,
              unit: chosen.unitName,
              conversionQty: chosen.conversionQty,
              price: chosen.sellingPrice,
              quantity: Math.min(item.quantity, maxQty),
            }
          : item,
      );
    });
  }

  function handleRemoveItem(lineKey: string) {
    if (locked) return;
    setCart((prev) =>
      prev.filter((item) => (item.lineKey ?? item.productId) !== lineKey),
    );
  }

  function handleClearCart() {
    if (locked) return;
    setCart([]);
  }

  function handleStoreChange(nextStoreId: string) {
    if (locked) return;
    setSelectedStoreId(nextStoreId);
    setCart([]);
    setSearchQuery('');
    setSelectedCategoryId('ALL');
  }

  async function submitSale(
    method: PosPaymentMethod,
    cashPaid: number,
    replayIntent?: SaleIntent,
  ) {
    if (submitting.current) return;
    const activeOrg = org;
    if (!activeOrg) return;

    const current =
      replayIntent ??
      createIntent(selectedStoreId, cart, {
        paymentMethod: method,
        cashPaid: cashPaid.toFixed(2),
      });
    const isReplay = !!replayIntent;

    submitting.current = true;
    setBusy(true);
    setError(undefined);
    setStatusMessage('');

    try {
      pendingIntents.set(intentScope, current);
      setIntent(current);

      const sale = await api<SaleDetailData>(
        `/organizations/${activeOrg.id}/sales`,
        'POST',
        current.body,
        AbortSignal.timeout(20000),
        current.key,
      );

      pendingIntents.delete(intentScope);
      if (!mounted.current) return;

      setIntent(null);
      setCompletedMethod(method);
      setCompletedCashPaid(cashPaid);
      setCompletedSale(sale);
      setCart([]);
      setMobileView('menu');

      await client.invalidateQueries({ queryKey: ['business', activeOrg.id] });
      await client.invalidateQueries({
        queryKey: ['dashboard-summary', activeOrg.id],
      });
    } catch (e) {
      if (!mounted.current) return;
      setError(e);

      if (
        !isReplay &&
        e instanceof ApiError &&
        e.status >= 400 &&
        e.status < 500 &&
        ![408, 429].includes(e.status)
      ) {
        pendingIntents.delete(intentScope);
        setIntent(null);
        setStatusMessage(
          e.status === 409
            ? 'Penjualan belum tercatat karena stok atau status produk berubah. Periksa stok terbaru lalu coba lagi.'
            : 'Permintaan ditolak. Periksa jumlah item dan hak akses Anda.',
        );
        await client.invalidateQueries({ queryKey: ['business', activeOrg.id] });
      } else {
        setStatusMessage(
          'Hasil transaksi belum dapat dipastikan. Jangan membuat transaksi baru. Gunakan tombol Periksa / Kirim Ulang.',
        );
      }
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await api('/auth/logout', 'POST');
      resetCsrf();
      client.clear();
      navigate('/login', { replace: true });
    } catch (e) {
      setError(e);
    }
  }

  return (
    <div className="h-dvh w-screen flex flex-col bg-slate-50 overflow-hidden antialiased text-slate-900">
      {/* Standalone POS Top Header (No Admin Sidebar) */}
      <PosHeader
        orgName={org.name}
        orgSlug={org.slug}
        userDisplayName={session.data?.user.displayName ?? 'Kasir'}
        roleCode={org.roleCode}
        stores={stores.data?.items ?? []}
        selectedStoreId={selectedStoreId}
        onStoreChange={handleStoreChange}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onBarcodeSubmit={handleBarcodeSubmit}
        onLogout={() => void handleLogout()}
        storeLocked={locked || cart.length > 0}
        searchInputRef={searchInputRef}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
      />

      {/* Split Main Workspace: Left Product Catalog + Right Fixed Cart */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left Side: Category Pills & Visual Product Grid */}
        <section
          aria-label="Katalog produk kasir"
          className={`${
            mobileView === 'menu' ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col min-w-0 min-h-0 overflow-hidden relative`}
        >
          <PosCategoryFilter
            categories={resolvedCategories}
            selectedCategoryId={selectedCategoryId}
            onSelectCategory={setSelectedCategoryId}
            totalCount={allProducts.length}
            categoryCounts={categoryCounts}
          />

          <div className="flex-1 overflow-y-auto p-4 lg:p-6 pb-24 lg:pb-6">
            <ErrorNotice
              error={
                stores.error ??
                (canReadCategories ? categories.error : undefined) ??
                products.error ??
                inventory.error
              }
            />

            <FloatingToast
              message={toast}
              onDismiss={() => setToast('')}
              durationMs={2600}
              variant="dark"
              position="bottom-left"
            />

            <PosProductGrid
              products={filteredProducts}
              stockByProductId={stockByProductId}
              cart={cart}
              isLoading={
                stores.isPending || products.isPending || inventory.isPending
              }
              disabled={locked}
              onAddToCart={handleAddToCart}
            />
          </div>

          {/* Mobile Floating Cart Trigger Bar */}
          {cart.length > 0 && (
            <div className="lg:hidden fixed bottom-4 inset-x-4 z-30 pb-safe">
              <button
                type="button"
                onClick={() => setMobileView('cart')}
                className="w-full min-h-[52px] bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white px-5 py-3.5 rounded-2xl shadow-lg flex items-center justify-between font-bold text-sm transition cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <span
                    key={totalUnits}
                    className="bg-white/20 px-2 py-0.5 rounded-full text-xs tabular-nums badge-pop"
                  >
                    {totalUnits} unit
                  </span>
                  <span>Lihat Keranjang</span>
                </span>
                <span className="tabular-nums">
                  {formatRupiah(grandTotalNum)}
                </span>
              </button>
            </div>
          )}
        </section>

        {/* Right Side: Fixed Cart Sidebar */}
        <PosCartSidebar
          cart={cart}
          locked={locked}
          onUpdateQty={handleUpdateQty}
          onChangeUnit={handleChangeCartUnit}
          onRemoveItem={handleRemoveItem}
          onClearCart={handleClearCart}
          onCheckout={() => openPaymentModal('SELECT')}
          mobileView={mobileView}
          onBackToMenu={() => setMobileView('menu')}
        />
      </div>

      {/* Payment & Thermal Receipt Modal */}
      {paymentOpen && (
        <PosPaymentModal
          orgName={org.name}
          orgSlug={org.slug}
          grandTotal={grandTotalNum}
          initialStep={paymentPreset.step}
          initialCashValue={paymentPreset.cashValue}
          busy={busy}
          error={error}
          statusMessage={statusMessage}
          pendingIntent={intent}
          completedSale={completedSale}
          completedPaymentMethod={completedMethod}
          completedCashPaid={completedCashPaid}
          onConfirmPayment={async (method, cashPaid) => {
            await submitSale(method, cashPaid);
          }}
          onRetryPending={async () => {
            if (intent) {
              await submitSale(completedMethod, completedCashPaid || grandTotalNum, intent);
            }
          }}
          onNewTransaction={() => {
            setCompletedSale(null);
            setError(undefined);
            setStatusMessage('');
            setPaymentOpen(false);
          }}
          onClose={() => {
            if (!busy && !intent) {
              setPaymentOpen(false);
            }
          }}
        />
      )}
    </div>
  );
}
