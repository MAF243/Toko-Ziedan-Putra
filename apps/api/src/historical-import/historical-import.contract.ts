// Shared Week 5 tabular contracts. These are not authorization evidence;
// the staging service resolves the tenant, Store and Product relationships.
export type ImportFormat = 'CSV' | 'XLSX';
export type ImportGranularity = 'TRANSACTION_ITEM' | 'DAILY_PRODUCT_AGGREGATE';
export type DataOrigin = 'REAL' | 'SYNTHETIC' | 'UNKNOWN';
export const canonicalFields = [
  'source_record_id',
  'transaction_id',
  'sold_at',
  'sales_date',
  'product_sku',
  'quantity',
] as const;
export type CanonicalField = (typeof canonicalFields)[number];

export interface RowReference {
  /** One-based logical CSV record including the header; not a business key. */
  record: number;
  lineStart: number;
  lineEnd: number;
}
export type ImportIssueCode =
  | 'EMPTY_FILE'
  | 'NO_DATA_ROWS'
  | 'INVALID_UTF8'
  | 'UNSUPPORTED_CONTENT'
  | 'MALFORMED_CSV'
  | 'FILE_LIMIT'
  | 'ROW_LIMIT'
  | 'COLUMN_LIMIT'
  | 'CELL_LIMIT'
  | 'RECORD_LIMIT'
  | 'EMPTY_HEADER'
  | 'AMBIGUOUS_HEADER'
  | 'COLUMN_COUNT'
  | 'EMPTY_ROW'
  | 'XLSX_ADAPTER_PENDING'
  | 'UNKNOWN_HEADER'
  | 'MISSING_MAPPING'
  | 'DUPLICATE_MAPPING'
  | 'INVALID_MAPPING'
  | 'MISSING_FIELD'
  | 'INVALID_QUANTITY'
  | 'INVALID_DATE'
  | 'DATE_OUT_OF_RANGE'
  | 'INVALID_IDENTIFIER'
  | 'INVALID_PRODUCT_SKU'
  | 'UNSUPPORTED_FIELD'
  | 'GRANULARITY_MISMATCH'
  | 'INVALID_ORIGIN'
  | 'INVALID_TIMEZONE'
  | 'FIELD_LIMIT';
export interface ImportIssue {
  code: ImportIssueCode;
  severity: 'ERROR' | 'WARNING';
  reference?: RowReference;
  /** One-based source column; never includes the original sensitive value. */
  column?: number;
  field?: CanonicalField;
}
export type ImportResult<T> =
  | { ok: true; value: T; issues: readonly ImportIssue[] }
  | { ok: false; issues: readonly ImportIssue[] };

export interface CsvLimits {
  maxBytes: number;
  maxRows: number;
  maxColumns: number;
  maxCellBytes: number;
  maxRecordBytes: number;
}
/** Week 5C authorized staging limits; retained by both tabular adapters. */
export const defaultCsvLimits: Readonly<CsvLimits> = Object.freeze({
  maxBytes: 5 * 1024 * 1024,
  maxRows: 10_000,
  maxColumns: 32,
  maxCellBytes: 4096,
  maxRecordBytes: 16384,
});
export interface TabularRow {
  reference: RowReference;
  cells: readonly string[];
}
export interface ParsedTable {
  headers: readonly string[];
  rows: readonly TabularRow[];
  /** Includes blank logical data records; blank records are reported, not lost. */
  dataRecordCount: number;
}
export interface TabularAdapter {
  format: ImportFormat;
  parse(
    bytes: Uint8Array,
    limits?: Readonly<CsvLimits>,
  ): ImportResult<ParsedTable>;
}
/** XLSX is asynchronous and uses parseXlsx through the bounded worker boundary.
 * No macros, formulas, external links or unbounded ZIP expansion are evaluated. */
export const xlsxAdapterStatus = 'IMPLEMENTED_BOUNDED_STAGING_ADAPTER' as const;

export type ColumnAssignment =
  | { sourceHeader: string; target: CanonicalField }
  | { sourceHeader: string; target: null; ignoreReason: string };
export interface CompiledMapping {
  granularity: ImportGranularity;
  headers: readonly string[];
  assignments: readonly ColumnAssignment[];
}
export interface MappedRow {
  reference: RowReference;
  fields: Readonly<Partial<Record<CanonicalField, string>>>;
}
export interface ImportSourceMetadata {
  sourceId: string;
  sourceType: DataOrigin;
  granularity: ImportGranularity;
  timezone: string;
  format: ImportFormat;
  /** Display-only untrusted text; never a filesystem path or storage key. */
  originalFilename: string;
  rawFileSha256: string;
}
export interface DatasetLineage {
  batchId: string;
  datasetId: string;
  version: number;
  supersedesVersion?: number;
  parserVersion: string;
  mappingVersion: string;
  validationVersion: string;
  source: ImportSourceMetadata;
}
interface CanonicalRowBase {
  productSku: string;
  quantity: number;
  reference: RowReference;
}
export type CanonicalHistoricalRow =
  | (CanonicalRowBase & {
      granularity: 'TRANSACTION_ITEM';
      sourceRecordId: string;
      transactionId: string | null;
      soldAt: string;
      sourceTimestamp: string;
    })
  | (CanonicalRowBase & {
      granularity: 'DAILY_PRODUCT_AGGREGATE';
      salesDate: string;
    });
export interface StructuralValidation {
  row: CanonicalHistoricalRow;
  sourceType: DataOrigin;
  /** Eligibility signals only, never confirmation or tenant authorization. */
  sourceDeclarationRequired: boolean;
  transactionIdPresent: boolean;
  productResolution: 'REQUIRED';
}
