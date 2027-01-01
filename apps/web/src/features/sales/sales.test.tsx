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
import type { Organization, Session } from '../auth/session';
import { resetCsrf } from '../../lib/api';
import { CreateSale } from './create-sale';
import { ConfirmProvider } from '../../components/confirm';
import { createIntent, estimate, pendingIntents, type CartLine } from './data';
const org: Organization = {
  id: 'org-a',
  slug: 'alpha',
  name: 'Alpha',
  roleCode: 'STAFF',
  currencyCode: 'IDR',
  timezone: 'Asia/Jakarta',
  permissions: [
    'sale.create',
    'sale.read',
    'store.read',
    'product.read',
    'inventory.read',
  ],
};
const line: CartLine = {
  productId: 'product-a',
  name: 'Kopi',
  sku: 'COFFEE',
  unit: 'pack',
  price: '12.34',
  available: 10,
  quantity: 3,
};
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const page = (items: unknown[]) => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 25,
});
function mockApi(post: (options: RequestInit) => Promise<Response>) {
  return vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown, options: RequestInit = {}) => {
      const url = String(input);
      if (url.endsWith('/auth/csrf'))
        return response({ csrfToken: 'test-csrf' });
      if (options.method === 'POST' && url.endsWith('/sales'))
        return post(options);
      if (url.includes('/stores?'))
        return response(
          page([{ id: 'store-a', name: 'Toko Utama', isActive: true }]),
        );
      if (url.includes('/products?'))
        return response(
          page([
            {
              id: line.productId,
              name: line.name,
              sku: line.sku,
              unit: line.unit,
              sellingPrice: line.price,
              isActive: true,
            },
          ]),
        );
      if (url.includes('/inventory?'))
        return response(
          page([
            {
              id: 'inventory-a',
              productId: line.productId,
              storeId: 'store-a',
              quantityOnHand: 10,
            },
          ]),
        );
      throw Error('Unexpected test route ' + url);
    }),
  );
}
function mount(context = org, userId = 'user-a') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData<Session>(['session'], {
    user: { id: userId, displayName: 'Staff', email: 'staff@example.test' },
    activeOrganizationId: context.id,
    organizations: [context],
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/app/${context.slug}/sales/new`]}>
        <ConfirmProvider>
          <Routes>
            <Route element={<Outlet context={context} />}>
              <Route path="/app/:orgSlug/sales/new" element={<CreateSale />} />
              <Route
                path="/app/:orgSlug/sales/:saleId"
                element={<h1>Hasil transaksi</h1>}
              />
            </Route>
          </Routes>
        </ConfirmProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
async function fill() {
  const user = userEvent.setup();
  await screen.findByRole('option', { name: 'Toko Utama' });
  await user.selectOptions(screen.getByLabelText('Toko penjualan'), 'store-a');
  await user.click(await screen.findByRole('button', { name: 'Tambah Kopi' }));
  await screen.findByLabelText('Jumlah Kopi');
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Konfirmasi penjualan' }),
    ).not.toBeDisabled(),
  );
  return user;
}
afterEach(() => {
  cleanup();
  pendingIntents.clear();
  resetCsrf();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('Sales UX and retry boundaries', () => {
  it('shows an exact preview while excluding price from submitted intent', () => {
    expect(estimate([line, { ...line, price: '5.67', quantity: 2 }])).toBe(
      '48.36',
    );
    expect(
      estimate([{ ...line, price: '9999999999999999.99', quantity: 1 }]),
    ).toBe('9999999999999999.99');
    expect(createIntent('store-a', [line]).body).toEqual({
      storeId: 'store-a',
      items: [{ productId: 'product-a', quantity: 3 }],
    });
    expect(estimate([{ ...line, quantity: 0 }])).toBe('—');
  });
  it('reuses identical key and body after a lost response and clears intent on success', async () => {
    const calls: RequestInit[] = [];
    mockApi(async (options) => {
      calls.push(options);
      if (calls.length === 1) throw new TypeError('Network disconnected');
      return response({ id: 'sale-a' }, 201);
    });
    mount();
    const user = await fill();
    await user.click(
      screen.getByRole('button', { name: 'Konfirmasi penjualan' }),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Ya, Catat Penjualan' }),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Periksa / kirim ulang' }),
    );
    await screen.findByRole('heading', { name: 'Hasil transaksi' });
    expect(calls).toHaveLength(2);
    expect(calls[0]!.body).toBe(calls[1]!.body);
    expect(new Headers(calls[0]!.headers).get('Idempotency-Key')).toBe(
      new Headers(calls[1]!.headers).get('Idempotency-Key'),
    );
    expect(pendingIntents.size).toBe(0);
  });
  it('does not send a second POST on double submit while pending', async () => {
    let resolve!: (r: Response) => void;
    const post = vi.fn(
      () =>
        new Promise<Response>((done) => {
          resolve = done;
        }),
    );
    mockApi(post);
    mount();
    await fill();
    const button = screen.getByRole('button', { name: 'Konfirmasi penjualan' });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Ya, Catat Penjualan' }),
    );
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    resolve(response({ id: 'sale-a' }, 201));
    await screen.findByRole('heading', { name: 'Hasil transaksi' });
  });
  it('returns to editable input after a definitive initial stock conflict', async () => {
    mockApi(async () => response({ error: { code: 'CONFLICT' } }, 409));
    mount();
    const user = await fill();
    await user.click(
      screen.getByRole('button', { name: 'Konfirmasi penjualan' }),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Ya, Catat Penjualan' }),
    );
    await screen.findByText(/Penjualan belum tercatat/);
    expect(pendingIntents.size).toBe(0);
    expect(screen.getByLabelText('Jumlah Kopi')).not.toBeDisabled();
  });
  it('retains uncertain intent when a replay loses current authorization', async () => {
    pendingIntents.set('user-a:org-a', createIntent('store-a', [line]));
    mockApi(async () => response({}, 403));
    mount();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'Periksa / kirim ulang' }),
    );
    await screen.findByText(/Hasil transaksi belum dapat dipastikan/);
    expect(pendingIntents.has('user-a:org-a')).toBe(true);
    expect(screen.queryByLabelText('Jumlah Kopi')).not.toBeInTheDocument();
  });
  it('keeps unresolved intent out of another tenant and another account', async () => {
    pendingIntents.set('user-a:org-a', createIntent('store-a', [line]));
    mockApi(async () => response({ id: 'sale-a' }, 201));
    const first = mount({ ...org, id: 'org-b', slug: 'beta' });
    expect(
      screen.queryByRole('button', { name: 'Periksa / kirim ulang' }),
    ).not.toBeInTheDocument();
    first.unmount();
    const second = mount(org, 'user-b');
    expect(
      screen.queryByRole('button', { name: 'Periksa / kirim ulang' }),
    ).not.toBeInTheDocument();
    second.unmount();
    mount();
    expect(
      screen.getByRole('button', { name: 'Periksa / kirim ulang' }),
    ).toBeVisible();
  });
  it('cannot create a sale without permission', () => {
    mockApi(async () => response({}, 403));
    mount({ ...org, permissions: ['sale.read'] });
    expect(
      screen.getByRole('heading', { name: 'Akses tidak tersedia' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Konfirmasi penjualan' }),
    ).not.toBeInTheDocument();
  });
  it('clears the cart when changing store', async () => {
    mockApi(async () => response({ id: 'sale-a' }, 201));
    mount();
    const user = await fill();
    await user.selectOptions(screen.getByLabelText('Toko penjualan'), '');
    expect(screen.queryByLabelText('Jumlah Kopi')).not.toBeInTheDocument();
    expect(pendingIntents.size).toBe(0);
  });
});
