import { IsEmail, IsIn, IsString, MaxLength } from 'class-validator';

export class InviteStaffDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @IsIn(['MANAGER', 'CASHIER'])
  role!: 'MANAGER' | 'CASHIER';
}
