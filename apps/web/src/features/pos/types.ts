import type { BusinessRecord } from '../business/data';

export interface PosProductUnit {
  id: string;
  unitName: string;
  conversionQty: number;
  sellingPrice: string;
}

export interface PosProduct extends BusinessRecord {
  sku: string;
  barcode?: string | null;
  imageUrl?: string | null;
  unit: string;
  lowStockThreshold?: number;
  sellingPrice: string;
  categoryId?: string | null;
  category?: { id: string; name: string } | null;
  unitPrices?: PosProductUnit[];
}

export interface PosCategory extends BusinessRecord {
  description?: string | null;
}

export interface PosStore extends BusinessRecord {
  code?: string;
  address?: string | null;
}

export type PosPaymentMethod = 'CASH' | 'NON_CASH';

export function formatRupiah(value: number | string): string {
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return 'Rp 0';
  return 'Rp ' + Math.round(num).toLocaleString('id-ID');
}

export function roleDisplayLabel(roleCode: string): string {
  switch (roleCode) {
    case 'DEVELOPER':
      return 'Developer';
    case 'OWNER':
      return 'Pemilik';
    case 'MANAGER':
      return 'Manajer';
    default:
      return 'Staf Kasir';
  }
}
