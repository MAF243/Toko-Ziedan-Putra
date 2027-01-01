import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppRoutes } from '../../app/router';
import { ConfirmProvider } from '../../components/confirm';
import { type Organization } from '../auth/session';
import { CatalogPage } from './catalog-page';
import { InventoryPage } from './inventory-page';
import { MovementsPage } from './movements-page';
import { stockPreview, tenantQueryKey } from './data';
import { resetCsrf } from '../../lib/api';
import type { ReactNode } from 'react';
const org: Organization = {
  id: 'org-a',
  name: 'Alpha',
  slug: 'alpha',
  timezone: 'Asia/Jakarta',
  currencyCode: 'IDR',
  roleCode: 'STAFF',
  permissions: [
    'store.read',
    'category.read',
    'product.read',
    'supplier.read',
    'inventory.read',
    'stock_movement.read',
  ],
};
const page = (items: unknown[]) => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 25,
});
function renderPage(node: ReactNode, context = org) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <ConfirmProvider>
          <Routes>
            <Route element={<Outlet context={context} />}>
              <Route path="/" element={node} />
            </Route>
          </Routes>
        </ConfirmProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetCsrf();
});
describe('business UX and tenant query boundaries', () => {
  it('uses a post-switch session when an empty-cache session read overlaps the mutation', async () => {
    const second = { ...org, id: 'org-b', name: 'Beta', slug: 'beta' };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    let active = org.id;
    let overlapping = false;
    let holdNextList = false;
    const deferred = () => {
      let resolve!: () => void;
      const promise = new Promise<void>((done) => {
        resolve = done;
      });
      return { promise, resolve };
    };
    let oldReadStarted = deferred();
    let releaseOldList = deferred();
    let startRead = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: unknown, options?: RequestInit) => {
        const path = String(url);
        if (path.endsWith('/auth/me')) {
          const snapshot = active;
          if (overlapping) {
            holdNextList = true;
            oldReadStarted.resolve();
          }
          return Response.json({
            user: { id: 'u', displayName: 'User', email: 'u@example.test' },
            activeOrganizationId: snapshot,
          });
        }
        if (path.endsWith('/organizations')) {
          const hold = holdNextList;
          holdNextList = false;
          if (hold) await releaseOldList.promise;
          return Response.json([org, second]);
        }
        if (path.endsWith('/auth/csrf'))
          return Response.json({ csrfToken: 'test-token' });
        if (path.endsWith('/organizations/switch')) {
          overlapping = true;
          startRead();
          await oldReadStarted.promise;
          active = (
            JSON.parse(String(options?.body)) as { organizationId: string }
          ).organizationId;
          overlapping = false;
          return Response.json({ organizationId: active });
        }
        return Response.json(
          page([{ id: 'p-a', name: 'Alpha private product', isActive: true }]),
        );
      }),
    );
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/app/alpha/products']}>
          <ConfirmProvider>
            <AppRoutes />
          </ConfirmProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Alpha private product')).toBeVisible();
    const sessionOptions = client
      .getQueryCache()
      .find({ queryKey: ['session'] })!.options;
    startRead = () => {
      void client
        .fetchQuery({ ...sessionOptions, queryKey: ['session'] })
        .catch(() => {});
    };
    for (const target of [second.id, org.id]) {
      oldReadStarted = deferred();
      releaseOldList = deferred();
      const previous = active;
      fireEvent.change(screen.getByLabelText('Organisasi aktif'), {
        target: { value: target },
      });
      await waitFor(() => expect(active).toBe(target));
      // Release the old-context read after mutation completion. A canceled
      // fetch mock deliberately resolves late, like a transport ignoring abort.
      releaseOldList.resolve();
      expect(
        await screen.findByRole('heading', { name: 'Ringkasan ruang kerja' }),
      ).toBeVisible();
      expect(screen.getByLabelText('Organisasi aktif')).toHaveValue(target);
      expect(
        screen.queryByText('Alpha private product'),
      ).not.toBeInTheDocument();
      expect(
        client.getQueriesData({ queryKey: ['business', previous] }),
      ).toHaveLength(0);
    }
  });
  it.each([
    '/products',
    '/categories',
    '/suppliers',
    '/settings/stores',
    '/inventory',
    '/inventory/movements',
  ])('protects Week 3 route %s', async (route) => {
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
        <MemoryRouter initialEntries={['/app/alpha' + route]}>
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
  it('scopes cache keys by organization', () => {
    expect(tenantQueryKey('a', 'products', 'page=1')).not.toEqual(
      tenantQueryKey('b', 'products', 'page=1'),
    );
  });
  it('STAFF sees catalog but has no mutation affordances', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: unknown) =>
        Promise.resolve(
          Response.json(
            page(
              String(url).includes('/products?')
                ? [
                    {
                      id: 'p',
                      name: 'Coffee',
                      sku: 'COFFEE',
                      isActive: true,
                      sellingPrice: '12.00',
                      unit: 'unit',
                    },
                  ]
                : [],
            ),
          ),
        ),
      ),
    );
    renderPage(<CatalogPage kind="products" />);
    expect(await screen.findByText('Coffee')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Tambah produk' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit produk' }),
    ).not.toBeInTheDocument();
  });
  it('invalid stock adjustment is blocked and shows meaningful feedback', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: unknown) =>
        Promise.resolve(
          Response.json(
            page(
              String(url).includes('/inventory?')
                ? [
                    {
                      id: 'i',
                      storeId: 's',
                      productId: 'p',
                      quantityOnHand: 5,
                      updatedAt: '2026-10-05T00:00:00Z',
                      store: { name: 'Main', code: 'MAIN', isActive: true },
                      product: {
                        name: 'Coffee',
                        sku: 'COFFEE',
                        unit: 'unit',
                        isActive: true,
                      },
                    },
                  ]
                : [{ id: 's', name: 'Main', isActive: true }],
            ),
          ),
        ),
      ),
    );
    renderPage(<InventoryPage />, {
      ...org,
      roleCode: 'OWNER',
      permissions: [...org.permissions, 'inventory.adjust'],
    });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Sesuaikan stok' }),
    );
    await userEvent.type(screen.getByLabelText('Perubahan stok (+/−)'), '-6');
    expect(
      screen.getByRole('button', { name: 'Konfirmasi penyesuaian' }),
    ).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Saldo tidak boleh negatif',
    );
  });
  it('renders movement reasons inertly and has no edit/delete controls', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: unknown) =>
        Promise.resolve(
          Response.json(
            page(
              String(url).includes('/stock-movements?')
                ? [
                    {
                      id: 'm',
                      sequence: 1,
                      movementType: 'OPENING',
                      quantityDelta: 5,
                      quantityBefore: 0,
                      quantityAfter: 5,
                      createdAt: '2026-10-05T00:00:00Z',
                      createdBy: { displayName: 'Owner' },
                      reason: '<script>alert(1)</script>',
                      inventory: {
                        store: { name: 'Main' },
                        product: { name: 'Coffee', sku: 'COFFEE' },
                      },
                    },
                  ]
                : [],
            ),
          ),
        ),
      ),
    );
    renderPage(<MovementsPage />);
    expect(await screen.findByText('<script>alert(1)</script>')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /edit|hapus|delete/i }),
    ).not.toBeInTheDocument();
    expect(document.querySelector('script')).toBeNull();
  });
  it('displays safe API errors without private response details', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            Response.json(
              { error: { message: 'PRIVATE_DATABASE_DETAIL' } },
              { status: 500 },
            ),
          ),
        ),
    );
    renderPage(<CatalogPage kind="categories" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Permintaan tidak dapat diproses',
    );
    expect(
      screen.queryByText(/PRIVATE_DATABASE_DETAIL/),
    ).not.toBeInTheDocument();
  });
  it('organization switch removes old tenant data and refetches the new context', async () => {
    let active = 'org-a';
    const second = { ...org, id: 'org-b', name: 'Beta', slug: 'beta' };
    const fetchMock = vi
      .fn()
      .mockImplementation((url: unknown, options?: RequestInit) => {
        const path = String(url);
        let body: unknown = {};
        if (path.endsWith('/auth/me'))
          body = {
            user: { id: 'u', displayName: 'User', email: 'u@example.test' },
            activeOrganizationId: active,
          };
        else if (path.endsWith('/organizations')) body = [org, second];
        else if (path.endsWith('/auth/csrf'))
          body = { csrfToken: 'test-token' };
        else if (path.endsWith('/organizations/switch')) {
          active = (
            JSON.parse(String(options?.body)) as { organizationId: string }
          ).organizationId;
          body = { organizationId: active };
        } else if (path.includes('/categories?')) body = page([]);
        else if (path.includes('/products?'))
          body = page([
            { id: 'p-a', name: 'Alpha confidential product', isActive: true },
          ]);
        return Promise.resolve(Response.json(body));
      });
    vi.stubGlobal('fetch', fetchMock);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/app/alpha/products']}>
          <ConfirmProvider>
            <AppRoutes />
          </ConfirmProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Alpha confidential product')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Organisasi aktif'), {
      target: { value: 'org-b' },
    });
    await waitFor(() =>
      expect(screen.getByLabelText('Organisasi aktif')).toHaveValue('org-b'),
    );
    expect(
      screen.queryByText('Alpha confidential product'),
    ).not.toBeInTheDocument();
    expect(
      client.getQueriesData({ queryKey: ['business', 'org-a'] }),
    ).toHaveLength(0);
  });
  it('previews only bounded nonzero whole-unit stock changes', () => {
    expect(stockPreview(50, '+4')).toEqual({ delta: 4, after: 54 });
    for (const raw of ['0', '1.5', '1e2', '-51', '1000000001'])
      expect(stockPreview(50, raw)).toBeNull();
  });
});
