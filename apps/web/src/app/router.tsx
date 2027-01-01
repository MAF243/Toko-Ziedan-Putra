import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthPage } from '../features/auth/auth-page';
import { Protected } from '../features/auth/session';
import { Shell } from './shell';

const Onboarding = lazy(() =>
  import('../features/organization/onboarding').then((m) => ({
    default: m.Onboarding,
  })),
);
const Dashboard = lazy(() =>
  import('../features/dashboard/dashboard').then((m) => ({
    default: m.Dashboard,
  })),
);

const CatalogPage = lazy(() =>
  import('../features/business/catalog-page').then((m) => ({
    default: m.CatalogPage,
  })),
);
const InventoryPage = lazy(() =>
  import('../features/business/inventory-page').then((m) => ({
    default: m.InventoryPage,
  })),
);
const MovementsPage = lazy(() =>
  import('../features/business/movements-page').then((m) => ({
    default: m.MovementsPage,
  })),
);
const ProductDetail = lazy(() =>
  import('../features/business/product-detail').then((m) => ({
    default: m.ProductDetail,
  })),
);
const SalesPage = lazy(() =>
  import('../features/sales/sales-pages').then((m) => ({
    default: m.SalesPage,
  })),
);
const SaleDetail = lazy(() =>
  import('../features/sales/sales-pages').then((m) => ({
    default: m.SaleDetail,
  })),
);
const PosPage = lazy(() =>
  import('../features/pos/pos-page').then((m) => ({
    default: m.PosPage,
  })),
);
const HistoricalImportsPage = lazy(() =>
  import('../features/historical-import/import-pages').then((m) => ({
    default: m.HistoricalImportsPage,
  })),
);
const HistoricalImportDetail = lazy(() =>
  import('../features/historical-import/import-pages').then((m) => ({
    default: m.HistoricalImportDetail,
  })),
);
const DecisionSupportPage = lazy(() =>
  import('../features/decision-support/decision-support-page').then((m) => ({
    default: m.DecisionSupportPage,
  })),
);
const AnalyticsPage = lazy(() =>
  import('../features/analytics/analytics-page').then((m) => ({
    default: m.AnalyticsPage,
  })),
);
const OrganizationSettings = lazy(() =>
  import('../features/organization/settings').then((m) => ({
    default: m.OrganizationSettings,
  })),
);
const MemberSettings = lazy(() =>
  import('../features/organization/settings').then((m) => ({
    default: m.MemberSettings,
  })),
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      className="min-h-[40vh] flex flex-col items-center justify-center p-8 text-slate-500"
    >
      <div className="w-7 h-7 border-2 border-[#00897b] border-t-transparent rounded-full animate-spin mb-3" />
      <p className="text-xs font-semibold">Memuat halaman...</p>
    </div>
  );
}

function RedirectLegacySaleNew() {
  const { orgSlug } = useParams();
  return (
    <Navigate to={orgSlug ? `/pos/${orgSlug}` : '/onboarding'} replace />
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<Navigate to="/login" replace />} />
        <Route element={<Protected />}>
          <Route path="/onboarding" element={<Onboarding />} />
          {/* Standalone Fullscreen POS Terminal (Terpisah dari Sidebar Dashboard Admin) */}
          <Route path="/pos/:orgSlug" element={<PosPage />} />
          <Route path="/app/:orgSlug" element={<Shell />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="products" element={<CatalogPage kind="products" />} />
            <Route path="products/:productId" element={<ProductDetail />} />
            <Route
              path="categories"
              element={<CatalogPage kind="categories" />}
            />
            <Route
              path="suppliers"
              element={<CatalogPage kind="suppliers" />}
            />
            <Route
              path="settings/stores"
              element={<CatalogPage kind="stores" />}
            />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="sales" element={<SalesPage />} />
            <Route path="sales/new" element={<RedirectLegacySaleNew />} />
            <Route path="sales/:saleId" element={<SaleDetail />} />
            <Route
              path="historical-imports"
              element={<HistoricalImportsPage />}
            />
            <Route
              path="historical-imports/:batchId"
              element={<HistoricalImportDetail />}
            />
            <Route path="decision-support" element={<DecisionSupportPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route
              path="forecasting"
              element={<Navigate to="../dashboard" replace />}
            />
            <Route
              path="diagnosa"
              element={<Navigate to="../dashboard" replace />}
            />
            <Route path="inventory/movements" element={<MovementsPage />} />
            <Route
              path="settings/organization"
              element={<OrganizationSettings />}
            />
            <Route path="settings/members" element={<MemberSettings />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/onboarding" replace />} />
      </Routes>
    </Suspense>
  );
}
