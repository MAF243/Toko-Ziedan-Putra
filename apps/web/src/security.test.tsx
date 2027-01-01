import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppRoutes } from './app/router';
import { ConfirmProvider } from './components/confirm';
import { safeReturnPath, resetCsrf } from './lib/api';
import { AuthPage } from './features/auth/auth-page';
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  resetCsrf();
});
describe('safe navigation', () => {
  it.each([
    'https://evil.test',
    '//evil.test',
    '\\evil.test',
    'javascript:alert(1)',
    'data:text/html,test',
    '%2f%2fevil.test',
    '/%5cevil.test',
    '%252f%252fevil.test',
    '/app/test/dashboard?next=https://evil.test',
  ])('rejects %s', (value) => expect(safeReturnPath(value)).toBeNull());
  it('allows known internal routes', () =>
    expect(safeReturnPath('/app/toko-maju/dashboard')).toBe(
      '/app/toko-maju/dashboard',
    ));
});
it('protected route safely redirects anonymous user', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response('{}', { status: 401 })),
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={['/app/alpha/dashboard']}>
        <ConfirmProvider>
          <AppRoutes />
        </ConfirmProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(
    await screen.findByRole('heading', { name: 'Selamat datang kembali' }),
  ).toBeVisible();
});
it('login labels support password managers', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AuthPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(screen.getByLabelText('Email')).toHaveAttribute(
    'autocomplete',
    'email',
  );
  expect(screen.getByLabelText('Kata sandi')).toHaveAttribute(
    'autocomplete',
    'current-password',
  );
});
it('rejects external next parameter visibly', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/login?next=https://evil.test']}>
        <AuthPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(screen.getByRole('status')).toHaveTextContent(
    'Tujuan tautan tidak valid',
  );
});
