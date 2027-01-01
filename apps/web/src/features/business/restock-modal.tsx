import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { ErrorNotice } from '../../components/feedback';
import { useConfirm } from '../../components/confirm';
import { useOverlayDismiss } from '../../components/use-overlay-dismiss';
import { OverlayPortal } from '../../components/portal';
import { useBusinessList, type BusinessRecord } from './data';
import { refreshBusinessQueries } from './refresh';

interface ProductUnitOption {
  id: string;
  unitName: string;
  conversionQty: number;
  sellingPrice: string;
}

interface RestockProduct extends BusinessRecord {
  sku: string;
  unit: string;
  defaultCost?: string | null;
  unitPrices?: ProductUnitOption[];
}

interface RestockModalProps {
  orgId: string;
  initialStoreId?: string;
  initialProductId?: string;
  initialProductLabel?: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function RestockModal({
  orgId,
  initialStoreId = '',
  initialProductId = '',
  initialProductLabel,
  onClose,
  onSuccess,
}: RestockModalProps) {
  const client = useQueryClient();
  const confirm = useConfirm();

  const stores = useBusinessList<BusinessRecord>(
    orgId,
    'stores',
    new URLSearchParams({ pageSize: '100', active: 'true' }),
  );
  const products = useBusinessList<RestockProduct>(
    orgId,
    'products',
    new URLSearchParams({ pageSize: '100', active: 'true' }),
  );
  const suppliers = useBusinessList<BusinessRecord>(
    orgId,
    'suppliers',
    new URLSearchParams({ pageSize: '100', active: 'true' }),
  );

  const [storeId, setStoreId] = useState(initialStoreId);
  const [productId, setProductId] = useState(initialProductId);
  const [supplierId, setSupplierId] = useState('');
  const [productUnitId, setProductUnitId] = useState('');
  const [purchaseQuantity, setPurchaseQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  const {
    onBackdropMouseDown,
    requestClose,
    backdropMotionClass,
    sheetMotionClass,
    sheetDragStyle,
    dragHandleProps,
  } = useOverlayDismiss(true, onClose, busy);

  useEffect(() => {
    if (!storeId && stores.data?.items[0]) {
      setStoreId(stores.data.items[0].id);
    }
  }, [storeId, stores.data?.items]);

  const selectedProduct = useMemo(
    () => products.data?.items.find((p) => p.id === productId),
    [products.data?.items, productId],
  );

  useEffect(() => {
    setProductUnitId('');
  }, [productId]);

  const unitOptions = useMemo(() => {
    if (!selectedProduct) return [];
    const base = {
      id: '',
      label: `${selectedProduct.unit} (Satuan Dasar · 1 ${selectedProduct.unit})`,
      unitName: selectedProduct.unit,
      conversionQty: 1,
    };
    const extras = (selectedProduct.unitPrices ?? []).map((u) => ({
      id: u.id,
      label: `${u.unitName} (1 ${u.unitName} = ${u.conversionQty} ${selectedProduct.unit})`,
      unitName: u.unitName,
      conversionQty: u.conversionQty,
    }));
    return [base, ...extras];
  }, [selectedProduct]);

  const selectedUnit =
    unitOptions.find((u) => u.id === productUnitId) ?? unitOptions[0];

  const qtyInt = Number.parseInt(purchaseQuantity, 10);
  const validQty = Number.isInteger(qtyInt) && qtyInt >= 1 && qtyInt <= 1000000;
  const addedBaseUnits =
    validQty && selectedUnit ? qtyInt * selectedUnit.conversionQty : 0;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!storeId || !productId || !validQty || !selectedProduct || !selectedUnit) {
      return;
    }

    const supplierName = suppliers.data?.items.find(
      (s) => s.id === supplierId,
    )?.name;
    const isConfirmed = await confirm({
      title: 'Konfirmasi Terima Barang (Restock)',
      message: `Catat barang masuk ${qtyInt} ${selectedUnit.unitName} (+${addedBaseUnits.toLocaleString('id-ID')} ${selectedProduct.unit}) untuk ${selectedProduct.name}${supplierName ? ` dari ${supplierName}` : ''}? Stok dan buku besar mutasi akan diperbarui permanen.`,
      confirmText: 'Ya, Terima Barang',
      cancelText: 'Batal',
      variant: 'primary',
    });
    if (!isConfirmed) return;

    setBusy(true);
    setError(undefined);
    try {
      const res = await api<{
        addedBaseUnits: number;
        baseUnit: string;
        purchaseUnit: string;
        purchaseQuantity: number;
      }>(`/organizations/${orgId}/inventory/restock`, 'POST', {
        storeId,
        productId,
        supplierId: supplierId || undefined,
        productUnitId: productUnitId || undefined,
        purchaseQuantity: qtyInt,
        unitCost: unitCost.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      await refreshBusinessQueries(client, orgId, [
        'inventory',
        'stock-movements',
        'products',
      ]);
      await client.invalidateQueries({ queryKey: ['dashboard-summary', orgId] });
      await client.invalidateQueries({
        queryKey: ['decision-support-evaluation', orgId],
      });

      onSuccess(
        `Restock berhasil: +${res.addedBaseUnits.toLocaleString('id-ID')} ${res.baseUnit} (${res.purchaseQuantity} ${res.purchaseUnit}) untuk ${selectedProduct.name}.`,
      );
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <OverlayPortal>
      <div
        style={{ margin: 0 }}
        onMouseDown={onBackdropMouseDown}
        className={`fixed inset-0 z-50 overflow-hidden bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 ${backdropMotionClass}`}
      >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Terima Barang Masuk (Restock Supplier)"
        style={sheetDragStyle}
        className={`bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-7 shadow-2xl border border-slate-100 pb-safe ${sheetMotionClass}`}
      >
        <div {...dragHandleProps} className="touch-none sm:touch-auto">
          <div className="sm:hidden pb-3 flex justify-center">
            <span className="w-10 h-1.5 rounded-full bg-slate-300" />
          </div>
          <div className="flex items-start justify-between gap-3 mb-4 border-b border-slate-100 pb-4">
            <div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[#00897b] text-[10px] font-bold uppercase tracking-wider mb-1">
                Penerimaan Barang · Konversi Multi-Satuan
              </span>
              <h2 className="text-lg font-black text-slate-900">
                Terima Barang (Restock)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {initialProductLabel
                  ? `Catat stok masuk dari supplier untuk ${initialProductLabel}.`
                  : 'Pilih satuan kulakan (bungkus, karung, dus) dan sistem otomatis mengonversi ke satuan stok toko.'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup modal restock"
              disabled={busy}
              onClick={requestClose}
              className="w-8 h-8 rounded-full border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 flex items-center justify-center shrink-0 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        <ErrorNotice error={error ?? stores.error ?? products.error} />

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 mt-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="restock-store"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Toko Tujuan
              </label>
              <select
                id="restock-store"
                required
                value={storeId}
                disabled={busy}
                onChange={(e) => setStoreId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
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
              <label
                htmlFor="restock-supplier"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Supplier (Opsional)
              </label>
              <select
                id="restock-supplier"
                value={supplierId}
                disabled={busy}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
              >
                <option value="">Tanpa supplier / belanja langsung</option>
                {suppliers.data?.items.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="restock-product"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Produk yang Diterima
            </label>
            <select
              id="restock-product"
              required
              value={productId}
              disabled={busy}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
            >
              <option value="">Pilih produk aktif</option>
              {products.data?.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) · /{p.unit}
                </option>
              ))}
            </select>
          </div>

          {selectedProduct && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="restock-unit"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Satuan Beli / Kulakan
                </label>
                <select
                  id="restock-unit"
                  value={productUnitId}
                  disabled={busy}
                  onChange={(e) => setProductUnitId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
                >
                  {unitOptions.map((u) => (
                    <option key={u.id || 'base'} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="restock-qty"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Jumlah Beli ({selectedUnit?.unitName ?? selectedProduct.unit})
                </label>
                <input
                  id="restock-qty"
                  type="number"
                  min={1}
                  max={1000000}
                  required
                  disabled={busy}
                  value={purchaseQuantity}
                  onChange={(e) => setPurchaseQuantity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
                />
              </div>
            </div>
          )}

          {/* Live Conversion Preview Box */}
          {selectedProduct && selectedUnit && validQty && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 flex items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                  Otomatis Masuk ke Stok Toko
                </span>
                <p className="text-xs text-slate-700 mt-0.5 tabular-nums">
                  {qtyInt.toLocaleString('id-ID')} {selectedUnit.unitName} ×{' '}
                  {selectedUnit.conversionQty} {selectedProduct.unit}
                </p>
              </div>
              <strong className="text-lg font-black text-[#00897b] tabular-nums shrink-0">
                +{addedBaseUnits.toLocaleString('id-ID')} {selectedProduct.unit}
              </strong>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="restock-cost"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Harga Beli / Satuan (Opsional)
              </label>
              <input
                id="restock-cost"
                type="text"
                inputMode="decimal"
                disabled={busy}
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                placeholder="Misal: 25000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
              />
            </div>

            <div>
              <label
                htmlFor="restock-notes"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                No. Nota / Catatan (Opsional)
              </label>
              <input
                id="restock-notes"
                type="text"
                maxLength={300}
                disabled={busy}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: Nota #INV-104"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={requestClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy || !storeId || !productId || !validQty}
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer shadow-sm shadow-[#00897b]/30 disabled:opacity-50"
            >
              {busy ? 'Menyimpan…' : 'Catat Barang Masuk'}
            </button>
          </div>
        </form>
      </div>
    </div>
    </OverlayPortal>
  );
}
