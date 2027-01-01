export interface SaleSummary {
  id: string;
  reference: string;
  storeId: string;
  storeNameSnapshot: string;
  actorNameSnapshot: string;
  soldAt: string;
  status: 'POSTED';
  currencyCode: string;
  totalAmount: string;
  paymentMethod?: 'CASH' | 'NON_CASH';
  cashPaid?: string | null;
  changeAmount?: string | null;
  itemCount: number;
}
export interface SaleDetailData extends SaleSummary {
  items: {
    id: string;
    productId: string;
    inventoryId: string;
    skuSnapshot: string;
    nameSnapshot: string;
    unitSnapshot: string;
    quantity: number;
    soldQuantity?: number | null;
    conversionQty?: number;
    unitPrice: string;
    lineTotal: string;
    movement: {
      id: string;
      quantityDelta: number;
      quantityBefore: number;
      quantityAfter: number;
      sequence: number;
    };
  }[];
}
export interface CartUnitOption {
  id?: string;
  unitName: string;
  conversionQty: number;
  sellingPrice: string;
}
export interface CartLine {
  lineKey?: string;
  productId: string;
  productUnitId?: string;
  name: string;
  sku: string;
  unit: string;
  baseUnit?: string;
  conversionQty?: number;
  price: string;
  available: number;
  quantity: number;
  availableUnits?: CartUnitOption[];
}
export interface SaleIntent {
  key: string;
  body: {
    storeId: string;
    items: { productId: string; productUnitId?: string; quantity: number }[];
    paymentMethod?: 'CASH' | 'NON_CASH';
    cashPaid?: string;
  };
}
// Tab-memory only: the established source-security gate forbids persistent
// browser storage. Scope is authenticated user + tenant, independent of query
// cache clearing. No names, prices or credentials are retained here.
export const pendingIntents = new Map<string, SaleIntent>();
if (typeof window !== 'undefined')
  window.addEventListener('beforeunload', (event) => {
    if (!pendingIntents.size) return;
    event.preventDefault();
    event.returnValue = '';
  });
// Preview only; the server reads authoritative catalog prices on posting.
export function estimate(
  lines: Pick<CartLine, 'price' | 'quantity'>[],
): string {
  let cents = 0n;
  for (const line of lines) {
    if (
      !/^\d{1,16}(\.\d{1,2})?$/.test(line.price) ||
      !Number.isInteger(line.quantity) ||
      line.quantity < 1 ||
      line.quantity > 1000000000
    )
      return '—';
    const [whole, fraction = ''] = line.price.split('.');
    cents +=
      (BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'))) *
      BigInt(line.quantity);
  }
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}
export function createIntent(
  storeId: string,
  lines: CartLine[],
  payment?: { paymentMethod: 'CASH' | 'NON_CASH'; cashPaid: string },
): SaleIntent {
  return {
    key: crypto.randomUUID(),
    body: {
      storeId,
      items: lines.map(({ productId, productUnitId, quantity }) => ({
        productId,
        ...(productUnitId ? { productUnitId } : {}),
        quantity,
      })),
      ...(payment
        ? {
            paymentMethod: payment.paymentMethod,
            cashPaid: payment.cashPaid,
          }
        : {}),
    },
  };
}
