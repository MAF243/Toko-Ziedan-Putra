import { useQuery } from '@tanstack/react-query';
import type { Organization } from '../auth/session';
import { api, ApiError } from '../../lib/api';

export type Granularity = 'TRANSACTION_ITEM' | 'DAILY_PRODUCT_AGGREGATE';
export type CanonicalField =
  | 'source_record_id'
  | 'transaction_id'
  | 'sold_at'
  | 'sales_date'
  | 'product_sku'
  | 'quantity';
export type Assignment =
  | { sourceHeader: string; target: CanonicalField }
  | { sourceHeader: string; target: null; ignoreReason: string };
export interface Issue {
  code: string;
  severity: 'ERROR' | 'WARNING';
  reference?: { record: number; lineStart: number; lineEnd: number };
  field?: string;
  column?: number;
}
export interface Batch {
  id: string;
  storeId: string;
  storeName: string;
  sourceIdentifier: string;
  sourceType: 'REAL' | 'SYNTHETIC' | 'UNKNOWN';
  granularity: Granularity;
  timezone: string;
  format: 'CSV' | 'XLSX';
  originalFilename: string;
  rawFileSha256: string;
  createdAt: string;
  expiresAt: string;
  acceptedAt?: string | null;
  status:
    | 'UPLOADED'
    | 'MAPPING_REQUIRED'
    | 'VALIDATING'
    | 'PREVIEW_READY'
    | 'INVALID'
    | 'FAILED'
    | 'EXPIRED'
    | 'CONFIRMED';
  headers: string[];
  sheets: string[];
  sheetName: string | null;
  mapping: Assignment[];
  mappingRevision: number;
  validationRevision: number;
  validRowCount: number;
  invalidRowCount: number;
  duplicateCount: number;
  conflictCount: number;
  fileReplay: boolean;
  issues: Issue[];
}
export interface PreviewRow {
  record: number;
  reference: { record: number; lineStart: number; lineEnd: number };
  normalized: {
    granularity: Granularity;
    productSku: string;
    quantity: number;
    soldAt?: string;
    salesDate?: string;
    sourceRecordId?: string;
    transactionId?: string | null;
  } | null;
  productId: string | null;
  classification: 'VALID' | 'INVALID';
  duplicate: 'DISTINCT' | 'EXACT_REPLAY' | 'CONFLICT' | 'POSSIBLE_MATCH';
  issues: Issue[];
}
export function canManageImports(org: Organization) {
  return (
    ['DEVELOPER', 'OWNER'].includes(org.roleCode) &&
    org.permissions.includes('historical-import.manage')
  );
}
export function canAccessDecisionSupport(org: Organization) {
  return (
    ['DEVELOPER', 'OWNER'].includes(org.roleCode) &&
    org.permissions.includes('decision-support.read')
  );
}
export function canConfigureTopsisWeights(org: Organization) {
  return (
    org.roleCode === 'DEVELOPER' &&
    org.permissions.includes('decision-support.configure')
  );
}
export const importPath = (orgId: string) =>
  `/organizations/${encodeURIComponent(orgId)}/historical-imports`;
export const importKey = (orgId: string, ...parts: (string | number)[]) =>
  ['historical-import', orgId, ...parts] as const;
export function useImportQuery<T>(
  orgId: string,
  resource: string,
  enabled = true,
  revision?: number,
) {
  return useQuery({
    queryKey: importKey(
      orgId,
      resource,
      ...(revision === undefined ? [] : [revision]),
    ),
    queryFn: ({ signal }) =>
      api<T>(importPath(orgId) + resource, 'GET', undefined, signal),
    enabled,
    retry: false,
  });
}
export const fieldLabels: Record<CanonicalField, string> = {
  source_record_id: 'ID baris sumber',
  transaction_id: 'ID transaksi (opsional)',
  sold_at: 'Waktu transaksi (dengan offset)',
  sales_date: 'Tanggal penjualan',
  product_sku: 'SKU produk',
  quantity: 'Jumlah terjual',
};
export const fieldsFor = (granularity: Granularity): CanonicalField[] =>
  granularity === 'TRANSACTION_ITEM'
    ? [
        'source_record_id',
        'transaction_id',
        'sold_at',
        'product_sku',
        'quantity',
      ]
    : ['sales_date', 'product_sku', 'quantity'];
export const statusLabels: Record<Batch['status'], string> = {
  UPLOADED: 'Terunggah',
  MAPPING_REQUIRED: 'Perlu pemetaan',
  VALIDATING: 'Sedang divalidasi',
  PREVIEW_READY: 'Pratinjau tersedia',
  INVALID: 'Perlu perbaikan',
  FAILED: 'Pemrosesan gagal',
  EXPIRED: 'Kedaluwarsa',
  CONFIRMED: 'Telah dikonfirmasi',
};
export const duplicateLabels: Record<PreviewRow['duplicate'], string> = {
  DISTINCT: 'Berbeda',
  EXACT_REPLAY: 'Duplikat identik',
  CONFLICT: 'Konflik',
  POSSIBLE_MATCH: 'Kemungkinan sama',
};
export function importError(error: unknown): string {
  if (!(error instanceof ApiError))
    return 'Layanan belum dapat dihubungi. Coba lagi; unggahan yang sama memakai kunci percobaan yang sama.';
  if (error.status === 410)
    return 'Staging sudah kedaluwarsa. Unggah ulang berkas untuk memulai batch baru.';
  if (error.status === 409)
    return 'Batch berubah atau sedang diproses. Muat versi terbaru sebelum melanjutkan; perubahan lokal belum disimpan.';
  if (error.status === 413)
    return 'Berkas melampaui batas 5 MiB. Pisahkan dataset sebelum mengunggah ulang.';
  if (error.status === 404)
    return 'Batch tidak tersedia di organisasi aktif ini.';
  const messages: Record<string, string> = {
    IMPORT_INVALID_MAPPING:
      'Pemetaan tidak valid. Petakan setiap kolom satu kali atau isi alasan pengabaian; semua bidang wajib harus tersedia.',
    IMPORT_INVALID_FILE:
      'Berkas tidak dapat dibaca dengan aman. Periksa format CSV UTF-8 atau XLSX, struktur, formula, dan batas data.',
    IMPORT_INVALID_METADATA:
      'Metadata tidak valid. Periksa toko, identitas sumber, profil data, dan zona waktu.',
    IMPORT_STORE_INACTIVE:
      'Toko tidak aktif. Pilih toko aktif yang tersedia di organisasi ini.',
    IMPORT_MAPPING_REQUIRED:
      'Simpan pemetaan lengkap sebelum menjalankan validasi.',
    IMPORT_PROCESSING_FAILED:
      'Pemrosesan belum selesai. Muat batch kembali; bila gagal, unggah berkas yang sudah diperbaiki.',
  };
  return messages[error.code ?? ''] ?? error.message;
}
export function issueText(issue: Issue): string {
  const labels: Record<string, string> = {
    MALFORMED_CSV:
      'Struktur CSV tidak valid. Perbaiki tanda kutip dan pemisah pada berkas sumber.',
    INVALID_UTF8: 'Berkas harus menggunakan encoding UTF-8.',
    EMPTY_FILE: 'Berkas kosong. Pilih berkas dengan header dan data.',
    NO_DATA_ROWS: 'Berkas tidak berisi baris data.',
    AMBIGUOUS_HEADER:
      'Header kosong, berulang, atau ambigu. Perbaiki header sumber.',
    EMPTY_HEADER: 'Header kolom kosong.',
    FILE_LIMIT: 'Berkas melampaui batas 5 MiB.',
    ROW_LIMIT: 'Berkas melampaui batas 10.000 baris.',
    COLUMN_LIMIT: 'Berkas melampaui batas 32 kolom.',
    CELL_LIMIT: 'Isi sel melampaui batas 4 KiB.',
    RECORD_LIMIT: 'Baris CSV melampaui batas 16 KiB.',
    UNSUPPORTED_CONTENT: 'Isi berkas tidak sesuai format yang didukung.',
    INVALID_QUANTITY: 'Jumlah harus bilangan bulat positif.',
    INVALID_DATE: 'Tanggal atau waktu tidak valid.',
    DATE_OUT_OF_RANGE: 'Tanggal berada di luar rentang yang diizinkan.',
    MISSING_FIELD: 'Bidang wajib belum tersedia.',
    MISSING_MAPPING: 'Kolom belum dipetakan.',
    DUPLICATE_MAPPING: 'Bidang dipetakan lebih dari sekali.',
    INVALID_MAPPING: 'Pemetaan atau alasan pengabaian tidak valid.',
    INVALID_IDENTIFIER: 'Identitas baris sumber tidak valid.',
    INVALID_PRODUCT_SKU: 'SKU tidak valid.',
    PRODUCT_NOT_FOUND: 'SKU tidak ditemukan di organisasi ini.',
    PRODUCT_INACTIVE: 'Produk tidak aktif.',
    EMPTY_ROW: 'Baris kosong.',
    COLUMN_COUNT: 'Jumlah kolom tidak sesuai header.',
    GRANULARITY_MISMATCH: 'Kolom tidak sesuai dengan profil data.',
    SHEET_SELECTION_REQUIRED: 'Pilih lembar kerja sebelum memetakan kolom.',
    UNKNOWN_ORIGIN: 'Asal data belum dideklarasikan.',
  };
  const message =
    labels[issue.code] ??
    'Data perlu ditinjau. Periksa format dan pemetaan sumber.';
  const field =
    issue.field && Object.hasOwn(fieldLabels, issue.field)
      ? fieldLabels[issue.field as CanonicalField]
      : issue.column
        ? `Kolom ${issue.column}`
        : null;
  return field ? `${field}: ${message}` : message;
}
