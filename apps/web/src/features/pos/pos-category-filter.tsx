import type { PosCategory } from './types';

interface PosCategoryFilterProps {
  categories: PosCategory[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  totalCount: number;
  categoryCounts: Map<string, number>;
}

export function PosCategoryFilter({
  categories,
  selectedCategoryId,
  onSelectCategory,
  totalCount,
  categoryCounts,
}: PosCategoryFilterProps) {
  return (
    <div
      className="bg-white border-b border-slate-200 px-4 lg:px-6 py-2.5 flex items-center gap-2 overflow-x-auto shrink-0"
      role="tablist"
      aria-label="Filter kategori produk"
    >
      <button
        type="button"
        role="tab"
        aria-selected={selectedCategoryId === 'ALL'}
        onClick={() => onSelectCategory('ALL')}
        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
          selectedCategoryId === 'ALL'
            ? 'bg-emerald-600 text-white shadow-xs'
            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
        }`}
      >
        <span>Semua</span>
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded-full ${
            selectedCategoryId === 'ALL'
              ? 'bg-white/20 text-white'
              : 'bg-slate-200/80 text-slate-500'
          }`}
        >
          {totalCount}
        </span>
      </button>

      {categories.map((cat) => {
        const active = selectedCategoryId === cat.id;
        const count = categoryCounts.get(cat.id) ?? 0;
        return (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelectCategory(cat.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
              active
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>{cat.name}</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                active
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 text-slate-500'
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
