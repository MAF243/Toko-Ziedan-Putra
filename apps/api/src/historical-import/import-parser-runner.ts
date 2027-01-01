import { Worker } from 'node:worker_threads';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ImportFormat, ParsedTable } from './historical-import.contract';
import { IMPORT_MAX_BYTES, ImportFileError } from './import-storage';

export interface ParsedImportFile {
  table: ParsedTable | null;
  sheets: string[];
  sheetName: string | null;
  issues: {
    code: string;
    severity: 'ERROR' | 'WARNING';
    reference?: { record: number; lineStart: number; lineEnd: number };
    column?: number;
  }[];
}
let activeParsers = 0;
/** Bounded worker isolate, not a claim of a per-process OS memory quota.
 * V8 heap is capped, compressed/expanded allocations separately bounded by parsers.
 * Build the API before using uploads in a TS development/test process. */
export async function parseImportFile(
  bytes: Uint8Array,
  format: ImportFormat,
  sheetName?: string,
): Promise<ParsedImportFile> {
  if (bytes.byteLength > IMPORT_MAX_BYTES)
    throw new ImportFileError('FILE_LIMIT');
  if (activeParsers >= 2) throw new ImportFileError('PARSER_BUSY');
  const adjacent = join(__dirname, 'import-parser-worker.js');
  const compiled = existsSync(adjacent)
    ? adjacent
    : join(__dirname, '../../dist/historical-import/import-parser-worker.js');
  if (!existsSync(compiled)) throw new ImportFileError('PARSER_BUILD_REQUIRED');
  activeParsers += 1;
  let worker: Worker | undefined;
  try {
    return await new Promise<ParsedImportFile>((resolve, reject) => {
      worker = new Worker(compiled, {
        workerData: { bytes, format, sheetName },
        resourceLimits: {
          maxOldGenerationSizeMb: 128,
          maxYoungGenerationSizeMb: 32,
          stackSizeMb: 4,
        },
      });
      const timer = setTimeout(
        () => reject(new ImportFileError('PARSER_TIMEOUT')),
        15_000,
      );
      const finish = () => clearTimeout(timer);
      worker.once(
        'message',
        (message: { result?: ParsedImportFile; error?: string }) => {
          finish();
          if (message.result) resolve(message.result);
          else
            reject(
              new ImportFileError(
                message.error && /^[A-Z_]{1,64}$/u.test(message.error)
                  ? message.error
                  : 'PARSER_FAILED',
              ),
            );
        },
      );
      worker.once('error', () => {
        finish();
        reject(new ImportFileError('PARSER_FAILED'));
      });
      worker.once('exit', () => {
        finish();
        reject(new ImportFileError('PARSER_FAILED'));
      });
    });
  } finally {
    await worker?.terminate();
    activeParsers -= 1;
  }
}
