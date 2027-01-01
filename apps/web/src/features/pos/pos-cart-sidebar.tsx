import { estimate, type CartLine } from '../sales/data';
import { formatRupiah } from './types';

interface PosCartSidebarProps {
  cart: CartLine[];
  locked: boolean;
  onUpdateQty: (lineKey: string, delta: number) => void;
  onChangeUnit: (lineKey: string, nextProductUnitId: string) => void;
  onRemoveItem: (lineKey: string) => void;
  onClearCart: () => void;
  onCheckout: () => void;
  mobileView: 'menu' | 'cart';
  onBackToMenu: () => void;
}

export function PosCartSidebar({
  cart,
  locked,
  onUpdateQty,
  onChangeUnit,
  onRemoveItem,
  onClearCart,
  onCheckout,
  mobileView,
  onBackToMenu,
}: PosCartSidebarProps) {
  const totalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);
  const grandTotalStr = estimate(cart);
  const grandTotalNum = Number(grandTotalStr) || 0;

  return (
    <aside
      aria-label="Keranjang belanja kasir"
      className={`${
        mobileView === 'cart' ? 'flex' : 'hidden lg:flex'
      } w-full lg:w-[420px] bg-white border-l border-slate-200 flex-col h-full shrink-0 z-10`}
    >
      {/* Cart Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToMenu}
            aria-label="Kembali ke katalog"
            className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </button>
          <div>
            <h2 className="font-bold text-slate-900 text-base leading-tight">
              Keranjang Belanja
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {cart.length} produk · {totalUnits} unit dipilih
            </p>
          </div>
        </div>

        {cart.length > 0 && (
          <button
            type="button"
            disabled={locked}
            onClick={onClearCart}
            className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition cursor-pointer disabled:opacity-40"
          >
            Kosongkan
          </button>
        )}
      </div>

      {/* Cart Items List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {cart.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 text-slate-400">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <circle cx="9" cy="21" r="1" />
                <circle cx="20" cy="21" r="1" />
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
              </svg>
            </div>
            <p className="font-semibold text-slate-700 text-sm">
              Keranjang masih kosong
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-[230px]">
              Klik kartu produk di sebelah kiri atau scan barcode untuk memulai transaksi.
            </p>
          </div>
        ) : (
          cart.map((item) => {
            const lineKey = item.lineKey ?? item.productId;
            const lineTotal = estimate([item]);
            const conv = item.conversionQty ?? 1;
            const usedBaseByOthers = cart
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
            const maxQtyForLine = Math.max(
              0,
              Math.floor((item.available - usedBaseByOthers) / conv),
            );
            const hasMultiUnits = (item.availableUnits?.length ?? 0) > 1;
            return (
              <div
                key={lineKey}
                className="flex items-start justify-between gap-3 p-3 bg-slate-50/90 rounded-xl border border-slate-200/70 cart-line-in"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900 text-sm leading-snug truncate">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {item.sku} · {formatRupiah(item.price)}/{item.unit || 'pcs'}
                  </p>
                  {hasMultiUnits && item.availableUnits && (
                    <div className="mt-1.5">
                      <select
                        aria-label={`Pilih satuan ${item.name}`}
                        disabled={locked}
                        value={item.productUnitId ?? ''}
                        onChange={(e) => onChangeUnit(lineKey, e.target.value)}
                        className="w-full max-w-[210px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        {item.availableUnits.map((opt) => (
                          <option
                            key={opt.id ?? 'base'}
                            value={opt.id ?? ''}
                            disabled={
                              item.available - usedBaseByOthers <
                              opt.conversionQty
                            }
                          >
                            {opt.unitName}
                            {opt.conversionQty > 1
                              ? ` (${opt.conversionQty} ${item.baseUnit ?? 'pcs'})`
                              : ''}{' '}
                            - {formatRupiah(opt.sellingPrice)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="flex items-center gap-2 mt-1">
                    <p className="text-xs font-extrabold text-emerald-700 tabular-nums">
                      {formatRupiah(lineTotal)}
                    </p>
                    {conv > 1 && (
                      <span className="text-[10px] font-semibold text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded tabular-nums">
                        Potong stok: {item.quantity * conv}{' '}
                        {item.baseUnit ?? 'unit'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Quantity Stepper & Delete */}
                <div className="flex items-center gap-1.5 shrink-0 self-center">
                  <div className="flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
                    <button
                      type="button"
                      disabled={locked}
                      aria-label={`Kurangi jumlah ${item.name}`}
                      onClick={() => onUpdateQty(lineKey, -1)}
                      className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-100 font-bold text-sm cursor-pointer disabled:opacity-40"
                    >
                      -
                    </button>
                    <span
                      aria-label={`Jumlah ${item.name}`}
                      className="w-8 text-center text-xs font-bold text-slate-900 tabular-nums"
                    >
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={locked || item.quantity >= maxQtyForLine}
                      aria-label={`Tambah jumlah ${item.name}`}
                      onClick={() => onUpdateQty(lineKey, 1)}
                      className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-100 font-bold text-sm cursor-pointer disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={locked}
                    aria-label={`Hapus ${item.name}`}
                    onClick={() => onRemoveItem(lineKey)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer disabled:opacity-40"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Checkout Summary */}
      <div className="p-5 border-t border-slate-200 bg-slate-50/70 space-y-3 shrink-0">
        <div className="space-y-1.5 text-xs text-slate-600">
          <div className="flex items-center justify-between">
            <span>Subtotal ({totalUnits} unit)</span>
            <span className="font-semibold text-slate-800 tabular-nums">
              {formatRupiah(grandTotalNum)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Pemotongan stok</span>
            <span>Otomatis saat bayar</span>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
          <span className="font-bold text-slate-900 text-sm">Total Bayar</span>
          <span className="text-2xl font-black text-emerald-700 tabular-nums">
            {formatRupiah(grandTotalNum)}
          </span>
        </div>

        <button
          type="button"
          disabled={cart.length === 0 || locked}
          onClick={onCheckout}
          className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md shadow-emerald-600/20 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer flex items-center justify-center gap-2 text-sm"
        >
          <span>Lanjut Pembayaran</span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
          >
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
          </svg>
        </button>

        <div
          aria-label="Pintasan keyboard kasir"
          className="hidden lg:flex items-center justify-center gap-3 text-[10px] font-semibold text-slate-400 pt-0.5"
        >
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-600">
              F2
            </kbd>
            <span>Cari/Scan</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-600">
              F8
            </kbd>
            <span>Bayar</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-600">
              F9
            </kbd>
            <span>Tunai Pas</span>
          </span>
        </div>
      </div>
    </aside>
  );
}
