import { useEffect, useState } from 'react';
import { ErrorNotice } from '../../components/feedback';
import { useBusinessList, type BusinessRecord } from './data';

export function Pagination({
  page,
  total,
  size = 25,
  onChange,
}: {
  page: number;
  total: number;
  size?: number;
  onChange: (page: number) => void;
}) {
  const last = Math.max(1, Math.ceil(total / size));
  return (
    <div
      className="business-pagination flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-white border border-slate-200/80 rounded-2xl shadow-xs text-xs text-slate-600 font-medium mt-4"
      aria-label="Paginasi"
    >
      <span className="text-slate-500 font-medium">
        {total} data · Halaman {page} dari {last}
      </span>
      <div className="flex items-center gap-2">
        <button
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition font-semibold text-xs cursor-pointer"
        >
          Sebelumnya
        </button>
        <button
          disabled={page >= last}
          onClick={() => onChange(page + 1)}
          className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition font-semibold text-xs cursor-pointer"
        >
          Berikutnya
        </button>
      </div>
    </div>
  );
}

export function RelationSelect({
  orgId,
  resource,
  name,
  label,
  selected = '',
  required = true,
  activeOnly = true,
}: {
  orgId: string;
  resource: string;
  name: string;
  label: string;
  selected?: string;
  required?: boolean;
  activeOnly?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [value, setValue] = useState(selected);
  const list = useBusinessList<BusinessRecord>(
    orgId,
    resource,
    new URLSearchParams({
      pageSize: '100',
      ...(activeOnly ? { active: 'true' } : {}),
      search,
    }),
  );

  useEffect(() => {
    setValue(selected);
  }, [selected]);

  const items = list.data?.items ?? [];
  const showSearch = (list.data?.total ?? 0) > 20 || search.length > 0;

  return (
    <div className="field flex flex-col gap-1.5">
      <div className="inline-flex items-center gap-1">
        <label htmlFor={name} className="text-xs font-bold text-slate-700">
          {label}
        </label>
        {required && (
          <span aria-hidden="true" className="text-xs font-bold text-rose-500">
            *
          </span>
        )}
      </div>

      {showSearch && (
        <div className="relative">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <svg
              width="13"
              height="13"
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
            aria-label={'Cari ' + label.toLowerCase()}
            placeholder={'Filter ' + label.toLowerCase() + '…'}
            maxLength={120}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00897b] transition"
          />
        </div>
      )}

      <select
        id={name}
        name={name}
        required={required}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={list.isPending}
        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#00897b] transition cursor-pointer disabled:bg-slate-50 disabled:text-slate-400"
      >
        <option value="">
          {required ? 'Pilih' : 'Semua'} {label.toLowerCase()}
        </option>
        {value && !items.some((r) => r.id === value) && (
          <option value={value}>Pilihan saat ini</option>
        )}
        {items.map((r) => (
          <option value={r.id} key={r.id}>
            {r.name}
            {typeof r.sku === 'string' ? ' · ' + r.sku : ''}
          </option>
        ))}
      </select>

      <ErrorNotice error={list.error} />
    </div>
  );
}
