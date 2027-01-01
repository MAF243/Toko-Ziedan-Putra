import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Organization } from '../auth/session';
import { resetCsrf } from '../../lib/api';
import { HistoricalImportDetail, HistoricalImportsPage } from './import-pages';
import { canManageImports, importKey, type Batch } from './data';

const org: Organization = {
  id: 'org-a',
  slug: 'alpha',
  name: 'Alpha',
  roleCode: 'DEVELOPER',
  permissions: ['historical-import.manage', 'decision-support.read', 'store.read'],
  timezone: 'Asia/Jakarta',
  currencyCode: 'IDR',
};
const freshBatch = (overrides: Partial<Batch> = {}): Batch => ({
  id: 'batch-a',
  storeId: 'store-a',
  storeName: 'Toko utama',
  sourceIdentifier: 'cashier-a',
  sourceType: 'SYNTHETIC',
  granularity: 'DAILY_PRODUCT_AGGREGATE',
  timezone: 'Asia/Jakarta',
  format: 'CSV',
  originalFilename: 'sample.csv',
  rawFileSha256: 'a'.repeat(64),
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  status: 'MAPPING_REQUIRED',
  headers: ['Date', 'SKU', 'Qty'],
  sheets: [],
  sheetName: null,
  mapping: [],
  mappingRevision: 0,
  validationRevision: 0,
  validRowCount: 0,
  invalidRowCount: 0,
  duplicateCount: 0,
  conflictCount: 0,
  fileReplay: false,
  issues: [],
  ...overrides,
});
const page = (items: unknown[], total = items.length) => ({
  items,
  total,
  page: 1,
  pageSize: 25,
});
function mount(path = '/app/alpha/historical-imports', context = org) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Outlet context={context} />}>
            <Route
              path="/app/:orgSlug/historical-imports"
              element={<HistoricalImportsPage />}
            />
            <Route
              path="/app/:orgSlug/historical-imports/:batchId"
              element={<HistoricalImportDetail />}
            />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
function stubServer(batch = freshBatch()) {
  const fetcher = vi.fn(
    async (url: unknown, options?: RequestInit): Promise<Response> => {
      const path = String(url);
      if (path.endsWith('/auth/csrf'))
        return Response.json({ csrfToken: 'synthetic-csrf' });
      if (path.includes('/stores?'))
        return Response.json(
          page([{ id: 'store-a', name: 'Toko utama', isActive: true }]),
        );
      if (path.includes('/preview?')) return Response.json(page([]));
      if (path.includes('/issues?')) return Response.json(page([]));
      if (options?.method === 'POST' || options?.method === 'PATCH')
        return Response.json(batch);
      if (path.includes('historical-imports?')) return Response.json(page([]));
      return Response.json(batch);
    },
  );
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
async function fillUpload(
  file = new File(['Date,SKU,Qty\n2026-01-01,COFFEE,2'], 'sample.csv', {
    type: 'text/csv',
  }),
) {
  await userEvent.click(screen.getByRole('button', { name: 'Unggah dataset' }));
  await waitFor(() =>
    expect(screen.getByLabelText('Toko sumber')).toBeEnabled(),
  );
  await userEvent.selectOptions(
    screen.getByLabelText('Toko sumber'),
    'store-a',
  );
  await userEvent.type(screen.getByLabelText(/Identitas sumber/), 'cashier-a');
  await userEvent.selectOptions(
    screen.getByLabelText(/Asal dataset/),
    'SYNTHETIC',
  );
  await userEvent.selectOptions(
    screen.getByLabelText(/Profil data/),
    'DAILY_PRODUCT_AGGREGATE',
  );
  const fileInput = screen.getByLabelText('Berkas dataset');
  await userEvent.upload(fileInput, file);
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetCsrf();
});

describe('historical import UI', () => {
  it.each(['MANAGER', 'STAFF'])(
    'denies %s before fetching any import or store data',
    (roleCode) => {
      const fetcher = stubServer();
      mount(undefined, { ...org, roleCode });
      expect(
        screen.getByRole('heading', { name: 'Akses tidak tersedia' }),
      ).toBeVisible();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );
  it.each(['DEVELOPER', 'OWNER'])(
    'permits %s with the backend permission',
    async (roleCode) => {
      stubServer();
      mount(undefined, { ...org, roleCode });
      expect(await screen.findByText('Belum ada dataset')).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'Unggah dataset' }),
      ).toBeEnabled();
      expect(canManageImports({ ...org, roleCode, permissions: [] })).toBe(
        false,
      );
    },
  );
  it('keeps tenant cache keys distinct', () => {
    expect(importKey('a', '/batch')).not.toEqual(importKey('b', '/batch'));
  });
  it('uploads multipart with CSRF and an idempotency key then opens mapping', async () => {
    const fetcher = stubServer();
    mount();
    await fillUpload();
    await userEvent.click(
      screen.getByRole('button', { name: 'Unggah dan periksa berkas' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Pemetaan kolom' }),
    ).toBeVisible();
    const upload = fetcher.mock.calls.find(
      ([url, options]) =>
        String(url).endsWith('/historical-imports') &&
        options?.method === 'POST',
    );
    expect(upload).toBeDefined();
    const options = upload![1]!;
    expect(options.body).toBeInstanceOf(FormData);
    expect((options.body as FormData).get('storeId')).toBe('store-a');
    expect((options.body as FormData).get('sourceType')).toBe('SYNTHETIC');
    const headers = options.headers as Record<string, string>;
    expect(headers['X-CSRF-Token']).toBe('synthetic-csrf');
    expect(headers['Idempotency-Key']).toMatch(/^[a-f0-9-]{36}$/);
    expect(headers['Content-Type']).toBeUndefined();
    expect(
      screen.queryByRole('button', { name: /konfirmasi impor/i }),
    ).not.toBeInTheDocument();
  });
  it('rejects an unsupported file before sending multipart bytes', async () => {
    const fetcher = stubServer();
    mount();
    await fillUpload(new File(['not a workbook'], 'sample.exe'));
    await userEvent.click(
      screen.getByRole('button', { name: 'Unggah dan periksa berkas' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('CSV atau XLSX');
    expect(
      fetcher.mock.calls.some(([, options]) => options?.method === 'POST'),
    ).toBe(false);
  });
  it('saves explicit mapping with the revision and prevents validation of unsaved edits', async () => {
    const fetcher = stubServer();
    mount('/app/alpha/historical-imports/batch-a');
    await screen.findByRole('heading', { name: 'Pemetaan kolom' });
    await userEvent.selectOptions(
      screen.getByLabelText('Bidang untuk Date'),
      'sales_date',
    );
    await userEvent.selectOptions(
      screen.getByLabelText('Bidang untuk SKU'),
      'product_sku',
    );
    await userEvent.selectOptions(
      screen.getByLabelText('Bidang untuk Qty'),
      'quantity',
    );
    expect(
      screen.getByRole('button', { name: 'Validasi dataset' }),
    ).toBeDisabled();
    await userEvent.click(
      screen.getByRole('button', { name: 'Simpan pemetaan' }),
    );
    await waitFor(() =>
      expect(
        fetcher.mock.calls.some(
          ([url, options]) =>
            String(url).endsWith('/mapping') && options?.method === 'PATCH',
        ),
      ).toBe(true),
    );
    const call = fetcher.mock.calls.find(
      ([url, options]) =>
        String(url).endsWith('/mapping') && options?.method === 'PATCH',
    )!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({
      expectedRevision: 0,
      assignments: [
        { sourceHeader: 'Date', target: 'sales_date' },
        { sourceHeader: 'SKU', target: 'product_sku' },
        { sourceHeader: 'Qty', target: 'quantity' },
      ],
    });
  });
  it('shows expiry metadata without requesting preview or permitting mapping', async () => {
    const fetcher = stubServer(
      freshBatch({
        status: 'EXPIRED',
        mappingRevision: 1,
        validationRevision: 1,
      }),
    );
    mount('/app/alpha/historical-imports/batch-a');
    expect(
      await screen.findByText(
        'Batch kedaluwarsa. Unggah ulang berkas untuk memulai pratinjau baru.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Simpan pemetaan' }),
    ).not.toBeInTheDocument();
    expect(
      fetcher.mock.calls.some(([url]) => String(url).includes('/preview')),
    ).toBe(false);
  });
  it('renders untrusted source labels inertly and does not show stale preview', async () => {
    const fetcher = stubServer(
      freshBatch({
        originalFilename: '<script>private()</script>.csv',
        status: 'INVALID',
        mappingRevision: 2,
        validationRevision: 1,
      }),
    );
    mount('/app/alpha/historical-imports/batch-a');
    expect(
      await screen.findByRole('heading', {
        name: '<script>private()</script>.csv',
      }),
    ).toBeVisible();
    expect(document.querySelector('script')).toBeNull();
    expect(
      fetcher.mock.calls.some(([url]) => String(url).includes('/preview')),
    ).toBe(false);
  });
  it('requires explicit XLSX worksheet selection and sends no guessed mapping', async () => {
    const fetcher = stubServer(
      freshBatch({
        format: 'XLSX',
        headers: [],
        sheets: ['January', 'February'],
      }),
    );
    mount('/app/alpha/historical-imports/batch-a');
    await userEvent.selectOptions(
      await screen.findByLabelText('Lembar kerja'),
      'February',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Gunakan lembar kerja' }),
    );
    await waitFor(() =>
      expect(
        fetcher.mock.calls.some(
          ([url, options]) =>
            String(url).endsWith('/mapping') && options?.method === 'PATCH',
        ),
      ).toBe(true),
    );
    const call = fetcher.mock.calls.find(
      ([url, options]) =>
        String(url).endsWith('/mapping') && options?.method === 'PATCH',
    )!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({
      expectedRevision: 0,
      sheetName: 'February',
      assignments: [],
    });
  });

  it('confirms reviewed dataset and saves accepted analytical facts', async () => {
    const fetcher = stubServer({
      ...freshBatch({
        status: 'PREVIEW_READY',
        mappingRevision: 1,
        validationRevision: 1,
        validRowCount: 5,
        invalidRowCount: 0,
      }),
    });
    mount('/app/alpha/historical-imports/batch-a');
    expect(
      await screen.findByRole('heading', { name: 'Pratinjau hasil validasi' }),
    ).toBeVisible();
    const confirmButton = await screen.findByRole('button', {
      name: 'Konfirmasi Impor',
    });
    expect(confirmButton).toBeEnabled();
    await userEvent.click(confirmButton);
    const confirmCall = fetcher.mock.calls.find(
      ([url, options]) =>
        String(url).endsWith('/historical-imports/batch-a/confirm') &&
        options?.method === 'POST',
    );
    expect(confirmCall).toBeDefined();
  });

  it('hides raw server diagnostics and offers a safe retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { code: 'IMPORT_INVALID_FILE', message: '/private/raw/SECRET' },
          { status: 500 },
        ),
      ),
    );
    mount('/app/alpha/historical-imports/batch-a');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Berkas tidak dapat dibaca',
    );
    expect(screen.queryByText(/SECRET/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Muat ulang dataset' }),
    ).toBeEnabled();
  });
});
