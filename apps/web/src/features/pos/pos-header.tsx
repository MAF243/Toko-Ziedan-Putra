import type { FormEvent, RefObject } from 'react';
import { Link } from 'react-router-dom';
import { roleDisplayLabel, type PosStore } from './types';

interface PosHeaderProps {
  orgName: string;
  orgSlug: string;
  userDisplayName: string;
  roleCode: string;
  stores: PosStore[];
  selectedStoreId: string;
  onStoreChange: (storeId: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onBarcodeSubmit: () => void;
  onLogout: () => void;
  storeLocked: boolean;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
}

export function PosHeader({
  orgName,
  orgSlug,
  userDisplayName,
  roleCode,
  stores,
  selectedStoreId,
  onStoreChange,
  searchQuery,
  onSearchChange,
  onBarcodeSubmit,
  onLogout,
  storeLocked,
  searchInputRef,
  soundEnabled = true,
  onToggleSound,
}: PosHeaderProps) {
  const activeStore = stores.find((s) => s.id === selectedStoreId);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onBarcodeSubmit();
  }

  return (
    <header className="bg-white border-b border-slate-200 px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 z-20">
      {/* Left: Brand & Store Switcher */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 9l2-5h14l2 5" />
            <path d="M3 9v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9" />
            <path d="M9 21V13h6v8" />
          </svg>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-bold text-slate-900 leading-tight text-sm lg:text-base truncate">
              {orgName}
            </h1>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 shrink-0">
              Mode Kasir POS
            </span>
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            {stores.length > 1 ? (
              <select
                aria-label="Pilih cabang kasir"
                value={selectedStoreId}
                disabled={storeLocked}
                onChange={(e) => onStoreChange(e.target.value)}
                className="text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded-md px-2 py-0.5 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 cursor-pointer disabled:opacity-60"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-[11px] font-medium text-slate-500 truncate">
                {activeStore ? activeStore.name : 'Memuat lokasi toko...'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Center: Search & Barcode Input */}
      <form
        onSubmit={handleSubmit}
        className="order-3 lg:order-2 w-full lg:flex-1 lg:max-w-lg relative"
      >
        <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </span>
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Cari produk, SKU, atau scan barcode (F2) lalu Enter..."
          aria-label="Cari produk atau scan barcode"
          className="w-full pl-10 pr-24 py-2.5 bg-slate-100 border border-slate-200/70 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
        />
        {searchQuery ? (
          <button
            type="button"
            aria-label="Bersihkan pencarian"
            onClick={() => onSearchChange('')}
            className="absolute right-14 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 px-1.5 py-1 text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="hidden sm:inline-flex items-center absolute right-14 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono font-bold text-slate-400 pointer-events-none"
          >
            F2
          </kbd>
        )}
        <button
          type="submit"
          className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-slate-200/80 hover:bg-emerald-600 hover:text-white text-slate-700 text-[11px] font-bold transition cursor-pointer"
        >
          Scan
        </button>
      </form>

      {/* Right: Sound Toggle, Dashboard Navigation & Cashier Profile */}
      <div className="order-2 lg:order-3 flex items-center gap-2 sm:gap-3">
        {onToggleSound && (
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={
              soundEnabled
                ? 'Matikan suara beep scan'
                : 'Aktifkan suara beep scan'
            }
            title={
              soundEnabled
                ? 'Suara beep scan aktif (klik untuk senyapkan)'
                : 'Suara beep scan nonaktif (klik untuk aktifkan)'
            }
            className={`p-2 rounded-xl border text-xs transition cursor-pointer ${
              soundEnabled
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                : 'bg-slate-100 border-slate-200 text-slate-400 hover:text-slate-600'
            }`}
          >
            {soundEnabled ? (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            ) : (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            )}
          </button>
        )}

        <Link
          to={`/app/${orgSlug}/dashboard`}
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <rect x="3" y="3" width="7" height="7" />
            <rect x="14" y="3" width="7" height="7" />
            <rect x="14" y="14" width="7" height="7" />
            <rect x="3" y="14" width="7" height="7" />
          </svg>
          <span>Dashboard</span>
        </Link>

        <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
          <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
            {userDisplayName?.[0]?.toUpperCase() ?? 'K'}
          </div>
          <div className="leading-tight">
            <p className="text-xs font-bold text-slate-900 truncate max-w-[130px]">
              {userDisplayName}
            </p>
            <p className="text-[10px] font-semibold text-slate-500">
              {roleDisplayLabel(roleCode)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          title="Keluar akun"
          aria-label="Keluar akun"
          className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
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
    </header>
  );
}
