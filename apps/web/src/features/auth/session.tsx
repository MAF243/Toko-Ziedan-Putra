import { queryOptions, useQuery } from '@tanstack/react-query';
import { Navigate, Outlet } from 'react-router-dom';
import { api, ApiError } from '../../lib/api';
export interface Organization {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currencyCode: 'IDR' | 'USD' | 'SGD' | 'MYR' | 'EUR';
  roleCode: string;
  permissions: string[];
}
export interface Session {
  user: { id: string; displayName: string; email: string };
  activeOrganizationId: string | null;
  organizations: Organization[];
}
export const sessionQueryOptions = queryOptions({
  queryKey: ['session'],
  queryFn: async ({ signal }) => {
    const me = await api<Omit<Session, 'organizations'>>(
      '/auth/me',
      'GET',
      undefined,
      signal,
    );
    const organizations = await api<Organization[]>(
      '/organizations',
      'GET',
      undefined,
      signal,
    );
    return { ...me, organizations };
  },
  retry: false,
  staleTime: 0,
  refetchOnWindowFocus: true,
});
export function useSession() {
  return useQuery(sessionQueryOptions);
}
export function Protected() {
  const session = useSession();
  if (session.isPending)
    return (
      <main className="loading" role="status">
        Memuat ruang kerja…
      </main>
    );
  if (session.error instanceof ApiError && session.error.status === 401)
    return <Navigate to="/login" replace />;
  if (session.isError)
    return (
      <main className="loading">
        <p role="alert">Ruang kerja belum dapat dimuat.</p>
        <button onClick={() => void session.refetch()}>Coba lagi</button>
      </main>
    );
  return <Outlet />;
}
