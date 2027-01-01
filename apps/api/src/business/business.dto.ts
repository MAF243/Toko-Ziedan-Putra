import { Transform, Type } from 'class-transformer';
import { PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  NotEquals,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const canonical = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const integerQuery = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d{1,6}$/.test(value)
    ? Number(value)
    : Number.NaN;
export class ListDto {
  @IsOptional() @Transform(integerQuery) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Transform(integerQuery) @IsInt() @Min(1) @Max(100) pageSize =
    25;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) search?: string;
  @IsOptional() @IsIn(['true', 'false']) active?: string;
}
export class ProductListDto extends ListDto {
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsIn(['name', 'sku', 'sellingPrice']) sortBy?:
    'name' | 'sku' | 'sellingPrice';
  @IsOptional() @IsIn(['asc', 'desc']) sortOrder?: 'asc' | 'desc';
}
export class InventoryListDto extends ListDto {
  @IsOptional() @IsUUID() storeId?: string;
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsIn(['zero', 'available']) stock?: 'zero' | 'available';
}
export class MovementListDto extends ListDto {
  @IsOptional() @IsUUID() storeId?: string;
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsISO8601({ strict: true }) from?: string;
  @IsOptional() @IsISO8601({ strict: true }) to?: string;
  @IsOptional()
  @IsIn(['OPENING', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'SALE_OUT'])
  movementType?: 'OPENING' | 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT' | 'SALE_OUT';
}
export class NamedDto {
  @Transform(trim) @IsString() @Length(1, 120) name!: string;
  @ValidateIf((_obj, value: unknown) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
export class StoreDto extends NamedDto {
  @Transform(canonical) @Matches(/^[A-Z0-9][A-Z0-9_-]{0,39}$/) code!: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) address?:
    string | null;
  @IsTimeZone() @MaxLength(64) timezone!: string;
}
export class StorePatchDto extends PartialType(StoreDto, {
  skipNullProperties: false,
}) {}
export class CategoryDto extends NamedDto {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) description?:
    string | null;
}
export class CategoryPatchDto extends PartialType(CategoryDto, {
  skipNullProperties: false,
}) {}
export class ProductUnitDto {
  @Transform(trim) @IsString() @Length(1, 24) unitName!: string;
  @IsInt() @Min(2) @Max(100000) conversionQty!: number;
  @IsString() @Matches(/^\d{1,16}(\.\d{1,2})?$/) sellingPrice!: string;
}
export class ProductDto extends CategoryDto {
  @IsOptional()
  @Transform(canonical)
  @Matches(/^[A-Z0-9][A-Z0-9_-]{0,63}$/)
  sku?: string;
  @IsUUID() categoryId!: string;
  @IsString() @Matches(/^\d{1,16}(\.\d{1,2})?$/) sellingPrice!: string;
  @IsOptional() @IsString() @Matches(/^\d{1,16}(\.\d{1,2})?$/) defaultCost?:
    string | null;
  @IsOptional() @Transform(trim) @IsString() @Length(1, 64) barcode?:
    string | null;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(262144)
  @Matches(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/, {
    message: 'Foto produk harus berformat JPG, PNG, atau WebP yang valid.',
  })
  imageUrl?: string | null;
  @Transform(trim) @IsString() @Length(1, 24) unit!: string;
  @ValidateIf((_obj, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(1000000000)
  packSize?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1000000000) minimumOrderQuantity?:
    number | null;
  @IsOptional() @IsInt() @Min(0) @Max(1000000) lowStockThreshold?: number;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ProductUnitDto)
  unitPrices?: ProductUnitDto[];
}
export class ProductPatchDto extends PartialType(ProductDto, {
  skipNullProperties: false,
}) {}
export class SupplierDto extends NamedDto {
  @IsOptional()
  @Transform(canonical)
  @Matches(/^[A-Z0-9][A-Z0-9_-]{0,39}$/)
  code?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) contactName?:
    string | null;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string | null;
  @IsOptional() @IsString() @Matches(/^[0-9+() .-]{3,40}$/) phone?:
    string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) address?:
    string | null;
  @IsInt() @Min(0) @Max(3650) defaultLeadTimeDays!: number;
}
export class SupplierPatchDto extends PartialType(SupplierDto, {
  skipNullProperties: false,
}) {}
export class ProductSupplierDto {
  @IsUUID() supplierId!: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(64) supplierSku?:
    string | null;
  @IsOptional() @IsString() @Matches(/^\d{1,16}(\.\d{1,2})?$/) unitCost?:
    string | null;
  @IsInt() @Min(0) @Max(3650) leadTimeDays!: number;
  @IsOptional() @IsInt() @Min(1) @Max(1000000000) minimumOrderQuantity?:
    number | null;
  @IsOptional() @IsBoolean() isPreferred?: boolean;
}
export class ProductSupplierPatchDto extends PartialType(ProductSupplierDto, {
  skipNullProperties: false,
}) {}
export class InventoryDto {
  @IsUUID() storeId!: string;
  @IsUUID() productId!: string;
}
export class AdjustmentDto {
  @IsUUID() inventoryId!: string;
  @IsIn(['OPENING', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT']) movementType!:
    'OPENING' | 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT';
  @IsInt()
  @Min(-1000000000)
  @Max(1000000000)
  @NotEquals(0)
  quantityDelta!: number;
  @Transform(trim) @IsString() @Length(1, 500) reason!: string;
}
export class RestockDto {
  @IsUUID() storeId!: string;
  @IsUUID() productId!: string;
  @IsOptional() @IsUUID() supplierId?: string | null;
  @IsOptional() @IsUUID() productUnitId?: string | null;
  @IsInt() @Min(1) @Max(1000000) purchaseQuantity!: number;
  @IsOptional() @IsString() @Matches(/^\d{1,16}(\.\d{1,2})?$/) unitCost?:
    string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200) notes?:
    string | null;
}
