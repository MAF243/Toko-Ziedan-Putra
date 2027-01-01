import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ConflictException } from '@nestjs/common';
import { Prisma } from '../src/generated/prisma/client';
import { businessError } from '../src/business/catalog.service';
import {
  AdjustmentDto,
  ProductPatchDto,
  ListDto,
} from '../src/business/business.dto';
describe('business contracts and PostgreSQL rejection handling', () => {
  it.each(['0', '1.01', '9007199254740993.99'])(
    'accepts exact monetary string %s',
    async (sellingPrice) =>
      expect(
        await validate(plainToInstance(ProductPatchDto, { sellingPrice })),
      ).toHaveLength(0),
  );
  it.each([1.2, '1e3', '-1', '1.234', 'NaN', '12345678901234567'])(
    'rejects malformed monetary value %s',
    async (sellingPrice) =>
      expect(
        (await validate(plainToInstance(ProductPatchDto, { sellingPrice })))
          .length,
      ).toBeGreaterThan(0),
  );
  it('rejects null for mandatory patch fields while allowing nullable costs', async () => {
    expect(
      (
        await validate(
          plainToInstance(ProductPatchDto, {
            isActive: null,
            packSize: null,
            name: null,
          }),
        )
      ).length,
    ).toBe(3);
    expect(
      await validate(plainToInstance(ProductPatchDto, { defaultCost: null })),
    ).toHaveLength(0);
  });
  it('rejects zero, fractional and out of range stock deltas', async () => {
    for (const quantityDelta of [0, 0.5, 1000000001])
      expect(
        (
          await validate(
            plainToInstance(AdjustmentDto, {
              inventoryId: 'f81d4fae-7dec-4f77-a765-00a0c91e6bf6',
              movementType: 'ADJUSTMENT_IN',
              quantityDelta,
              reason: 'Count',
            }),
          )
        ).length,
      ).toBeGreaterThan(0);
  });
  it('rejects malformed query integers and bounds', async () => {
    for (const pageSize of ['1e2', '0', '101', '25abc', ['25']])
      expect(
        (await validate(plainToInstance(ListDto, { pageSize }))).length,
      ).toBeGreaterThan(0);
  });
  it('maps proven adapter SQLSTATE 23514 to a business conflict', () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      'private database detail',
      {
        code: 'P2010',
        clientVersion: '7.10.0',
        meta: { driverAdapterError: { cause: { originalCode: '23514' } } },
      },
    );
    expect(() => businessError(error)).toThrow(ConflictException);
  });
  it('does not disguise unrelated database failures as business conflicts', () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      'private database detail',
      {
        code: 'P2010',
        clientVersion: '7.10.0',
        meta: { driverAdapterError: { cause: { originalCode: '08006' } } },
      },
    );
    expect(() => businessError(error)).toThrow(error);
  });
});
