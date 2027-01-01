import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

function walk(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...walk(full));
    } else if (/\.(ts|tsx)$/.test(full)) {
      results.push(full);
    }
  }
  return results;
}

for (const file of walk('apps/web/src')) {
  const text = readFileSync(file, 'utf8');
  assert(
    !/localStorage|sessionStorage|dangerouslySetInnerHTML/.test(text),
    'Unsafe browser storage/rendering in ' + file,
  );
}

const nginx = readFileSync('infrastructure/nginx/default.conf', 'utf8');
assert(nginx.includes("frame-ancestors 'none'"));
assert(nginx.includes('X-Frame-Options DENY'));

const compose = readFileSync('docker-compose.yml', 'utf8');
assert.equal(
  (compose.match(/ports:/g) ?? []).length,
  1,
  'Unexpected published service ports',
);
assert(compose.includes('127.0.0.1:8081:8080'));

console.log(
  'SPK Toko Ziedan Putra source boundary checks passed (OWASP static gates OK).',
);
