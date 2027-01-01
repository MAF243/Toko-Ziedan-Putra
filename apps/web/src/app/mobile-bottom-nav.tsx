import { Link } from 'react-router-dom';
import type { Organization } from '../features/auth/session';
import { useOverlayDismiss } from '../components/use-overlay-dismiss';
import { OverlayPortal } from '../components/portal';
import {
  canAccessDecisionSupport,
  canManageImports,
} from '../features/historical-import/data';

interface MobileBottomNavProps {
  org: Organization;
  base: string;
  isNavActive: (key: string) => boolean;
  moreOpen: boolean;
  onOpenMore: () => void;
  onCloseMore: () => void;
  onLogout: () => void;
  userDisplayName: string;
  roleLabel: string;
}

export function MobileBottomNav({
  org,
  base,
  isNavActive,
  moreOpen,
  onOpenMore,
  onCloseMore,
  onLogout,
  userDisplayName,
  roleLabel,
}: MobileBottomNavProps) {
  const {
    onBackdropMouseDown,
    requestClose,
    backdropMotionClass,
    sheetMotionClass,
    sheetDragStyle,
    dragHandleProps,
  } = useOverlayDismiss(moreOpen, onCloseMore);

  const canPos = org.permissions.includes('sale.create');
  const canProducts = org.permissions.includes('product.read');
  const canInventory = org.permissions.includes('inventory.read');

  const moreRouteActive =
    isNavActive('stores') ||
    isNavActive('suppliers') ||
    isNavActive('movements') ||
    isNavActive('sales') ||
    isNavActive('decision-support') ||
    isNavActive('analytics') ||
    isNavActive('historical-imports') ||
    isNavActive('members') ||
    isNavActive('settings');

  return (
    <>
      {/* Fixed Native Bottom Tab Bar (Mobile & Tablet < 1024px) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_-4px_rgba(15,23,42,0.08)] pb-safe"
      >
        <div className="grid grid-cols-5 items-end h-[64px] px-1 max-w-xl mx-auto">
          {/* Tab 1: Beranda */}
          <Link
            to={`${base}/dashboard`}
            aria-current={isNavActive('dashboard') ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 h-full min-h-[48px] rounded-xl transition active:scale-95 ${
              isNavActive('dashboard')
                ? 'text-[#00897b] font-bold'
                : 'text-slate-500 font-medium'
            }`}
          >
            <span
              className={`w-9 h-7 rounded-full flex items-center justify-center transition ${
                isNavActive('dashboard') ? 'bg-emerald-50' : ''
              }`}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={isNavActive('dashboard') ? '2.4' : '1.9'}
              >
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
            </span>
            <span className="text-[10px] leading-none">Beranda</span>
          </Link>

          {/* Tab 2: Produk */}
          {canProducts ? (
            <Link
              to={`${base}/products`}
              aria-current={isNavActive('products') ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 h-full min-h-[48px] rounded-xl transition active:scale-95 ${
                isNavActive('products')
                  ? 'text-[#00897b] font-bold'
                  : 'text-slate-500 font-medium'
              }`}
            >
              <span
                className={`w-9 h-7 rounded-full flex items-center justify-center transition ${
                  isNavActive('products') ? 'bg-emerald-50' : ''
                }`}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={isNavActive('products') ? '2.4' : '1.9'}
                >
                  <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                  <line x1="7" y1="7" x2="7.01" y2="7" />
                </svg>
              </span>
              <span className="text-[10px] leading-none">Produk</span>
            </Link>
          ) : (
            <div />
          )}

          {/* Tab 3 (Center): Kasir POS Elevated Native Button */}
          {canPos ? (
            <Link
              to={`/pos/${org.slug}`}
              className="flex flex-col items-center justify-end pb-1.5 h-full group active:scale-95 transition"
            >
              <span className="w-12 h-12 -mt-5 rounded-2xl bg-[#00897b] group-hover:bg-[#00796b] text-white shadow-lg shadow-[#00897b]/35 border-4 border-white flex items-center justify-center transition">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                >
                  <circle cx="9" cy="21" r="1" />
                  <circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                </svg>
              </span>
              <span className="text-[10px] font-bold text-[#00897b] leading-none mt-1">
                Kasir
              </span>
            </Link>
          ) : (
            <div />
          )}

          {/* Tab 4: Stok */}
          {canInventory ? (
            <Link
              to={`${base}/inventory`}
              aria-current={isNavActive('inventory') ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 h-full min-h-[48px] rounded-xl transition active:scale-95 ${
                isNavActive('inventory')
                  ? 'text-[#00897b] font-bold'
                  : 'text-slate-500 font-medium'
              }`}
            >
              <span
                className={`w-9 h-7 rounded-full flex items-center justify-center transition ${
                  isNavActive('inventory') ? 'bg-emerald-50' : ''
                }`}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={isNavActive('inventory') ? '2.4' : '1.9'}
                >
                  <polygon points="12 2 2 7 12 12 22 7 12 2" />
                  <polyline points="2 17 12 22 22 17" />
                  <polyline points="2 12 12 17 22 12" />
                </svg>
              </span>
              <span className="text-[10px] leading-none">Stok</span>
            </Link>
          ) : (
            <div />
          )}

          {/* Tab 5: Menu Lainnya */}
          <button
            type="button"
            aria-label="Buka semua menu"
            aria-expanded={moreOpen}
            onClick={onOpenMore}
            className={`flex flex-col items-center justify-center gap-1 h-full min-h-[48px] rounded-xl transition active:scale-95 cursor-pointer ${
              moreOpen || moreRouteActive
                ? 'text-[#00897b] font-bold'
                : 'text-slate-500 font-medium'
            }`}
          >
            <span
              className={`w-9 h-7 rounded-full flex items-center justify-center transition ${
                moreOpen || moreRouteActive ? 'bg-emerald-50' : ''
              }`}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={moreOpen || moreRouteActive ? '2.4' : '1.9'}
              >
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
              </svg>
            </span>
            <span className="text-[10px] leading-none">Menu</span>
          </button>
        </div>
      </nav>

      {/* Native Mobile Bottom Sheet: All Modules & Account */}
      {moreOpen && (
        <OverlayPortal>
          <div
            style={{ margin: 0 }}
            onMouseDown={onBackdropMouseDown}
            className={`lg:hidden fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end justify-center ${backdropMotionClass}`}
          >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu aplikasi mobile"
            style={sheetDragStyle}
            className={`bg-white w-full max-w-lg max-h-[86dvh] rounded-t-3xl shadow-2xl flex flex-col overflow-hidden pb-safe ${sheetMotionClass}`}
          >
            {/* Native Drag Handle Pill & Swipe Header */}
            <div {...dragHandleProps} className="shrink-0 touch-none select-none">
              <div className="pt-3 pb-1 flex justify-center">
                <span className="w-10 h-1.5 rounded-full bg-slate-300" />
              </div>

              {/* Sheet Header: User & Workspace */}
              <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#00897b] to-[#26a69a] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
                    {userDisplayName?.[0]?.toUpperCase() ?? 'U'}
                  </div>
                  <div className="min-w-0">
                    <strong className="text-sm font-black text-slate-900 block truncate">
                      {userDisplayName}
                    </strong>
                    <span className="text-xs text-slate-500 block truncate">
                      {org.name} · {roleLabel}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup menu"
                  onClick={requestClose}
                  className="w-10 h-10 rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Scrollable Native App Menu Groups */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {/* Operasional */}
              <div className="space-y-1.5">
                <span className="px-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Operasional Toko
                </span>
                <div className="bg-slate-50/90 rounded-2xl border border-slate-200/70 divide-y divide-slate-200/60 overflow-hidden">
                  {org.permissions.includes('sale.read') && (
                    <SheetNavLink
                      to={`${base}/sales`}
                      label="Riwayat Penjualan"
                      sub="Daftar nota & faktur transaksi kasir"
                      active={isNavActive('sales')}
                      onSelect={onCloseMore}
                    />
                  )}
                  {org.permissions.includes('stock_movement.read') && (
                    <SheetNavLink
                      to={`${base}/inventory/movements`}
                      label="Pergerakan Stok"
                      sub="Buku besar mutasi masuk dan keluar"
                      active={isNavActive('movements')}
                      onSelect={onCloseMore}
                    />
                  )}
                  {org.permissions.includes('supplier.read') && (
                    <SheetNavLink
                      to={`${base}/suppliers`}
                      label="Supplier Mitra"
                      sub="Kontak pemasok dan lead time"
                      active={isNavActive('suppliers')}
                      onSelect={onCloseMore}
                    />
                  )}
                  {org.permissions.includes('store.read') && (
                    <SheetNavLink
                      to={`${base}/settings/stores`}
                      label="Kelola Toko"
                      sub="Daftar cabang dan zona waktu"
                      active={isNavActive('stores')}
                      onSelect={onCloseMore}
                    />
                  )}
                  {org.permissions.includes('category.read') && (
                    <SheetNavLink
                      to={`${base}/categories`}
                      label="Kategori Produk"
                      sub="Pengelompokan barang katalog"
                      active={false}
                      onSelect={onCloseMore}
                    />
                  )}
                </div>
              </div>

              {/* Analisis & Keputusan */}
              {(canAccessDecisionSupport(org) || canManageImports(org)) && (
                <div className="space-y-1.5">
                  <span className="px-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Analisis &amp; Keputusan
                  </span>
                  <div className="bg-slate-50/90 rounded-2xl border border-slate-200/70 divide-y divide-slate-200/60 overflow-hidden">
                    {canAccessDecisionSupport(org) && (
                      <SheetNavLink
                        to={`${base}/decision-support`}
                        label="Decision Support (SPK TOPSIS)"
                        sub="Prioritas restock & eksekusi penerimaan"
                        active={isNavActive('decision-support')}
                        onSelect={onCloseMore}
                      />
                    )}
                    {canAccessDecisionSupport(org) && (
                      <SheetNavLink
                        to={`${base}/analytics`}
                        label="Tren & Frekuensi Penjualan"
                        sub="Grafik harian, jam ramai, & laba kotor"
                        active={isNavActive('analytics')}
                        onSelect={onCloseMore}
                      />
                    )}
                    {canManageImports(org) && (
                      <SheetNavLink
                        to={`${base}/historical-imports`}
                        label="Impor Historis"
                        sub="Unggah data penjualan CSV/Excel"
                        active={isNavActive('historical-imports')}
                        onSelect={onCloseMore}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Pengaturan */}
              {(org.permissions.includes('member.read') ||
                org.permissions.includes('organization.update')) && (
                <div className="space-y-1.5">
                  <span className="px-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Pengaturan
                  </span>
                  <div className="bg-slate-50/90 rounded-2xl border border-slate-200/70 divide-y divide-slate-200/60 overflow-hidden">
                    {org.permissions.includes('member.read') && (
                      <SheetNavLink
                        to={`${base}/settings/members`}
                        label="Anggota & Peran"
                        sub="Kelola tim, hak akses, dan log audit"
                        active={isNavActive('members')}
                        onSelect={onCloseMore}
                      />
                    )}
                    {org.permissions.includes('organization.update') && (
                      <SheetNavLink
                        to={`${base}/settings/organization`}
                        label="Profil Toko"
                        sub="Identitas toko, tautan, dan mata uang"
                        active={isNavActive('settings')}
                        onSelect={onCloseMore}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Logout */}
              <button
                type="button"
                onClick={() => {
                  onCloseMore();
                  onLogout();
                }}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200/80 text-rose-700 font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>Keluar dari Akun</span>
              </button>
            </div>
          </div>
        </div>
        </OverlayPortal>
      )}
    </>
  );
}

function SheetNavLink({
  to,
  label,
  sub,
  active,
  onSelect,
}: {
  to: string;
  label: string;
  sub: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <Link
      to={to}
      onClick={onSelect}
      className={`min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 transition active:bg-slate-200/60 ${
        active ? 'bg-emerald-50/80 text-[#00897b]' : 'text-slate-800 hover:bg-white'
      }`}
    >
      <div className="min-w-0">
        <strong className="text-sm font-bold block leading-tight">
          {label}
        </strong>
        <span className="text-[11px] text-slate-500 block mt-0.5 truncate">
          {sub}
        </span>
      </div>
      <span className="text-slate-400 font-bold text-base shrink-0">›</span>
    </Link>
  );
}
