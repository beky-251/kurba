import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class ReviewMerchantAccountDto {
  @IsIn(['APPROVE', 'REJECT'])
  action!: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsIn([
    'OFFICIAL_PROVIDER_CHANNEL',
    'IN_PERSON_PROVIDER_VERIFICATION',
    'AUTHENTICATED_OFFICIAL_DOCUMENT',
  ])
  evidenceType?:
    | 'OFFICIAL_PROVIDER_CHANNEL'
    | 'IN_PERSON_PROVIDER_VERIFICATION'
    | 'AUTHENTICATED_OFFICIAL_DOCUMENT';

  @IsOptional()
  @IsString()
  @Matches(/^(?!.*\d{8})[A-Za-z0-9][A-Za-z0-9._:/-]{0,499}$/)
  @MaxLength(500)
  evidenceReference?: string;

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
