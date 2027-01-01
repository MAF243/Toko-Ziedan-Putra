import type { ReactNode } from 'react';
import { ApiError } from '../lib/api';
export function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div className="notice error" role="alert">
      {error instanceof ApiError
        ? error.message
        : 'Tidak dapat menghubungi layanan. Coba lagi.'}
      {error instanceof ApiError && error.requestId && (
        <small>Referensi: {error.requestId}</small>
      )}
    </div>
  );
}
export function Field({
  label,
  id,
  error,
  children,
}: {
  label: string;
  id: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && (
        <span className="field-error" id={id + '-error'}>
          {error}
        </span>
      )}
    </div>
  );
}
