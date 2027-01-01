import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  chmod,
  lstat,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  utimes,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import { LocalImportStorage } from '../src/historical-import/local-import-storage';
import { IMPORT_MAX_BYTES } from '../src/historical-import/import-storage';

describe('Private Linux import storage', () => {
  let root: string;
  let storage: LocalImportStorage;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'optibiz-upload-test-'));
    await chmod(root, 0o700);
    storage = new LocalImportStorage(root);
  });
  afterEach(async () => {
    await storage.close();
    if (!root.startsWith(join(tmpdir(), 'optibiz-upload-test-')))
      throw new Error('Unsafe test cleanup');
    await rm(root, { recursive: true, force: true });
  });
  it('seals bytes under opaque keys with owner-only permissions and a correct hash', async () => {
    const bytes = Buffer.from('source,quantity\nSKU,1');
    const object = await storage.write(Readable.from([bytes]));
    expect(object).toMatchObject({
      sha256: createHash('sha256').update(bytes).digest('hex'),
      size: bytes.length,
    });
    expect(object.key).toMatch(/^[a-f0-9]{64}$/u);
    expect((await lstat(join(root, `${object.key}.sealed`))).mode & 0o777).toBe(
      0o600,
    );
    expect(await storage.read(object.key)).toEqual(bytes);
    expect(await readdir(root)).toEqual([`${object.key}.sealed`]);
  });
  it('removes incomplete files after size rejection and aborted writes', async () => {
    await expect(
      storage.write(Readable.from([Buffer.alloc(IMPORT_MAX_BYTES + 1)])),
    ).rejects.toMatchObject({ code: 'FILE_LIMIT' });
    const abort = new AbortController();
    abort.abort();
    await expect(
      storage.write(Readable.from(['content']), abort.signal),
    ).rejects.toMatchObject({ code: 'UPLOAD_ABORTED' });
    expect(await readdir(root)).toEqual([]);
  });
  it('removes an in-flight partial object on abort', async () => {
    const abort = new AbortController(),
      input = new Readable({
        read() {
          this.push('chunk');
        },
      });
    setImmediate(() => abort.abort());
    await expect(storage.write(input, abort.signal)).rejects.toMatchObject({
      code: 'UPLOAD_ABORTED',
    });
    expect(await readdir(root)).toEqual([]);
  });
  it('rejects empty files, traversal keys and symlink reads', async () => {
    await expect(storage.write(Readable.from([]))).rejects.toMatchObject({
      code: 'EMPTY_FILE',
    });
    await expect(storage.read('../secret')).rejects.toMatchObject({
      code: 'INVALID_STORAGE_KEY',
    });
    await symlink('/etc/passwd', join(root, `${'a'.repeat(64)}.sealed`));
    await expect(storage.read('a'.repeat(64))).rejects.toBeDefined();
  });
  it('rejects public roots and roots reached through a symlink', async () => {
    await chmod(root, 0o755);
    await expect(storage.initialize()).rejects.toMatchObject({
      code: 'PRIVATE_STORAGE_UNAVAILABLE',
    });
    await chmod(root, 0o700);
    await symlink(root, join(root, 'linked'));
    await expect(
      new LocalImportStorage(join(root, 'linked')).initialize(),
    ).rejects.toMatchObject({ code: 'PRIVATE_STORAGE_UNAVAILABLE' });
  });
  it('rejects broadened file permissions and performs idempotent explicit deletion', async () => {
    const object = await storage.write(Readable.from(['private']));
    await chmod(join(root, `${object.key}.sealed`), 0o644);
    await expect(storage.read(object.key)).rejects.toMatchObject({
      code: 'INVALID_STORED_FILE',
    });
    await storage.delete(object.key);
    await storage.delete(object.key);
    expect(await readdir(root)).toEqual([]);
  });
  it('purges only old unreferenced files and advances past live entries across bounded calls', async () => {
    const objects = [];
    for (let i = 0; i < 5; i++)
      objects.push(await storage.write(Readable.from([String(i)])));
    const old = new Date(Date.now() - 9 * 86400000);
    for (const object of objects)
      await utimes(join(root, `${object.key}.sealed`), old, old);
    const keep = objects[0]!.key;
    const cutoff = new Date(Date.now() - 8 * 86400000);
    let removed = 0,
      calls = 0,
      more = true;
    while (more && calls++ < 10) {
      const result = await storage.purgeOlderThan(
        cutoff,
        async (key) => key !== keep,
        1,
      );
      expect(result.examined).toBeLessThanOrEqual(1);
      removed += result.deleted;
      more = result.hasMore;
    }
    expect(more).toBe(false);
    expect(removed).toBe(4);
    expect(await readFile(join(root, `${keep}.sealed`), 'utf8')).toBe('0');
    await expect(
      storage.purgeOlderThan(new Date(), async () => true),
    ).rejects.toMatchObject({ code: 'INVALID_PURGE_POLICY' });
  });
});
