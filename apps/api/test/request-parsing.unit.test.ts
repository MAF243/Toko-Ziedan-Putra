import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const apiRequire = createRequire(resolve(__dirname, '../package.json'));

// A vulnerable decoder/parser can terminate Node. Run these bounded synthetic
// requests in a child, never against an application service or business database.
function runIsolated(program: string) {
  const nestRequire = createRequire(
    apiRequire.resolve('@nestjs/platform-express'),
  );
  const child = spawnSync(
    process.execPath,
    [
      '--input-type=commonjs',
      '--eval',
      program,
      apiRequire.resolve('express'),
      nestRequire.resolve('multer'),
    ],
    { encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 },
  );
  expect(child.error, child.stderr).toBeUndefined();
  expect(child.signal, child.stderr).toBeNull();
  expect(child.status, child.stderr).toBe(0);
  expect(child.stdout.trim()).toBe('verified');
}

describe('bounded request parser security regressions', () => {
  it('preserves JSON/decompression semantics, rejects malformed and oversized input, and stays usable', () => {
    runIsolated(String.raw`
      const assert = require('node:assert/strict');
      const http = require('node:http');
      const zlib = require('node:zlib');
      const express = require(process.argv[1]);
      const app = express();
      // Match bootstrap.ts; no workaround that disables decompression.
      app.use(express.json({ limit: '16kb', strict: true }));
      app.get('/health', (_req, res) => res.json({ ok: true }));
      app.post('/body', (req, res) => res.json(req.body));
      app.use((err, _req, res, _next) => res.status(err.status || 500).end());
      const server = app.listen(0, '127.0.0.1', async () => {
        const send = (body, encoding) => new Promise((resolve, reject) => {
          const req = http.request({
            hostname: '127.0.0.1', port: server.address().port, path: '/body', method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': body.length,
              ...(encoding ? { 'Content-Encoding': encoding } : {}) }
          }, res => {
            let data = '';
            res.setEncoding('utf8');
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => resolve({ status: res.statusCode, data }));
            res.on('error', reject);
          });
          req.on('error', reject);
          req.end(body);
        });
        try {
          const json = Buffer.from('{"synthetic":true}');
          for (const encoding of [undefined, 'gzip', 'deflate']) {
            const body = encoding === 'gzip' ? zlib.gzipSync(json)
              : encoding === 'deflate' ? zlib.deflateSync(json) : json;
            const response = await send(body, encoding);
            assert.equal(response.status, 200);
            assert.deepEqual(JSON.parse(response.data), { synthetic: true });
          }
          assert.equal((await send(Buffer.from('42'))).status, 400);
          assert.equal((await send(Buffer.from('{'))).status, 400);
          assert.equal((await send(Buffer.from('invalid-gzip'), 'gzip')).status, 400);
          assert.equal((await send(json, 'unsupported')).status, 415);
          // Fixed, small upper bound: 17 KiB expanded, not a decompression bomb.
          const tooLarge = Buffer.from(JSON.stringify({ value: 'x'.repeat(17 * 1024) }));
          assert.equal((await send(tooLarge)).status, 413);
          assert.equal((await send(zlib.gzipSync(tooLarge), 'gzip')).status, 413);
          const recovery = await send(json, 'identity');
          assert.equal(recovery.status, 200);
          assert.deepEqual(JSON.parse(recovery.data), { synthetic: true });
          server.close(() => process.stdout.write('verified'));
        } catch (error) {
          console.error(error);
          server.closeAllConnections();
          server.close();
          process.exitCode = 1;
        }
      });
    `);
  });

  it('survives trailing bytes delivered after a compressed frame has finished', () => {
    // GHSA-27r3-jxmh-p828: a sentinel after the complete frame makes zlib signal
    // early readable completion; the response then orders the remaining bytes.
    // See upstream body-parser commit 1260c38. No arbitrary timing delay.
    runIsolated(String.raw`
      const assert = require('node:assert/strict');
      const http = require('node:http');
      const zlib = require('node:zlib');
      const express = require(process.argv[1]);
      const app = express();
      let bodyFinished;
      const finished = new Promise(resolve => { bodyFinished = resolve; });
      app.use((req, _res, next) => {
        if (req.method === 'POST') req.once('end', bodyFinished);
        next();
      });
      app.use(express.json({ limit: '16kb', strict: true }));
      app.post('/body', (req, res) => res.json(req.body));
      app.get('/health', (_req, res) => res.json({ ok: true }));
      app.use((err, _req, res, _next) => res.status(err.status || 500).end());
      const server = app.listen(0, '127.0.0.1', () => {
        const frame = Buffer.concat([
          zlib.deflateSync(Buffer.from('{"synthetic":true}')), Buffer.from([0])
        ]);
        const tail = Buffer.from('bounded-trailing-data');
        const req = http.request({
          hostname: '127.0.0.1', port: server.address().port, path: '/body', method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'deflate',
            'Content-Length': frame.length + tail.length }
        }, res => {
          assert.equal(res.statusCode, 200);
          // No uncaughtException/error listener that could mask decoder failure.
          req.end(tail);
          res.resume();
          res.on('end', async () => {
            await finished;
            setImmediate(() => {
              http.get({ hostname: '127.0.0.1', port: server.address().port, path: '/health' }, health => {
                let data = '';
                health.on('data', chunk => { data += chunk; });
                health.on('end', () => {
                  assert.equal(health.statusCode, 200);
                  assert.deepEqual(JSON.parse(data), { ok: true });
                  server.close(() => process.stdout.write('verified'));
                });
              }).on('error', error => { throw error; });
            });
          });
        });
        req.on('error', error => { throw error; });
        req.write(frame);
      });
    `);
  });

  it('cleans up a rejected multipart request while an asynchronous filter is pending', () => {
    // GHSA-q7qp-rjg7-q26m: use Nest's resolved multer, memory-only streams and
    // bounded limits. No upload endpoint or persistent storage is introduced.
    runIsolated(String.raw`
      const assert = require('node:assert/strict');
      const { PassThrough } = require('node:stream');
      const multer = require(process.argv[2]);
      const request = new PassThrough();
      const rejected = new Error('synthetic-filter-rejection');
      let pendingFilter;
      let parser;
      let completions = 0;
      const boundary = 'OptibizSyntheticBoundary';
      const part = name => '--' + boundary + '\r\nContent-Disposition: form-data; name="' + name
        + '"; filename="synthetic.txt"\r\nContent-Type: text/plain\r\n\r\nx\r\n';
      // Deliberately missing final boundary, fewer than 512 synthetic bytes.
      const payload = part('pending') + part('rejected');
      request.headers = { 'content-type': 'multipart/form-data; boundary=' + boundary,
        'content-length': Buffer.byteLength(payload) };
      const upload = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: 1024, files: 2, fields: 0, parts: 2 },
        fileHwm: 1,
        streamHandler(req, stream) { parser = stream; req.pipe(stream); },
        fileFilter(req, file, callback) {
          if (file.fieldname === 'pending') pendingFilter = callback;
          else req.once('end', () => setImmediate(() => callback(rejected)));
        }
      }).any();
      upload(request, null, error => {
        completions += 1;
        assert.equal(error, rejected);
        assert.equal(typeof pendingFilter, 'function');
        // Let multer complete listener teardown before the pending filter resumes.
        setImmediate(() => {
          parser.once('close', () => {
            assert.equal(completions, 1);
            assert.deepEqual(request.files, []);
            assert.equal(parser.destroyed, true);
            process.stdout.write('verified');
          });
          pendingFilter(null, true);
        });
      });
      request.end(payload);
    `);
  });
});
