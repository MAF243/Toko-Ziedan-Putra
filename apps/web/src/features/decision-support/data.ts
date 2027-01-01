import { api } from '../../lib/api';

export type CriterionType = 'benefit' | 'cost';

export interface CriterionDefinition {
  code: string;
  name: string;
  description: string;
  type: CriterionType;
  defaultWeight: number;
  appliedWeight?: number;
  normalizer?: number;
  idealPositive?: number;
  idealNegative?: number;
}

export interface CustomWeight {
  code: string;
  weight: number;
}

export interface TopsisAlternative {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  storeName?: string;
  rawValues: Record<string, number>;
  normalizedValues: Record<string, number>;
  weightedValues: Record<string, number>;
  dPlus: number;
  dMinus: number;
  preferenceScore: number;
  rank: number;
  recommendation:
    'SANGAT_PRIORITAS' | 'PRIORITAS_TINGGI' | 'PRIORITAS_SEDANG' | 'AMAN';
  recommendationLabel: string;
}

export interface TopsisEvaluationResponse {
  criteria: (CriterionDefinition & {
    appliedWeight: number;
    normalizer: number;
    idealPositive: number;
    idealNegative: number;
  })[];
  ranking: TopsisAlternative[];
  summary: {
    totalAlternatives: number;
    urgentRestockCount: number;
    topRecommendation?: {
      sku: string;
      name: string;
      score: number;
    };
    evaluatedAt: string;
    storeFilter?: string;
  };
}

export async function fetchCriteria(
  orgId: string,
  signal?: AbortSignal,
): Promise<CriterionDefinition[]> {
  return api<CriterionDefinition[]>(
    `/organizations/${orgId}/decision-support/criteria`,
    'GET',
    undefined,
    signal,
  );
}

export async function evaluateTopsis(
  orgId: string,
  storeId?: string,
  customWeights?: CustomWeight[],
  signal?: AbortSignal,
): Promise<TopsisEvaluationResponse> {
  const body = {
    storeId: storeId || undefined,
    customWeights:
      customWeights && customWeights.length > 0 ? customWeights : undefined,
  };
  return api<TopsisEvaluationResponse>(
    `/organizations/${orgId}/decision-support/evaluate`,
    'POST',
    body,
    signal,
  );
}
