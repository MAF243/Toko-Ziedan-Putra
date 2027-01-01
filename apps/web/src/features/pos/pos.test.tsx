import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Organization, Session } from '../auth/session';
import { resetCsrf } from '../../lib/api';
import { pendingIntents } from '../sales/data';
import { PosPage } from './pos-page';

const org: Organization = {
  id: 'org-tzp',
  slug: 'toko-ziedan-putra',
  name: 'Toko Ziedan Putra',
  roleCode: 'STAFF',
  currencyCode: 'IDR',
  timezone: 'Asia/Jakarta',
  permissions: [
    'sale.create',
    'sale.read',
    'store.read',
    'product.read',
    'category.read',
    'inventory.read',
  ],
};

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const paged = (items: unknown[]) => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 100,
});

function setupMockApi(onPostSale?: (init: RequestInit) => Promise<Response>) {
  return vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown, init: RequestInit = {}) => {
      const url = String(input);
      if (url.endsWith('/auth/csrf')) return jsonRes({ csrfToken: 'csrf-pos' });
      if (init.method === 'POST' && url.endsWith('/sales')) {
        return onPostSale
          ? onPostSale(init)
          : jsonRes(
              {
                id: 'sale-pos-1',
                reference: 'TZP-2026-0001',
                storeId: 'store-1',
                storeNameSnapshot: 'Toko Ziedan Putra Utama',
                actorNameSnapshot: 'Staf Kasir',
                soldAt: '2026-12-15T10:00:00.000Z',
                status: 'POSTED',
                currencyCode: 'IDR',
                totalAmount: '30000',
                itemCount: 2,
                items: [
                  {
                    id: 'item-1',
                    productId: 'prod-1',
                    inventoryId: 'inv-1',
                    skuSnapshot: 'SIM-P01',
                    nameSnapshot: 'Beras Pandan Wangi 5kg',
                    unitSnapshot: 'sak',
                    quantity: 2,
                    unitPrice: '15000',
                    lineTotal: '30000',
                    movement: {
                      id: 'mov-1',
                      quantityDelta: -2,
                      quantityBefore: 12,
                      quantityAfter: 10,
                      sequence: 1,
                    },
                  },
                ],
              },
              201,
            );
      }
      if (url.includes('/stores?'))
        return jsonRes(
          paged([
            {
              id: 'store-1',
              name: 'Toko Ziedan Putra Utama',
              code: 'TZP-01',
              isActive: true,
            },
          ]),
        );
      if (url.includes('/categories?'))
        return jsonRes(
          paged([
            { id: 'cat-1', name: 'Sembako', isActive: true },
            { id: 'cat-2', name: 'Minuman', isActive: true },
          ]),
        );
      if (url.includes('/products?'))
        return jsonRes(
          paged([
            {
              id: 'prod-1',
              name: 'Beras Pandan Wangi 5kg',
              sku: 'SIM-P01',
              unit: 'sak',
              sellingPrice: '15000',
              categoryId: 'cat-1',
              category: { id: 'cat-1', name: 'Sembako' },
              isActive: true,
            },
            {
              id: 'prod-2',
              name: 'Air Mineral 600ml',
              sku: 'SIM-P02',
              unit: 'botol',
              sellingPrice: '4000',
              categoryId: 'cat-2',
              category: { id: 'cat-2', name: 'Minuman' },
              isActive: true,
            },
          ]),
        );
      if (url.includes('/inventory?'))
        return jsonRes(
          paged([
            {
              id: 'inv-1',
              storeId: 'store-1',
              productId: 'prod-1',
              quantityOnHand: 12,
            },
            {
              id: 'inv-2',
              storeId: 'store-1',
              productId: 'prod-2',
              quantityOnHand: 0,
            },
          ]),
        );
      throw new Error(`Unexpected request: ${url}`);
    }),
  );
}

function mountPos(customOrg = org) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData<Session>(['session'], {
    user: {
      id: 'user-staff',
      displayName: 'Staf Kasir',
      email: 'staf@tokoziedanputra.id',
    },
    activeOrganizationId: customOrg.id,
    organizations: [customOrg],
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/pos/${customOrg.slug}`]}>
        <Routes>
          <Route path="/pos/:orgSlug" element={<PosPage />} />
          <Route
            path="/app/:orgSlug/dashboard"
            element={<h1>Dashboard Admin</h1>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  pendingIntents.clear();
  resetCsrf();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Standalone POS Terminal (umkm_pos format)', () => {
  it('filters categories, adds via barcode scan, computes cash change, and posts sale with idempotency key', async () => {
    const postCalls: RequestInit[] = [];
    setupMockApi(async (init) => {
      postCalls.push(init);
      return jsonRes(
        {
          id: 'sale-pos-1',
          reference: 'TZP-2026-0001',
          storeId: 'store-1',
          storeNameSnapshot: 'Toko Ziedan Putra Utama',
          actorNameSnapshot: 'Staf Kasir',
          soldAt: '2026-12-15T10:00:00.000Z',
          status: 'POSTED',
          currencyCode: 'IDR',
          totalAmount: '30000',
          itemCount: 2,
          items: [
            {
              id: 'item-1',
              productId: 'prod-1',
              inventoryId: 'inv-1',
              skuSnapshot: 'SIM-P01',
              nameSnapshot: 'Beras Pandan Wangi 5kg',
              unitSnapshot: 'sak',
              quantity: 2,
              unitPrice: '15000',
              lineTotal: '30000',
              movement: {
                id: 'mov-1',
                quantityDelta: -2,
                quantityBefore: 12,
                quantityAfter: 10,
                sequence: 1,
              },
            },
          ],
        },
        201,
      );
    });

    const user = userEvent.setup();
    mountPos();

    // Ensure admin sidebar is NOT rendered in standalone POS
    expect(
      screen.queryByRole('navigation', { name: 'Navigasi utama' }),
    ).not.toBeInTheDocument();

    // Product grid loads and out-of-stock item is disabled
    const berasCard = await screen.findByRole('button', {
      name: 'Tambah Beras Pandan Wangi 5kg ke keranjang',
    });
    const airCard = screen.getByRole('button', {
      name: 'Tambah Air Mineral 600ml ke keranjang',
    });
    expect(airCard).toBeDisabled();

    // Category filter works
    await user.click(screen.getByRole('tab', { name: /Sembako/i }));
    expect(
      screen.queryByRole('button', {
        name: 'Tambah Air Mineral 600ml ke keranjang',
      }),
    ).not.toBeInTheDocument();

    // Click product card to add 1 unit
    await user.click(berasCard);

    // Barcode / SKU scan adds 2nd unit
    const searchInput = screen.getByLabelText('Cari produk atau scan barcode');
    await user.type(searchInput, 'SIM-P01{Enter}');

    expect(
      screen.getByLabelText('Jumlah Beras Pandan Wangi 5kg'),
    ).toHaveTextContent('2');

    // Open payment modal -> Tunai -> Rp 100.000 -> Confirm (Kembalian Rp 70.000)
    await user.click(screen.getByRole('button', { name: /Lanjut Pembayaran/i }));
    await user.click(screen.getByRole('button', { name: /Tunai \(Cash\)/i }));
    await user.click(screen.getByRole('button', { name: 'Rp 100.000' }));

    expect(screen.getByText('Rp 70.000')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Konfirmasi Tunai' }),
    );

    await waitFor(() => {
      expect(screen.getByText('TZP-2026-0001')).toBeInTheDocument();
    });

    expect(postCalls).toHaveLength(1);
    expect(new Headers(postCalls[0]!.headers).get('Idempotency-Key')).toBeTruthy();
    expect(JSON.parse(String(postCalls[0]!.body))).toEqual({
      storeId: 'store-1',
      items: [{ productId: 'prod-1', quantity: 2 }],
      paymentMethod: 'CASH',
      cashPaid: '100000.00',
    });
  });

  it('blocks users without sale.create permission', () => {
    setupMockApi();
    mountPos({ ...org, permissions: ['sale.read'] });
    expect(
      screen.getByRole('heading', { name: 'Akses Kasir POS Tidak Tersedia' }),
    ).toBeVisible();
  });
});
