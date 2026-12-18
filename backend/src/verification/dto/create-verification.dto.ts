import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum VerificationRequestMethod {
  QR_SCAN = 'QR_SCAN',
  RECEIPT_SCAN = 'RECEIPT_SCAN',
  MANUAL_REFERENCE = 'MANUAL_REFERENCE',
}

export class CreateVerificationDto {
  @IsUUID()
  merchantAccountId!: string;

  @IsString()
  @IsNotEmpty()
  @Length(1, 255)
  submittedReference!: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedAmountMinor?: number;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency: string = 'ETB';

  @IsEnum(VerificationRequestMethod)
  method!: VerificationRequestMethod;
}