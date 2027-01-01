import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  calculateAmounts,
  normalizeSale,
  saleFingerprint,
} from '../src/sales/sales.domain';
import { CreateSaleDto, SaleListDto } from '../src/sales/sales.dto';
const storeId = 'a1234567-1234-4234-8234-123456789012';
const productId = 'b1234567-1234-4234-8234-123456789012';
describe('Sales exact money and normalized intent', () => {
  it('calculates the frozen decimal example exactly', () => {
    expect(
      calculateAmounts([
        { quantity: 3, price: '12.34' },
        { quantity: 2, price: '5.67' },
      ]),
    ).toEqual({ lineTotals: ['37.02', '11.34'], total: '48.36' });
  });
  it('preserves values above JavaScript safe integer precision', () => {
    expect(
      calculateAmounts([{ quantity: 1, price: '9999999999999999.99' }]).total,
    ).toBe('9999999999999999.99');
  });
  it('rejects line overflow and aggregate overflow', () => {
    expect(() =>
      calculateAmounts([{ quantity: 2, price: '9999999999999999.99' }]),
    ).toThrow();
    expect(() =>
      calculateAmounts([
        { quantity: 1, price: '9999999999999999.99' },
        { quantity: 1, price: '0.01' },
      ]),
    ).toThrow();
  });
  it('accepts zero price without rounding or drift', () => {
    expect(
      calculateAmounts([
        { quantity: 1000000000, price: '0.00' },
        { quantity: 3, price: '0.10' },
      ]).total,
    ).toBe('0.30');
  });
  it.each(['-1.00', '1.234', '1e3', 'NaN', 'Infinity'])(
    'rejects invalid price %s',
    (price) => {
      expect(() => calculateAmounts([{ quantity: 1, price }])).toThrow();
    },
  );
  it('aggregates duplicates and canonicalizes UUID case/order', () => {
    const a = normalizeSale({
      storeId,
      items: [
        { productId: productId.toUpperCase(), quantity: 1 },
        { productId, quantity: 2 },
      ],
    });
    const b = normalizeSale({
      storeId: storeId.toUpperCase(),
      items: [{ productId, quantity: 3 }],
    });
    expect(a).toEqual(b);
    expect(saleFingerprint(a)).toBe(saleFingerprint(b));
    expect(saleFingerprint(a)).not.toBe(
      saleFingerprint(
        normalizeSale({ storeId, items: [{ productId, quantity: 4 }] }),
      ),
    );
  });
  it('rejects empty, excessive and fractional quantities', () => {
    for (const quantity of [0, -1, 1.5, Number.NaN, 1000000001])
      expect(() =>
        normalizeSale({ storeId, items: [{ productId, quantity }] }),
      ).toThrow();
    expect(() => normalizeSale({ storeId, items: [] })).toThrow();
    expect(() =>
      normalizeSale({
        storeId,
        items: Array.from({ length: 51 }, () => ({ productId, quantity: 1 })),
      }),
    ).toThrow();
    expect(() =>
      normalizeSale({
        storeId,
        items: [
          { productId, quantity: 1000000000 },
          { productId, quantity: 1 },
        ],
      }),
    ).toThrow();
  });
  it('rejects client prices and foreign properties in nested DTOs', async () => {
    const dto = plainToInstance(CreateSaleDto, {
      storeId,
      items: [{ productId, quantity: 1, unitPrice: '0.01' }],
    });
    expect(
      await validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).not.toHaveLength(0);
  });
  it('rejects unbounded list pagination and non-UUID stores', async () => {
    for (const input of [
      { pageSize: 101 },
      { page: 0 },
      { storeId: 'foreign' },
    ])
      expect(
        await validate(plainToInstance(SaleListDto, input)),
      ).not.toHaveLength(0);
  });
});
