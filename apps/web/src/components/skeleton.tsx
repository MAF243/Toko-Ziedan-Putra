export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Memuat ringkasan data"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-xl skeleton-shimmer shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-24 rounded-md skeleton-shimmer" />
            <div className="h-6 w-20 rounded-lg skeleton-shimmer" />
            <div className="h-2.5 w-28 rounded-md skeleton-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({
  rows = 6,
  label = 'Memuat data...',
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden"
    >
      <div className="px-4 py-3.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-4">
        <div className="h-3 w-32 rounded skeleton-shimmer" />
        <div className="h-3 w-24 rounded skeleton-shimmer hidden sm:block" />
        <div className="h-3 w-20 rounded skeleton-shimmer" />
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="px-4 py-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-10 h-10 rounded-xl skeleton-shimmer shrink-0" />
              <div className="flex-1 space-y-2 max-w-xs">
                <div className="h-3.5 w-3/4 rounded skeleton-shimmer" />
                <div className="h-2.5 w-1/2 rounded skeleton-shimmer" />
              </div>
            </div>
            <div className="h-4 w-20 rounded-md skeleton-shimmer hidden sm:block" />
            <div className="h-6 w-16 rounded-full skeleton-shimmer shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PosGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Memuat katalog produk kasir"
      className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 lg:gap-4"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white rounded-2xl border border-slate-200/80 p-3.5 space-y-3"
        >
          <div className="h-24 w-full rounded-xl skeleton-shimmer" />
          <div className="flex items-center justify-between gap-2">
            <div className="h-2.5 w-16 rounded skeleton-shimmer" />
            <div className="h-4 w-10 rounded skeleton-shimmer" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3.5 w-5/6 rounded skeleton-shimmer" />
            <div className="h-3.5 w-1/2 rounded skeleton-shimmer" />
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="h-4 w-20 rounded skeleton-shimmer" />
            <div className="h-4 w-14 rounded skeleton-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AnalyticsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Menghitung tren dan frekuensi penjualan"
      className="space-y-5"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-2.5"
          >
            <div className="h-3 w-28 rounded skeleton-shimmer" />
            <div className="h-7 w-36 rounded-lg skeleton-shimmer" />
            <div className="h-2.5 w-24 rounded skeleton-shimmer" />
          </div>
        ))}
      </div>
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
        <div className="h-4 w-48 rounded skeleton-shimmer" />
        <div className="h-48 w-full rounded-xl skeleton-shimmer" />
      </div>
    </div>
  );
}
