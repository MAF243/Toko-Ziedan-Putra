import { createHash } from 'node:crypto';
import type {
  CanonicalHistoricalRow,
  DataOrigin,
} from './historical-import.contract';

export function sourceFileHash(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}
/** Trusted future service input, never read from CSV. No authorization performed here. */
export interface ResolvedHistoricalScope {
  organizationId: string;
  sourceId: string;
  storeId: string;
  productId: string;
  timezone: string;
  sourceType: DataOrigin;
}
export interface SemanticIdentity {
  organizationId: string;
  sourceId: string;
  key: string;
  payload: string;
  keySha256: string;
  payloadSha256: string;
}
/** Versioned fixed-order tuple serialization avoids separator collisions. Row
 * occurrence, filename, batch and mapping revisions are lineage, not dedupe keys. */
export function historicalIdentity(
  row: CanonicalHistoricalRow,
  scope: ResolvedHistoricalScope,
): SemanticIdentity {
  const key = JSON.stringify(
    row.granularity === 'TRANSACTION_ITEM'
      ? [
          'historical-key-v1',
          scope.organizationId,
          scope.sourceId,
          row.granularity,
          row.sourceRecordId,
        ]
      : [
          'historical-key-v1',
          scope.organizationId,
          scope.sourceId,
          row.granularity,
          scope.storeId,
          scope.productId,
          row.salesDate,
        ],
  );
  const payload = JSON.stringify([
    'historical-payload-v1',
    row.granularity,
    scope.storeId,
    scope.productId,
    row.quantity,
    scope.timezone,
    scope.sourceType,
    row.granularity === 'TRANSACTION_ITEM' ? row.soldAt : row.salesDate,
    row.granularity === 'TRANSACTION_ITEM' ? row.transactionId : null,
  ]);
  return {
    organizationId: scope.organizationId,
    sourceId: scope.sourceId,
    key,
    payload,
    keySha256: sourceFileHash(Buffer.from(key)),
    payloadSha256: sourceFileHash(Buffer.from(payload)),
  };
}
export type DuplicateClassification =
  'EXACT_REPLAY' | 'CONFLICT' | 'POSSIBLE_MATCH' | 'DISTINCT';
export function classifyHistoricalDuplicate(
  left: SemanticIdentity,
  right: SemanticIdentity,
): DuplicateClassification {
  // Compare canonical bytes, not digests alone. Never infer foreign-tenant existence.
  if (left.organizationId !== right.organizationId) return 'DISTINCT';
  if (left.key === right.key)
    return left.payload === right.payload ? 'EXACT_REPLAY' : 'CONFLICT';
  return left.payload === right.payload ? 'POSSIBLE_MATCH' : 'DISTINCT';
}
