import { describe, it, expect } from 'vitest';
import { readConfig } from '../src/config';
import { digest, equalSecret, secret } from '../src/security/crypto';
describe('security primitives', () => {
  it('requires configuration', () => expect(() => readConfig({})).toThrow());
  it('rejects insecure production origin', () =>
    expect(() =>
      readConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://localhost/test',
        APP_ORIGIN: 'http://example.com',
      }),
    ).toThrow());
  it('rejects origin paths', () =>
    expect(() =>
      readConfig({
        DATABASE_URL: 'postgresql://localhost/test',
        APP_ORIGIN: 'https://example.com/path',
      }),
    ).toThrow());
  it('uses host-only production cookie name', () =>
    expect(
      readConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://localhost/test',
        APP_ORIGIN: 'https://example.com',
      }).cookieName,
    ).toBe('__Host-optibiz_session'));
  it('generates unique 256 bit secrets', () => {
    const a = secret();
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).not.toBe(secret());
    expect(digest(a)).not.toBe(a);
  });
  it('compares tokens safely', () => {
    expect(equalSecret('abc', 'abc')).toBe(true);
    expect(equalSecret('abc', 'def')).toBe(false);
    expect(equalSecret('abc', '')).toBe(false);
  });
});
