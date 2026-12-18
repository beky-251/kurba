import { IsIn } from 'class-validator';

export class UpdateMerchantAccountStatusDto {
  @IsIn(['SUSPEND', 'REACTIVATE', 'REVOKE'])
  action!: 'SUSPEND' | 'REACTIVATE' | 'REVOKE';
}
