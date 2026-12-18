import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BranchController } from './branch.controller';
import { BranchService } from './branch.service';
import { BusinessController } from './business.controller';
import { BusinessService } from './business.service';

@Module({
  imports: [AuthModule],
  controllers: [BusinessController, BranchController],
  providers: [BusinessService, BranchService],
  exports: [BusinessService, BranchService],
})
export class BusinessModule {}
