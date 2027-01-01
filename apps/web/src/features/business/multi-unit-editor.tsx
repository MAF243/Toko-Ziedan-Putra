export const PRODUCT_UNIT_OPTIONS: { value: string; label: string }[] = [
  { value: 'pcs', label: 'Pcs / Buah' },
  { value: 'bungkus', label: 'Bungkus' },
  { value: 'batang', label: 'Batang' },
  { value: 'slop', label: 'Slop' },
  { value: 'pak', label: 'Pak / Pack' },
  { value: 'botol', label: 'Botol' },
  { value: 'kaleng', label: 'Kaleng' },
  { value: 'tube', label: 'Tube' },
  { value: 'sachet', label: 'Sachet' },
  { value: 'kotak', label: 'Kotak / Box' },
  { value: 'dus', label: 'Dus / Karton' },
  { value: 'renteng', label: 'Renteng' },
  { value: 'sak', label: 'Sak / Karung' },
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'ons', label: 'Ons (100 g)' },
  { value: 'gram', label: 'Gram (g)' },
  { value: 'liter', label: 'Liter (L)' },
  { value: 'ml', label: 'Mililiter (ml)' },
  { value: 'lusin', label: 'Lusin' },
];

export interface ProductUnitDraft {
  unitName: string;
  conversionQty: string;
  sellingPrice: string;
}

interface MultiUnitEditorProps {
  baseUnit: string;
  rows: ProductUnitDraft[];
  onChange: (next: ProductUnitDraft[]) => void;
}

export function MultiUnitEditor({
  baseUnit,
  rows,
  onChange,
}: MultiUnitEditorProps) {
  function handleAddRow() {
    const used = new Set([
      baseUnit.toLowerCase(),
      ...rows.map((u) => u.unitName.toLowerCase()),
    ]);
    const nextOpt =
      PRODUCT_UNIT_OPTIONS.find((o) => !used.has(o.value.toLowerCase()))
        ?.value ?? 'bungkus';
    onChange([
      ...rows,
      {
        unitName: nextOpt,
        conversionQty: '12',
        sellingPrice: '',
      },
    ]);
  }

  function handleRemoveRow(idx: number) {
    onChange(rows.filter((_, i) => i !== idx));
  }

  function handleUpdateRow(idx: number, patch: Partial<ProductUnitDraft>) {
    onChange(rows.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  }

  return (
    <div className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="block text-xs font-bold text-slate-800">
            Satuan Jual Tambahan (Multi-Satuan / Eceran)
          </span>
          <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
            Opsional. Stok dicatat dalam satuan dasar{' '}
            <strong className="text-slate-700">{baseUnit}</strong>. Tambahkan
            satuan kemasan lain agar kasir dan penerimaan restock dapat memilih
            satuan (misal 1 bungkus = 16 batang, atau 1 karung = 60 liter).
          </p>
        </div>
        <button
          type="button"
          disabled={rows.length >= 10}
          onClick={handleAddRow}
          className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50 text-[11px] font-bold transition cursor-pointer shrink-0 disabled:opacity-40"
        >
          + Tambah Satuan
        </button>
      </div>

      {rows.length > 0 && (
        <div className="space-y-2.5">
          {rows.map((row, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-xl bg-white border border-slate-200/90 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-600">
                  Satuan Tambahan #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveRow(idx)}
                  className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Hapus
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor={`multi-unit-name-${idx}`}
                    className="block text-[10px] font-bold text-slate-500 mb-1"
                  >
                    Satuan
                  </label>
                  <select
                    id={`multi-unit-name-${idx}`}
                    aria-label={`Satuan tambahan ${idx + 1}`}
                    value={row.unitName}
                    onChange={(e) =>
                      handleUpdateRow(idx, { unitName: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                  >
                    {PRODUCT_UNIT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor={`multi-unit-conv-${idx}`}
                    className="block text-[10px] font-bold text-slate-500 mb-1"
                  >
                    Isi ({baseUnit})
                  </label>
                  <input
                    id={`multi-unit-conv-${idx}`}
                    aria-label={`Konversi satuan tambahan ${idx + 1}`}
                    type="number"
                    min={2}
                    max={100000}
                    required
                    value={row.conversionQty}
                    onChange={(e) =>
                      handleUpdateRow(idx, { conversionQty: e.target.value })
                    }
                    placeholder="12"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`multi-unit-price-${idx}`}
                    className="block text-[10px] font-bold text-slate-500 mb-1"
                  >
                    Harga Jual (Rp)
                  </label>
                  <input
                    id={`multi-unit-price-${idx}`}
                    aria-label={`Harga jual satuan tambahan ${idx + 1}`}
                    type="text"
                    inputMode="decimal"
                    required
                    value={row.sellingPrice}
                    onChange={(e) =>
                      handleUpdateRow(idx, { sellingPrice: e.target.value })
                    }
                    placeholder="28000"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 tabular-nums"
                  />
                </div>
              </div>
              <p className="text-[10px] text-slate-500 tabular-nums">
                1 <strong>{row.unitName || '...'}</strong> memotong{' '}
                <strong>
                  {Number(row.conversionQty) || 0} {baseUnit}
                </strong>{' '}
                dari stok toko.
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
