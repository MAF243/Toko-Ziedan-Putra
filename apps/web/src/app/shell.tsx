import { useState } from 'react';
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  sessionQueryOptions,
  useSession,
  type Organization,
} from '../features/auth/session';
import { api, resetCsrf } from '../lib/api';
import { ErrorNotice } from '../components/feedback';
import {
  canAccessDecisionSupport,
  canManageImports,
} from '../features/historical-import/data';
import { MobileBottomNav } from './mobile-bottom-nav';

function roleLabel(roleCode: string): string {
  switch (roleCode) {
    case 'DEVELOPER':
      return 'Developer';
    case 'OWNER':
      return 'Pemilik';
    case 'MANAGER':
      return 'Manajer';
    default:
      return 'Staf';
  }
}

export type OrganizationContext = Organization;

export function Shell() {
  const session = useSession();
  const { orgSlug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>();
  const [switching, setSwitching] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const org = session.data?.organizations.find(
    (o) => o.id === session.data.activeOrganizationId,
  );

  if (switching)
    return (
      <main
        className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-600 font-medium text-sm"
        role="status"
      >
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-[#00897b] border-t-transparent rounded-full animate-spin" />
          <span>Mengganti toko…</span>
        </div>
      </main>
    );

  if (!org || org.slug !== orgSlug)
    return (
      <main className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-6 text-center">
        <div className="bg-white p-8 rounded-3xl border border-gray-200 shadow-sm max-w-md w-full">
          <h1 className="text-xl font-bold text-gray-900 mb-2">
            Pilih Toko
          </h1>
          <p className="text-sm text-gray-500 mb-6">
            Tautan ini tidak sesuai dengan toko yang sedang aktif.
          </p>
          <Link
            to="/onboarding"
            className="inline-flex items-center justify-center w-full bg-[#00897b] hover:bg-[#00796b] text-white font-bold py-3 px-4 rounded-xl text-sm transition"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </main>
    );

  const base = '/app/' + org.slug;
  const path = location.pathname;

  const isNavActive = (key: string): boolean => {
    switch (key) {
      case 'dashboard':
        return path === `${base}/dashboard` || path === base || path === `${base}/`;
      case 'stores':
        return path.startsWith(`${base}/settings/stores`);
      case 'products':
        return path.startsWith(`${base}/products`) || path.startsWith(`${base}/categories`);
      case 'suppliers':
        return path.startsWith(`${base}/suppliers`);
      case 'inventory':
        return (
          (path === `${base}/inventory` || path.startsWith(`${base}/inventory/`)) &&
          !path.startsWith(`${base}/inventory/movements`)
        );
      case 'movements':
        return path.startsWith(`${base}/inventory/movements`);
      case 'sales':
        return path.startsWith(`${base}/sales`);
      case 'members':
        return path.startsWith(`${base}/settings/members`);
      case 'decision-support':
        return path.startsWith(`${base}/decision-support`);
      case 'analytics':
        return path.startsWith(`${base}/analytics`);
      case 'historical-imports':
        return path.startsWith(`${base}/historical-imports`);
      case 'settings':
        return path.startsWith(`${base}/settings/organization`);
      default:
        return false;
    }
  };

  const renderNavItem = (
    to: string,
    key: string,
    label: string,
    icon: React.ReactNode,
  ) => {
    const active = isNavActive(key);
    return (
      <Link
        to={to}
        aria-current={active ? 'page' : undefined}
        className={
          active
            ? 'bg-emerald-600 text-white font-semibold shadow-xs rounded-xl px-3 py-2 flex items-center justify-between text-xs tracking-wide transition-all duration-150'
            : 'text-slate-300 hover:text-white hover:bg-slate-800/80 font-medium rounded-xl px-3 py-2 flex items-center justify-between text-xs tracking-wide transition-all duration-150 group'
        }
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={
              active
                ? 'text-white shrink-0'
                : 'text-slate-400 group-hover:text-slate-200 transition-colors shrink-0'
            }
          >
            {icon}
          </span>
          <span className="truncate">{label}</span>
        </div>
        {active && (
          <span className="w-1.5 h-1.5 rounded-full bg-white shadow-xs shrink-0 ml-1.5" />
        )}
      </Link>
    );
  };

  const links = (
    <nav className="space-y-4" aria-label="Navigasi utama">
      {/* 1. Ringkasan */}
      <div>
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-1 block">
          Ringkasan
        </span>
        <div className="space-y-0.5">
          {renderNavItem(
            base + '/dashboard',
            'dashboard',
            'Dashboard',
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>,
          )}
        </div>
      </div>

      {/* Mode Kasir POS Terpisah (Layar Penuh) */}
      {org.permissions.includes('sale.create') && (
        <div>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-1 block">
            Aplikasi Kasir
          </span>
          <Link
            to={`/pos/${org.slug}`}
            className="w-full rounded-xl px-3 py-2.5 bg-emerald-600/15 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/35 hover:border-emerald-500 font-semibold text-xs flex items-center justify-between transition-all duration-150 group"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
                <circle cx="9" cy="21" r="1" />
                <circle cx="20" cy="21" r="1" />
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
              </svg>
              <span className="truncate">Buka Kasir (POS)</span>
            </span>
            <span className="text-[10px] font-bold opacity-80 group-hover:opacity-100 shrink-0">
              ↗
            </span>
          </Link>
        </div>
      )}

      {/* 2. Operasional */}
      <div>
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-1 block">
          Operasional
        </span>
        <div className="space-y-0.5">
          {org.permissions.includes('store.read') &&
            renderNavItem(
              base + '/settings/stores',
              'stores',
              'Toko',
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 3h18v18H3z" />
                <path d="M3 9h18" />
                <path d="M9 21V9" />
              </svg>,
            )}

          {org.permissions.includes('product.read') &&
            renderNavItem(
              base + '/products',
              'products',
              'Kategori & Produk',
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                <line x1="7" y1="7" x2="7.01" y2="7" />
              </svg>,
            )}

          {org.permissions.includes('supplier.read') &&
            renderNavItem(
              base + '/suppliers',
              'suppliers',
              'Supplier',
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="1" y="3" width="15" height="13" />
                <polygon points="16 8 20 8 23 11 23 16 16 16 8" />
                <circle cx="5.5" cy="18.5" r="2.5" />
                <circle cx="18.5" cy="18.5" r="2.5" />
              </svg>,
            )}

          {org.permissions.includes('inventory.read') &&
            renderNavItem(
              base + '/inventory',
              'inventory',
              'Saldo Inventori',
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="12 2 2 7 12 12 22 7 12 2" />
                <polyline points="2 17 12 22 22 17" />
                <polyline points="2 12 12 17 22 12" />
              </svg>,
            )}

          {org.permissions.includes('stock_movement.read') &&
            renderNavItem(
              base + '/inventory/movements',
              'movements',
              'Pergerakan Stok',
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="17 1 21 5 17 9" />
                <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                <polyline points="7 23 3 19 7 15" />
                <path d="M21 13v2a4 4 0 0 1-4 4H3" />
              </svg>,
            )}

          {org.permissions.includes('sale.read') &&
            renderNavItem(
              base + '/sales',
              'sales',
              'Riwayat Penjualan',
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>,
            )}
        </div>
      </div>

      {/* 3. Keputusan & Data (Khusus Developer) */}
      {(canAccessDecisionSupport(org) || canManageImports(org)) && (
        <div>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-1 block">
            Analisis &amp; Keputusan
          </span>
          <div className="space-y-0.5">
            {canAccessDecisionSupport(org) &&
              renderNavItem(
                base + '/decision-support',
                'decision-support',
                'Decision Support (SPK)',
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="12" y1="3" x2="12" y2="21" />
                  <polyline points="8 8 4 14 12 14" />
                  <polyline points="16 8 12 14 20 14" />
                </svg>,
              )}

            {canAccessDecisionSupport(org) &&
              renderNavItem(
                base + '/analytics',
                'analytics',
                'Tren & Frekuensi',
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>,
              )}

            {canManageImports(org) &&
              renderNavItem(
                base + '/historical-imports',
                'historical-imports',
                'Impor Historis',
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>,
              )}
          </div>
        </div>
      )}

      {/* 4. Pengaturan */}
      {(org.permissions.includes('member.read') ||
        org.permissions.includes('organization.update')) && (
        <div>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-1 block">
            Pengaturan
          </span>
          <div className="space-y-0.5">
            {org.permissions.includes('member.read') &&
              renderNavItem(
                base + '/settings/members',
                'members',
                'Anggota & Peran',
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>,
              )}

            {org.permissions.includes('organization.update') &&
              renderNavItem(
                base + '/settings/organization',
                'settings',
                'Profil Toko Usaha',
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>,
              )}
          </div>
        </div>
      )}
    </nav>
  );

  async function change(id: string) {
    const selected = session.data?.organizations.find((o) => o.id === id);
    if (!selected) return;
    setSwitching(true);
    setError(undefined);
    try {
      await client.cancelQueries();
      client.clear();
      await api('/organizations/switch', 'POST', { organizationId: id });
      await client.cancelQueries();
      client.clear();
      await client.fetchQuery(sessionQueryOptions);
      navigate('/app/' + selected.slug + '/dashboard');
    } catch (e) {
      setError(e);
    } finally {
      setSwitching(false);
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
    <div className="flex min-h-dvh bg-[#f4f7fa] font-sans antialiased text-slate-800">
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:p-4 focus:bg-white focus:text-[#00897b] focus:z-50"
        href="#main"
      >
        Lewati ke konten
      </a>

      {/* Sidebar Dark Slate (Fixed full-height) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden lg:flex w-64 h-dvh bg-slate-900 border-r border-slate-800 flex-col">
        {/* Brand Header */}
        <div className="shrink-0 px-5 pt-5 pb-4">
          <Link
            to={base + '/dashboard'}
            className="flex items-center gap-3 group"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center shadow-md shadow-emerald-950/40 shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <div>
              <span className="text-base font-black text-white tracking-tight block leading-tight">
                Toko Ziedan Putra
              </span>
              <span className="text-[10px] font-semibold text-emerald-400 block tracking-wide">
                SPK Persediaan · TOPSIS
              </span>
            </div>
          </Link>
        </div>

        {/* Nav Links (Independently scrollable) */}
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {links}
        </div>

        {/* Workspace Info Card (Pinned bottom) */}
        <div className="shrink-0 p-4 pt-3 border-t border-slate-800/80">
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-3.5 text-white space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200 truncate">{org.name}</span>
              <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-800/60 shrink-0">
                {roleLabel(org.roleCode)}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 leading-tight">
              Aktif · {org.timezone}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Topbar (Compact Native Header on Mobile, Full Workspace Bar on Desktop) */}
        <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3.5 sm:px-6 lg:px-8 h-14 lg:h-auto lg:py-3.5 flex items-center justify-between gap-2 sticky top-0 z-30 shadow-xs pt-safe">
          {/* Left: Organization & Store Badges */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-xl bg-gradient-to-tr from-[#00897b] to-teal-500 flex items-center justify-center shrink-0 shadow-xs">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <div className="bg-white lg:border lg:border-slate-200/90 rounded-xl lg:px-3.5 lg:py-1.5 flex items-center gap-2 lg:shadow-xs text-xs font-bold text-slate-800 min-w-0">
              <svg className="hidden lg:block shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#00897b" strokeWidth="2.5">
                <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
                <line x1="9" y1="22" x2="9" y2="22.01" />
                <line x1="15" y1="22" x2="15" y2="22.01" />
                <line x1="9" y1="6" x2="9" y2="6.01" />
                <line x1="15" y1="6" x2="15" y2="6.01" />
                <line x1="9" y1="10" x2="9" y2="10.01" />
                <line x1="15" y1="10" x2="15" y2="10.01" />
                <line x1="9" y1="14" x2="9" y2="14.01" />
                <line x1="15" y1="14" x2="15" y2="14.01" />
              </svg>
              {(session.data?.organizations.length ?? 0) > 1 ? (
                <>
                  <label htmlFor="organization-switch" className="sr-only">
                    Organisasi aktif
                  </label>
                  <select
                    id="organization-switch"
                    value={org.id}
                    onChange={(e) => void change(e.target.value)}
                    className="bg-transparent font-bold text-xs text-slate-800 focus:outline-hidden cursor-pointer truncate max-w-[160px] sm:max-w-none"
                  >
                    {session.data?.organizations.map((o) => (
                      <option value={o.id} key={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-black lg:font-bold text-sm lg:text-xs text-slate-900 lg:text-slate-800 truncate">
                    {org.name}
                  </span>
                  <span className="hidden sm:inline-flex text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full whitespace-nowrap">
                    SPK TOPSIS
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Center: Universal Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = globalSearch.trim();
              const target =
                path.startsWith(`${base}/categories`)
                  ? `${base}/categories`
                  : path.startsWith(`${base}/suppliers`)
                    ? `${base}/suppliers`
                    : path.startsWith(`${base}/settings/stores`)
                      ? `${base}/settings/stores`
                      : path.startsWith(`${base}/inventory/movements`)
                        ? `${base}/inventory/movements`
                        : path.startsWith(`${base}/inventory`)
                          ? `${base}/inventory`
                          : path.startsWith(`${base}/sales`)
                            ? `${base}/sales`
                            : `${base}/products`;
              navigate(q ? `${target}?search=${encodeURIComponent(q)}` : target);
            }}
            className="hidden md:flex flex-1 max-w-md mx-6 relative items-center"
          >
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </div>
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Cari produk, SKU, atau nota..."
              aria-label="Pencarian universal"
              className="w-full pl-9 pr-16 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00897b] focus:border-[#00897b] transition shadow-xs"
            />
            {globalSearch && (
              <button
                type="button"
                aria-label="Bersihkan pencarian"
                onClick={() => setGlobalSearch('')}
                className="absolute right-12 text-slate-400 hover:text-slate-600 text-xs px-1.5 py-0.5 cursor-pointer"
              >
                ✕
              </button>
            )}
            <button
              type="submit"
              aria-label="Jalankan pencarian"
              className="absolute right-1.5 px-2.5 py-1 rounded-lg bg-slate-200/70 hover:bg-[#00897b] hover:text-white text-slate-600 text-[11px] font-bold transition cursor-pointer"
            >
              Cari
            </button>
          </form>

          {/* Right: User Profile & Logout */}
          <div className="flex items-center gap-4">
            {/* User Profile Chip */}
            <div className="flex items-center gap-2.5 pl-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#00897b] to-[#26a69a] text-white font-bold text-xs flex items-center justify-center shadow-xs">
                {session.data?.user.displayName?.[0]?.toUpperCase() ?? 'A'}
              </div>
              <div className="hidden sm:block text-left leading-none">
                <span className="text-xs font-bold text-slate-900 block">
                  {session.data?.user.displayName ?? 'Pengguna'}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  {roleLabel(org.roleCode)}
                </span>
              </div>
              <button
                type="button"
                title="Keluar akun"
                aria-label="Keluar akun"
                onClick={() => void handleLogout()}
                className="text-slate-400 hover:text-rose-600 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl transition cursor-pointer ml-1 hover:bg-slate-100"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
              </button>
            </div>
          </div>
        </header>

        <ErrorNotice error={error} />

        {/* Content Outlet (Reserves bottom clearance for Mobile Bottom Tab Bar) */}
        <main
          id="main"
          className="flex-1 px-4 pt-4 pb-24 sm:px-6 sm:pt-6 lg:p-8 max-w-[1500px] w-full"
        >
          <div key={location.pathname} className="page-enter">
            <Outlet context={org} />
          </div>
        </main>
      </div>

      {/* Native Mobile Bottom Tab Bar & Sheet Menu */}
      <MobileBottomNav
        org={org}
        base={base}
        isNavActive={isNavActive}
        moreOpen={mobileMenuOpen}
        onOpenMore={() => setMobileMenuOpen(true)}
        onCloseMore={() => setMobileMenuOpen(false)}
        onLogout={() => void handleLogout()}
        userDisplayName={session.data?.user.displayName ?? 'Pengguna'}
        roleLabel={roleLabel(org.roleCode)}
      />
    </div>
  );
}
