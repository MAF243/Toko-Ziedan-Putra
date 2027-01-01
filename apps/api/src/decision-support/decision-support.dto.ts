import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export type CriterionType = 'benefit' | 'cost';

export class CriterionWeightDto {
  @IsString()
  code!: string; // 'C1', 'C2', etc.

  @IsNumber()
  weight!: number; // 0.0 - 1.0
}

export class EvaluateDecisionQueryDto {
  @IsOptional()
  @IsString()
  storeId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CriterionWeightDto)
  customWeights?: CriterionWeightDto[];
}

export interface CriterionDefinition {
  code: string;
  name: string;
  description: string;
  type: CriterionType;
  defaultWeight: number;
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
