import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class ReviewBillingPaymentDto {
  @IsIn(['CONFIRM', 'REJECT'])
  action!: 'CONFIRM' | 'REJECT';

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9_]+$/)
  @MaxLength(100)
  reasonCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
