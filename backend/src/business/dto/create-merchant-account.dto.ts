import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';

export class CreateMerchantAccountDto {
  @IsUUID()
  providerId!: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 200)
  accountName!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(4, 34)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9\s-]*[A-Za-z0-9]$/, {
    message: 'Account number contains unsupported characters.',
  })
  accountNumber!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;
}
