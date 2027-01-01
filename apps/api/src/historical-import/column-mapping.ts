import { headerIdentity } from './csv.parser';
import {
  canonicalFields,
  type CanonicalField,
  type ColumnAssignment,
  type CompiledMapping,
  type ImportGranularity,
  type ImportIssue,
  type ImportResult,
  type MappedRow,
  type TabularRow,
} from './historical-import.contract';

export function requiredFields(
  granularity: ImportGranularity,
): readonly CanonicalField[] {
  return granularity === 'TRANSACTION_ITEM'
    ? ['source_record_id', 'sold_at', 'product_sku', 'quantity']
    : ['sales_date', 'product_sku', 'quantity'];
}

/** No implicit aliases, position-only mapping, transforms or silent column loss. */
export function compileMapping(
  headers: readonly string[],
  assignments: readonly ColumnAssignment[],
  granularity: ImportGranularity,
): ImportResult<CompiledMapping> {
  const issues: ImportIssue[] = [];
  const error = (
    code: ImportIssue['code'],
    column?: number,
    field?: CanonicalField,
  ) => {
    issues.push({
      code,
      severity: 'ERROR',
      ...(column && { column }),
      ...(field && { field }),
    });
  };
  if (!['TRANSACTION_ITEM', 'DAILY_PRODUCT_AGGREGATE'].includes(granularity))
    error('GRANULARITY_MISMATCH');
  if (!headers.length || headers.some((header) => !headerIdentity(header)))
    error('EMPTY_HEADER');
  if (new Set(headers.map(headerIdentity)).size !== headers.length)
    error('AMBIGUOUS_HEADER');
  const mapped = new Map<string, ColumnAssignment>();
  const targets = new Set<CanonicalField>();
  for (const assignment of assignments) {
    const index = headers.indexOf(assignment.sourceHeader);
    if (index < 0) {
      error('UNKNOWN_HEADER');
      continue;
    }
    if (mapped.has(assignment.sourceHeader))
      error('DUPLICATE_MAPPING', index + 1);
    mapped.set(assignment.sourceHeader, assignment);
    if (assignment.target === null) {
      if (
        !assignment.ignoreReason?.trim() ||
        assignment.ignoreReason.length > 200
      )
        error('INVALID_MAPPING', index + 1);
      continue;
    }
    if (!canonicalFields.includes(assignment.target)) {
      error('INVALID_MAPPING', index + 1);
      continue;
    }
    if (targets.has(assignment.target))
      error('DUPLICATE_MAPPING', index + 1, assignment.target);
    targets.add(assignment.target);
    if (
      (granularity === 'TRANSACTION_ITEM' &&
        assignment.target === 'sales_date') ||
      (granularity === 'DAILY_PRODUCT_AGGREGATE' &&
        ['sold_at', 'source_record_id', 'transaction_id'].includes(
          assignment.target,
        ))
    ) {
      error('GRANULARITY_MISMATCH', index + 1, assignment.target);
    }
  }
  headers.forEach((header, index) => {
    if (!mapped.has(header)) error('MISSING_MAPPING', index + 1);
  });
  for (const field of requiredFields(granularity)) {
    if (!targets.has(field)) error('MISSING_FIELD', undefined, field);
  }
  if (issues.length) return { ok: false, issues };
  return {
    ok: true,
    issues: [],
    value: {
      granularity,
      headers: [...headers],
      assignments: headers.map((header) => ({ ...mapped.get(header)! })),
    },
  };
}

export function mapRow(
  mapping: CompiledMapping,
  row: TabularRow,
): ImportResult<MappedRow> {
  // Revalidate externally reconstructed mappings; no branded type is auth proof.
  const checked = compileMapping(
    mapping.headers,
    mapping.assignments,
    mapping.granularity,
  );
  if (!checked.ok) return checked;
  if (row.cells.length !== mapping.headers.length) {
    return {
      ok: false,
      issues: [
        { code: 'COLUMN_COUNT', severity: 'ERROR', reference: row.reference },
      ],
    };
  }
  const fields: Partial<Record<CanonicalField, string>> = {};
  for (const assignment of checked.value.assignments) {
    if (assignment.target !== null) {
      const index = mapping.headers.indexOf(assignment.sourceHeader);
      fields[assignment.target] = row.cells[index]!;
    }
  }
  return {
    ok: true,
    issues: [],
    value: { reference: { ...row.reference }, fields },
  };
}
