import { afterEach, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { CatalogPage } from './catalog-page';
import { ConfirmProvider } from '../../components/confirm';
import { ProductDetail } from './product-detail';
import { InventoryPage } from './inventory-page';
import { resetCsrf } from '../../lib/api';
import type { Organization } from '../auth/session';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const org: Organization = {
  id: 'org-a',
  name: 'Alpha',
  slug: 'alpha',
  timezone: 'Asia/Jakarta',
  currencyCode: 'IDR',
  roleCode: 'OWNER',
  permissions: ['store.read', 'store.manage'],
};
const store = {
  id: 'store-a',
  name: 'Toko Utama',
  code: 'MAIN',
  timezone: 'Asia/Jakarta',
  isActive: true,
};
const page = (items: unknown[]) => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 25,
});
const clients: QueryClient[] = [];
afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetCsrf();
});

it.each(['mutation', 'refresh'] as const)(
  'distinguishes a failed %s from a committed catalog write',
  async (failure) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    clients.push(client);
    let reads = 0,
      writes = 0;
    const previous = { ...store, id: 'old', name: 'Toko Lama', code: 'OLD' };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        if (String(input).endsWith('/auth/csrf'))
          return Response.json({ csrfToken: 'test-csrf' });
        if (init?.method === 'POST') {
          writes++;
          return Response.json(failure === 'mutation' ? {} : store, {
            status: failure === 'mutation' ? 409 : 201,
          });
        }
        reads++;
        return reads === 1
          ? Response.json(page([previous]))
          : Response.json({}, { status: 503 });
      }),
    );
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ConfirmProvider>
            <Routes>
              <Route element={<Outlet context={org} />}>
                <Route path="/" element={<CatalogPage kind="stores" />} />
              </Route>
            </Routes>
          </ConfirmProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('table')).toHaveTextContent('Toko Lama');
    fireEvent.click(screen.getByRole('button', { name: 'Tambah toko' }));
    fireEvent.change(screen.getByLabelText('Kode toko'), {
      target: { value: 'MAIN' },
    });
    fireEvent.change(screen.getByLabelText('Nama'), {
      target: { value: 'Toko Utama' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(writes).toBe(1);
    if (failure === 'mutation') {
      expect(
        screen.queryByText('Data berhasil disimpan.'),
      ).not.toBeInTheDocument();
      expect(reads).toBe(1);
      expect(screen.getByRole('button', { name: 'Simpan' })).toBeVisible();
    } else {
      expect(screen.getByText('Data berhasil disimpan.')).toBeVisible();
      expect(reads).toBe(2);
      expect(
        screen.queryByRole('button', { name: 'Simpan' }),
      ).not.toBeInTheDocument();
    }
    expect(
      client.getQueryData([
        'business',
        org.id,
        'stores',
        'page=1&pageSize=25&search=',
      ]),
    ).toEqual(page([previous]));
  },
);

it.each(['supplier-link', 'inventory'] as const)(
  'related %s creation fences its initial list',
  async (kind) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    clients.push(client);
    const initial = deferred<Response>(),
      invalidated = deferred<void>();
    const original = client.invalidateQueries.bind(client);
    vi.spyOn(client, 'invalidateQueries').mockImplementation((...args) => {
      const result = original(...args);
      invalidated.resolve();
      return result;
    });
    const product = {
      id: 'p',
      name: 'Kopi',
      sku: 'COFFEE',
      sellingPrice: '12.00',
      unit: 'unit',
      isActive: true,
    };
    const supplier = { id: 'supplier', name: 'Supplier Utama', isActive: true };
    const link = {
      id: 'link',
      supplierId: supplier.id,
      supplier,
      leadTimeDays: 2,
      unitCost: '5.00',
      minimumOrderQuantity: null,
      supplierSku: null,
      isPreferred: false,
    };
    const balance = {
      id: 'balance',
      storeId: store.id,
      productId: product.id,
      quantityOnHand: 0,
      store,
      product,
    };
    const target =
      kind === 'supplier-link' ? '/products/p/suppliers' : '/inventory';
    let reads = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = new URL(String(input), 'http://test');
        if (url.pathname.endsWith('/auth/csrf'))
          return Response.json({ csrfToken: 'test-csrf' });
        if (init?.method === 'POST')
          return Response.json(kind === 'supplier-link' ? link : balance, {
            status: 201,
          });
        if (url.pathname.endsWith(target)) {
          reads++;
          return reads === 1
            ? initial.promise
            : Response.json(page([kind === 'supplier-link' ? link : balance]));
        }
        if (url.pathname.endsWith('/products/p')) return Response.json(product);
        return Response.json(
          page(
            url.pathname.endsWith('/stores')
              ? [store]
              : url.pathname.endsWith('/suppliers')
                ? [supplier]
                : [product],
          ),
        );
      }),
    );
    const owner = {
      ...org,
      permissions: [
        'product.read',
        'product.manage',
        'inventory.read',
        'inventory.adjust',
        'store.read',
        'supplier.read',
      ],
    };
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/products/p']}>
          <ConfirmProvider>
            <Routes>
              <Route element={<Outlet context={owner} />}>
                <Route
                  path="/products/:productId"
                  element={
                    kind === 'supplier-link' ? (
                      <ProductDetail />
                    ) : (
                      <InventoryPage />
                    )
                  }
                />
              </Route>
            </Routes>
          </ConfirmProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    if (kind === 'supplier-link') {
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Hubungkan supplier',
        }),
      );
      await screen.findByRole('option', { name: supplier.name });
      fireEvent.change(screen.getByLabelText('Supplier', { exact: true }), {
        target: { value: supplier.id },
      });
      fireEvent.change(screen.getByLabelText('Lead time (hari)'), {
        target: { value: '2' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Simpan hubungan' }));
    } else {
      fireEvent.click(
        screen.getByRole('button', { name: 'Tambah persediaan' }),
      );
      const form = within(
        screen.getByRole('button', { name: 'Daftarkan produk' }).closest('form')!,
      );
      await form.findByRole('option', { name: store.name });
      await form.findByRole('option', { name: /Kopi/ });
      fireEvent.change(form.getByLabelText('Toko', { exact: true }), {
        target: { value: store.id },
      });
      fireEvent.change(form.getByLabelText('Produk', { exact: true }), {
        target: { value: product.id },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Daftarkan produk' }));
    }
    await act(async () => {
      await invalidated.promise;
      initial.resolve(Response.json(page([])));
    });
    expect(reads).toBe(2);
    expect(await screen.findByRole('table')).toHaveTextContent(
      kind === 'supplier-link' ? supplier.name : product.name,
    );
  },
);

it('creates a matching store while the initial list is pending and fences its late response', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  const initial = deferred<Response>(),
    invalidated = deferred<void>();
  const reads: string[] = [];
  const original = client.invalidateQueries.bind(client);
  vi.spyOn(client, 'invalidateQueries').mockImplementation((...args) => {
    const result = original(...args);
    invalidated.resolve();
    return result;
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/csrf'))
        return Response.json({ csrfToken: 'test-csrf' });
      if (init?.method === 'POST') return Response.json(store, { status: 201 });
      reads.push(url);
      // Deliberately ignores AbortSignal: a cancelled transport may still settle.
      return reads.length === 1
        ? initial.promise
        : Response.json(page([store]));
    }),
  );
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ConfirmProvider>
          <Routes>
            <Route element={<Outlet context={org} />}>
              <Route path="/" element={<CatalogPage kind="stores" />} />
            </Route>
          </Routes>
        </ConfirmProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(reads).toHaveLength(1);
  expect(
    client.getQueryData([
      'business',
      org.id,
      'stores',
      'page=1&pageSize=25&search=',
    ]),
  ).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: 'Tambah toko' }));
  fireEvent.change(screen.getByLabelText('Kode toko'), {
    target: { value: 'MAIN' },
  });
  fireEvent.change(screen.getByLabelText('Nama'), {
    target: { value: 'Toko Utama' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
  await act(async () => {
    await invalidated.promise;
    initial.resolve(Response.json(page([])));
  });
  expect(await screen.findByText('Data berhasil disimpan.')).toBeVisible();
  expect(reads).toHaveLength(2);
  expect(screen.getByRole('table')).toHaveTextContent('Toko Utama');
  expect(
    client.getQueryData([
      'business',
      org.id,
      'stores',
      'page=1&pageSize=25&search=',
    ]),
  ).toEqual(page([store]));
});
