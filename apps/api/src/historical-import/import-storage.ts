import type { Readable } from 'node:stream';

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export interface StoredImportObject {
  key: string;
  sha256: string;
  size: number;
}
export interface ImportStorage {
  write(stream: Readable, signal?: AbortSignal): Promise<StoredImportObject>;
  read(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}
/** Safe code only: never carries a filesystem path or source content. */
export class ImportFileError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}
