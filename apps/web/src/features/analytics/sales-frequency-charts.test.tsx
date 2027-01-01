import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import {
  getTrafficLevel,
  SalesFrequencyCharts,
  type SalesAnalyticsResponse,
} from './sales-frequency-charts';

const ownerOrg: OrganizationContext = {
  id: 'org-tzp',
  slug: 'toko-ziedan-putra',
  name: 'Toko Ziedan Putra',
  roleCode: 'OWNER',
  currencyCode: 'IDR',
  timezone: 'Asia/Jakarta',
  permissions: ['sale.read', 'store.read', 'decision-support.read'],
};

const developerOrg: OrganizationContext = {
  ...ownerOrg,
  roleCode: 'DEVELOPER',
  permissions: [
    'sale.read',
    'store.read',
    'decision-support.read',
    'decision-support.configure',
  ],
};

const samplePayload: SalesAnalyticsResponse = {
  timezone: 'Asia/Jakarta',
  source: 'ALL',
  summary: {
    totalTransactions: 18,
    totalUnits: 4100,
    totalRevenue: 45200000,
    posTransactionCount: 18,
    historicalFactCount: 150,
    hourlyEligibleCount: 18,
    dateRange: { from: '2026-11-07', to: '2026-12-15' },
  },
  peaks: {
    busiestHour: {
      hour: 18,
      label: '18:00',
      rangeLabel: '18:00-18:59',
      transactions: 7,
      units: 24,
      sharePercent: 38.89,
    },
    busiestWeekday: {
      dayIndex: 6,
      dayName: 'Sabtu',
      transactions: 6,
      units: 850,
      revenue: 9200000,
      sharePercent: 20.73,
    },
    busiestWeekOfMonth: {
      weekOfMonth: 2,
      label: 'Minggu 2',
      dayRange: 'Tgl 8-14',
      transactions: 9,
      units: 1400,
      revenue: 15100000,
      sharePercent: 34.15,
    },
  },
  trends: {
    daily: [
      {
        key: '2026-12-14',
        label: '14 Des',
        transactions: 5,
        units: 120,
        revenue: 1450000,
      },
      {
        key: '2026-12-15',
        label: '15 Des',
        transactions: 3,
        units: 80,
        revenue: 980000,
      },
    ],
    weekly: [
      {
        key: '2026-W50',
        label: 'Mgg 50 (7 Des)',
        transactions: 12,
        units: 940,
        revenue: 10200000,
      },
    ],
    monthly: [
      {
        key: '2026-11',
        label: 'Nov 2026',
        transactions: 4,
        units: 2800,
        revenue: 31000000,
      },
      {
        key: '2026-12',
        label: 'Des 2026',
        transactions: 18,
        units: 1300,
        revenue: 14200000,
      },
    ],
  },
  frequency: {
    hourly: Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      rangeLabel: `${String(h).padStart(2, '0')}:00-${String(h).padStart(2, '0')}:59`,
      transactions: h === 18 ? 7 : h === 10 ? 4 : h === 8 ? 1 : 0,
      units: h === 18 ? 24 : h === 10 ? 12 : h === 8 ? 2 : 0,
      revenue: h === 18 ? 350000 : h === 10 ? 180000 : h === 8 ? 30000 : 0,
      sharePercent: h === 18 ? 58.3 : h === 10 ? 33.3 : h === 8 ? 8.3 : 0,
    })),
    weekday: [
      { dayIndex: 1, dayName: 'Senin', shortName: 'Sen', transactions: 1, units: 500, revenue: 5000000, sharePercent: 6 },
      { dayIndex: 2, dayName: 'Selasa', shortName: 'Sel', transactions: 3, units: 450, revenue: 4500000, sharePercent: 17 },
      { dayIndex: 3, dayName: 'Rabu', shortName: 'Rab', transactions: 2, units: 550, revenue: 5500000, sharePercent: 11 },
      { dayIndex: 4, dayName: 'Kamis', shortName: 'Kam', transactions: 2, units: 600, revenue: 6000000, sharePercent: 11 },
      { dayIndex: 5, dayName: 'Jumat', shortName: 'Jum', transactions: 3, units: 650, revenue: 6500000, sharePercent: 17 },
      { dayIndex: 6, dayName: 'Sabtu', shortName: 'Sab', transactions: 6, units: 850, revenue: 9200000, sharePercent: 33 },
      { dayIndex: 7, dayName: 'Minggu', shortName: 'Min', transactions: 1, units: 500, revenue: 5000000, sharePercent: 6 },
    ],
    weekOfMonth: [
      { weekOfMonth: 1, label: 'Minggu 1', dayRange: 'Tgl 1-7', transactions: 2, units: 700, revenue: 7000000, sharePercent: 11 },
      { weekOfMonth: 2, label: 'Minggu 2', dayRange: 'Tgl 8-14', transactions: 9, units: 1400, revenue: 15100000, sharePercent: 50 },
      { weekOfMonth: 3, label: 'Minggu 3', dayRange: 'Tgl 15-21', transactions: 4, units: 900, revenue: 9500000, sharePercent: 22 },
      { weekOfMonth: 4, label: 'Minggu 4', dayRange: 'Tgl 22-28', transactions: 2, units: 800, revenue: 8500000, sharePercent: 11 },
      { weekOfMonth: 5, label: 'Minggu 5', dayRange: 'Tgl 29-31', transactions: 1, units: 300, revenue: 3100000, sharePercent: 6 },
    ],
  },
  mlDataset: [
    {
      date: '2026-12-14',
      year: 2026,
      month: 12,
      dayOfMonth: 14,
      weekOfMonth: 2,
      dayOfWeek: 1,
      dayName: 'Senin',
      hour: 18,
      source: 'POS',
      transactions: 7,
      units: 24,
      revenue: 350000,
    },
  ],
};

function stubAnalyticsFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(JSON.stringify(samplePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('SalesFrequencyCharts (role separation & traffic-light colors)', () => {
  it('classifies traffic levels accurately into green (high), yellow (medium), red (low), and empty', () => {
    expect(getTrafficLevel(10, 10)).toBe('high');
    expect(getTrafficLevel(7, 10)).toBe('high');
    expect(getTrafficLevel(5, 10)).toBe('medium');
    expect(getTrafficLevel(3.5, 10)).toBe('medium');
    expect(getTrafficLevel(2, 10)).toBe('low');
    expect(getTrafficLevel(0, 10)).toBe('empty');
  });

  it('hides Data Science & ML controls from OWNER while showing charts and traffic-light legend', async () => {
    stubAnalyticsFetch();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SalesFrequencyCharts org={ownerOrg} showMlPreviewTable />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('18:00-18:59 WIB')).toBeInTheDocument();
    expect(screen.getByText('Puncak: Sabtu')).toBeInTheDocument();
    expect(screen.getByText('Puncak: Minggu 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Legenda indikator warna grafik')).toBeVisible();

    // ML / Data Science elements must NOT appear for OWNER
    expect(screen.queryByText(/Data Science & ML Ready/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Ekspor Dataset ML/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Pratinjau Fitur Dataset Temporal/i),
    ).not.toBeInTheDocument();

    // Daily -> Weekly -> Monthly tabs still work cleanly
    await user.click(screen.getByRole('tab', { name: 'Per Minggu' }));
    expect(screen.getAllByText('Mgg 50 (7 Des)').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('tab', { name: 'Per Bulan' }));
    expect(screen.getAllByText('Nov 2026').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Des 2026').length).toBeGreaterThan(0);
  });

  it('shows Data Science & ML export and feature preview table exclusively for DEVELOPER', async () => {
    stubAnalyticsFetch();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SalesFrequencyCharts org={developerOrg} showMlPreviewTable />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('18:00-18:59 WIB')).toBeInTheDocument();
    expect(screen.getByText(/Data Science & ML Ready/i)).toBeVisible();
    expect(
      screen.getByRole('button', { name: /Ekspor Dataset ML/i }),
    ).not.toBeDisabled();
    expect(
      screen.getByText(/Pratinjau Fitur Dataset Temporal/i),
    ).toBeVisible();
  });
});
