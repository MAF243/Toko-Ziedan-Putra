import { BadRequestException, ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import type { CreateSaleDto } from './sales.dto';

const Money = Prisma.Decimal.clone({ precision: 40 });
const maximum = new Money('9999999999999999.99');
export function normalizeSale(dto: CreateSaleDto) {
  const quantities = new Map<
    string,
    { productId: string; productUnitId?: string; quantity: number }
  >();
  let total = 0;
  for (const item of dto.items) {
    const productId = item.productId.toLowerCase();
    const productUnitId = item.productUnitId
      ? item.productUnitId.toLowerCase()
      : undefined;
    total += item.quantity;
    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      total > 1000000000
    )
      throw new BadRequestException();
    const key = `${productId}::${productUnitId ?? ''}`;
    const existing = quantities.get(key);
    quantities.set(key, {
      productId,
      ...(productUnitId ? { productUnitId } : {}),
      quantity: (existing?.quantity ?? 0) + item.quantity,
    });
  }
  if (!dto.items.length || dto.items.length > 50)
    throw new BadRequestException();
  return {
    storeId: dto.storeId.toLowerCase(),
    items: [...quantities.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, val]) => val),
    ...(dto.paymentMethod ? { paymentMethod: dto.paymentMethod } : {}),
    ...(dto.cashPaid !== undefined ? { cashPaid: dto.cashPaid } : {}),
  };
}
export function saleFingerprint(dto: ReturnType<typeof normalizeSale>) {
  return createHash('sha256').update(JSON.stringify(dto)).digest('hex');
}
export function calculateAmounts(lines: { quantity: number; price: string }[]) {
  const totals = lines.map(({ quantity, price }) => {
    if (
      !/^\d{1,16}(\.\d{1,2})?$/.test(price) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 1000000000
    )
      throw new BadRequestException();
    const amount = new Money(price).times(quantity);
    if (amount.gt(maximum)) throw new ConflictException();
    return amount;
  });
  const total = totals.reduce((sum, value) => sum.plus(value), new Money(0));
  if (total.gt(maximum)) throw new ConflictException();
  return {
    lineTotals: totals.map((v) => v.toFixed(2)),
    total: total.toFixed(2),
  };
}
