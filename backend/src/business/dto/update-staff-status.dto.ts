import { IsIn, IsString } from 'class-validator';

export class UpdateStaffStatusDto {
  @IsString()
  @IsIn(['ACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'SUSPENDED';
}
