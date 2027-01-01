import type { Prisma } from '../generated/prisma/client';
const identity = {
  id: true,
  name: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;
export const storeSelect = {
  ...identity,
  code: true,
  address: true,
  timezone: true,
} satisfies Prisma.StoreSelect;
export const categorySelect = {
  ...identity,
  description: true,
} satisfies Prisma.CategorySelect;
export const supplierSelect = {
  ...identity,
  code: true,
  contactName: true,
  email: true,
  phone: true,
  address: true,
  defaultLeadTimeDays: true,
} satisfies Prisma.SupplierSelect;
export const productSelect = {
  ...identity,
  sku: true,
  description: true,
  categoryId: true,
  category: { select: { id: true, name: true } },
  sellingPrice: true,
  defaultCost: true,
  barcode: true,
  imageUrl: true,
  unit: true,
  packSize: true,
  minimumOrderQuantity: true,
  lowStockThreshold: true,
  unitPrices: {
    where: { isActive: true },
    orderBy: { conversionQty: 'asc' },
    select: {
      id: true,
      unitName: true,
      conversionQty: true,
      sellingPrice: true,
    },
  },
} satisfies Prisma.ProductSelect;
export const linkSelect = {
  id: true,
  productId: true,
  supplierId: true,
  supplier: { select: { id: true, name: true, isActive: true } },
  supplierSku: true,
  unitCost: true,
  leadTimeDays: true,
  minimumOrderQuantity: true,
  isPreferred: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProductSupplierSelect;
export const inventorySelect = {
  id: true,
  storeId: true,
  productId: true,
  quantityOnHand: true,
  updatedAt: true,
  store: { select: { id: true, name: true, code: true, isActive: true } },
  product: {
    select: {
      id: true,
      name: true,
      sku: true,
      unit: true,
      lowStockThreshold: true,
      isActive: true,
    },
  },
} satisfies Prisma.InventorySelect;
export const movementSelect = {
  id: true,
  saleItemId: true,
  inventoryId: true,
  storeId: true,
  productId: true,
  sequence: true,
  movementType: true,
  quantityDelta: true,
  quantityBefore: true,
  quantityAfter: true,
  reason: true,
  createdAt: true,
  createdByUserId: true,
  createdBy: { select: { id: true, displayName: true } },
  inventory: {
    select: {
      store: { select: { name: true } },
      product: { select: { name: true, sku: true } },
    },
  },
} satisfies Prisma.StockMovementSelect;
