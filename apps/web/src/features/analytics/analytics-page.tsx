import { Link, useOutletContext } from 'react-router-dom';
import type { OrganizationContext } from '../../app/shell';
import {
  canAccessDecisionSupport,
  canConfigureTopsisWeights,
} from '../historical-import/data';
import { SalesFrequencyCharts } from './sales-frequency-charts';

export function AnalyticsPage() {
  const org = useOutletContext<OrganizationContext>();
  const allowed = canAccessDecisionSupport(org);
  const isDeveloper = canConfigureTopsisWeights(org);

  if (!allowed) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-xs max-w-lg">
        <h1 className="text-xl font-bold text-slate-900">
          Akses tidak tersedia
        </h1>
        <p className="text-xs text-slate-500 mt-2">
          Halaman Tren &amp; Frekuensi Penjualan hanya tersedia untuk Pemilik
          Toko dan Developer.
        </p>
        <Link
          to={`/app/${org.slug}/dashboard`}
          className="inline-block mt-4 px-4 py-2 rounded-xl bg-[#00897b] text-white text-xs font-bold hover:bg-[#00796b] transition"
        >
          Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-slate-500 block tracking-wide">
            Analisis &amp; Keputusan
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-0.5">
            Tren &amp; Frekuensi Penjualan
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            {isDeveloper
              ? `Analisis tren penjualan harian, mingguan, bulanan, distribusi keramaian temporal, serta ekspor dataset fitur untuk Data Science dan Machine Learning pada ${org.name}.`
              : `Pantau tren penjualan harian, mingguan, dan bulanan serta ketahui jam, hari, dan minggu paling ramai pada ${org.name}.`}
          </p>
        </div>

        <Link
          to={`/app/${org.slug}/dashboard`}
          className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition self-start sm:self-auto"
        >
          ← Kembali ke Dashboard
        </Link>
      </div>

      <SalesFrequencyCharts org={org} showMlPreviewTable={isDeveloper} />
    </div>
  );
}
