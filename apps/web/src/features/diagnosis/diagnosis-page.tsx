import { useState } from 'react';

export function DiagnosisPage() {
  const [lastRunAt, setLastRunAt] = useState<string>('');
  const diagnosisCategories = [
    {
      name: 'Penjualan',
      score: 78,
      status: 'Cukup Baik',
      color: 'bg-emerald-500',
    },
    {
      name: 'Stok',
      score: 72,
      status: 'Perlu Perhatian',
      color: 'bg-amber-500',
    },
    {
      name: 'Supplier',
      score: 68,
      status: 'Perlu Perhatian',
      color: 'bg-amber-500',
    },
    { name: 'Operasional', score: 85, status: 'Baik', color: 'bg-emerald-500' },
    { name: 'Tim', score: 80, status: 'Baik', color: 'bg-emerald-500' },
    { name: 'Laba', score: 76, status: 'Cukup Baik', color: 'bg-emerald-500' },
  ];

  const mainFindings = [
    {
      id: 1,
      issue: 'Perputaran stok lambat pada beberapa produk',
      impact: 'Menambah biaya penyimpanan',
      prio: 'Tinggi',
      prioColor: 'bg-amber-50 text-amber-700',
      rec: 'Lakukan promo dan bundling',
    },
    {
      id: 2,
      issue: 'Stok habis pada produk populer',
      impact: 'Kehilangan potensi penjualan',
      prio: 'Kritis',
      prioColor: 'bg-rose-50 text-rose-700',
      rec: 'Segera restock produk terkait',
    },
    {
      id: 3,
      issue: 'Lead time supplier terlalu panjang',
      impact: 'Risiko kehabisan stok meningkat',
      prio: 'Tinggi',
      prioColor: 'bg-amber-50 text-amber-700',
      rec: 'Diversifikasi supplier',
    },
    {
      id: 4,
      issue: 'Margin beberapa produk menurun',
      impact: 'Keuntungan berkurang',
      prio: 'Kritis',
      prioColor: 'bg-rose-50 text-rose-700',
      rec: 'Evaluasi ulang harga jual',
    },
    {
      id: 5,
      issue: 'Konversi penjualan mengalami penurunan',
      impact: 'Potensi omzet lebih rendah',
      prio: 'Sedang',
      prioColor: 'bg-sky-50 text-sky-700',
      rec: 'Tingkatkan aktivitas promosi',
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
        <span>Diagnosa Bisnis</span>
        <span>›</span>
        <span className="text-[#00897b] font-bold">Dashboard</span>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Diagnosa Bisnis
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Identifikasi masalah operasional dan dapatkan saran tindakan untuk
            meningkatkan kinerja bisnis Anda.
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
            onClick={() =>
              setLastRunAt(
                new Date().toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                }),
              )
            }
            className="px-4 py-2 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer flex items-center gap-2 shadow-sm shadow-[#00897b]/30"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="10" />
              <circle cx="12" cy="12" r="6" />
              <circle cx="12" cy="12" r="2" />
            </svg>
            <span>Jalankan Diagnosis</span>
          </button>
        </div>
      </div>

      {lastRunAt && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-medium"
        >
          Evaluasi ulang pratinjau diagnosis selesai pada pukul <strong>{lastRunAt}</strong> · 5 temuan utama terverifikasi.
        </div>
      )}

      {/* 6 Top Metric Cards matching Diagnosa Bisnis.png */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Skor Kesehatan Bisnis
          </span>
          <strong className="text-lg font-black text-emerald-600 block mt-1">
            82/100
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↑ 6% dari bulan lalu
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Masalah Kritis
          </span>
          <strong className="text-lg font-black text-rose-600 block mt-1">
            3
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↓ 40% dari bulan lalu
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Peringatan Aktif
          </span>
          <strong className="text-lg font-black text-amber-500 block mt-1">
            8
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↓ 20% dari bulan lalu
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Area Stabil
          </span>
          <strong className="text-lg font-black text-slate-900 block mt-1">
            12
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↑ 33% dari bulan lalu
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Risiko Kehabisan Stok
          </span>
          <strong className="text-lg font-black text-slate-900 block mt-1">
            14 SKU
          </strong>
          <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
            ↓ 26% dari bulan lalu
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-400 block">
            Margin Tertekan
          </span>
          <strong className="text-lg font-black text-slate-900 block mt-1">
            6 produk
          </strong>
          <span className="text-[10px] font-bold text-rose-500 mt-0.5 block">
            ↓ 33% dari bulan lalu
          </span>
        </div>
      </div>

      {/* Row 2: Ringkasan Diagnosis & Prioritas Masalah */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Ringkasan Diagnosis
              </h3>
              <p className="text-xs text-slate-400">
                Skor setiap kategori berdasarkan analisis data operasional.
              </p>
            </div>
            <span className="text-xs text-[#00897b] font-bold cursor-pointer">
              Lihat Detail →
            </span>
          </div>

          <div className="space-y-3 pt-1">
            {diagnosisCategories.map((c) => (
              <div key={c.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{c.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {c.score}/100
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        c.status.includes('Baik')
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full ${c.color} rounded-full`}
                    style={{ width: `${c.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Prioritas Masalah
              </h3>
              <p className="text-xs text-slate-400">
                Masalah diurutkan berdasarkan tingkat prioritas dan dampaknya.
              </p>
            </div>
            <span className="text-xs text-slate-500">Semua Kategori ▾</span>
          </div>

          <div className="space-y-2.5 pt-1 text-xs">
            <div className="p-3 rounded-xl border border-rose-100 bg-rose-50/40 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  <strong className="text-slate-900">
                    Stok habis pada produk populer
                  </strong>
                </div>
                <span className="text-slate-500 text-[11px]">
                  14 SKU berisiko kehabisan stok dalam 7 hari ke depan
                </span>
              </div>
              <span className="text-slate-400">›</span>
            </div>

            <div className="p-3 rounded-xl border border-rose-100 bg-rose-50/40 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  <strong className="text-slate-900">
                    Margin beberapa produk tertekan
                  </strong>
                </div>
                <span className="text-slate-500 text-[11px]">
                  6 produk dengan margin &lt; 10%
                </span>
              </div>
              <span className="text-slate-400">›</span>
            </div>

            <div className="p-3 rounded-xl border border-amber-100 bg-amber-50/40 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <strong className="text-slate-900">
                    Perputaran stok lambat
                  </strong>
                </div>
                <span className="text-slate-500 text-[11px]">
                  22 SKU tidak bergerak dalam 30 hari terakhir
                </span>
              </div>
              <span className="text-slate-400">›</span>
            </div>

            <div className="p-3 rounded-xl border border-amber-100 bg-amber-50/40 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <strong className="text-slate-900">
                    Ketergantungan pada supplier utama
                  </strong>
                </div>
                <span className="text-slate-500 text-[11px]">
                  Lead time panjang pada 2 supplier utama
                </span>
              </div>
              <span className="text-slate-400">›</span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Temuan Utama, Akar Masalah, Rekomendasi Tindakan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Temuan Utama</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase">
                <tr>
                  <th className="p-2">#</th>
                  <th className="p-2">Masalah</th>
                  <th className="p-2">Prioritas</th>
                  <th className="p-2">Saran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mainFindings.map((f) => (
                  <tr key={f.id}>
                    <td className="p-2 text-slate-400">{f.id}</td>
                    <td className="p-2 font-bold text-slate-800">{f.issue}</td>
                    <td className="p-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${f.prioColor}`}
                      >
                        {f.prio}
                      </span>
                    </td>
                    <td className="p-2 text-[#00897b] font-medium">{f.rec}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-3 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Akar Masalah</h3>
          <p className="text-[11px] text-slate-400">
            Analisis penyebab utama dari masalah yang terjadi.
          </p>
          <div className="space-y-3 pt-2 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 font-medium">
                  Strategi Harga
                </span>
                <strong className="text-slate-900">28%</strong>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100">
                <div className="h-full bg-rose-500 rounded-full w-[28%]" />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 font-medium">
                  Manajemen Stok
                </span>
                <strong className="text-slate-900">24%</strong>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100">
                <div className="h-full bg-amber-500 rounded-full w-[24%]" />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 font-medium">
                  Supplier &amp; Pengadaan
                </span>
                <strong className="text-slate-900">18%</strong>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100">
                <div className="h-full bg-sky-500 rounded-full w-[18%]" />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 font-medium">
                  Aktivitas Promosi
                </span>
                <strong className="text-slate-900">14%</strong>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100">
                <div className="h-full bg-purple-500 rounded-full w-[14%]" />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Rekomendasi Tindakan
          </h3>
          <p className="text-[11px] text-slate-400">
            Langkah yang disarankan untuk meningkatkan kinerja bisnis.
          </p>
          <div className="space-y-2 pt-1 text-xs">
            <div className="p-2.5 rounded-xl border border-slate-100 hover:border-[#00897b] transition flex items-center justify-between cursor-pointer">
              <span className="font-semibold text-slate-800">
                Restock produk yang berisiko habis
              </span>
              <span className="text-slate-400">›</span>
            </div>
            <div className="p-2.5 rounded-xl border border-slate-100 hover:border-[#00897b] transition flex items-center justify-between cursor-pointer">
              <span className="font-semibold text-slate-800">
                Review harga produk dengan margin rendah
              </span>
              <span className="text-slate-400">›</span>
            </div>
            <div className="p-2.5 rounded-xl border border-slate-100 hover:border-[#00897b] transition flex items-center justify-between cursor-pointer">
              <span className="font-semibold text-slate-800">
                Diversifikasi supplier
              </span>
              <span className="text-slate-400">›</span>
            </div>
            <div className="p-2.5 rounded-xl border border-slate-100 hover:border-[#00897b] transition flex items-center justify-between cursor-pointer">
              <span className="font-semibold text-slate-800">
                Lakukan promosi pada produk underperform
              </span>
              <span className="text-slate-400">›</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
