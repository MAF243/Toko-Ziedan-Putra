import type { CartLine } from '../sales/data';
import { PosGridSkeleton } from '../../components/skeleton';
import { formatRupiah, type PosProduct, type PosProductUnit } from './types';

interface PosProductGridProps {
  products: PosProduct[];
  stockByProductId: Map<string, number>;
  cart: CartLine[];
  isLoading: boolean;
  disabled: boolean;
  onAddToCart: (
    product: PosProduct,
    stock: number,
    selectedUnit?: PosProductUnit,
  ) => void;
}

export function PosProductGrid({
  products,
  stockByProductId,
  cart,
  isLoading,
  disabled,
  onAddToCart,
}: PosProductGridProps) {
  if (isLoading) {
    return <PosGridSkeleton count={8} />;
  }

  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-400">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
            <line x1="12" y1="22.08" x2="12" y2="12" />
          </svg>
        </div>
        <p className="text-sm font-semibold text-slate-600">
          Produk tidak ditemukan
        </p>
        <p className="text-xs text-slate-400 mt-1">
          Coba ubah kata kunci pencarian atau pilih kategori lain.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 lg:gap-4">
      {products.map((product) => {
        const stock = stockByProductId.get(product.id) ?? 0;
        const lowThreshold = product.lowStockThreshold ?? 10;
        const isOutOfStock = stock <= 0;
        const isLowStock = stock > 0 && stock <= lowThreshold;
        const productCartLines = cart.filter(
          (item) => item.productId === product.id,
        );
        const usedBaseStock = productCartLines.reduce(
          (sum, item) => sum + item.quantity * (item.conversionQty ?? 1),
          0,
        );
        const remainingBaseStock = Math.max(0, stock - usedBaseStock);
        const cartLineQtySum = productCartLines.reduce(
          (sum, item) => sum + item.quantity,
          0,
        );
        const reachedMax = remainingBaseStock < 1 && stock > 0;
        const isCardDisabled = disabled || isOutOfStock || reachedMax;
        const extraUnits = product.unitPrices ?? [];

        return (
          <div
            key={product.id}
            className={`group relative bg-white rounded-2xl border transition-all duration-200 flex flex-col justify-between select-none ${
              isOutOfStock
                ? 'border-slate-200 opacity-60'
                : cartLineQtySum > 0
                  ? 'border-emerald-500 ring-2 ring-emerald-500/15 shadow-xs hover:-translate-y-0.5 hover:shadow-md'
                  : 'border-slate-200/90 hover:border-emerald-400 hover:-translate-y-0.5 hover:shadow-md'
            }`}
          >
            {/* Active Cart Quantity Badge */}
            {cartLineQtySum > 0 && (
              <span
                key={cartLineQtySum}
                className="absolute -top-2 -right-2 bg-emerald-600 text-white text-xs font-bold min-w-7 h-7 px-1.5 rounded-full flex items-center justify-center shadow-md z-10 border-2 border-white tabular-nums badge-pop"
              >
                {cartLineQtySum}
              </span>
            )}

            <button
              type="button"
              disabled={isCardDisabled}
              aria-label={`Tambah ${product.name} ke keranjang`}
              onClick={() => onAddToCart(product, stock)}
              className={`text-left p-3.5 flex-1 flex flex-col justify-between w-full rounded-2xl ${
                isCardDisabled
                  ? 'cursor-not-allowed'
                  : 'cursor-pointer active:scale-[0.98]'
              }`}
            >
              <div className="w-full">
                {/* Product Visual Tile */}
                <div className="h-24 w-full bg-slate-50 border border-slate-100 rounded-xl mb-3 flex flex-col items-center justify-center relative overflow-hidden">
                  {typeof product.imageUrl === 'string' &&
                  product.imageUrl.startsWith('data:image/') ? (
                    <>
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <span className="absolute bottom-1.5 left-1.5 text-[10px] font-mono font-semibold text-slate-700 bg-white/90 backdrop-blur-xs px-1.5 py-0.5 rounded-md border border-slate-200/80 truncate max-w-[85%] shadow-2xs">
                        {product.sku}
                      </span>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center px-2">
                      <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 text-emerald-700 flex items-center justify-center shadow-2xs mb-1.5 group-hover:scale-105 transition-transform">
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
                      <span className="text-[10px] font-mono font-semibold text-slate-500 bg-white/90 px-2 py-0.5 rounded-md border border-slate-200/70 truncate max-w-full">
                        {product.sku}
                      </span>
                    </div>
                  )}

                  {isOutOfStock && (
                    <div className="absolute inset-0 bg-slate-900/55 flex items-center justify-center">
                      <span className="bg-rose-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-full tracking-wide">
                        STOK HABIS
                      </span>
                    </div>
                  )}
                </div>

                {/* Category & Unit Metadata */}
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 truncate">
                    {product.category?.name ?? 'Umum'}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                    /{product.unit || 'pcs'}
                  </span>
                </div>

                {/* Product Name */}
                <h3 className="font-bold text-slate-900 text-xs sm:text-sm leading-snug line-clamp-2 min-h-[2.25rem]">
                  {product.name}
                </h3>
              </div>

              {/* Footer: Price & Stock */}
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-end justify-between gap-2 w-full">
                <p className="font-extrabold text-emerald-700 text-sm sm:text-base tabular-nums">
                  {formatRupiah(product.sellingPrice)}
                </p>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                    isOutOfStock
                      ? 'bg-rose-50 text-rose-600'
                      : isLowStock
                        ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Stok: {stock} {product.unit || 'pcs'}
                </span>
              </div>
            </button>

            {/* Quick Multi-Unit Selector Pills (sibling of main button, valid HTML) */}
            {extraUnits.length > 0 && !isOutOfStock && (
              <div className="px-3 pb-3 pt-1 flex flex-wrap gap-1.5 border-t border-slate-100/90">
                {extraUnits.map((u) => {
                  const canAddUnit =
                    !disabled && remainingBaseStock >= u.conversionQty;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={!canAddUnit}
                      aria-label={`Tambah ${product.name} satuan ${u.unitName} ke keranjang`}
                      onClick={() => onAddToCart(product, stock, u)}
                      className="flex-1 min-w-[92px] px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 hover:text-white border border-emerald-200/90 text-emerald-800 text-[10px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed text-center tabular-nums"
                    >
                      + {u.unitName} ({formatRupiah(u.sellingPrice)})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
