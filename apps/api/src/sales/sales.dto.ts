import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
export class SaleLineDto {
  @IsUUID() productId!: string;
  @IsOptional() @IsUUID() productUnitId?: string;
  @IsInt() @Min(1) @Max(1000000000) quantity!: number;
}
export class CreateSaleDto {
  @IsUUID() storeId!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SaleLineDto)
  items!: SaleLineDto[];
  @IsOptional()
  @IsIn(['CASH', 'NON_CASH'])
  paymentMethod?: 'CASH' | 'NON_CASH';
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,16}(\.\d{1,2})?$/)
  cashPaid?: string;
}
const integer = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d{1,6}$/.test(value)
    ? Number(value)
    : Number.NaN;
export class SaleListDto {
  @IsOptional() @Transform(integer) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Transform(integer) @IsInt() @Min(1) @Max(100) pageSize = 25;
  @IsOptional() @IsUUID() storeId?: string;
  @IsOptional() @IsISO8601({ strict: true }) from?: string;
  @IsOptional() @IsISO8601({ strict: true }) to?: string;
  @IsOptional() @IsString() @MaxLength(38) reference?: string;
}
