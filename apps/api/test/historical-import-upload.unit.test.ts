import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import { createServer, request, type Server } from 'node:http';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { LocalImportStorage } from '../src/historical-import/local-import-storage';
import { receiveImportUpload } from '../src/historical-import/import-upload';
import { IMPORT_MAX_BYTES } from '../src/historical-import/import-storage';

describe('Bounded multipart transport (guard authorization tested separately)', () => {
  let server: Server, port: number, root: string, storage: LocalImportStorage;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'optibiz-multipart-test-'));
    storage = new LocalImportStorage(root);
    const app = express();
    app.post('/upload', (req, res) => {
      void receiveImportUpload(req, res, storage).then(
        (result) => res.status(201).json(result),
        (error: unknown) =>
          res.status(400).json({ code: (error as { code: string }).code }),
      );
    });
    server = createServer(app);
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    port = (server.address() as { port: number }).port;
  });
  afterEach(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await storage.close();
    if (!root.startsWith(join(tmpdir(), 'optibiz-multipart-test-')))
      throw new Error('Unsafe test cleanup');
    await rm(root, { recursive: true, force: true });
  });
  const prefix = (filename = 'safe.csv') =>
    Buffer.from(
      `--fixture\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: text/csv\r\n\r\n`,
    );
  async function send(
    bytes: Buffer,
    filename?: string,
  ): Promise<{
    status: number;
    body: { code?: string; file?: { key: string; size: number } };
  }> {
    return new Promise((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port,
          path: '/upload',
          method: 'POST',
          headers: {
            'Content-Type': 'multipart/form-data; boundary=fixture',
            'Transfer-Encoding': 'chunked',
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
          res.on('end', () =>
            resolve({
              status: res.statusCode!,
              body: JSON.parse(Buffer.concat(chunks).toString()) as {
                code?: string;
              },
            }),
          );
        },
      );
      req.on('error', reject);
      req.write(prefix(filename));
      req.write(bytes);
      req.end('\r\n--fixture--\r\n');
    });
  }
  it('accepts bounded chunked uploads and retains sealed opaque objects', async () => {
    const result = await send(Buffer.from('h\na'));
    expect(result.status).toBe(201);
    expect(result.body.file?.size).toBe(3);
    expect(await readdir(root)).toEqual([`${result.body.file?.key}.sealed`]);
  });
  it('rejects oversized chunked content and cleans every partial/sealed object', async () => {
    const result = await send(Buffer.alloc(IMPORT_MAX_BYTES + 1, 65));
    expect(result.status).toBe(400);
    expect(['LIMIT_FILE_SIZE', 'FILE_LIMIT']).toContain(result.body.code);
    expect(await readdir(root)).toEqual([]);
  });
  it('rejects path traversal filenames rather than silently stripping directories', async () => {
    expect((await send(Buffer.from('h\na'), '../unsafe.csv')).body.code).toBe(
      'INVALID_FILENAME',
    );
    expect(await readdir(root)).toEqual([]);
  });
  it('cleans an unfinished upload when the client disconnects', async () => {
    const req = request({
      host: '127.0.0.1',
      port,
      path: '/upload',
      method: 'POST',
      headers: {
        'Content-Type': 'multipart/form-data; boundary=fixture',
        'Transfer-Encoding': 'chunked',
      },
    });
    req.on('error', () => undefined);
    req.write(prefix());
    req.write('incomplete');
    let observed = false;
    for (let i = 0; i < 100; i++) {
      if ((await readdir(root)).length) {
        observed = true;
        break;
      }
      await delay(10);
    }
    expect(observed).toBe(true);
    req.destroy();
    for (let i = 0; i < 100 && (await readdir(root)).length; i++)
      await delay(10);
    expect(await readdir(root)).toEqual([]);
  });
});
