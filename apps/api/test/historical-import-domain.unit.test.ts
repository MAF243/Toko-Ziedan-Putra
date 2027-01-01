import { describe, expect, it } from 'vitest';
import {
  validateHistoricalRow,
  type RowValidationPolicy,
} from '../src/historical-import/row-validation';
import {
  historicalIdentity,
  classifyHistoricalDuplicate,
  sourceFileHash,
  type ResolvedHistoricalScope,
} from '../src/historical-import/duplicate-identity';
import type {
  CanonicalHistoricalRow,
  MappedRow,
} from '../src/historical-import/historical-import.contract';

const reference = { record: 2, lineStart: 2, lineEnd: 2 };
const policy: RowValidationPolicy = {
  granularity: 'TRANSACTION_ITEM',
  sourceType: 'SYNTHETIC',
  timezone: 'Asia/Jakarta',
  earliestDate: '1900-01-01',
  latestSalesDate: '2026-10-25',
  earliestInstant: '1900-01-01T00:00:00Z',
  latestInstant: '2026-10-25T00:00:00Z',
  maxQuantity: 1_000_000_000,
  maxFieldBytes: 4096,
};
const input: MappedRow = {
  reference,
  fields: {
    source_record_id: '0001',
    transaction_id: 'receipt-1',
    sold_at: '2026-10-01T07:00:00+07:00',
    product_sku: 'SKU-1',
    quantity: '2',
  },
};
function row(patch: MappedRow['fields'] = {}): MappedRow {
  return { reference, fields: { ...input.fields, ...patch } };
}
function validRow(value: MappedRow = input): CanonicalHistoricalRow {
  const result = validateHistoricalRow(value, policy);
  if (!result.ok) throw new Error('Invalid synthetic fixture');
  return result.value.row;
}
const scope: ResolvedHistoricalScope = {
  organizationId: 'org-a',
  sourceId: 'source-a',
  storeId: 'store-a',
  productId: 'product-a',
  timezone: 'Asia/Jakarta',
  sourceType: 'SYNTHETIC',
};

describe('Pure historical structural validation', () => {
  it('normalizes supported instants but preserves source timestamp, stable IDs and unresolved product authority', () => {
    const result = validateHistoricalRow(input, policy);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Expected valid fixture');
    expect(result.value.row).toMatchObject({
      soldAt: '2026-10-01T00:00:00.000Z',
      sourceTimestamp: '2026-10-01T07:00:00+07:00',
      sourceRecordId: '0001',
      quantity: 2,
    });
    expect(result.value).toMatchObject({
      productResolution: 'REQUIRED',
      sourceDeclarationRequired: false,
      transactionIdPresent: true,
    });
  });
  it.each([
    '0',
    '-1',
    '1.5',
    '+2',
    '1e3',
    '1,000',
    ' 2',
    '2 ',
    'NaN',
    'Infinity',
    '1000000001',
    '9007199254740993',
    '',
    '٢',
  ])('rejects invalid quantity %j without coercion', (quantity) => {
    expect(
      validateHistoricalRow(row({ quantity }), policy).issues.some(
        (issue) => issue.code === 'INVALID_QUANTITY',
      ),
    ).toBe(true);
  });
  it.each(['1', '1000000000'])(
    'accepts exact quantity boundary %s',
    (quantity) => {
      expect(validateHistoricalRow(row({ quantity }), policy).ok).toBe(true);
    },
  );
  it.each([
    '2026-02-29T12:00:00Z',
    '2026-04-31T12:00:00Z',
    '2026-10-01',
    '2026-10-01T24:00:00Z',
    '2026-10-01T12:60:00Z',
    '2026-10-01T12:00:60Z',
    '2026-10-01T12:00:00',
    '2026-10-01T12:00:00+14:01',
    '2026-10-01T12:00:00-00:00',
    '01/10/2026',
  ])('rejects ambiguous or impossible timestamp %s', (sold_at) => {
    expect(
      validateHistoricalRow(row({ sold_at }), policy).issues.some(
        (issue) => issue.code === 'INVALID_DATE',
      ),
    ).toBe(true);
  });
  it('accepts leap-day instants and rejects date cutoff violations', () => {
    expect(
      validateHistoricalRow(row({ sold_at: '2024-02-29T12:00:00Z' }), policy)
        .ok,
    ).toBe(true);
    for (const sold_at of ['1899-12-31T12:00:00Z', '2026-10-25T00:00:00.001Z'])
      expect(
        validateHistoricalRow(row({ sold_at }), policy).issues.some(
          (issue) => issue.code === 'DATE_OUT_OF_RANGE',
        ),
      ).toBe(true);
  });
  it('uses instant boundaries consistently across equivalent timezone offsets', () => {
    for (const sold_at of ['1900-01-01T00:00:00+14:00', '1899-12-31T10:00:00Z'])
      expect(validateHistoricalRow(row({ sold_at }), policy).ok).toBe(false);
    for (const sold_at of ['1899-12-31T19:00:00-05:00', '1900-01-01T00:00:00Z'])
      expect(validateHistoricalRow(row({ sold_at }), policy).ok).toBe(true);
    expect(() =>
      validateHistoricalRow(input, {
        ...policy,
        earliestInstant: policy.latestInstant,
        latestInstant: policy.earliestInstant,
      }),
    ).toThrow(RangeError);
  });
  it('requires stable source line identity and exact catalogue SKU grammar', () => {
    for (const source_record_id of ['', 'a\nb', 'a'.repeat(129), '=1+1'])
      expect(validateHistoricalRow(row({ source_record_id }), policy).ok).toBe(
        false,
      );
    for (const product_sku of ['sku-1', ' SKU-1', 'name only', 'A'.repeat(65)])
      expect(
        validateHistoricalRow(row({ product_sku }), policy).issues.some(
          (issue) => issue.code === 'INVALID_PRODUCT_SKU',
        ),
      ).toBe(true);
  });
  it('does not manufacture transaction frequency when receipt ID is absent', () => {
    const result = validateHistoricalRow(row({ transaction_id: '' }), policy);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.transactionIdPresent).toBe(false);
  });
  it('keeps daily dates as dates and prevents fabricated receipts or mixed grain', () => {
    const dailyPolicy = {
      ...policy,
      granularity: 'DAILY_PRODUCT_AGGREGATE' as const,
    };
    const daily = {
      reference,
      fields: { sales_date: '2026-10-01', product_sku: 'SKU-1', quantity: '3' },
    };
    const result = validateHistoricalRow(daily, dailyPolicy);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.row).not.toHaveProperty('soldAt');
      expect(result.value.transactionIdPresent).toBe(false);
    }
    expect(validateHistoricalRow(input, dailyPolicy).ok).toBe(false);
    expect(
      validateHistoricalRow(
        { ...daily, fields: { ...daily.fields, transaction_id: '' } },
        dailyPolicy,
      ).ok,
    ).toBe(false);
    expect(
      validateHistoricalRow(
        { ...daily, fields: { ...daily.fields, sales_date: '2026-02-29' } },
        dailyPolicy,
      ).ok,
    ).toBe(false);
  });
  it('keeps UNKNOWN explicitly unconfirmed and rejects invalid classification/timezone/granularity', () => {
    const unknown = validateHistoricalRow(input, {
      ...policy,
      sourceType: 'UNKNOWN',
    });
    expect(unknown.ok).toBe(true);
    if (unknown.ok) expect(unknown.value.sourceDeclarationRequired).toBe(true);
    expect(
      validateHistoricalRow(input, {
        ...policy,
        sourceType: 'FAKE',
      } as unknown as RowValidationPolicy).ok,
    ).toBe(false);
    expect(
      validateHistoricalRow(input, { ...policy, timezone: 'not/a-zone' }).ok,
    ).toBe(false);
    expect(
      validateHistoricalRow(input, {
        ...policy,
        granularity: 'MONTHLY',
      } as unknown as RowValidationPolicy).ok,
    ).toBe(false);
  });
  it('returns safe structured issues for missing fields, oversized values and unsupported money data', () => {
    const missing = validateHistoricalRow({ reference, fields: {} }, policy);
    expect(missing.issues).toContainEqual({
      code: 'MISSING_FIELD',
      severity: 'ERROR',
      reference,
      field: 'product_sku',
    });
    const huge = validateHistoricalRow(
      row({ source_record_id: 'secret'.repeat(1000) }),
      policy,
    );
    expect(huge.issues[0]?.code).toBe('FIELD_LIMIT');
    expect(JSON.stringify(huge)).not.toContain('secret');
    expect(
      validateHistoricalRow(
        {
          reference,
          fields: { ...input.fields, revenue: '-1.2' },
        } as MappedRow,
        policy,
      ).issues.some((issue) => issue.code === 'UNSUPPORTED_FIELD'),
    ).toBe(true);
  });
  it('requires a reproducible valid validation cutoff and does not consult the wall clock', () => {
    expect(() =>
      validateHistoricalRow(input, { ...policy, latestInstant: 'today' }),
    ).toThrow(RangeError);
    expect(validateHistoricalRow(input, policy)).toEqual(
      validateHistoricalRow(input, policy),
    );
  });
});

describe('Non-destructive historical duplicate identities', () => {
  it('separates byte hash from semantic identity', () => {
    expect(sourceFileHash(Buffer.from('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sourceFileHash(Buffer.from('a\nb'))).not.toBe(
      sourceFileHash(Buffer.from('a\r\nb')),
    );
    expect(historicalIdentity(validRow(), scope)).toEqual(
      historicalIdentity(validRow(), scope),
    );
  });
  it('classifies same line replay and conflict with fixed payload serialization', () => {
    const first = historicalIdentity(validRow(), scope);
    expect(
      classifyHistoricalDuplicate(
        first,
        historicalIdentity(
          validRow(row({ sold_at: '2026-10-01T00:00:00Z' })),
          scope,
        ),
      ),
    ).toBe('EXACT_REPLAY');
    expect(
      classifyHistoricalDuplicate(
        first,
        historicalIdentity(validRow(row({ quantity: '3' })), scope),
      ),
    ).toBe('CONFLICT');
  });
  it('does not delete equal-looking transactions with distinct line keys or sources', () => {
    const first = historicalIdentity(validRow(), scope);
    expect(
      classifyHistoricalDuplicate(
        first,
        historicalIdentity(validRow(row({ source_record_id: '0002' })), scope),
      ),
    ).toBe('POSSIBLE_MATCH');
    expect(
      classifyHistoricalDuplicate(
        first,
        historicalIdentity(validRow(), { ...scope, sourceId: 'source-b' }),
      ),
    ).toBe('POSSIBLE_MATCH');
    expect(
      classifyHistoricalDuplicate(
        first,
        historicalIdentity(validRow(), { ...scope, organizationId: 'org-b' }),
      ),
    ).toBe('DISTINCT');
  });
  it('does not treat line location, batches or untrusted filenames as business identity', () => {
    const first = validRow();
    expect(historicalIdentity(first, scope)).toEqual(
      historicalIdentity(
        { ...first, reference: { record: 44, lineStart: 50, lineEnd: 51 } },
        scope,
      ),
    );
  });
  it('uses actual canonical bytes despite artificial digest collisions and avoids separator ambiguity', () => {
    const first = historicalIdentity(validRow(), scope);
    const second = historicalIdentity(validRow(row({ quantity: '3' })), scope);
    expect(
      classifyHistoricalDuplicate(first, {
        ...second,
        payloadSha256: first.payloadSha256,
      }),
    ).toBe('CONFLICT');
    expect(
      historicalIdentity(validRow(), {
        ...scope,
        sourceId: 'a:b',
        organizationId: 'c',
      }).key,
    ).not.toBe(
      historicalIdentity(validRow(), {
        ...scope,
        sourceId: 'b',
        organizationId: 'c:a',
      }).key,
    );
  });
  it('keys daily facts by source, store, resolved product and date without summing', () => {
    const daily: CanonicalHistoricalRow = {
      granularity: 'DAILY_PRODUCT_AGGREGATE',
      quantity: 2,
      productSku: 'SKU-1',
      salesDate: '2026-10-01',
      reference,
    };
    const first = historicalIdentity(daily, scope);
    expect(
      classifyHistoricalDuplicate(
        first,
        historicalIdentity({ ...daily, quantity: 3 }, scope),
      ),
    ).toBe('CONFLICT');
    expect(
      classifyHistoricalDuplicate(
        first,
        historicalIdentity(daily, { ...scope, storeId: 'other' }),
      ),
    ).toBe('DISTINCT');
    expect(daily.quantity).toBe(2);
  });

  it('maps valid transaction items to historical sale fact representation without mutating business data', () => {
    const canonical = validRow();
    expect(canonical.granularity).toBe('TRANSACTION_ITEM');
    if (canonical.granularity !== 'TRANSACTION_ITEM') return;
    const fact = {
      storeId: scope.storeId,
      sourceId: scope.sourceId,
      productId: 'p-1',
      soldAt: new Date(canonical.soldAt),
      quantity: canonical.quantity,
      skuSnapshot: canonical.productSku,
      sourceRecordId: canonical.sourceRecordId,
      transactionId: canonical.transactionId,
    };
    expect(fact.quantity).toBe(2);
    expect(fact.skuSnapshot).toBe('SKU-1');
    expect(fact.sourceRecordId).toBe('0001');
    expect(fact.soldAt.toISOString()).toBe('2026-10-01T00:00:00.000Z');
  });
});
