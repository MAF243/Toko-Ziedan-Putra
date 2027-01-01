import { constants, type Dir } from 'node:fs';
import {
  lstat,
  mkdir,
  open,
  realpath,
  rename,
  unlink,
  opendir,
} from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import {
  IMPORT_MAX_BYTES,
  ImportFileError,
  type ImportStorage,
  type StoredImportObject,
} from './import-storage';

const keyPattern = /^[a-f0-9]{64}$/u;
const retentionMs = 7 * 24 * 60 * 60 * 1000;

/** Linux private-volume adapter. Root ownership/mode is enforced, not repaired.
 * Do not share this directory with other writers or a static server. */
export class LocalImportStorage implements ImportStorage {
  private initialized?: Promise<void>;
  private purgeCursor?: Dir;
  private purging = false;
  constructor(private readonly root: string) {}

  async initialize(): Promise<void> {
    this.initialized ??= this.checkRoot().catch(() => {
      throw new ImportFileError('PRIVATE_STORAGE_UNAVAILABLE');
    });
    return this.initialized;
  }

  private async checkRoot(): Promise<void> {
    if (
      !isAbsolute(this.root) ||
      resolve(this.root) !== this.root ||
      (process.platform === 'win32' && process.env.NODE_ENV === 'production')
    ) {
      throw new ImportFileError('PRIVATE_STORAGE_UNAVAILABLE');
    }
    // Every existing ancestor must be a real directory, not a symlink.
    const ancestors: string[] = [];
    for (let path = this.root; ; path = dirname(path)) {
      ancestors.unshift(path);
      if (dirname(path) === path) break;
    }
    for (const path of ancestors) {
      if (path === this.root)
        await mkdir(path, { mode: 0o700 }).catch(
          (error: NodeJS.ErrnoException) => {
            if (error.code !== 'EEXIST') throw error;
          },
        );
      const stat = await lstat(path);
      if (!stat.isDirectory() || stat.isSymbolicLink())
        throw new ImportFileError('PRIVATE_STORAGE_UNAVAILABLE');
    }
    if (process.platform !== 'win32') {
      const stat = await lstat(this.root);
      if (
        (stat.mode & 0o077) !== 0 ||
        stat.uid !== process.getuid?.() ||
        (await realpath(this.root)) !== this.root
      ) {
        throw new ImportFileError('PRIVATE_STORAGE_UNAVAILABLE');
      }
    }
  }

  private path(key: string, temporary = false): string {
    if (!keyPattern.test(key)) throw new ImportFileError('INVALID_STORAGE_KEY');
    return join(this.root, `${key}.${temporary ? 'partial' : 'sealed'}`);
  }

  async write(
    stream: Readable,
    signal?: AbortSignal,
  ): Promise<StoredImportObject> {
    await this.initialize();
    const key = randomBytes(32).toString('hex');
    const temporary = this.path(key, true);
    const file = await open(
      temporary,
      constants.O_CREAT |
        constants.O_EXCL |
        constants.O_WRONLY |
        constants.O_NOFOLLOW,
      0o600,
    );
    const hash = createHash('sha256');
    let size = 0;
    const abort = () => stream.destroy(new ImportFileError('UPLOAD_ABORTED'));
    signal?.addEventListener('abort', abort, { once: true });
    try {
      if (signal?.aborted) throw new ImportFileError('UPLOAD_ABORTED');
      for await (const chunk of stream) {
        const bytes = Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(chunk as Uint8Array);
        size += bytes.length;
        if (size > IMPORT_MAX_BYTES) throw new ImportFileError('FILE_LIMIT');
        hash.update(bytes);
        let offset = 0;
        while (offset < bytes.length)
          offset += (await file.write(bytes, offset, bytes.length - offset))
            .bytesWritten;
      }
      if (!size) throw new ImportFileError('EMPTY_FILE');
      if (signal?.aborted) throw new ImportFileError('UPLOAD_ABORTED');
      await file.sync();
      await file.close();
      await rename(temporary, this.path(key));
      return { key, sha256: hash.digest('hex'), size };
    } catch (error) {
      await file.close().catch(() => undefined);
      await unlink(temporary).catch(() => undefined);
      throw error instanceof ImportFileError
        ? error
        : new ImportFileError('UPLOAD_FAILED');
    } finally {
      signal?.removeEventListener('abort', abort);
    }
  }

  async read(key: string): Promise<Buffer> {
    await this.initialize();
    const file = await open(
      this.path(key),
      constants.O_RDONLY | constants.O_NOFOLLOW,
    ).catch(() => {
      throw new ImportFileError('STORED_FILE_UNAVAILABLE');
    });
    try {
      const stat = await file.stat();
      if (
        !stat.isFile() ||
        (process.platform !== 'win32' &&
          (stat.nlink !== 1 ||
            stat.uid !== process.getuid?.() ||
            (stat.mode & 0o077) !== 0)) ||
        stat.size > IMPORT_MAX_BYTES
      )
        throw new ImportFileError('INVALID_STORED_FILE');
      const buffer = Buffer.alloc(stat.size);
      let offset = 0;
      while (offset < buffer.length) {
        const read = await file.read(
          buffer,
          offset,
          buffer.length - offset,
          offset,
        );
        if (!read.bytesRead) throw new ImportFileError('INVALID_STORED_FILE');
        offset += read.bytesRead;
      }
      if ((await file.stat()).size !== stat.size)
        throw new ImportFileError('INVALID_STORED_FILE');
      return buffer;
    } catch (error) {
      throw error instanceof ImportFileError
        ? error
        : new ImportFileError('STORED_FILE_UNAVAILABLE');
    } finally {
      await file.close();
    }
  }

  async delete(key: string): Promise<void> {
    await this.initialize();
    await unlink(this.path(key)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT')
        throw new ImportFileError('STORAGE_DELETE_FAILED');
    });
  }

  /** Explicit operator/service operation; no automatic scheduler is implied.
   * canDelete must acquire/check database leases and references for EACH object. */
  async purgeOlderThan(
    cutoff: Date,
    canDelete: (key: string) => Promise<boolean>,
    limit = 100,
  ): Promise<{ deleted: number; examined: number; hasMore: boolean }> {
    await this.initialize();
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 1000 ||
      !Number.isFinite(cutoff.getTime()) ||
      cutoff.getTime() > Date.now() - retentionMs
    )
      throw new ImportFileError('INVALID_PURGE_POLICY');
    if (this.purging) throw new ImportFileError('PURGE_BUSY');
    this.purging = true;
    let examined = 0,
      deleted = 0;
    try {
      // Keep one bounded iterator across operator calls; repeatedly scanning the
      // first N live objects would starve old objects later in the directory.
      this.purgeCursor ??= await opendir(this.root);
      while (examined < limit) {
        const entry = await this.purgeCursor.read();
        if (!entry) {
          await this.purgeCursor.close();
          this.purgeCursor = undefined;
          return { deleted, examined, hasMore: false };
        }
        examined += 1;
        const match = /^([a-f0-9]{64})\.(sealed|partial)$/u.exec(entry.name);
        if (!match || !entry.isFile()) continue;
        const path = join(this.root, entry.name);
        let stat;
        try {
          stat = await lstat(path);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
          throw error;
        }
        if (
          !stat.isFile() ||
          stat.isSymbolicLink() ||
          stat.mtimeMs > cutoff.getTime() ||
          !(await canDelete(match[1]!))
        )
          continue;
        await unlink(path).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
        deleted += 1;
      }
      return { deleted, examined, hasMore: true };
    } catch {
      await this.purgeCursor?.close().catch(() => undefined);
      this.purgeCursor = undefined;
      throw new ImportFileError('STORAGE_PURGE_FAILED');
    } finally {
      this.purging = false;
    }
  }

  /** Release an unfinished operator pass when the owning service shuts down. */
  async close(): Promise<void> {
    await this.purgeCursor?.close();
    this.purgeCursor = undefined;
  }
}
