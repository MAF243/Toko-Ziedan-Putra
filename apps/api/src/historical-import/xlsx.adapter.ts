import type { Readable } from 'node:stream';
import { createRequire } from 'node:module';
import { posix } from 'node:path';
import { headerIdentity } from './csv.parser';
import {
  defaultCsvLimits,
  type ParsedTable,
  type TabularRow,
} from './historical-import.contract';
import { ImportFileError, IMPORT_MAX_BYTES } from './import-storage';

export const xlsxLimits = Object.freeze({
  entries: 128,
  expandedBytes: 24 * 1024 * 1024,
  entryBytes: 8 * 1024 * 1024,
  sheets: 8,
  cells: 320_032,
  sharedStrings: 10_000,
  xmlNodes: 700_000,
});
export interface ParsedWorkbook {
  table: ParsedTable | null;
  sheets: string[];
  sheetName: string | null;
  issues: { code: string; severity: 'ERROR' | 'WARNING' }[];
}
interface ZipEntry {
  fileName: string;
  uncompressedSize: number;
  compressedSize: number;
  generalPurposeBitFlag: number;
  compressionMethod: number;
  crc32: number;
}
interface ZipFile {
  readEntry(): void;
  close(): void;
  on(event: 'entry', callback: (entry: ZipEntry) => void): void;
  on(event: 'end', callback: () => void): void;
  on(event: 'error', callback: (error: Error) => void): void;
  openReadStream(
    entry: ZipEntry,
    callback: (error: Error | null, stream: Readable) => void,
  ): void;
}
interface XmlTag {
  local: string;
  uri: string;
  attributes: Record<string, { local: string; value: string }>;
}
interface XmlParser {
  onopentag?: (tag: XmlTag) => void;
  onclosetag?: (name: string) => void;
  ontext?: (text: string) => void;
  oncdata?: (text: string) => void;
  ondoctype?: () => void;
  onerror?: () => void;
  write(value: string): XmlParser;
  close(): void;
}
const dependency = createRequire(__filename);
const yauzl = dependency('yauzl') as {
  fromBuffer(
    bytes: Buffer,
    options: Record<string, boolean>,
    callback: (error: Error | null, zip: ZipFile) => void,
  ): void;
};
const sax = dependency('sax') as {
  parser(strict: boolean, options: Record<string, boolean>): XmlParser;
};
const spreadsheetNs =
  'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
function fail(code = 'MALFORMED_XLSX'): never {
  throw new ImportFileError(code);
}
const attribute = (tag: XmlTag, name: string): string | undefined =>
  Object.values(tag.attributes).find((a) => a.local === name)?.value;
function xml(
  bytes: Buffer,
  visit: (tag: XmlTag, stack: string[]) => void,
  text?: (text: string, stack: string[]) => void,
  close?: (name: string, stack: string[]) => void,
): void {
  let value: string;
  try {
    value = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return fail('INVALID_XLSX_ENCODING');
  }
  if (
    /<!\s*(DOCTYPE|ENTITY)/iu.test(value) ||
    /<\?xml[^>]*encoding\s*=\s*["'](?!UTF-8["'])/iu.test(value)
  )
    fail('UNSUPPORTED_XLSX_XML');
  const parser = sax.parser(true, { xmlns: true, strictEntities: true });
  const stack: string[] = [];
  let nodes = 0;
  parser.onerror = () => fail();
  parser.ondoctype = () => fail('UNSUPPORTED_XLSX_XML');
  parser.onopentag = (tag) => {
    if (++nodes > xlsxLimits.xmlNodes || stack.length >= 32)
      fail('XLSX_RESOURCE_LIMIT');
    stack.push(tag.local);
    visit(tag, stack);
  };
  parser.onclosetag = () => {
    const name = stack.at(-1)!;
    close?.(name, stack);
    stack.pop();
  };
  parser.ontext = (value) => text?.(value, stack);
  parser.oncdata = (value) => text?.(value, stack);
  try {
    parser.write(value).close();
  } catch (error) {
    if (error instanceof ImportFileError) throw error;
    fail();
  }
}
function crc32(bytes: Buffer): number {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ -1) >>> 0;
}
async function archive(bytes: Uint8Array): Promise<Map<string, Buffer>> {
  if (bytes.byteLength > IMPORT_MAX_BYTES) fail('FILE_LIMIT');
  if (
    bytes[0] !== 0x50 ||
    bytes[1] !== 0x4b ||
    bytes[2] !== 3 ||
    bytes[3] !== 4
  )
    fail('UNSUPPORTED_CONTENT');
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(
      Buffer.from(bytes),
      { lazyEntries: true, validateEntrySizes: true, strictFileNames: true },
      (error, zip) => {
        if (error) return reject(new ImportFileError('MALFORMED_XLSX'));
        const files = new Map<string, Buffer>();
        let count = 0,
          expanded = 0,
          stopped = false;
        const stop = (error: unknown) => {
          if (stopped) return;
          stopped = true;
          zip.close();
          reject(
            error instanceof ImportFileError
              ? error
              : new ImportFileError('MALFORMED_XLSX'),
          );
        };
        zip.on('error', stop);
        zip.on('end', () => {
          if (!stopped) {
            stopped = true;
            zip.close();
            resolve(files);
          }
        });
        zip.on('entry', (entry) => {
          try {
            const name = entry.fileName;
            if (
              ++count > xlsxLimits.entries ||
              entry.uncompressedSize > xlsxLimits.entryBytes
            )
              fail('XLSX_RESOURCE_LIMIT');
            if (
              entry.generalPurposeBitFlag & 1 ||
              ![0, 8].includes(entry.compressionMethod)
            )
              fail('UNSUPPORTED_XLSX_ARCHIVE');
            if (
              name.startsWith('/') ||
              name.includes('\\') ||
              name.split('/').some((s) => s === '..' || s === '.') ||
              files.has(name)
            )
              fail();
            if (
              !/^(\[Content_Types\]\.xml|_rels\/\.rels|docProps\/[^/]+\.xml|xl\/workbook\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/worksheets\/[^/]+\.xml|xl\/worksheets\/_rels\/[^/]+\.rels|xl\/sharedStrings\.xml|xl\/styles\.xml|xl\/theme\/[^/]+\.xml)$/u.test(
                name,
              )
            )
              fail('UNSUPPORTED_XLSX_PART');
            zip.openReadStream(entry, (error, stream) => {
              if (error) return stop(error);
              const parts: Buffer[] = [];
              let size = 0;
              stream.on('data', (chunk: Buffer) => {
                size += chunk.length;
                expanded += chunk.length;
                if (
                  size > xlsxLimits.entryBytes ||
                  expanded > xlsxLimits.expandedBytes
                ) {
                  stream.destroy();
                  stop(new ImportFileError('XLSX_RESOURCE_LIMIT'));
                  return;
                }
                parts.push(chunk);
              });
              stream.on('error', stop);
              stream.on('end', () => {
                if (stopped) return;
                const content = Buffer.concat(parts);
                if (
                  size !== entry.uncompressedSize ||
                  crc32(content) !== entry.crc32
                )
                  return stop(new ImportFileError('MALFORMED_XLSX'));
                files.set(name, content);
                zip.readEntry();
              });
            });
          } catch (error) {
            stop(error);
          }
        });
        zip.readEntry();
      },
    );
  });
}

/** Narrow OOXML tabular adapter. No evaluation, remote access or ZIP extraction.
 * Numeric date serials/styles are deliberately rejected, never timezone-guessed. */
export async function parseXlsx(
  bytes: Uint8Array,
  selectedSheet?: string,
): Promise<ParsedWorkbook> {
  const files = await archive(bytes);
  for (const required of [
    '[Content_Types].xml',
    '_rels/.rels',
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
  ])
    if (!files.has(required)) fail();
  // Inspect every XML part, including non-selected worksheets; forbidden content
  // must not be hidden behind sheet selection or an unused relationship.
  let workbookType = false;
  for (const [name, bytes] of files)
    xml(bytes, (tag) => {
      if (
        [
          'f',
          'externalReferences',
          'oleObjects',
          'controls',
          'legacyDrawing',
          'drawing',
        ].includes(tag.local)
      )
        fail('UNSUPPORTED_XLSX_CONTENT');
      if (
        tag.local === 'Relationship' &&
        (attribute(tag, 'TargetMode')?.toLowerCase() === 'external' ||
          /^[a-z][a-z0-9+.-]*:/iu.test(attribute(tag, 'Target') ?? ''))
      )
        fail('XLSX_EXTERNAL_LINK');
      if (name === '[Content_Types].xml') {
        const type = attribute(tag, 'ContentType') ?? '';
        if (/macro|vba|oleObject|activex/iu.test(type))
          fail('UNSUPPORTED_XLSX_CONTENT');
        if (
          attribute(tag, 'PartName') === '/xl/workbook.xml' &&
          type ===
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'
        )
          workbookType = true;
      }
    });
  if (!workbookType) fail('UNSUPPORTED_XLSX_CONTENT');
  let workbookRelationship = false;
  xml(files.get('_rels/.rels')!, (tag) => {
    if (
      tag.local === 'Relationship' &&
      attribute(tag, 'Type')?.endsWith('/officeDocument')
    ) {
      if (
        workbookRelationship ||
        !['xl/workbook.xml', '/xl/workbook.xml'].includes(
          attribute(tag, 'Target') ?? '',
        )
      )
        fail();
      workbookRelationship = true;
    }
  });
  if (!workbookRelationship) fail();
  const links = new Map<string, string>();
  xml(files.get('xl/_rels/workbook.xml.rels')!, (tag) => {
    if (tag.local !== 'Relationship') return;
    if (tag.uri !== relNs) fail();
    const id = attribute(tag, 'Id'),
      target = attribute(tag, 'Target'),
      type = attribute(tag, 'Type');
    if (!id || !target || links.has(id)) fail();
    if (type?.endsWith('/worksheet')) {
      const resolved = target.startsWith('/')
        ? target.slice(1)
        : posix.join('xl', target);
      if (
        !/^xl\/worksheets\/[^/]+\.xml$/u.test(resolved) ||
        target.includes('..')
      )
        fail();
      links.set(id, resolved);
    }
  });
  const sheets: { name: string; path: string; hidden: boolean }[] = [];
  xml(files.get('xl/workbook.xml')!, (tag) => {
    if (tag.local === 'workbook' && tag.uri !== spreadsheetNs) fail();
    if (tag.local === 'sheet') {
      const name = attribute(tag, 'name'),
        id = attribute(tag, 'id'),
        state = attribute(tag, 'state');
      if (
        !name ||
        name.length > 31 ||
        !id ||
        !links.has(id) ||
        sheets.some((s) => s.name === name) ||
        sheets.length >= xlsxLimits.sheets
      )
        fail();
      const path = links.get(id)!;
      if (!files.has(path)) fail();
      sheets.push({
        name,
        path,
        hidden: state !== undefined && state !== 'visible',
      });
    }
  });
  const visible = sheets.filter((s) => !s.hidden);
  if (!visible.length) fail('NO_VISIBLE_SHEET');
  if (selectedSheet && !visible.some((s) => s.name === selectedSheet))
    fail('INVALID_SHEET_SELECTION');
  if (!selectedSheet && (visible.length > 1 || sheets.some((s) => s.hidden)))
    return {
      table: null,
      sheets: visible.map((s) => s.name),
      sheetName: null,
      issues: [{ code: 'SHEET_SELECTION_REQUIRED', severity: 'ERROR' }],
    };
  const selected = visible.find((s) => s.name === selectedSheet) ?? visible[0]!;
  const strings: string[] = [];
  let current = '';
  if (files.has('xl/sharedStrings.xml'))
    xml(
      files.get('xl/sharedStrings.xml')!,
      (tag) => {
        if (tag.local === 'si') {
          current = '';
          if (strings.length >= xlsxLimits.sharedStrings)
            fail('XLSX_RESOURCE_LIMIT');
        }
      },
      (value, stack) => {
        if (stack.at(-1) === 't' && stack.includes('si')) {
          current += value;
          if (Buffer.byteLength(current) > defaultCsvLimits.maxCellBytes)
            fail('CELL_LIMIT');
        }
      },
      (name) => {
        if (name === 'si') strings.push(current);
      },
    );
  const rows: TabularRow[] = [];
  let headers: string[] | undefined,
    rowNumber = 0,
    previousRow = 0,
    cellCount = 0;
  let cells: string[] = [],
    column = -1,
    type = '',
    cellValue = '',
    cellStyle = '',
    lastColumn = -1;
  xml(
    files.get(selected.path)!,
    (tag, stack) => {
      if (tag.local === 'worksheet' && tag.uri !== spreadsheetNs) fail();
      if (tag.local === 'row') {
        if (stack.at(-2) !== 'sheetData') fail();
        rowNumber = Number(attribute(tag, 'r'));
        if (
          !Number.isSafeInteger(rowNumber) ||
          rowNumber <= previousRow ||
          rowNumber > defaultCsvLimits.maxRows + 1
        )
          fail('ROW_LIMIT');
        if (rowNumber !== previousRow + 1 && !headers) fail('EMPTY_HEADER');
        for (let blank = previousRow + 1; blank < rowNumber; blank++)
          rows.push({
            reference: { record: blank, lineStart: blank, lineEnd: blank },
            cells: Array(headers!.length).fill('') as string[],
          });
        previousRow = rowNumber;
        cells = [];
        lastColumn = -1;
      }
      if (tag.local === 'c') {
        if (stack.at(-2) !== 'row' || ++cellCount > xlsxLimits.cells)
          fail('XLSX_RESOURCE_LIMIT');
        const address = /^([A-Z]+)([1-9][0-9]*)$/u.exec(
          attribute(tag, 'r') ?? '',
        );
        if (!address || Number(address[2]) !== rowNumber) fail();
        column = 0;
        for (const char of address[1]!)
          column = column * 26 + char.charCodeAt(0) - 64;
        column -= 1;
        if (column <= lastColumn || column >= defaultCsvLimits.maxColumns)
          fail('COLUMN_LIMIT');
        lastColumn = column;
        type = attribute(tag, 't') ?? 'n';
        cellStyle = attribute(tag, 's') ?? '0';
        cellValue = '';
        if (!['n', 's', 'inlineStr', 'b', 'd'].includes(type))
          fail('UNSUPPORTED_XLSX_CELL');
      }
    },
    (value, stack) => {
      if (
        stack.includes('c') &&
        (stack.at(-1) === 'v' || stack.at(-1) === 't')
      ) {
        cellValue += value;
        if (Buffer.byteLength(cellValue) > defaultCsvLimits.maxCellBytes)
          fail('CELL_LIMIT');
      }
    },
    (name) => {
      if (name === 'c') {
        let value = cellValue;
        if (type === 's') {
          if (
            !/^\d+$/u.test(value) ||
            (!strings[Number(value)] && strings[Number(value)] !== '')
          )
            fail();
          value = strings[Number(value)]!;
        }
        if (
          type === 'n' &&
          value &&
          (cellStyle !== '0' || !/^-?\d+(?:\.\d+)?$/u.test(value))
        )
          fail('XLSX_NUMERIC_STYLE_UNSUPPORTED');
        if (type === 'b' && value !== '0' && value !== '1') fail();
        // ISO date cell values remain literal strings; row validation checks date/time.
        while (cells.length < column) cells.push('');
        cells[column] = value;
      }
      if (name === 'row') {
        if (!headers) {
          if (!cells.length || cells.some((c) => !headerIdentity(c)))
            fail('EMPTY_HEADER');
          if (new Set(cells.map(headerIdentity)).size !== cells.length)
            fail('AMBIGUOUS_HEADER');
          headers = cells;
        } else {
          if (cells.length > headers.length) fail('COLUMN_COUNT');
          while (cells.length < headers.length) cells.push('');
          rows.push({
            reference: {
              record: rowNumber,
              lineStart: rowNumber,
              lineEnd: rowNumber,
            },
            cells,
          });
        }
      }
    },
  );
  if (!headers || !rows.length) fail('NO_DATA_ROWS');
  return {
    table: { headers, rows, dataRecordCount: previousRow - 1 },
    sheets: visible.map((s) => s.name),
    sheetName: selected.name,
    issues: [],
  };
}
