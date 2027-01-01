import { createRequire } from 'node:module';
import type { Readable } from 'node:stream';
import type { Request, Response } from 'express';
import {
  IMPORT_MAX_BYTES,
  ImportFileError,
  type ImportStorage,
  type StoredImportObject,
} from './import-storage';
import type { ImportFormat } from './historical-import.contract';

interface IncomingFile {
  stream: Readable;
  originalname: string;
  mimetype: string;
  sealed?: StoredImportObject;
}
interface UploadRequest extends Request {
  file?: IncomingFile;
}
interface MulterOptions {
  preservePath: boolean;
  storage: {
    _handleFile(
      req: Request,
      file: IncomingFile,
      callback: (
        error: Error | null,
        result?: { sealed: StoredImportObject },
      ) => void,
    ): void;
    _removeFile(
      req: Request,
      file: IncomingFile,
      callback: (error: Error | null) => void,
    ): void;
  };
  limits: {
    fileSize: number;
    files: number;
    fields: number;
    fieldSize: number;
    fieldNameSize: number;
    parts: number;
    headerPairs: number;
  };
}
type MulterFactory = (options: MulterOptions) => {
  single(
    field: string,
  ): (req: Request, res: Response, callback: (error?: Error) => void) => void;
};
// Resolve the patched NestJS dependency, not a second multipart dependency graph.
const nestRequire = createRequire(require.resolve('@nestjs/platform-express'));
const multer = nestRequire('multer') as MulterFactory;
let activeUploads = 0;
const maxRequestBytes = IMPORT_MAX_BYTES + 64 * 1024;

export interface ReceivedImportUpload {
  fields: Record<string, string>;
  file: StoredImportObject & { originalFilename: string; format: ImportFormat };
}

/** Call only AFTER authentication, CSRF, permission and active-context guards.
 * Two concurrent uploads per process, 30-second wall deadline, single file. */
export async function receiveImportUpload(
  req: Request,
  res: Response,
  storage: ImportStorage,
): Promise<ReceivedImportUpload> {
  if (activeUploads >= 2) throw new ImportFileError('UPLOAD_BUSY');
  if (!/^multipart\/form-data\s*;/iu.test(req.headers['content-type'] ?? ''))
    throw new ImportFileError('MULTIPART_REQUIRED');
  const declared = req.headers['content-length'];
  if (
    declared &&
    (!/^\d+$/u.test(declared) || Number(declared) > maxRequestBytes)
  )
    throw new ImportFileError('FILE_LIMIT');
  activeUploads += 1;
  const abort = new AbortController();
  let sealed: StoredImportObject | undefined;
  let writePromise: Promise<StoredImportObject> | undefined;
  let bytes = 0;
  let fail: (error: ImportFileError) => void = () => undefined;
  const disconnected = () => fail(new ImportFileError('UPLOAD_ABORTED'));
  const count = (chunk: Buffer) => {
    bytes += chunk.length;
    if (bytes > maxRequestBytes) fail(new ImportFileError('FILE_LIMIT'));
  };
  const timer = setTimeout(
    () => fail(new ImportFileError('UPLOAD_TIMEOUT')),
    30_000,
  );
  try {
    await new Promise<void>((resolve, reject) => {
      fail = (error) => {
        abort.abort();
        req.pause();
        // Do not keep a partially consumed attacker-controlled request alive.
        if (!res.headersSent) res.setHeader('Connection', 'close');
        res.once('finish', () => req.destroy());
        reject(error);
      };
      req.once('aborted', disconnected);
      req.on('data', count);
      const middleware = multer({
        preservePath: true,
        storage: {
          _handleFile(_request, file, callback) {
            writePromise = storage.write(file.stream, abort.signal);
            void writePromise.then(
              (object) => {
                sealed = object;
                callback(null, { sealed: object });
              },
              (error: unknown) =>
                callback(
                  error instanceof Error
                    ? error
                    : new ImportFileError('UPLOAD_FAILED'),
                ),
            );
          },
          _removeFile(_request, file, callback) {
            if (!file.sealed) return callback(null);
            void storage.delete(file.sealed.key).then(
              () => callback(null),
              () => callback(new ImportFileError('STORAGE_DELETE_FAILED')),
            );
          },
        },
        limits: {
          fileSize: IMPORT_MAX_BYTES,
          files: 1,
          fields: 8,
          fieldSize: 2048,
          fieldNameSize: 64,
          parts: 9,
          headerPairs: 64,
        },
      }).single('file');
      middleware(req, res, (error) =>
        error
          ? reject(
              new ImportFileError(
                (error as Error & { code?: string }).code ??
                  'INVALID_MULTIPART',
              ),
            )
          : resolve(),
      );
    });
    const file = (req as UploadRequest).file;
    if (!file?.sealed || !sealed) throw new ImportFileError('FILE_REQUIRED');
    const originalFilename = file.originalname;
    const hasControlOrSlash = [...originalFilename].some((char) => {
      const code = char.charCodeAt(0);
      return code <= 0x1f || code === 0x7f || char === '/' || char === '\\';
    });
    if (Buffer.byteLength(originalFilename) > 255 || hasControlOrSlash)
      throw new ImportFileError('INVALID_FILENAME');
    const format = /\.csv$/iu.test(originalFilename)
      ? 'CSV'
      : /\.xlsx$/iu.test(originalFilename)
        ? 'XLSX'
        : null;
    if (!format) throw new ImportFileError('UNSUPPORTED_FORMAT');
    const body = req.body as Record<string, unknown>;
    const fields: Record<string, string> = {};
    for (const [key, value] of Object.entries(body)) {
      if (
        typeof value !== 'string' ||
        ['__proto__', 'constructor', 'prototype'].includes(key)
      )
        throw new ImportFileError('INVALID_MULTIPART_FIELD');
      Object.defineProperty(fields, key, { value, enumerable: true });
    }
    return { fields, file: { ...sealed, originalFilename, format } };
  } catch (error) {
    abort.abort();
    await writePromise?.catch(() => undefined);
    if (sealed) await storage.delete(sealed.key);
    throw error instanceof ImportFileError
      ? error
      : new ImportFileError('UPLOAD_FAILED');
  } finally {
    clearTimeout(timer);
    req.removeListener('aborted', disconnected);
    req.removeListener('data', count);
    activeUploads -= 1;
  }
}
