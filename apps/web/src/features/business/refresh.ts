import type { QueryClient } from '@tanstack/react-query';

// Include live projections of changed catalog names/status, but never immutable
// sales snapshots, session state, another tenant, or the pending Sales intent.
export const catalogRefreshResources = {
  stores: ['stores', 'inventory', 'stock-movements'],
  categories: ['categories', 'products', 'product'],
  products: ['products', 'product', 'inventory', 'stock-movements'],
  suppliers: ['suppliers', 'products/'],
} as const;

export async function refreshBusinessQueries(
  client: QueryClient,
  organizationId: string,
  resources: readonly string[],
) {
  const filters = {
    queryKey: ['business', organizationId],
    predicate: (query: { queryKey: readonly unknown[] }) => {
      const resource = query.queryKey[2];
      return (
        typeof resource === 'string' &&
        resources.some((name) =>
          name.endsWith('/') ? resource.startsWith(name) : resource === name,
        )
      );
    },
  };
  // Invalidate alone reuses a pending first fetch with undefined data. Cancel
  // its retryer first: even a transport ignoring abort cannot publish its result.
  // Active reads restart with their existing filters/pages; inactive/disabled
  // reads stay invalidated until their next authorized mount/enable.
  await client.cancelQueries(filters);
  await client.invalidateQueries(filters, { throwOnError: true });
}
