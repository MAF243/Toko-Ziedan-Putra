import { describe, expect, it } from 'vitest';
import {
  parseCsv,
  serializeCsvTextCell,
} from '../src/historical-import/csv.parser';
import {
  compileMapping,
  mapRow,
} from '../src/historical-import/column-mapping';
import {
  defaultCsvLimits,
  type ColumnAssignment,
  type CsvLimits,
} from '../src/historical-import/historical-import.contract';

const parse = (value: string, limits?: CsvLimits) =>
  parseCsv(Buffer.from(value), limits);
const dailyHeaders = ['sales_date', 'product_sku', 'quantity'];
const dailyMapping: ColumnAssignment[] = dailyHeaders.map((sourceHeader) => ({
  sourceHeader,
  target: sourceHeader as 'sales_date' | 'product_sku' | 'quantity',
}));

describe('Bounded offline CSV adapter', () => {
  it('parses CRLF, BOM, empty cells, escaped quotes, quoted commas and embedded newlines with stable references', () => {
    const result = parse(
      '\ufeffname,note,empty\r\n"A, B","He said ""hello""\r\nagain",\r\nC,ok,\n',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Expected parsed table');
    expect(result.value.headers).toEqual(['name', 'note', 'empty']);
    expect(result.value.rows).toEqual([
      {
        reference: { record: 2, lineStart: 2, lineEnd: 3 },
        cells: ['A, B', 'He said "hello"\r\nagain', ''],
      },
      {
        reference: { record: 3, lineStart: 4, lineEnd: 4 },
        cells: ['C', 'ok', ''],
      },
    ]);
    expect(result.value.dataRecordCount).toBe(2);
  });
  it('counts empty records without silently truncating references', () => {
    const result = parse('a,b\n\n,\nx,y');
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Expected parsed table');
    expect(result.value.dataRecordCount).toBe(3);
    expect(result.value.rows[0]?.reference.record).toBe(4);
    expect(result.issues.map((issue) => issue.code)).toEqual([
      'EMPTY_ROW',
      'EMPTY_ROW',
    ]);
  });
  it.each([
    ['', 'EMPTY_FILE'],
    ['\ufeff', 'EMPTY_FILE'],
    ['a,b\n', 'NO_DATA_ROWS'],
    ['a,b\n,\n', 'NO_DATA_ROWS'],
    ['a,,b\nx,y,z', 'EMPTY_HEADER'],
    ['a,A\nx,y', 'AMBIGUOUS_HEADER'],
    ['a,ａ\nx,y', 'AMBIGUOUS_HEADER'],
    ['a,b\nx', 'COLUMN_COUNT'],
    ['a,b\nx,y,z', 'COLUMN_COUNT'],
    ['a\n"unterminated', 'MALFORMED_CSV'],
    ['a\nab"cd', 'MALFORMED_CSV'],
    ['a\n"x"trailing', 'MALFORMED_CSV'],
    ['a\nx\ry', 'MALFORMED_CSV'],
    ['a\nx\u0000y', 'UNSUPPORTED_CONTENT'],
    ['PK\u0003\u0004', 'UNSUPPORTED_CONTENT'],
  ])('rejects invalid input case %# with a safe code', (value, code) => {
    const result = parse(value);
    expect(result.ok).toBe(false);
    expect(result.issues[0]?.code).toBe(code);
    expect(result).not.toHaveProperty('value');
  });
  it('rejects invalid UTF-8 rather than replacing bytes', () => {
    const result = parseCsv(Uint8Array.from([0x61, 0x0a, 0xc3, 0x28]));
    expect(result).toEqual({
      ok: false,
      issues: [{ code: 'INVALID_UTF8', severity: 'ERROR' }],
    });
  });
  it.each([
    ['maxBytes', 3, 'a\nx', 'a\nxx', 'FILE_LIMIT'],
    ['maxRows', 1, 'a\nx', 'a\nx\ny', 'ROW_LIMIT'],
    ['maxColumns', 2, 'a,b\nx,y', 'a,b,c\nx,y,z', 'COLUMN_LIMIT'],
    ['maxCellBytes', 4, 'a\n😀', 'a\n😀a', 'CELL_LIMIT'],
    ['maxRecordBytes', 5, 'a,b\nx,yyy', 'a,b\nx,yyyy', 'RECORD_LIMIT'],
  ] as const)(
    'enforces the %s boundary without partial output',
    (key, limit, at, over, code) => {
      const limits = { ...defaultCsvLimits, [key]: limit };
      const atResult = parse(at, limits);
      expect(atResult.ok).toBe(true);
      const overResult = parse(over, limits);
      expect(overResult.ok).toBe(false);
      expect(overResult.issues[0]?.code).toBe(code);
      expect(overResult).not.toHaveProperty('value');
    },
  );
  it('counts blank rows against the record budget and quote syntax against record bytes', () => {
    expect(
      parse('a\n\n\nx', { ...defaultCsvLimits, maxRows: 2 }).issues[0]?.code,
    ).toBe('ROW_LIMIT');
    expect(
      parse('a\n"xx"', { ...defaultCsvLimits, maxRecordBytes: 3 }).issues[0]
        ?.code,
    ).toBe('RECORD_LIMIT');
  });
  it('rejects invalid resource configuration rather than disabling bounds', () => {
    for (const maxBytes of [0, -1, NaN, Infinity, 1.5])
      expect(() => parse('a\nx', { ...defaultCsvLimits, maxBytes })).toThrow(
        RangeError,
      );
  });
  it('roundtrips a deterministic adversarial text corpus without formula evaluation', () => {
    const cells = [
      'plain',
      'a,b',
      '"quoted"',
      'line\nnext',
      'é😀',
      '=SUM(1,2)',
      '../private.csv',
      '<script>x</script>',
    ];
    const quote = (cell: string) => `"${cell.replaceAll('"', '""')}"`;
    const csv = `one,two\n${cells.map((cell, index) => `${quote(cell)},${quote(cells[(index + 3) % cells.length]!)}`).join('\n')}`;
    const first = parse(csv);
    expect(first).toEqual(parse(csv));
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error('Expected parsed table');
    expect(first.value.rows.map((row) => row.cells[0])).toEqual(cells);
  });
  it('does not place raw sensitive content in malformed-input issues', () => {
    const result = parse('a\n"sensitive-secret"garbage');
    expect(JSON.stringify(result)).not.toContain('sensitive-secret');
    expect(result.issues[0]?.reference).toEqual({
      record: 2,
      lineStart: 2,
      lineEnd: 2,
    });
  });
  it.each(['=1+1', '+1', '-1', '@SUM(1)', ' \t=1', '\nformula', '\ttext'])(
    'neutralizes export text %j without changing source values',
    (cell) => {
      expect(serializeCsvTextCell(cell)).toBe(
        `"'${cell.replaceAll('"', '""')}"`,
      );
    },
  );
  it('quotes ordinary export values correctly', () => {
    expect(serializeCsvTextCell('a,"b"')).toBe('"a,""b"""');
  });
});

describe('Explicit source-header mapping', () => {
  it('handles reordered columns deterministically and preserves deliberate ignored headers', () => {
    const headers = ['quantity', 'note', 'product_sku', 'sales_date'];
    const assignments: ColumnAssignment[] = [
      ...dailyMapping,
      {
        sourceHeader: 'note',
        target: null,
        ignoreReason: 'Unneeded comment retained in source',
      },
    ];
    const compiled = compileMapping(
      headers,
      assignments,
      'DAILY_PRODUCT_AGGREGATE',
    );
    expect(compiled).toEqual(
      compileMapping(
        headers,
        [...assignments].reverse(),
        'DAILY_PRODUCT_AGGREGATE',
      ),
    );
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) throw new Error('Expected mapping');
    const reference = { record: 2, lineStart: 2, lineEnd: 2 };
    expect(
      mapRow(compiled.value, {
        reference,
        cells: ['2', 'untrusted note', 'SKU-1', '2026-10-01'],
      }),
    ).toEqual({
      ok: true,
      issues: [],
      value: {
        reference,
        fields: {
          quantity: '2',
          product_sku: 'SKU-1',
          sales_date: '2026-10-01',
        },
      },
    });
  });
  it('reports unknown headers and missing mappings instead of guessing', () => {
    const result = compileMapping(
      [...dailyHeaders, 'secret'],
      [
        ...dailyMapping,
        { sourceHeader: 'unknown', target: null, ignoreReason: 'x' },
      ],
      'DAILY_PRODUCT_AGGREGATE',
    );
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual([
      'UNKNOWN_HEADER',
      'MISSING_MAPPING',
    ]);
    expect(JSON.stringify(result)).not.toContain('secret');
  });
  it('rejects duplicate canonical targets and source assignments', () => {
    const result = compileMapping(
      dailyHeaders,
      [...dailyMapping, dailyMapping[0]!],
      'DAILY_PRODUCT_AGGREGATE',
    );
    expect(result.ok).toBe(false);
    expect(
      result.issues.filter((issue) => issue.code === 'DUPLICATE_MAPPING'),
    ).toHaveLength(2);
  });
  it('rejects omissions, empty ignores and grain mismatch', () => {
    expect(
      compileMapping(dailyHeaders, [], 'DAILY_PRODUCT_AGGREGATE').issues.some(
        (issue) => issue.code === 'MISSING_FIELD',
      ),
    ).toBe(true);
    expect(
      compileMapping(
        [...dailyHeaders, 'note'],
        [
          ...dailyMapping,
          { sourceHeader: 'note', target: null, ignoreReason: '' },
        ],
        'DAILY_PRODUCT_AGGREGATE',
      ).ok,
    ).toBe(false);
    expect(
      compileMapping(
        dailyHeaders,
        dailyMapping,
        'TRANSACTION_ITEM',
      ).issues.some((issue) => issue.code === 'GRANULARITY_MISMATCH'),
    ).toBe(true);
  });
  it('treats prototype-like headers as ordinary explicit input, not object properties', () => {
    const headers = [...dailyHeaders, '__proto__', 'constructor'];
    const result = compileMapping(
      headers,
      [
        ...dailyMapping,
        { sourceHeader: '__proto__', target: null, ignoreReason: 'Unknown' },
        { sourceHeader: 'constructor', target: null, ignoreReason: 'Unknown' },
      ],
      'DAILY_PRODUCT_AGGREGATE',
    );
    expect(result.ok).toBe(true);
    expect({}).not.toHaveProperty('polluted');
  });
  it('does not accept unknown canonical money fields or malformed mapping reconstruction', () => {
    const assignments = [
      ...dailyMapping,
      { sourceHeader: 'money', target: 'revenue' },
    ] as ColumnAssignment[];
    expect(
      compileMapping(
        [...dailyHeaders, 'money'],
        assignments,
        'DAILY_PRODUCT_AGGREGATE',
      ).issues.some((issue) => issue.code === 'INVALID_MAPPING'),
    ).toBe(true);
    expect(
      mapRow(
        {
          granularity: 'DAILY_PRODUCT_AGGREGATE',
          headers: dailyHeaders,
          assignments: [],
        },
        { reference: { record: 2, lineStart: 2, lineEnd: 2 }, cells: [] },
      ).ok,
    ).toBe(false);
  });
});
