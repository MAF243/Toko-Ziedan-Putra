import { z } from 'zod';
import { isAbsolute } from 'node:path';
export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const schema = z.object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    DATABASE_URL: z
      .url()
      .refine(
        (v) => v.startsWith('postgresql://') || v.startsWith('postgres://'),
      ),
    APP_ORIGIN: z.url(),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    TRUST_PROXY_HOPS: z.enum(['0', '1']).default('0'),
    IMPORT_STORAGE_ROOT: z.string().refine(isAbsolute).optional(),
  });
  const parsed = schema.safeParse(env);
  if (!parsed.success) throw new Error('Invalid server configuration');
  const config = parsed.data;
  const origin = new URL(config.APP_ORIGIN);
  if (origin.origin !== config.APP_ORIGIN || origin.username || origin.password)
    throw new Error('APP_ORIGIN must be an exact origin');
  if (config.NODE_ENV === 'production' && origin.protocol !== 'https:')
    throw new Error('Production requires HTTPS');
  return {
    ...config,
    cookieName:
      config.NODE_ENV === 'production'
        ? '__Host-optibiz_session'
        : 'optibiz_session',
  };
}
export type AppConfig = ReturnType<typeof readConfig>;
export const CONFIG = Symbol('CONFIG');
