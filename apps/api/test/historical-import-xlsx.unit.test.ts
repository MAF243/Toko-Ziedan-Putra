import { describe, expect, it } from 'vitest';
import { parseXlsx, xlsxLimits } from '../src/historical-import/xlsx.adapter';
import { parseImportFile } from '../src/historical-import/import-parser-runner';
import {
  sheetXml,
  workbookParts,
  xlsxFixture,
  zipFixture,
} from './fixtures/xlsx';

describe('Bounded XLSX tabular adapter', () => {
  it('preserves explicit text dates, quantities, source headers and row addresses', async () => {
    const parsed = await parseXlsx(xlsxFixture());
    expect(parsed.sheetName).toBe('History');
    expect(parsed.table?.headers).toEqual([
      'sales_date',
      'product_sku',
      'quantity',
    ]);
    expect(parsed.table?.rows[0]).toEqual({
      reference: { record: 2, lineStart: 2, lineEnd: 2 },
      cells: ['2026-10-01', 'SKU-1', '2'],
    });
  });
  it('requires selection for multiple sheets and never selects hidden data', async () => {
    const sheets = [
      { name: 'First', xml: sheetXml([['h'], ['a']]) },
      { name: 'Hidden', xml: sheetXml([['h'], ['b']]), hidden: true },
    ];
    expect(
      (await parseXlsx(zipFixture(workbookParts(sheets)))).table,
    ).toBeNull();
    expect(
      (await parseXlsx(zipFixture(workbookParts(sheets)), 'First')).table?.rows,
    ).toHaveLength(1);
    await expect(
      parseXlsx(zipFixture(workbookParts(sheets)), 'Hidden'),
    ).rejects.toMatchObject({ code: 'INVALID_SHEET_SELECTION' });
  });
  it('rejects invalid ZIP and disguised CSV bytes', async () => {
    await expect(parseXlsx(Buffer.from('a,b\n1,2'))).rejects.toMatchObject({
      code: 'UNSUPPORTED_CONTENT',
    });
    await expect(
      parseXlsx(Buffer.from([80, 75, 3, 4, 0])),
    ).rejects.toMatchObject({ code: 'MALFORMED_XLSX' });
  });
  it.each([
    '<f>SUM(A1)</f><v>1</v>',
    '<externalReferences/>',
    '<oleObjects/>',
    '<drawing/>',
  ])('rejects forbidden spreadsheet content %s', async (content) => {
    const parts = workbookParts();
    parts['xl/worksheets/sheet1.xml'] = parts[
      'xl/worksheets/sheet1.xml'
    ]!.replace('</worksheet>', `${content}</worksheet>`);
    await expect(parseXlsx(zipFixture(parts))).rejects.toMatchObject({
      code: 'UNSUPPORTED_XLSX_CONTENT',
    });
  });
  it('rejects macros, extra executable parts and external relationship targets', async () => {
    await expect(
      parseXlsx(zipFixture({ ...workbookParts(), 'xl/vbaProject.bin': 'bad' })),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_XLSX_PART' });
    const parts = workbookParts();
    parts['_rels/.rels'] = parts['_rels/.rels']!.replace(
      'Target="xl/workbook.xml"',
      'Target="https://invalid.example/workbook.xml" TargetMode="External"',
    );
    await expect(parseXlsx(zipFixture(parts))).rejects.toMatchObject({
      code: 'XLSX_EXTERNAL_LINK',
    });
  });
  it('rejects DTD/entity payloads without expansion', async () => {
    const parts = workbookParts();
    parts['xl/workbook.xml'] =
      '<!DOCTYPE workbook [<!ENTITY x "x">]>' + parts['xl/workbook.xml'];
    await expect(parseXlsx(zipFixture(parts))).rejects.toMatchObject({
      code: 'UNSUPPORTED_XLSX_XML',
    });
  });
  it('rejects duplicate and empty headers', async () => {
    await expect(
      parseXlsx(
        xlsxFixture([
          ['SKU', ' sku '],
          ['a', 'b'],
        ]),
      ),
    ).rejects.toMatchObject({ code: 'AMBIGUOUS_HEADER' });
    await expect(parseXlsx(xlsxFixture([[''], ['a']]))).rejects.toMatchObject({
      code: 'EMPTY_HEADER',
    });
  });
  it('bounds decoded cells, logical row gaps, shared strings and archive entry bytes', async () => {
    await expect(
      parseXlsx(xlsxFixture([['h'], ['a'.repeat(4097)]])),
    ).rejects.toMatchObject({ code: 'CELL_LIMIT' });
    const sparse = workbookParts();
    sparse['xl/worksheets/sheet1.xml'] = sparse[
      'xl/worksheets/sheet1.xml'
    ]!.replaceAll('r="2"', 'r="10002"').replaceAll('2" t=', '10002" t=');
    await expect(parseXlsx(zipFixture(sparse))).rejects.toMatchObject({
      code: 'ROW_LIMIT',
    });
    const strings =
      '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<si><t>x</t></si>'.repeat(10001) +
      '</sst>';
    await expect(
      parseXlsx(
        zipFixture({ ...workbookParts(), 'xl/sharedStrings.xml': strings }),
      ),
    ).rejects.toMatchObject({ code: 'XLSX_RESOURCE_LIMIT' });
    await expect(
      parseXlsx(
        zipFixture({
          ...workbookParts(),
          'docProps/core.xml': ' '.repeat(xlsxLimits.entryBytes + 1),
        }),
      ),
    ).rejects.toMatchObject({ code: 'XLSX_RESOURCE_LIMIT' });
  });
  it('preserves sparse blanks while bounding row positions', async () => {
    const parts = workbookParts();
    parts['xl/worksheets/sheet1.xml'] = parts[
      'xl/worksheets/sheet1.xml'
    ]!.replaceAll('r="2"', 'r="4"').replaceAll('2" t=', '4" t=');
    const parsed = await parseXlsx(zipFixture(parts));
    expect(parsed.table?.dataRecordCount).toBe(3);
    expect(parsed.table?.rows[0]?.cells).toEqual(['', '', '']);
  });
  it('enforces aggregate expanded byte limits on highly compressible archives', async () => {
    const parts: Record<string, string> = workbookParts();
    for (let i = 0; i < 4; i++)
      parts[`docProps/large${i}.xml`] = ' '.repeat(7 * 1024 * 1024);
    await expect(parseXlsx(zipFixture(parts))).rejects.toMatchObject({
      code: 'XLSX_RESOURCE_LIMIT',
    });
  });
  it('bounds archive entries, sheets and columns independently', async () => {
    const parts = workbookParts();
    for (let i = 0; i < 129; i++) parts[`docProps/p${i}.xml`] = '<p/>';
    await expect(parseXlsx(zipFixture(parts))).rejects.toMatchObject({
      code: 'XLSX_RESOURCE_LIMIT',
    });
    await expect(
      parseXlsx(
        zipFixture(
          workbookParts(
            Array.from({ length: 9 }, (_, i) => ({
              name: `S${i}`,
              xml: sheetXml([['h'], ['a']]),
            })),
          ),
        ),
      ),
    ).rejects.toBeDefined();
    const columns = workbookParts();
    columns['xl/worksheets/sheet1.xml'] = columns[
      'xl/worksheets/sheet1.xml'
    ]!.replace('r="C2"', 'r="AG2"');
    await expect(parseXlsx(zipFixture(columns))).rejects.toMatchObject({
      code: 'COLUMN_LIMIT',
    });
  });
  it('rejects formulas even on an unselected worksheet', async () => {
    const parts = workbookParts([
      { name: 'Safe', xml: sheetXml([['h'], ['a']]) },
      {
        name: 'Formula',
        xml: sheetXml([['h'], ['a']]).replace(
          '</worksheet>',
          '<f>1+1</f></worksheet>',
        ),
      },
    ]);
    await expect(parseXlsx(zipFixture(parts), 'Safe')).rejects.toMatchObject({
      code: 'UNSUPPORTED_XLSX_CONTENT',
    });
  });
  it.each(['0', '1'])(
    'does not guess Excel date serials for workbook date1904=%s',
    async (date1904) => {
      const parts = workbookParts();
      parts['xl/workbook.xml'] = parts['xl/workbook.xml']!.replace(
        '<sheets>',
        `<workbookPr date1904="${date1904}"/><sheets>`,
      );
      parts['xl/worksheets/sheet1.xml'] = parts[
        'xl/worksheets/sheet1.xml'
      ]!.replace(
        '<c r="A2" t="inlineStr"><is><t>2026-10-01</t></is></c>',
        '<c r="A2" s="1"><v>46000</v></c>',
      );
      await expect(parseXlsx(zipFixture(parts))).rejects.toMatchObject({
        code: 'XLSX_NUMERIC_STYLE_UNSUPPORTED',
      });
    },
  );
  it('runs CSV and XLSX through compiled bounded workers', async () => {
    expect(
      (await parseImportFile(Buffer.from('h\na'), 'CSV')).table?.rows,
    ).toHaveLength(1);
    expect(
      (await parseImportFile(xlsxFixture(), 'XLSX')).table?.rows,
    ).toHaveLength(1);
    expect(
      (await parseImportFile(Buffer.from('"bad'), 'CSV')).issues[0]?.code,
    ).toBe('MALFORMED_CSV');
  });
});
