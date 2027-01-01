import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
export interface BusinessRecord {
  id: string;
  name: string;
  isActive: boolean;
  [key: string]: unknown;
}
export interface Balance {
  id: string;
  storeId: string;
  productId: string;
  quantityOnHand: number;
  updatedAt: string;
  store: { name: string; code: string; isActive: boolean };
  product: {
    name: string;
    sku: string;
    unit: string;
    lowStockThreshold?: number;
    isActive: boolean;
  };
}
export interface Movement {
  id: string;
  movementType: string;
  sequence: number;
  quantityDelta: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  createdAt: string;
  createdBy: { displayName: string };
  inventory: {
    store: { name: string };
    product: { name: string; sku: string };
  };
}
export const tenantQueryKey = (
  orgId: string,
  resource: string,
  query: string,
) => ['business', orgId, resource, query] as const;
export function useBusinessList<T>(
  orgId: string,
  resource: string,
  query: URLSearchParams,
  enabled = true,
) {
  const suffix = query.toString();
  return useQuery({
    queryKey: tenantQueryKey(orgId, resource, suffix),
    queryFn: ({ signal }) =>
      api<Page<T>>(
        `/organizations/${orgId}/${resource}?${suffix}`,
        'GET',
        undefined,
        signal,
      ),
    enabled,
  });
}
export function stockPreview(current: number, raw: string) {
  if (!/^[+-]?\d{1,10}$/.test(raw)) return null;
  const delta = Number(raw),
    after = current + delta;
  return Number.isSafeInteger(delta) &&
    delta !== 0 &&
    Math.abs(delta) <= 1000000000 &&
    after >= 0 &&
    after <= 1000000000
    ? { delta, after }
    : null;
}
export function display(value: unknown): string {
  return value === null || value === undefined || value === ''
    ? '—'
    : String(value);
}
