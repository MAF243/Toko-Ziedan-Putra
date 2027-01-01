import { describe, expect, it } from 'vitest';
import {
  computeTopsis,
  DEFAULT_CRITERIA,
  RawAlternativeInput,
} from '../src/decision-support/topsis.engine';

describe('TOPSIS Decision Support Engine', () => {
  it('returns empty result safely when no alternatives are provided', () => {
    const result = computeTopsis([]);
    expect(result.ranking).toHaveLength(0);
    expect(result.summary.totalAlternatives).toBe(0);
    expect(result.summary.urgentRestockCount).toBe(0);
    expect(result.criteria).toHaveLength(DEFAULT_CRITERIA.length);
  });

  it('correctly ranks and matches OptiBiz Dataset B simulation', () => {
    // 15 products with identical numbers from B8_Matriks_TOPSIS_SIMULASI.csv
    const datasetBInputs: RawAlternativeInput[] = [
      {
        productId: 'SIM-P01',
        sku: 'P01',
        name: 'Sampoerna Mild',
        unit: 'Bks',
        values: { C1: 743, C2: 80, C3: 478, C4: 1, C5: 5, C6: 1.75, C7: 12 },
      },
      {
        productId: 'SIM-P02',
        sku: 'P02',
        name: 'Marlboro Filter',
        unit: 'Bks',
        values: { C1: 504, C2: 68, C3: 334, C4: 1, C5: 5, C6: 1.75, C7: 14 },
      },
      {
        productId: 'SIM-P03',
        sku: 'P03',
        name: 'Diplomat Ungu',
        unit: 'Bks',
        values: { C1: 449, C2: 62, C3: 306, C4: 1, C5: 5, C6: 5.0, C7: 13 },
      },
      {
        productId: 'SIM-P04',
        sku: 'P04',
        name: 'Sirup Marjan',
        unit: 'Btl',
        values: { C1: 118, C2: 32, C3: 69, C4: 5, C5: 3, C6: 5.0, C7: 17 },
      },
      {
        productId: 'SIM-P05',
        sku: 'P05',
        name: 'Biskuit Kalengan',
        unit: 'Klg',
        values: { C1: 81, C2: 26, C3: 56, C4: 5, C5: 3, C6: 5.0, C7: 16 },
      },
      {
        productId: 'SIM-P06',
        sku: 'P06',
        name: 'Gula 1 kg',
        unit: 'Bks',
        values: { C1: 237, C2: 57, C3: 164, C4: 4, C5: 4, C6: 1.75, C7: 9 },
      },
      {
        productId: 'SIM-P07',
        sku: 'P07',
        name: 'Kecap Botol',
        unit: 'Btl',
        values: { C1: 156, C2: 39, C3: 99, C4: 4, C5: 3, C6: 5.0, C7: 12 },
      },
      {
        productId: 'SIM-P08',
        sku: 'P08',
        name: 'Saus Botol',
        unit: 'Btl',
        values: { C1: 145, C2: 35, C3: 91, C4: 4, C5: 3, C6: 5.0, C7: 11 },
      },
      {
        productId: 'SIM-P09',
        sku: 'P09',
        name: 'Beras 1 kg',
        unit: 'Bks',
        values: { C1: 278, C2: 58, C3: 184, C4: 4, C5: 4, C6: 1.75, C7: 8 },
      },
      {
        productId: 'SIM-P10',
        sku: 'P10',
        name: 'Minyak Goreng 1 L',
        unit: 'Pch',
        values: { C1: 172, C2: 55, C3: 113, C4: 4, C5: 4, C6: 5.0, C7: 10 },
      },
      {
        productId: 'SIM-P11',
        sku: 'P11',
        name: 'Bedak Bayi',
        unit: 'Btl',
        values: { C1: 24, C2: 20, C3: 19, C4: 1, C5: 2, C6: 5.0, C7: 15 },
      },
      {
        productId: 'SIM-P12',
        sku: 'P12',
        name: 'Lem',
        unit: 'Tub',
        values: { C1: 35, C2: 23, C3: 24, C4: 1, C5: 1, C6: 5.0, C7: 18 },
      },
      {
        productId: 'SIM-P13',
        sku: 'P13',
        name: 'Minuman Kemasan',
        unit: 'Btl',
        values: { C1: 458, C2: 72, C3: 288, C4: 2, C5: 3, C6: 1.75, C7: 20 },
      },
      {
        productId: 'SIM-P14',
        sku: 'P14',
        name: 'Mi Instan',
        unit: 'Bks',
        values: { C1: 596, C2: 89, C3: 368, C4: 2, C5: 4, C6: 1.75, C7: 18 },
      },
      {
        productId: 'SIM-P15',
        sku: 'P15',
        name: 'Sabun Mandi',
        unit: 'Bks',
        values: { C1: 127, C2: 31, C3: 81, C4: 1, C5: 2, C6: 5.0, C7: 16 },
      },
    ];

    const result = computeTopsis(datasetBInputs);

    // Verify Normalizers
    const c1Norm = result.criteria.find((c) => c.code === 'C1')!.normalizer;
    const c2Norm = result.criteria.find((c) => c.code === 'C2')!.normalizer;
    expect(c1Norm).toBeCloseTo(1348.8732, 2);
    expect(c2Norm).toBeCloseTo(209.6354, 2);

    // Verify Top 5 Ranking Matches Dataset B Exactly
    expect(result.ranking[0]!.productId).toBe('SIM-P01');
    expect(result.ranking[0]!.preferenceScore).toBeCloseTo(0.5985, 3);
    expect(result.ranking[0]!.dPlus).toBeCloseTo(0.0852, 3);
    expect(result.ranking[0]!.dMinus).toBeCloseTo(0.127, 3);
    expect(result.ranking[0]!.rank).toBe(1);

    expect(result.ranking[1]!.productId).toBe('SIM-P03');
    expect(result.ranking[1]!.preferenceScore).toBeCloseTo(0.5509, 3);
    expect(result.ranking[1]!.rank).toBe(2);

    expect(result.ranking[2]!.productId).toBe('SIM-P02');
    expect(result.ranking[2]!.preferenceScore).toBeCloseTo(0.5313, 3);
    expect(result.ranking[2]!.rank).toBe(3);

    expect(result.ranking[3]!.productId).toBe('SIM-P14');
    expect(result.ranking[3]!.preferenceScore).toBeCloseTo(0.5114, 3);
    expect(result.ranking[3]!.rank).toBe(4);

    expect(result.ranking[4]!.productId).toBe('SIM-P13');
    expect(result.ranking[4]!.preferenceScore).toBeCloseTo(0.4646, 3);
    expect(result.ranking[4]!.rank).toBe(5);

    // Bottom product
    expect(result.ranking[14]!.productId).toBe('SIM-P12');
    expect(result.ranking[14]!.preferenceScore).toBeCloseTo(0.3971, 3);
    expect(result.ranking[14]!.rank).toBe(15);
  });

  it('handles custom weights and properly normalizes them', () => {
    const inputs: RawAlternativeInput[] = [
      {
        productId: 'A',
        sku: 'A',
        name: 'Product A',
        unit: 'pcs',
        values: { C1: 10, C2: 2, C3: 5, C4: 3, C5: 4, C6: 2, C7: 20 },
      },
      {
        productId: 'B',
        sku: 'B',
        name: 'Product B',
        unit: 'pcs',
        values: { C1: 50, C2: 10, C3: 20, C4: 4, C5: 2, C6: 1, C7: 10 },
      },
    ];

    // Heavy weight on C2 (Cost / Sisa Stok)
    const customWeights = {
      C1: 0.1,
      C2: 0.9,
      C3: 0,
      C4: 0,
      C5: 0,
      C6: 0,
      C7: 0,
    };
    const result = computeTopsis(inputs, customWeights);

    expect(result.ranking).toHaveLength(2);
    // Since C2 is cost (lower is preferred for restock urgency), Product A with stock 2 has much higher urgency than Product B with stock 10
    expect(result.ranking[0]!.productId).toBe('A');
  });
});
