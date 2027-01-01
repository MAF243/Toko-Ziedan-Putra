import { useState } from 'react';

const FORECAST_MODELS = [
  'Moving Average (MA-7)',
  'Exponential Smoothing (SES)',
  'Weighted Moving Average',
] as const;

export function ForecastingPage() {
  const [modelOpen, setModelOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState<
    (typeof FORECAST_MODELS)[number]
  >('Moving Average (MA-7)');
  const risingProducts = [
    {
      rank: 1,
      name: 'Indomie Goreng 85g',
      current: 320,
      forecast: 520,
      growth: '↑ 63%',
    },
    {
      rank: 2,
      name: 'Teh Pucuk Harum 350ml',
      current: 200,
      forecast: 380,
      growth: '↑ 90%',
    },
    {
      rank: 3,
      name: 'Susu Ultra Milk 250ml',
      current: 280,
      forecast: 460,
      growth: '↑ 64%',
    },
    {
      rank: 4,
      name: 'Minyak Goreng Bimoli 1L',
      current: 240,
      forecast: 380,
      growth: '↑ 58%',
    },
    {
      rank: 5,
      name: 'Tepung Terigu Segitiga 1kg',
      current: 180,
      forecast: 300,
      growth: '↑ 67%',
    },
  ];

  const restockRecommendations = [
    {
      name: 'Indomie Goreng 85g',
      currentStock: 50,
      forecast7d: 420,
      order: 400,
    },
    {
      name: 'Susu Ultra Milk 250ml',
      currentStock: 120,
      forecast7d: 360,
      order: 300,
    },
    {
      name: 'Minyak Goreng Bimoli 1L',
      currentStock: 80,
      forecast7d: 280,
      order: 250,
    },
    {
      name: 'Teh Pucuk Harum 350ml',
      currentStock: 60,
      forecast7d: 260,
      order: 250,
    },
    {
      name: 'Tepung Terigu Segitiga 1kg',
      currentStock: 90,
      forecast7d: 200,
      order: 200,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-lg text-xs flex items-center gap-2">
        <span className="font-bold text-xs uppercase tracking-wide">Pratinjau Fitur:</span>
        <span>
          Modul ini merupakan bagian dari roadmap lanjutan pasca-v1.0 (Phase E). Seluruh data yang ditampilkan saat ini adalah data simulasi (mockup).
        </span>
      </div>

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <span>Forecasting</span>
        <span>›</span>
        <span className="text-[#00897b] font-bold">Dashboard</span>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Forecasting Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Prediksi penjualan, kebutuhan stok, dan tren permintaan untuk
            membantu perencanaan bisnis Anda.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-white border border-slate-200/90 rounded-xl px-4 py-2 flex items-center gap-2 shadow-xs text-xs font-semibold text-slate-700">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="text-slate-400"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span>Periode Berjalan</span>
          </div>
          <button
            type="button"
            onClick={() => setModelOpen((v) => !v)}
            aria-expanded={modelOpen}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              modelOpen
                ? 'border-[#00897b] bg-[#00897b] text-white'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Model: {selectedModel}</span>
          </button>
        </div>
      </div>

      {modelOpen && (
        <div
          role="region"
          aria-label="Pilihan model peramalan"
          className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-2 text-xs shadow-xs"
        >
          <span className="font-bold text-slate-600 mr-2">Pilih model simulasi:</span>
          {FORECAST_MODELS.map((model) => (
            <button
              key={model}
              type="button"
              onClick={() => {
                setSelectedModel(model);
                setModelOpen(false);
              }}
              className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                selectedModel === model
                  ? 'bg-[#00897b] text-white'
                  : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {model}
            </button>
          ))}
        </div>
      )}

      {/* 6 Top Metric Cards matching Forecasting Dashboard.png */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Prediksi Omzet Bulan Depan
          </span>
          <strong className="text-lg font-black text-slate-900 block mt-1">
            Rp 6.150.000
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↑ 14% dari bulan ini
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Akurasi Model
          </span>
          <strong className="text-lg font-black text-slate-900 block mt-1">
            92.4%
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↑ 3.2% dari bulan lalu
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Produk Permintaan Tinggi
          </span>
          <strong className="text-lg font-black text-slate-900 block mt-1">
            18 SKU
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↑ 28% dari bulan lalu
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Stok Perlu Restock
          </span>
          <strong className="text-lg font-black text-slate-900 block mt-1">
            24 SKU
          </strong>
          <span className="text-[10px] font-bold text-rose-500 mt-0.5 block">
            ↑ 33% dari bulan lalu
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Forecast Harian
          </span>
          <strong className="text-lg font-black text-slate-900 block mt-1">
            187 transaksi
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↑ 12% dari bulan lalu
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Tingkat Pertumbuhan
          </span>
          <strong className="text-lg font-black text-slate-900 block mt-1">
            12.8%
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↑ 2.4% dari bulan lalu
          </span>
        </div>
      </div>

      {/* Row 2: Prediksi Penjualan 30 Hari & Prediksi per Kategori */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Prediksi Penjualan 30 Hari
              </h3>
              <p className="text-xs text-slate-400">
                Perbandingan penjualan aktual dengan prediksi untuk 30 hari ke
                depan.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1 font-medium text-slate-700">
                <span className="w-2 h-2 rounded-full bg-[#00897b]" /> Aktual
              </span>
              <span className="flex items-center gap-1 font-medium text-sky-600">
                <span className="w-2 h-2 rounded-full bg-sky-500" /> Prediksi
              </span>
              <span className="flex items-center gap-1 font-medium text-slate-400">
                <span className="w-2 h-2 rounded-full bg-slate-300" /> Rentang
                Keyakinan
              </span>
            </div>
          </div>

          <div className="relative w-full h-52">
            <svg
              className="w-full h-full overflow-visible"
              viewBox="0 0 700 200"
            >
              {/* Actual curve */}
              <path
                d="M 60 140 Q 150 110, 240 130 T 400 80"
                fill="none"
                stroke="#00897b"
                strokeWidth="3"
                strokeLinecap="round"
              />
              {/* Forecast curve */}
              <path
                d="M 400 80 Q 480 70, 560 50 T 660 40"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="3"
                strokeDasharray="5 5"
                strokeLinecap="round"
              />
              <circle cx="400" cy="80" r="5" fill="#00897b" />
            </svg>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-base font-bold text-slate-900">
              Prediksi per Kategori
            </h3>
            <span className="text-xs text-slate-400">Omzet ▾</span>
          </div>

          <div className="flex items-center justify-center gap-6 py-2">
            <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="transparent"
                  stroke="#f1f5f9"
                  strokeWidth="4.5"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="transparent"
                  stroke="#00897b"
                  strokeWidth="4.5"
                  strokeDasharray="34.2 65.8"
                  strokeDashoffset="0"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="transparent"
                  stroke="#38bdf8"
                  strokeWidth="4.5"
                  strokeDasharray="24.8 75.2"
                  strokeDashoffset="-34.2"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="transparent"
                  stroke="#fbbf24"
                  strokeWidth="4.5"
                  strokeDasharray="16.5 83.5"
                  strokeDashoffset="-59.0"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="transparent"
                  stroke="#f472b6"
                  strokeWidth="4.5"
                  strokeDasharray="10.7 89.3"
                  strokeDashoffset="-75.5"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-sm font-black text-slate-900">
                  Rp 6.1 jt
                </span>
                <span className="text-[9px] text-slate-400">
                  Prediksi Omzet
                </span>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <div className="text-slate-600">Makanan 34.2%</div>
              <div className="text-slate-600">Minuman 24.8%</div>
              <div className="text-slate-600">Bahan Pokok 16.5%</div>
              <div className="text-slate-600">Camilan 10.7%</div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Produk dengan Permintaan Naik & Rekomendasi Restock */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Produk dengan Permintaan Naik
          </h3>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase">
              <tr>
                <th className="p-2">#</th>
                <th className="p-2">Produk</th>
                <th className="p-2 text-center">Rata-rata Saat Ini</th>
                <th className="p-2 text-center">Prediksi Bulan Depan</th>
                <th className="p-2 text-right">Pertumbuhan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {risingProducts.map((p) => (
                <tr key={p.name}>
                  <td className="p-2 text-slate-400">{p.rank}</td>
                  <td className="p-2 font-bold text-slate-800">{p.name}</td>
                  <td className="p-2 text-center text-slate-500">
                    {p.current}
                  </td>
                  <td className="p-2 text-center font-bold text-slate-900">
                    {p.forecast}
                  </td>
                  <td className="p-2 text-right text-emerald-600 font-bold">
                    {p.growth}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Rekomendasi Restock
          </h3>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase">
              <tr>
                <th className="p-2">Produk</th>
                <th className="p-2 text-center">Stok Saat Ini</th>
                <th className="p-2 text-center">Prediksi 7 Hari</th>
                <th className="p-2 text-right">Saran Order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {restockRecommendations.map((r) => (
                <tr key={r.name}>
                  <td className="p-2 font-bold text-slate-800">{r.name}</td>
                  <td className="p-2 text-center text-rose-600 font-bold">
                    {r.currentStock}
                  </td>
                  <td className="p-2 text-center text-slate-600">
                    {r.forecast7d}
                  </td>
                  <td className="p-2 text-right text-[#00897b] font-black">
                    {r.order}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
