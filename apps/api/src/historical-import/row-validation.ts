import { requiredFields } from './column-mapping';
import {
  canonicalFields,
  type CanonicalField,
  type DataOrigin,
  type ImportGranularity,
  type ImportIssue,
  type ImportResult,
  type MappedRow,
  type StructuralValidation,
} from './historical-import.contract';

/** Caller freezes these values for a validation revision; no implicit wall clock.
 * Date/range defaults remain proposals requiring approval before persistence. */
export interface RowValidationPolicy {
  granularity: ImportGranularity;
  sourceType: DataOrigin;
  timezone: string;
  earliestDate: string;
  latestSalesDate: string;
  earliestInstant: string;
  latestInstant: string;
  maxQuantity: number;
  maxFieldBytes: number;
}

function calendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function timestamp(value: string): boolean {
  const match =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/u.exec(
      value,
    );
  if (!match || !calendarDate(match[1]!)) return false;
  if (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4]) > 59)
    return false;
  const offset = match[6]!;
  // RFC-style numeric offsets are bounded; -00:00 denotes unknown local offset.
  if (offset === '-00:00') return false;
  if (
    offset !== 'Z' &&
    (Number(offset.slice(1, 3)) > 14 ||
      Number(offset.slice(4)) > 59 ||
      (Number(offset.slice(1, 3)) === 14 && Number(offset.slice(4)) !== 0))
  )
    return false;
  return Number.isFinite(Date.parse(value));
}

export function validateHistoricalRow(
  row: MappedRow,
  policy: RowValidationPolicy,
): ImportResult<StructuralValidation> {
  if (
    !calendarDate(policy.earliestDate) ||
    !calendarDate(policy.latestSalesDate) ||
    !timestamp(policy.earliestInstant) ||
    !timestamp(policy.latestInstant) ||
    Date.parse(policy.earliestInstant) > Date.parse(policy.latestInstant) ||
    policy.earliestDate > policy.latestSalesDate ||
    !Number.isSafeInteger(policy.maxQuantity) ||
    policy.maxQuantity < 1 ||
    !Number.isSafeInteger(policy.maxFieldBytes) ||
    policy.maxFieldBytes < 1
  ) {
    throw new RangeError('Invalid historical validation policy');
  }
  const issues: ImportIssue[] = [];
  const error = (code: ImportIssue['code'], field?: CanonicalField) => {
    issues.push({
      code,
      severity: 'ERROR',
      reference: row.reference,
      ...(field && { field }),
    });
  };
  if (
    !['TRANSACTION_ITEM', 'DAILY_PRODUCT_AGGREGATE'].includes(
      policy.granularity,
    )
  )
    error('GRANULARITY_MISMATCH');
  if (!['REAL', 'SYNTHETIC', 'UNKNOWN'].includes(policy.sourceType))
    error('INVALID_ORIGIN');
  try {
    if (/^[+-]/u.test(policy.timezone))
      throw new RangeError('Named timezone required');
    new Intl.DateTimeFormat('en', { timeZone: policy.timezone }).format(0);
  } catch {
    error('INVALID_TIMEZONE');
  }
  const fields = row.fields;
  for (const field of Object.keys(fields)) {
    if (!canonicalFields.includes(field as CanonicalField)) {
      error('UNSUPPORTED_FIELD');
      continue;
    }
    const value = fields[field as CanonicalField];
    if (
      value !== undefined &&
      (typeof value !== 'string' ||
        Buffer.byteLength(value, 'utf8') > policy.maxFieldBytes)
    ) {
      error('FIELD_LIMIT', field as CanonicalField);
    }
  }
  if (issues.some((issue) => issue.code === 'FIELD_LIMIT'))
    return { ok: false, issues };
  for (const field of requiredFields(policy.granularity)) {
    if (!fields[field]?.trim()) error('MISSING_FIELD', field);
  }
  const quantityText = fields.quantity ?? '';
  const quantity = Number(quantityText);
  if (
    !/^\d+$/u.test(quantityText) ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > policy.maxQuantity
  ) {
    error('INVALID_QUANTITY', 'quantity');
  }
  // Match the catalogue's canonical SKU grammar; do not silently trim/case-fold imports.
  const productSku = fields.product_sku ?? '';
  if (!/^[A-Z0-9][A-Z0-9_-]{0,63}$/u.test(productSku))
    error('INVALID_PRODUCT_SKU', 'product_sku');
  const identifier = (
    field: 'source_record_id' | 'transaction_id',
    required: boolean,
  ) => {
    const value = fields[field];
    if (
      (!value && required) ||
      (value && !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/u.test(value))
    )
      error('INVALID_IDENTIFIER', field);
  };
  if (policy.granularity === 'TRANSACTION_ITEM') {
    if (fields.sales_date !== undefined)
      error('GRANULARITY_MISMATCH', 'sales_date');
    identifier('source_record_id', true);
    identifier('transaction_id', false);
    const soldAt = fields.sold_at ?? '';
    if (!timestamp(soldAt)) error('INVALID_DATE', 'sold_at');
    else if (
      Date.parse(soldAt) < Date.parse(policy.earliestInstant) ||
      Date.parse(soldAt) > Date.parse(policy.latestInstant)
    )
      error('DATE_OUT_OF_RANGE', 'sold_at');
    if (issues.length) return { ok: false, issues };
    return {
      ok: true,
      issues: [],
      value: {
        row: {
          granularity: policy.granularity,
          productSku,
          quantity,
          reference: { ...row.reference },
          sourceRecordId: fields.source_record_id!,
          transactionId: fields.transaction_id || null,
          soldAt: new Date(soldAt).toISOString(),
          sourceTimestamp: soldAt,
        },
        sourceType: policy.sourceType,
        sourceDeclarationRequired: policy.sourceType === 'UNKNOWN',
        transactionIdPresent: Boolean(fields.transaction_id),
        productResolution: 'REQUIRED',
      },
    };
  }
  for (const field of [
    'sold_at',
    'source_record_id',
    'transaction_id',
  ] as const) {
    if (fields[field] !== undefined) error('GRANULARITY_MISMATCH', field);
  }
  const salesDate = fields.sales_date ?? '';
  if (!calendarDate(salesDate)) error('INVALID_DATE', 'sales_date');
  else if (
    salesDate < policy.earliestDate ||
    salesDate > policy.latestSalesDate
  )
    error('DATE_OUT_OF_RANGE', 'sales_date');
  if (issues.length) return { ok: false, issues };
  return {
    ok: true,
    issues: [],
    value: {
      row: {
        granularity: 'DAILY_PRODUCT_AGGREGATE',
        productSku,
        quantity,
        reference: { ...row.reference },
        salesDate,
      },
      sourceType: policy.sourceType,
      sourceDeclarationRequired: policy.sourceType === 'UNKNOWN',
      transactionIdPresent: false,
      productResolution: 'REQUIRED',
    },
  };
}
