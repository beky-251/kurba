import { IsIn, IsString } from 'class-validator';

export class UpdateStaffRoleDto {
  @IsString()
  @IsIn(['MANAGER', 'CASHIER'])
  role!: 'MANAGER' | 'CASHIER';
}
