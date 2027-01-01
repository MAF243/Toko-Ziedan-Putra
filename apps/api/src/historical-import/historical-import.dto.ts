import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  canonicalFields,
  type CanonicalField,
  type DataOrigin,
  type ImportGranularity,
} from './historical-import.contract';

export class ImportUploadDto {
  @IsUUID() storeId!: string;
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/u) sourceIdentifier!: string;
  @IsIn(['TRANSACTION_ITEM', 'DAILY_PRODUCT_AGGREGATE'])
  granularity!: ImportGranularity;
  @IsIn(['REAL', 'SYNTHETIC', 'UNKNOWN']) sourceType!: DataOrigin;
  @IsTimeZone() @MaxLength(64) timezone!: string;
  @IsOptional() @IsString() @Length(1, 100) sheetName?: string;
}
export class ImportAssignmentDto {
  @IsString() @Length(1, 4096) sourceHeader!: string;
  @ValidateIf((_object, value: unknown) => value !== null)
  @IsIn(canonicalFields)
  target!: CanonicalField | null;
  @ValidateIf((object: ImportAssignmentDto) => object.target === null)
  @IsString()
  @Length(1, 200)
  ignoreReason?: string;
}
export class ImportRevisionDto {
  @IsInt() @Min(0) @Max(1000) expectedRevision!: number;
}
export class ImportMappingDto extends ImportRevisionDto {
  @IsArray()
  @ArrayMaxSize(32)
  @ValidateNested({ each: true })
  @Type(() => ImportAssignmentDto)
  assignments!: ImportAssignmentDto[];
  @IsOptional() @IsString() @Length(1, 100) sheetName?: string;
}
const integer = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d{1,6}$/u.test(value)
    ? Number(value)
    : Number.NaN;
export class ImportPageDto {
  @IsOptional() @Transform(integer) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Transform(integer) @IsInt() @Min(1) @Max(50) pageSize = 20;
}
export class ImportListDto extends ImportPageDto {
  @IsOptional() @IsUUID() storeId?: string;
}
