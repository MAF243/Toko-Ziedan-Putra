import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import { ErrorNotice } from '../../components/feedback';
import { FloatingToast } from '../../components/floating-toast';
import { AnalyticsSkeleton } from '../../components/skeleton';
import { useIsMobile } from '../../components/use-is-mobile';
import { RestockModal } from '../business/restock-modal';
import {
  canAccessDecisionSupport,
  canConfigureTopsisWeights,
} from '../historical-import/data';
import {
  CriterionDefinition,
  TopsisEvaluationResponse,
  fetchCriteria,
  evaluateTopsis,
} from './data';

const DONUT_COLORS = [
  '#00897b',
  '#0f766e',
  '#0284c7',
  '#0369a1',
  '#d97706',
  '#475569',
  '#64748b',
];

function priorityStyle(rec: string, score: number) {
  if (rec === 'SANGAT_PRIORITAS' || score >= 0.55) {
    return {
      label: 'Pesan Segera',
      badge: 'bg-rose-50 text-rose-700 border-rose-200/80',
      bar: 'bg-rose-600',
    };
  }
  if (rec === 'PRIORITAS_TINGGI' || score >= 0.48) {
    return {
      label: 'Prioritas Tinggi',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      bar: 'bg-[#00897b]',
    };
  }
  if (rec === 'PRIORITAS_SEDANG' || score >= 0.4) {
    return {
      label: 'Pantau Stok',
      badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
      bar: 'bg-amber-500',
    };
  }
  return {
    label: 'Stok Aman',
    badge: 'bg-slate-100 text-slate-700 border-slate-200/80',
    bar: 'bg-slate-400',
  };
}

export function DecisionSupportPage() {
  const org = useOutletContext<OrganizationContext>();
  const isMobile = useIsMobile();
  const allowed = canAccessDecisionSupport(org);
  const canTuneWeights = canConfigureTopsisWeights(org);
  const canRestock = org.permissions.includes('inventory.adjust');
  const [storeId] = useState<string>('');
  const [showTuner, setShowTuner] = useState<boolean>(false);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [restockTarget, setRestockTarget] = useState<{
    productId: string;
    label: string;
  } | null>(null);
  const [notice, setNotice] = useState<string>('');

  const criteriaQuery = useQuery<CriterionDefinition[]>({
    queryKey: ['decision-support-criteria', org.id],
    queryFn: ({ signal }) => fetchCriteria(org.id, signal),
    enabled: allowed,
  });

  useEffect(() => {
    if (criteriaQuery.data && Object.keys(weights).length === 0) {
      const initial: Record<string, number> = {};
      for (const c of criteriaQuery.data) {
        initial[c.code] = c.defaultWeight;
      }
      setWeights(initial);
    }
  }, [criteriaQuery.data, weights]);

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);

  const evalQuery = useQuery<TopsisEvaluationResponse>({
    queryKey: [
      'decision-support-evaluation',
      org.id,
      storeId,
      canTuneWeights ? weights : 'default',
    ],
    queryFn: ({ signal }) => {
      const customWeightsList =
        canTuneWeights && Object.keys(weights).length > 0
          ? Object.entries(weights).map(([code, weight]) => ({ code, weight }))
          : undefined;
      return evaluateTopsis(org.id, storeId, customWeightsList, signal);
    },
    enabled: allowed && !!criteriaQuery.data,
  });

  if (!allowed) {
    return (
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-8 max-w-xl space-y-3">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200/80 text-[11px] font-bold text-rose-700">
          Akses Terbatas · Developer &amp; Pemilik
        </div>
        <h1 className="text-xl font-black text-slate-900 tracking-tight">
          Akses tidak tersedia
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Menu <strong>Analisis &amp; Keputusan (Decision Support SPK TOPSIS)</strong>{' '}
          hanya dapat diakses oleh akun dengan peran <strong>Developer</strong> atau{' '}
          <strong>Pemilik (Owner)</strong>.
        </p>
        <div className="pt-2">
          <Link
            to={`/app/${org.slug}/dashboard`}
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </section>
    );
  }

  const data = evalQuery.data;
  const isLoading = criteriaQuery.isPending || evalQuery.isPending;
  const error = evalQuery.error || criteriaQuery.error;
  const ranking = data?.ranking ?? [];
  const criteria = data?.criteria ?? criteriaQuery.data ?? [];
  const topAlt = ranking[0];
  const urgentCount = ranking.filter(
    (r) =>
      r.recommendation === 'SANGAT_PRIORITAS' ||
      r.recommendation === 'PRIORITAS_TINGGI' ||
      r.preferenceScore >= 0.48,
  ).length;

  const handleResetWeights = () => {
    if (!criteriaQuery.data) return;
    const reset: Record<string, number> = {};
    for (const c of criteriaQuery.data) {
      reset[c.code] = c.defaultWeight;
    }
    setWeights(reset);
  };

  const handleWeightChange = (code: string, val: number) => {
    setWeights((prev) => ({
      ...prev,
      [code]: Math.max(0, Number(val.toFixed(2))),
    }));
  };

  const donutSegments = (() => {
    const raw = criteria.map((c) => {
      const applied =
        'appliedWeight' in c && typeof c.appliedWeight === 'number'
          ? c.appliedWeight
          : canTuneWeights
            ? (weights[c.code] ?? c.defaultWeight)
            : c.defaultWeight;
      return { code: c.code, name: c.name, weight: Math.max(0, applied) };
    });
    const sum = raw.reduce((acc, item) => acc + item.weight, 0) || 1;
    let offset = 0;
    return raw.map((item, idx) => {
      const pct = (item.weight / sum) * 100;
      const seg = {
        ...item,
        pct,
        dashArray: `${pct.toFixed(2)} ${(100 - pct).toFixed(2)}`,
        dashOffset: -offset,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      };
      offset += pct;
      return seg;
    });
  })();

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1">
            <span>Analisis &amp; Keputusan</span>
            <span>›</span>
            <span className="text-[#00897b] font-bold">Rekomendasi Restock</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Prioritas Belanja Ulang (SPK TOPSIS)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
            Membantu menentukan barang mana yang paling mendesak untuk dipesan lagi di {org.name}. Semakin tinggi skor prioritas (mendekati 1,000), semakin cepat produk sebaiknya di-restock.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {canTuneWeights && (
            <button
              type="button"
              onClick={() => setShowTuner(!showTuner)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-xs ${
                showTuner
                  ? 'bg-[#00897b] text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <span>Atur Bobot Kriteria</span>
            </button>
          )}
        </div>
      </div>

      <ErrorNotice error={error} />
      <FloatingToast message={notice} onDismiss={() => setNotice('')} />

      {restockTarget && canRestock && (
        <RestockModal
          orgId={org.id}
          initialStoreId={storeId || undefined}
          initialProductId={restockTarget.productId}
          initialProductLabel={restockTarget.label}
          onClose={() => setRestockTarget(null)}
          onSuccess={(msg) => setNotice(msg)}
        />
      )}

      {/* Weight Tuner Panel (khusus Developer) */}
      {canTuneWeights && showTuner && (
        <section
          className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4"
          aria-label="Pengaturan Bobot Kriteria"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Ubah Tingkat Kepentingan Kriteria
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Geser pengatur bobot sesuai kebutuhan evaluasi. Sistem otomatis menyetarakan total bobot menjadi 100%.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetWeights}
              className="text-xs font-bold text-[#00897b] hover:underline cursor-pointer shrink-0"
            >
              Kembalikan ke bobot awal
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {criteria.map((c) => (
              <div
                key={c.code}
                className="p-3.5 rounded-xl border border-slate-200/70 bg-slate-50/50 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs font-bold text-slate-900">
                    {c.code}: {c.name}
                  </strong>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                      c.type === 'benefit'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {c.type === 'benefit' ? 'Makin tinggi makin prioritas' : 'Makin kecil makin prioritas'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-tight">
                  {c.description}
                </p>
                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label
                      htmlFor={`weight-${c.code}`}
                      className="font-medium text-slate-600"
                    >
                      Bobot:
                    </label>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {(weights[c.code] ?? c.defaultWeight).toFixed(2)}
                    </span>
                  </div>
                  <input
                    id={`weight-${c.code}`}
                    type="range"
                    min="0"
                    max="0.5"
                    step="0.01"
                    value={weights[c.code] ?? c.defaultWeight}
                    onChange={(e) =>
                      handleWeightChange(c.code, parseFloat(e.target.value))
                    }
                    className="w-full accent-[#00897b] cursor-pointer"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
            Total bobot mentah:{' '}
            <strong className="text-slate-900 tabular-nums">
              {totalWeight.toFixed(2)}
            </strong>{' '}
            (otomatis dinormalisasi menjadi 100% saat dihitung).
          </div>
        </section>
      )}

      {isLoading ? (
        <AnalyticsSkeleton />
      ) : !data || ranking.length === 0 ? (
        <section className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center max-w-xl mx-auto space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Belum ada produk yang bisa dinilai
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Tambahkan minimal satu produk aktif beserta saldo stoknya agar sistem dapat menghitung prioritas restock TOPSIS.
          </p>
          <div className="pt-2">
            <Link
              to={`/app/${org.slug}/products`}
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition"
            >
              Buka Daftar Produk
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* 4 High-Signal KPI Cards (All Real Data) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              style={{ '--stagger': 0 } as CSSProperties}
              className="card-reveal bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
            >
              <div className="text-xs font-semibold text-slate-500">
                Produk Dinilai
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {data.summary.totalAlternatives}
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Produk aktif yang dihitung
              </span>
            </div>

            <div
              style={{ '--stagger': 1 } as CSSProperties}
              className="card-reveal bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
            >
              <div className="text-xs font-semibold text-slate-500">
                Perlu Diperhatikan Segera
              </div>
              <div className="text-2xl font-black text-rose-700 mt-1.5 tabular-nums">
                {urgentCount}
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Produk prioritas utama &amp; tinggi
              </span>
            </div>

            <div
              style={{ '--stagger': 2 } as CSSProperties}
              className="card-reveal bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
            >
              <div className="text-xs font-semibold text-slate-500">
                Paling Mendesak (#1)
              </div>
              <div className="text-sm font-black text-[#00897b] mt-2 truncate">
                {topAlt ? topAlt.name : '-'}
              </div>
              <span className="text-[11px] text-slate-500 truncate mt-1 block font-mono">
                {topAlt ? topAlt.sku : '-'}
              </span>
            </div>

            <div
              style={{ '--stagger': 3 } as CSSProperties}
              className="card-reveal bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
            >
              <div className="text-xs font-semibold text-slate-500">
                Skor Prioritas Tertinggi (Vi)
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {topAlt ? topAlt.preferenceScore.toFixed(3) : '0.000'}
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">
                Skala 0,000 sampai 1,000
              </span>
            </div>
          </div>

          {/* Main 2-Column Section: Peringkat Alternatif + Live Donut Bobot Kriteria */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-slate-200/70 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Peringkat Alternatif Restock
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Diurutkan dari produk yang paling mendesak untuk dipesan ulang.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 tabular-nums">
                  {ranking.length} Produk
                </span>
              </div>

              {isMobile ? (
                <div className="space-y-3">
                  {ranking.slice(0, 15).map((alt) => {
                    const st = priorityStyle(
                      alt.recommendation,
                      alt.preferenceScore,
                    );
                    return (
                      <div
                        key={alt.productId}
                        className={`p-4 rounded-2xl border space-y-2.5 ${
                          alt.rank === 1
                            ? 'bg-emerald-50/50 border-emerald-300'
                            : 'bg-slate-50/60 border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[11px] font-mono font-bold text-[#00897b] block">
                              Peringkat #{alt.rank} · {alt.sku}
                            </span>
                            <Link
                              to={`/app/${org.slug}/products/${alt.productId}`}
                              className="font-bold text-sm text-slate-900 hover:text-[#00897b] block leading-snug"
                            >
                              {alt.name}
                            </Link>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${st.badge}`}
                          >
                            {st.label}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs bg-white p-2.5 rounded-xl border border-slate-100">
                          <div>
                            <span className="text-[10px] text-slate-400 block">
                              Skor (Vi)
                            </span>
                            <strong className="font-black text-[#00897b] tabular-nums">
                              {alt.preferenceScore.toFixed(3)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">
                              Sisa Stok
                            </span>
                            <strong className="font-bold text-slate-900 tabular-nums">
                              {alt.rawValues.C2 ?? 0} {alt.unit}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">
                              Terjual
                            </span>
                            <strong className="font-bold text-slate-700 tabular-nums">
                              {alt.rawValues.C1 ?? 0}
                            </strong>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {canRestock && (
                            <button
                              type="button"
                              onClick={() =>
                                setRestockTarget({
                                  productId: alt.productId,
                                  label: `${alt.name} (${alt.sku})`,
                                })
                              }
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer active:scale-[0.98]"
                            >
                              Terima Restock
                            </button>
                          )}
                          <Link
                            to={`/app/${org.slug}/inventory?search=${encodeURIComponent(alt.sku)}`}
                            className={`min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center justify-center ${
                              canRestock ? '' : 'col-span-2'
                            }`}
                          >
                            Cek Stok
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-16">Urutan</th>
                      <th className="py-2.5 px-3">Produk</th>
                      <th className="py-2.5 px-3 text-right">Sisa Stok</th>
                      <th className="py-2.5 px-3 text-right">Terjual</th>
                      <th className="py-2.5 px-3 text-right">Skor (Vi)</th>
                      <th className="py-2.5 px-3">Saran</th>
                      <th className="py-2.5 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {ranking.slice(0, 15).map((alt) => {
                      const st = priorityStyle(
                        alt.recommendation,
                        alt.preferenceScore,
                      );
                      return (
                        <tr
                          key={alt.productId}
                          className={`transition ${alt.rank === 1 ? 'bg-emerald-50/40 hover:bg-emerald-50/60' : 'hover:bg-slate-50/60'}`}
                        >
                          <td className="py-3 px-3">
                            <span className="font-mono font-bold text-slate-700">
                              #{alt.rank}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <Link
                              to={`/app/${org.slug}/products/${alt.productId}`}
                              className="font-bold text-slate-900 hover:text-[#00897b] block"
                            >
                              {alt.name}
                            </Link>
                            <span className="text-[11px] text-slate-500 font-mono block">
                              {alt.sku}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums font-semibold text-slate-800">
                            {alt.rawValues.C2 ?? 0} {alt.unit}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-slate-600">
                            {alt.rawValues.C1 ?? 0}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-black tabular-nums ${alt.rank === 1 ? 'text-[#00897b] text-sm' : 'text-slate-900'}`}
                          >
                            {alt.preferenceScore.toFixed(3)}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap ${st.badge}`}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canRestock && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRestockTarget({
                                      productId: alt.productId,
                                      label: `${alt.name} (${alt.sku})`,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-[#00897b] hover:bg-[#00796b] text-white text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                                >
                                  Terima Restock
                                </button>
                              )}
                              <Link
                                to={`/app/${org.slug}/inventory?search=${encodeURIComponent(alt.sku)}`}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition whitespace-nowrap"
                              >
                                Cek Stok
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
            </div>

            {/* Right: Live Data-Driven Bobot Kriteria */}
            <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-200/70 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Bobot Penilaian Aktif
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Persentase pengaruh tiap faktor dalam menentukan urutan restock.
                </p>
              </div>

              <div className="flex flex-col items-center gap-5 pt-1">
                <div className="relative w-32 h-32 shrink-0">
                  <svg viewBox="0 0 42 42" className="w-full h-full -rotate-90" aria-label="Diagram proporsi bobot kriteria">
                    <circle
                      cx="21"
                      cy="21"
                      r="15.915"
                      fill="transparent"
                      stroke="#f1f5f9"
                      strokeWidth="6"
                    />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.code}
                        cx="21"
                        cy="21"
                        r="15.915"
                        fill="transparent"
                        stroke={seg.color}
                        strokeWidth="6"
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-base font-black text-slate-900 leading-none">
                      100%
                    </span>
                    <span className="text-[10px] text-slate-500 mt-0.5">
                      {donutSegments.length} Kriteria
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs flex-1 w-full">
                  {donutSegments.map((seg) => (
                    <div
                      key={seg.code}
                      className="flex items-center justify-between gap-2 text-slate-700"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="truncate">{seg.name}</span>
                      </span>
                      <strong className="text-slate-900 font-bold tabular-nums shrink-0">
                        {Math.round(seg.pct)}%
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Live Data-Driven Top 5 Visual Score Bars + Recommendation Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-200/70 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Perbandingan Skor 5 Produk Teratas
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Grafik langsung dari skor TOPSIS (Vi) produk dengan kebutuhan restock tertinggi.
                </p>
              </div>
              <div className="space-y-3.5">
                {ranking.slice(0, 5).map((alt) => {
                  const pct = Math.max(
                    4,
                    Math.min(100, Math.round(alt.preferenceScore * 100)),
                  );
                  const st = priorityStyle(
                    alt.recommendation,
                    alt.preferenceScore,
                  );
                  return (
                    <div key={alt.productId} className="space-y-1">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-bold text-slate-800 truncate">
                          #{alt.rank} {alt.name}
                        </span>
                        <span className="font-mono font-black text-slate-900 tabular-nums shrink-0">
                          {alt.preferenceScore.toFixed(3)}
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${st.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-200/70 shadow-xs flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-slate-900">
                    Kesimpulan Rekomendasi
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Saran keputusan bersifat pendukung; keputusan akhir tetap di tangan pengelola toko.
                  </p>
                </div>

                {topAlt && (
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-2">
                    <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                      Prioritas Pesan Ulang #1
                    </span>
                    <strong className="text-base font-black text-slate-900 block">
                      {topAlt.name}
                    </strong>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Skor preferensi <strong>{topAlt.preferenceScore.toFixed(3)}</strong> dengan sisa stok{' '}
                      <strong>
                        {topAlt.rawValues.C2 ?? 0} {topAlt.unit}
                      </strong>{' '}
                      dan volume penjualan{' '}
                      <strong>{topAlt.rawValues.C1 ?? 0} unit</strong>. Disarankan didahulukan saat pemesanan ke supplier.
                    </p>
                    {canRestock && (
                      <button
                        type="button"
                        onClick={() =>
                          setRestockTarget({
                            productId: topAlt.productId,
                            label: `${topAlt.name} (${topAlt.sku})`,
                          })
                        }
                        className="mt-1 px-3 py-1.5 rounded-lg bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer"
                      >
                        Catat Penerimaan Restock #1
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Metode: TOPSIS ({criteria.length} kriteria)</span>
                <Link
                  to={`/app/${org.slug}/inventory`}
                  className="font-bold text-[#00897b] hover:underline"
                >
                  Buka Saldo Inventori
                </Link>
              </div>
            </div>
          </div>

          {/* Transparent Mathematical Tables (Normalized Matrix + Criteria Type) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-slate-200/70 shadow-xs space-y-3">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Matriks Ternormalisasi (5 Produk Teratas)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Rincian nilai C1 sampai C7 (skala 0 sampai 1) yang dipakai metode TOPSIS.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 px-2.5">SKU</th>
                      <th className="py-2 px-2 text-right">C1</th>
                      <th className="py-2 px-2 text-right">C2</th>
                      <th className="py-2 px-2 text-right">C3</th>
                      <th className="py-2 px-2 text-right">C4</th>
                      <th className="py-2 px-2 text-right">C5</th>
                      <th className="py-2 px-2 text-right">C6</th>
                      <th className="py-2 px-2 text-right">C7</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {ranking.slice(0, 5).map((r) => (
                      <tr key={r.productId} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-2.5 font-mono font-bold text-slate-900">
                          {r.sku}
                        </td>
                        {(['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'] as const).map(
                          (code) => (
                            <td
                              key={code}
                              className="py-2.5 px-2 text-right font-mono text-slate-600 tabular-nums"
                            >
                              {r.normalizedValues[code]?.toFixed(2) ?? '0.00'}
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-slate-200/70 shadow-xs space-y-3">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Penjelasan 7 Kriteria Penilaian
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Benefit = makin besar nilainya makin prioritas; Cost = makin kecil nilainya makin prioritas.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 px-2.5">Kode</th>
                      <th className="py-2 px-2.5">Kriteria</th>
                      <th className="py-2 px-2.5 text-right">Sifat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {criteria.map((c) => (
                      <tr key={c.code} className="hover:bg-slate-50/60">
                        <td className="py-2 px-2.5 font-mono font-bold text-[#00897b]">
                          {c.code}
                        </td>
                        <td className="py-2 px-2.5 font-medium text-slate-800">
                          {c.name}
                        </td>
                        <td className="py-2 px-2.5 text-right">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              c.type === 'benefit'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {c.type === 'benefit' ? 'Benefit' : 'Cost'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
