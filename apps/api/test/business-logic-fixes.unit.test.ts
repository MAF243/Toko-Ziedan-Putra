import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import { CatalogService } from '../src/business/catalog.service';
import { ProductDto, RestockDto } from '../src/business/business.dto';
import { CreateSaleDto } from '../src/sales/sales.dto';
import { normalizeSale } from '../src/sales/sales.domain';

const storeId = 'a1234567-1234-4234-8234-123456789012';
const productId = 'b1234567-1234-4234-8234-123456789012';

describe('Business logic regression guards', () => {
  it('allows ProductDto without manual SKU or barcode so backend can auto-generate them', async () => {
    const dto = plainToInstance(ProductDto, {
      name: 'Teh Botol 350ml',
      categoryId: storeId,
      sellingPrice: '5000',
      unit: 'botol',
    });
    expect(await validate(dto)).toHaveLength(0);
  });
  it('validates product imageUrl strictly to safe raster data URLs and blocks SVG/XSS payloads', async () => {
    const validPng = plainToInstance(ProductDto, {
      name: 'Beras Pandan 1L',
      categoryId: storeId,
      sellingPrice: '15000',
      unit: 'liter',
      imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    });
    expect(await validate(validPng)).toHaveLength(0);

    const invalidSvg = plainToInstance(ProductDto, {
      name: 'SVG XSS',
      categoryId: storeId,
      sellingPrice: '15000',
      unit: 'pcs',
      imageUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
    });
    expect((await validate(invalidSvg)).length).toBeGreaterThan(0);

    const invalidHttp = plainToInstance(ProductDto, {
      name: 'External URL',
      categoryId: storeId,
      sellingPrice: '15000',
      unit: 'pcs',
      imageUrl: 'https://evil.example/tracker.png',
    });
    expect((await validate(invalidHttp)).length).toBeGreaterThan(0);
  });
  it('supports multi-unit selling conversions on ProductDto and distinct unit lines in normalizeSale', async () => {
    const unitId = 'c1234567-1234-4234-8234-123456789012';
    const dto = plainToInstance(ProductDto, {
      name: 'Rokok Sampoerna Mild',
      categoryId: storeId,
      sellingPrice: '2500',
      unit: 'batang',
      unitPrices: [
        { unitName: 'bungkus', conversionQty: 16, sellingPrice: '38000' },
        { unitName: 'slop', conversionQty: 160, sellingPrice: '370000' },
      ],
    });
    expect(await validate(dto)).toHaveLength(0);

    const invalidUnitDto = plainToInstance(ProductDto, {
      name: 'Rokok Invalid',
      categoryId: storeId,
      sellingPrice: '2500',
      unit: 'batang',
      unitPrices: [{ unitName: 'bungkus', conversionQty: 1, sellingPrice: '38000' }],
    });
    expect((await validate(invalidUnitDto)).length).toBeGreaterThan(0);

    const saleDto = plainToInstance(CreateSaleDto, {
      storeId,
      items: [
        { productId, quantity: 3 },
        { productId, productUnitId: unitId, quantity: 1 },
        { productId, productUnitId: unitId, quantity: 2 },
      ],
    });
    expect(await validate(saleDto)).toHaveLength(0);
    expect(normalizeSale(saleDto)).toEqual({
      storeId,
      items: [
        { productId, quantity: 3 },
        { productId, productUnitId: unitId, quantity: 3 },
      ],
    });
  });
  it('validates lowStockThreshold on ProductDto and RestockDto multi-unit conversion payload', async () => {
    const prodOk = plainToInstance(ProductDto, {
      name: 'Beras 1L',
      categoryId: storeId,
      sellingPrice: '15000',
      unit: 'liter',
      lowStockThreshold: 25,
    });
    expect(await validate(prodOk)).toHaveLength(0);

    const prodNeg = plainToInstance(ProductDto, {
      name: 'Beras Bad',
      categoryId: storeId,
      sellingPrice: '15000',
      unit: 'liter',
      lowStockThreshold: -1,
    });
    expect((await validate(prodNeg)).length).toBeGreaterThan(0);

    const restockOk = plainToInstance(RestockDto, {
      storeId,
      productId,
      purchaseQuantity: 10,
      notes: 'PO-2026-001',
    });
    expect(await validate(restockOk)).toHaveLength(0);

    const restockZero = plainToInstance(RestockDto, {
      storeId,
      productId,
      purchaseQuantity: 0,
    });
    expect((await validate(restockZero)).length).toBeGreaterThan(0);
  });
  it('accepts optional POS paymentMethod and cashPaid on CreateSaleDto and rejects invalid methods', async () => {
    const valid = plainToInstance(CreateSaleDto, {
      storeId,
      items: [{ productId, quantity: 1 }],
      paymentMethod: 'NON_CASH',
      cashPaid: '35000.00',
    });
    expect(await validate(valid)).toHaveLength(0);
    expect(normalizeSale(valid)).toEqual({
      storeId,
      items: [{ productId, quantity: 1 }],
      paymentMethod: 'NON_CASH',
      cashPaid: '35000.00',
    });

    const invalid = plainToInstance(CreateSaleDto, {
      storeId,
      items: [{ productId, quantity: 1 }],
      paymentMethod: 'CRYPTO',
    });
    expect((await validate(invalid)).length).toBeGreaterThan(0);
  });

  it('rejects zero selling price or defaultCost higher than sellingPrice in CatalogService', async () => {
    const service = new CatalogService({} as never);
    const ctx = {
      organizationId: 'org-1',
      userId: 'user-1',
      roleCode: 'OWNER',
      permissions: ['product.manage'],
    };

    await expect(
      service.createProduct(
        ctx as never,
        {
          name: 'Gratis',
          sku: 'FREE-01',
          categoryId: storeId,
          sellingPrice: '0',
          unit: 'pcs',
        } as never,
        'req-1',
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createProduct(
        ctx as never,
        {
          name: 'Rugi',
          sku: 'LOSS-01',
          categoryId: storeId,
          sellingPrice: '10000',
          defaultCost: '15000',
          unit: 'pcs',
        } as never,
        'req-2',
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
