import {
  defaultCsvLimits,
  type CsvLimits,
  type ImportIssue,
  type ImportIssueCode,
  type ImportResult,
  type ParsedTable,
  type RowReference,
  type TabularAdapter,
  type TabularRow,
} from './historical-import.contract';

export function headerIdentity(header: string): string {
  return header.normalize('NFKC').trim().toLowerCase();
}

/** A bounded in-memory adapter, not an HTTP stream reader. The future upload
 * boundary must enforce maxBytes before buffering. No filename, I/O or context. */
export function parseCsv(
  bytes: Uint8Array,
  limits: Readonly<CsvLimits> = defaultCsvLimits,
): ImportResult<ParsedTable> {
  for (const key of Object.keys(defaultCsvLimits) as (keyof CsvLimits)[]) {
    if (!Number.isSafeInteger(limits[key]) || limits[key] < 1) {
      throw new RangeError('CSV limits must be positive safe integers');
    }
  }
  const failure = (
    code: ImportIssueCode,
    reference?: RowReference,
    column?: number,
  ): ImportResult<ParsedTable> => ({
    ok: false,
    issues: [
      {
        code,
        severity: 'ERROR',
        ...(reference && { reference }),
        ...(column && { column }),
      },
    ],
  });
  if (bytes.byteLength > limits.maxBytes) return failure('FILE_LIMIT');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return failure('INVALID_UTF8');
  }
  if (!text.length) return failure('EMPTY_FILE');
  // CSV slot does not accept ZIP/XLSX, NUL or binary control characters.
  if (text.startsWith('PK\u0003\u0004')) {
    return failure('UNSUPPORTED_CONTENT');
  }
  for (const char of text) {
    const code = char.charCodeAt(0);
    if ((code < 32 && ![9, 10, 13].includes(code)) || code === 127) {
      return failure('UNSUPPORTED_CONTENT');
    }
  }
  const rows: TabularRow[] = [];
  const issues: ImportIssue[] = [];
  let headers: string[] | undefined;
  let cells: string[] = [];
  let cell = '';
  let cellBytes = 0;
  let recordBytes = 0;
  let line = 1;
  let lineStart = 1;
  let record = 1;
  let state: 'START' | 'TEXT' | 'QUOTED' | 'CLOSED' = 'START';
  let touched = false;
  const reference = (): RowReference => ({ record, lineStart, lineEnd: line });
  const finishCell = (): ImportIssueCode | undefined => {
    if (cells.length >= limits.maxColumns) return 'COLUMN_LIMIT';
    cells.push(cell);
    cell = '';
    cellBytes = 0;
    state = 'START';
    return undefined;
  };
  const finishRecord = (): ImportIssueCode | undefined => {
    const cellError = finishCell();
    if (cellError) return cellError;
    if (!headers) {
      if (cells.some((value) => !headerIdentity(value))) return 'EMPTY_HEADER';
      if (new Set(cells.map(headerIdentity)).size !== cells.length)
        return 'AMBIGUOUS_HEADER';
      headers = cells;
    } else {
      if (record - 1 > limits.maxRows) return 'ROW_LIMIT';
      if (cells.every((value) => value.trim() === '')) {
        issues.push({
          code: 'EMPTY_ROW',
          severity: 'WARNING',
          reference: reference(),
        });
      } else {
        if (cells.length !== headers.length) return 'COLUMN_COUNT';
        rows.push({ reference: reference(), cells });
      }
    }
    cells = [];
    recordBytes = 0;
    touched = false;
    record += 1;
    return undefined;
  };
  for (let i = 0; i < text.length; i += 1) {
    let char = text[i]!;
    // Iterate Unicode scalars so UTF-8 cell/record caps also hold for emoji.
    const code = text.codePointAt(i)!;
    if (code > 0xffff) {
      char = String.fromCodePoint(code);
      i += 1;
    }
    let newline = char === '\n';
    if (char === '\r') {
      if (text[i + 1] !== '\n') return failure('MALFORMED_CSV', reference());
      char = '\r\n';
      i += 1;
      newline = true;
    }
    if (newline && state !== 'QUOTED') {
      const error = finishRecord();
      if (error) return failure(error, reference());
      line += 1;
      lineStart = line;
      continue;
    }
    touched = true;
    recordBytes += Buffer.byteLength(char, 'utf8');
    if (recordBytes > limits.maxRecordBytes)
      return failure('RECORD_LIMIT', reference());
    let append = false;
    if (state === 'QUOTED') {
      if (char === '"') state = 'CLOSED';
      else append = true;
    } else if (state === 'CLOSED') {
      if (char === '"') {
        append = true;
        state = 'QUOTED';
      } else if (char === ',') {
        const error = finishCell();
        if (error) return failure(error, reference());
      } else return failure('MALFORMED_CSV', reference(), cells.length + 1);
    } else if (char === ',') {
      const error = finishCell();
      if (error) return failure(error, reference());
    } else if (char === '"') {
      if (state !== 'START')
        return failure('MALFORMED_CSV', reference(), cells.length + 1);
      state = 'QUOTED';
    } else {
      append = true;
      state = 'TEXT';
    }
    if (append) {
      cellBytes += Buffer.byteLength(char, 'utf8');
      if (cellBytes > limits.maxCellBytes)
        return failure('CELL_LIMIT', reference(), cells.length + 1);
      cell += char;
    }
    if (newline) line += 1;
  }
  if (state === 'QUOTED')
    return failure('MALFORMED_CSV', reference(), cells.length + 1);
  if (touched) {
    const error = finishRecord();
    if (error) return failure(error, reference());
  }
  if (!headers || rows.length === 0) return failure('NO_DATA_ROWS');
  return {
    ok: true,
    value: { headers, rows, dataRecordCount: record - 2 },
    issues,
  };
}

export const csvAdapter: TabularAdapter = { format: 'CSV', parse: parseCsv };

/** Safe text-cell serialization for a future export adapter, never alters facts.
 * Actual target Excel application testing remains a gate before export exposure. */
export function serializeCsvTextCell(value: string): string {
  let unsafe = [9, 10, 13].includes(value.charCodeAt(0));
  for (const char of value) {
    if (char.charCodeAt(0) <= 32 || char.trim() === '') continue;
    unsafe ||= '=+-@'.includes(char);
    break;
  }
  const protectedValue = unsafe ? `'${value}` : value;
  return `"${protectedValue.replaceAll('"', '""')}"`;
}
