import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  Length,
  Matches,
  IsIn,
  IsEmail,
  MaxLength,
  IsUUID,
  IsTimeZone,
} from 'class-validator';
export class OrganizationDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 100 })
  @IsString()
  @Length(1, 100)
  name!: string;
  @ApiProperty({
    type: String,
    minLength: 3,
    maxLength: 63,
    pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
  })
  @IsString()
  @Length(3, 63)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;
  @ApiProperty({ type: String, maxLength: 64 })
  @IsTimeZone()
  @MaxLength(64)
  timezone!: string;
  @ApiProperty({ enum: ['IDR', 'USD', 'SGD', 'MYR', 'EUR'] })
  @IsIn(['IDR', 'USD', 'SGD', 'MYR', 'EUR'])
  currencyCode!: string;
}
export class SwitchDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  organizationId!: string;
}
export class RoleDto {
  @ApiProperty({ enum: ['OWNER', 'MANAGER', 'STAFF'] })
  @IsIn(['OWNER', 'MANAGER', 'STAFF'])
  roleCode!: 'OWNER' | 'MANAGER' | 'STAFF';
}
export class InvitationDto extends RoleDto {
  @ApiProperty({ type: String, format: 'email', maxLength: 254 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;
}
export class AcceptDto {
  @ApiProperty({ type: String, pattern: '^[a-f0-9]{64}$', writeOnly: true })
  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  token!: string;
}
