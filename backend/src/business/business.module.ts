import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BranchController } from './branch.controller';
import { BranchService } from './branch.service';
import { BusinessController } from './business.controller';
import { BusinessService } from './business.service';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';

@Module({
  imports: [AuthModule],
  controllers: [BusinessController, BranchController, StaffController],
  providers: [BusinessService, BranchService, StaffService],
  exports: [BusinessService, BranchService],
})
export class BusinessModule {}
