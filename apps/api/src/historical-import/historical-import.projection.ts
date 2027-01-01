import type {
  CanonicalHistoricalRow,
  ColumnAssignment,
  DataOrigin,
  ImportFormat,
  ImportGranularity,
  RowReference,
} from './historical-import.contract';
import type { DuplicateClassification } from './duplicate-identity';

export interface StagingIssue {
  code: string;
  severity: 'ERROR' | 'WARNING';
  reference?: RowReference;
  field?: string;
  column?: number;
}
export interface ImportBatchView {
  id: string;
  storeId: string;
  storeName: string;
  sourceIdentifier: string;
  sourceType: DataOrigin;
  granularity: ImportGranularity;
  timezone: string;
  format: ImportFormat;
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
  mapping: ColumnAssignment[];
  mappingRevision: number;
  validationRevision: number;
  validRowCount: number;
  invalidRowCount: number;
  duplicateCount: number;
  conflictCount: number;
  fileReplay: boolean;
  issues: StagingIssue[];
}
export interface ImportPreviewRow {
  record: number;
  reference: RowReference;
  normalized: CanonicalHistoricalRow | null;
  productId: string | null;
  classification: 'VALID' | 'INVALID';
  duplicate: DuplicateClassification;
  issues: StagingIssue[];
}
