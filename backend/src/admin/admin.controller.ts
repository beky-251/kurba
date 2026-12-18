import {
  Body,
  Get,
  Query,
  Controller,
  Param,
  ParseUUIDPipe,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SuperAdminGuard } from '../auth/guards/super-admin.guard';
import { ReviewMerchantAccountDto } from './dto/review-merchant-account.dto';
import { MerchantAccountQueueQueryDto } from './dto/merchant-account-queue-query.dto';
import { AdminService } from './admin.service';
import { AuditLogQueryDto } from './dto/audit-log-query.dto';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    platformRole: string;
  };
}

@ApiTags('Administration')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, SuperAdminGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Patch('merchant-accounts/:accountId/review')
  @ApiOperation({
    summary: 'Approve or reject a merchant account verification',
  })
  reviewMerchantAccount(
    @Param('accountId', new ParseUUIDPipe()) accountId: string,
    @Body() dto: ReviewMerchantAccountDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.reviewMerchantAccount(
      accountId,
      request.user.userId,
      dto,
    );
  }

  @Get('merchant-accounts')
  @ApiOperation({
    summary: 'Retrieve paginated merchant accounts for verification review',
    description:
      'Super-admin only. Returns masked account identifiers and safe review metadata.',
  })
  getMerchantAccountQueue(@Query() query: MerchantAccountQueueQueryDto) {
    return this.adminService.getMerchantAccountQueue(query);
  }
  @Get('audit-logs')
  @ApiOperation({
    summary: 'Retrieve paginated audit logs',
    description: 'Read-only audit history available to super administrators.',
  })
  getAuditLogs(@Query() query: AuditLogQueryDto) {
    return this.adminService.getAuditLogs(query);
  }
}
