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
import { BusinessDirectoryQueryDto } from './dto/business-directory-query.dto';
import { UserDirectoryQueryDto } from './dto/user-directory-query.dto';
import { VerificationActivityQueryDto } from './dto/verification-activity-query.dto';
import { SubscriptionDirectoryQueryDto } from './dto/subscription-directory-query.dto';
import { PlanDirectoryQueryDto } from './dto/plan-directory-query.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { BillingPaymentDirectoryQueryDto } from './dto/billing-payment-directory-query.dto';
import { ReviewBillingPaymentDto } from './dto/review-billing-payment.dto';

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

  @Get('users')
  @ApiOperation({
    summary: 'Retrieve the paginated platform user directory',
    description:
      'Super-admin only. Returns safe user fields and business memberships.',
  })
  getUserDirectory(@Query() query: UserDirectoryQueryDto) {
    return this.adminService.getUserDirectory(query);
  }
  @Get('businesses')
  @ApiOperation({
    summary: 'Retrieve the paginated business directory',
    description:
      'Super-admin only. Returns safe business profile fields and aggregate counts.',
  })
  getBusinessDirectory(@Query() query: BusinessDirectoryQueryDto) {
    return this.adminService.getBusinessDirectory(query);
  }
  @Get('businesses/:businessId')
  @ApiOperation({
    summary: 'Retrieve safe details for one business',
    description:
      'Super-admin only. Returns business profile, branches, masked merchant accounts, and team memberships.',
  })
  getBusinessDetails(
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
  ) {
    return this.adminService.getBusinessDetails(businessId);
  }

  @Get('verification-activity')
  @ApiOperation({
    summary: 'Retrieve paginated verification activity',
    description:
      'Super-admin only. Read-only activity with safe account and provider details.',
  })
  getVerificationActivity(@Query() query: VerificationActivityQueryDto) {
    return this.adminService.getVerificationActivity(query);
  }

  @Get('subscriptions')
  @ApiOperation({
    summary: 'Retrieve the paginated platform subscription directory',
    description:
      'Super-admin only. Read-only subscription, business, plan, and payment count information.',
  })
  getSubscriptionDirectory(@Query() query: SubscriptionDirectoryQueryDto) {
    return this.adminService.getSubscriptionDirectory(query);
  }
  @Patch('plans/:planId')
  @ApiOperation({
    summary: 'Update subscription plan configuration',
    description:
      'Super-admin only. Updates plan settings and records an audit event transactionally.',
  })
  updatePlan(
    @Param('planId', new ParseUUIDPipe()) planId: string,
    @Body() dto: UpdatePlanDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.updatePlan(planId, request.user.userId, dto);
  }
  @Get('billing-payments')
  @ApiOperation({
    summary: 'Retrieve the paginated billing payment review directory',
    description:
      'Super-admin only. Returns safe payment and subscription details without submitted notes.',
  })
  getBillingPaymentDirectory(@Query() query: BillingPaymentDirectoryQueryDto) {
    return this.adminService.getBillingPaymentDirectory(query);
  }

  @Patch('billing-payments/:paymentId/review')
  @ApiOperation({
    summary: 'Confirm or reject a pending billing payment',
    description:
      'Super-admin only. Records the reviewer and audit event. Does not activate or modify the subscription.',
  })
  reviewBillingPayment(
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
    @Body() dto: ReviewBillingPaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.reviewBillingPayment(
      paymentId,
      request.user.userId,
      dto,
    );
  }
  @Get('plans')
  @ApiOperation({
    summary: 'Retrieve the paginated platform plan directory',
    description:
      'Super-admin only. Read-only plan pricing, limits, trial settings, and subscription counts.',
  })
  getPlanDirectory(@Query() query: PlanDirectoryQueryDto) {
    return this.adminService.getPlanDirectory(query);
  }
  @Get('providers')
  @ApiOperation({
    summary: 'Retrieve the platform provider directory',
    description:
      'Super-admin only. Returns registered providers and aggregate counts. Provider integrations are not configured by this directory.',
  })
  getProvidersDirectory() {
    return this.adminService.getProvidersDirectory();
  }
  @Get('dashboard-stats')
  @ApiOperation({
    summary: 'Retrieve aggregate platform dashboard statistics',
    description:
      'Read-only aggregate counts available to super administrators.',
  })
  getDashboardStats() {
    return this.adminService.getDashboardStats();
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
