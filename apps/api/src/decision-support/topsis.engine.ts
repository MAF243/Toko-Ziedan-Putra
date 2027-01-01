import {
  CriterionDefinition,
  TopsisAlternative,
  TopsisEvaluationResponse,
} from './decision-support.dto';

export const DEFAULT_CRITERIA: CriterionDefinition[] = [
  {
    code: 'C1',
    name: 'Volume Penjualan',
    description:
      'Total unit produk yang terjual dalam periode analisis (semakin tinggi, restock semakin prioritas).',
    type: 'benefit',
    defaultWeight: 0.2,
  },
  {
    code: 'C2',
    name: 'Sisa Stok Fisik',
    description:
      'Jumlah sisa persediaan fisik saat ini (semakin sedikit stok, semakin mendesak untuk di-restock).',
    type: 'cost',
    defaultWeight: 0.25,
  },
  {
    code: 'C3',
    name: 'Frekuensi Transaksi',
    description:
      'Jumlah transaksi unik yang memuat produk ini (indikator produk fast-moving).',
    type: 'benefit',
    defaultWeight: 0.1,
  },
  {
    code: 'C4',
    name: 'Tren Musiman / Pertumbuhan',
    description:
      'Skor potensi tren peningkatan permintaan (skala 1-5 berdasarkan momentum penjualan).',
    type: 'benefit',
    defaultWeight: 0.1,
  },
  {
    code: 'C5',
    name: 'Kekritisan Stok',
    description:
      'Tingkat kekritisan kehabisan stok berdasarkan rasio persediaan terhadap laju harian (skala 1-5).',
    type: 'benefit',
    defaultWeight: 0.15,
  },
  {
    code: 'C6',
    name: 'Lead Time Supplier',
    description:
      'Durasi waktu pengiriman oleh pemasok dalam hari/jam (semakin lama pengiriman, semakin awal harus dipesan).',
    type: 'benefit',
    defaultWeight: 0.15,
  },
  {
    code: 'C7',
    name: 'Margin Keuntungan',
    description:
      'Persentase margin kotor laba kotor produk (prioritas nilai tambah finansial bagi bisnis).',
    type: 'benefit',
    defaultWeight: 0.05,
  },
];

export interface RawAlternativeInput {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  storeName?: string;
  values: Record<string, number>;
}

export function computeTopsis(
  inputs: RawAlternativeInput[],
  customWeights?: Record<string, number>,
): TopsisEvaluationResponse {
  if (inputs.length === 0) {
    return {
      criteria: DEFAULT_CRITERIA.map((c) => ({
        ...c,
        appliedWeight: c.defaultWeight,
        normalizer: 0,
        idealPositive: 0,
        idealNegative: 0,
      })),
      ranking: [],
      summary: {
        totalAlternatives: 0,
        urgentRestockCount: 0,
        evaluatedAt: new Date().toISOString(),
      },
    };
  }

  // 1. Prepare weights and ensure normalization (sum to 1.0)
  const rawWeights: Record<string, number> = {};
  let totalRawWeight = 0;
  for (const c of DEFAULT_CRITERIA) {
    const val = customWeights ? customWeights[c.code] : undefined;
    const w = typeof val === 'number' && val >= 0 ? val : c.defaultWeight;
    rawWeights[c.code] = w;
    totalRawWeight += w;
  }

  const normalizedWeights: Record<string, number> = {};
  for (const c of DEFAULT_CRITERIA) {
    const raw = rawWeights[c.code] ?? c.defaultWeight;
    normalizedWeights[c.code] =
      totalRawWeight > 0 ? raw / totalRawWeight : 1 / DEFAULT_CRITERIA.length;
  }

  // 2. Vector Normalizers: sqrt(sum(x_ij^2)) for each criterion j
  const normalizers: Record<string, number> = {};
  for (const c of DEFAULT_CRITERIA) {
    let sumSquares = 0;
    for (const alt of inputs) {
      const val = alt.values[c.code] ?? 0;
      sumSquares += val * val;
    }
    normalizers[c.code] = Math.sqrt(sumSquares);
  }

  // 3. Normalized Matrix R (r_ij = x_ij / normalizer) and Weighted Matrix Y (y_ij = w_j * r_ij)
  const matrixR: Record<string, number>[] = [];
  const matrixY: Record<string, number>[] = [];

  for (const alt of inputs) {
    const rRow: Record<string, number> = {};
    const yRow: Record<string, number> = {};
    for (const c of DEFAULT_CRITERIA) {
      const norm = normalizers[c.code] ?? 0;
      const weight = normalizedWeights[c.code] ?? 0;
      const rVal = norm > 0 ? (alt.values[c.code] ?? 0) / norm : 0;
      rRow[c.code] = rVal;
      yRow[c.code] = rVal * weight;
    }
    matrixR.push(rRow);
    matrixY.push(yRow);
  }

  // 4. Determine Positive Ideal Solution (A+) and Negative Ideal Solution (A-)
  const idealPositive: Record<string, number> = {};
  const idealNegative: Record<string, number> = {};

  for (const c of DEFAULT_CRITERIA) {
    const columnValues = matrixY.map((yRow) => yRow[c.code] ?? 0);
    const maxVal = Math.max(...columnValues);
    const minVal = Math.min(...columnValues);

    if (c.type === 'benefit') {
      idealPositive[c.code] = maxVal;
      idealNegative[c.code] = minVal;
    } else {
      // cost criterion: minimum is preferred
      idealPositive[c.code] = minVal;
      idealNegative[c.code] = maxVal;
    }
  }

  // 5. Calculate Separation Measures: Euclidean distance D+ and D-
  const scoredAlternatives: TopsisAlternative[] = inputs.map((alt, idx) => {
    const yRow = matrixY[idx] ?? {};
    const rRow = matrixR[idx] ?? {};

    let sumDiffSqPlus = 0;
    let sumDiffSqMinus = 0;

    for (const c of DEFAULT_CRITERIA) {
      const yVal = yRow[c.code] ?? 0;
      const posVal = idealPositive[c.code] ?? 0;
      const negVal = idealNegative[c.code] ?? 0;
      const diffPlus = yVal - posVal;
      const diffMinus = yVal - negVal;
      sumDiffSqPlus += diffPlus * diffPlus;
      sumDiffSqMinus += diffMinus * diffMinus;
    }

    const dPlus = Math.sqrt(sumDiffSqPlus);
    const dMinus = Math.sqrt(sumDiffSqMinus);

    // 6. Relative Closeness to Ideal Solution: V_i = D_i^- / (D_i^+ + D_i^-)
    const preferenceScore =
      dPlus + dMinus === 0 ? 0 : dMinus / (dPlus + dMinus);

    return {
      productId: alt.productId,
      sku: alt.sku,
      name: alt.name,
      unit: alt.unit,
      storeName: alt.storeName,
      rawValues: { ...alt.values },
      normalizedValues: rRow,
      weightedValues: yRow,
      dPlus,
      dMinus,
      preferenceScore,
      rank: 0,
      recommendation: 'AMAN',
      recommendationLabel: 'Stok Aman',
    };
  });

  // 7. Sort by preferenceScore descending
  scoredAlternatives.sort((a, b) => b.preferenceScore - a.preferenceScore);

  // 8. Assign ranks and recommendations
  let urgentCount = 0;
  scoredAlternatives.forEach((alt, idx) => {
    alt.rank = idx + 1;
    if (alt.preferenceScore >= 0.55) {
      alt.recommendation = 'SANGAT_PRIORITAS';
      alt.recommendationLabel = 'Restock Segera (Sangat Prioritas)';
      urgentCount++;
    } else if (alt.preferenceScore >= 0.48) {
      alt.recommendation = 'PRIORITAS_TINGGI';
      alt.recommendationLabel = 'Prioritas Tinggi';
      urgentCount++;
    } else if (alt.preferenceScore >= 0.4) {
      alt.recommendation = 'PRIORITAS_SEDANG';
      alt.recommendationLabel = 'Prioritas Sedang / Perlu Pantau';
    } else {
      alt.recommendation = 'AMAN';
      alt.recommendationLabel = 'Stok Memadai / Aman';
    }
  });

  return {
    criteria: DEFAULT_CRITERIA.map((c) => ({
      ...c,
      appliedWeight: normalizedWeights[c.code] ?? c.defaultWeight,
      normalizer: normalizers[c.code] ?? 0,
      idealPositive: idealPositive[c.code] ?? 0,
      idealNegative: idealNegative[c.code] ?? 0,
    })),
    ranking: scoredAlternatives,
    summary: {
      totalAlternatives: scoredAlternatives.length,
      urgentRestockCount: urgentCount,
      topRecommendation: scoredAlternatives[0]
        ? {
            sku: scoredAlternatives[0].sku,
            name: scoredAlternatives[0].name,
            score: scoredAlternatives[0].preferenceScore,
          }
        : undefined,
      evaluatedAt: new Date().toISOString(),
    },
  };
}
