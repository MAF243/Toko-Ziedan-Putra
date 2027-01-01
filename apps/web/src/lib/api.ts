let csrfToken: string | undefined;
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly requestId?: string,
    public readonly code?: string,
  ) {
    super(
      status === 401
        ? 'Sesi berakhir. Silakan masuk kembali.'
        : status === 403
          ? 'Akses ditolak. Untuk tindakan sensitif, masuk kembali.'
          : status === 409
            ? 'Data sudah digunakan atau tindakan ini tidak dapat dilakukan.'
            : status === 429
              ? 'Terlalu banyak percobaan. Coba lagi nanti.'
              : 'Permintaan tidak dapat diproses. Periksa isian dan coba lagi.',
    );
  }
}
export function resetCsrf() {
  csrfToken = undefined;
}
export async function api<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
  idempotencyKey?: string,
): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//'))
    throw new Error('Invalid API path');
  if (method !== 'GET' && !csrfToken) {
    const data = await api<{ csrfToken: string }>('/auth/csrf');
    csrfToken = data.csrfToken;
  }
  const response = await fetch('/api/v1' + path, {
    signal,
    method,
    credentials: 'same-origin',
    headers: {
      ...(body && !(body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(method !== 'GET' && csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body:
      body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    if (response.status === 401) resetCsrf();
    // Import screens translate bounded codes locally, never server messages or
    // raw uploaded cell values. Other API callers retain their existing errors.
    let code: string | undefined;
    if (/^\/organizations\/[^/]+\/historical-imports(?:\/|\?|$)/.test(path)) {
      try {
        const details: unknown = await response.json();
        if (
          details &&
          typeof details === 'object' &&
          'code' in details &&
          typeof details.code === 'string' &&
          /^IMPORT_[A-Z_]{1,64}$/.test(details.code)
        )
          code = details.code;
      } catch {
        /* A proxy error may have no JSON body. */
      }
    }
    throw new ApiError(
      response.status,
      response.headers.get('X-Request-Id') ?? undefined,
      code,
    );
  }
  if (response.status === 204) return undefined as T;
  const data = (await response.json()) as T & { csrfToken?: string };
  if (data.csrfToken) csrfToken = data.csrfToken;
  return data;
}
export function safeReturnPath(value: string | null): string | null {
  if (!value) return null;
  let decoded = value;
  try {
    for (let i = 0; i < 3; i++) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch {
    return null;
  }
  return /^\/app\/[a-z0-9]+(?:-[a-z0-9]+)*\/(dashboard|settings\/(organization|members))$/.test(
    decoded,
  )
    ? decoded
    : null;
}
