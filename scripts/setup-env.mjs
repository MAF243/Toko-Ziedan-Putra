import { randomBytes } from 'node:crypto';
import { writeFileSync, existsSync } from 'node:fs';
if (existsSync('.env'))
  throw new Error('.env already exists; refusing to overwrite.');
const secret = () => randomBytes(32).toString('hex');
const values = {
  POSTGRES_PASSWORD: secret(),
  MIGRATOR_PASSWORD: secret(),
  APP_DB_PASSWORD: secret(),
};
writeFileSync(
  '.env',
  Object.entries(values)
    .map(([k, v]) => k + '=' + v)
    .join('\n') + '\nAPP_ORIGIN=http://localhost:8081\n',
  { mode: 0o600, flag: 'wx' },
);
console.log(
  'Created ignored .env for SPK Toko Ziedan Putra on http://localhost:8081.',
);
