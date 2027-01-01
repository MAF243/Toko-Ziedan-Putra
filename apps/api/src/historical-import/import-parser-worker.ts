import { parentPort, workerData } from 'node:worker_threads';
import { parseCsv } from './csv.parser';
import { parseXlsx } from './xlsx.adapter';
import { ImportFileError } from './import-storage';
import type { ImportFormat } from './historical-import.contract';

async function run(): Promise<void> {
  const input = workerData as {
    bytes: Uint8Array;
    format: ImportFormat;
    sheetName?: string;
  };
  try {
    if (input.format === 'XLSX') {
      parentPort?.postMessage({
        result: await parseXlsx(input.bytes, input.sheetName),
      });
    } else if (input.format === 'CSV') {
      const parsed = parseCsv(input.bytes);
      parentPort?.postMessage({
        result: {
          table: parsed.ok ? parsed.value : null,
          sheets: [],
          sheetName: null,
          issues: parsed.issues,
        },
      });
    } else throw new ImportFileError('UNSUPPORTED_FORMAT');
  } catch (error) {
    parentPort?.postMessage({
      error: error instanceof ImportFileError ? error.code : 'PARSER_FAILED',
    });
  }
}
void run();
