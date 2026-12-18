import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BranchController } from './branch.controller';
import { BranchService } from './branch.service';
import { BusinessController } from './business.controller';
import { BusinessService } from './business.service';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';
import { MerchantAccountsService } from './merchant-accounts.service';
import { MerchantAccountsController } from './merchant-accounts.controller';

@Module({
  imports: [AuthModule],
  controllers: [
    BusinessController,
    BranchController,
    StaffController,
    MerchantAccountsController,
  ],
  providers: [
    BusinessService,
    BranchService,
    StaffService,
    MerchantAccountsService,
  ],
  exports: [BusinessService, BranchService],
})
export class BusinessModule {}
