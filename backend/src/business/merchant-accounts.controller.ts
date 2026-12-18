import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateMerchantAccountDto } from './dto/create-merchant-account.dto';
import { UpdateMerchantAccountDto } from './dto/update-merchant-account.dto';
import { UpdateMerchantAccountStatusDto } from './dto/update-merchant-account-status.dto';
import { MerchantAccountsService } from './merchant-accounts.service';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
  };
}

@ApiTags('Merchant Accounts')
@ApiBearerAuth()
@Controller('businesses/:businessId/merchant-accounts')
@UseGuards(JwtAuthGuard)
export class MerchantAccountsController {
  constructor(
    private readonly merchantAccountsService: MerchantAccountsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List merchant accounts belonging to a business',
    description:
      'Available to active business owners, managers, and cashiers. Account numbers are always masked.',
  })
  async findAll(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.merchantAccountsService.findAllForUser(
      request.user.userId,
      businessId,
    );
  }

  @Post()
  @ApiOperation({
    summary: 'Register a merchant receiving account',
    description:
      'Available to business owners and managers. Account numbers are encrypted. New accounts remain pending until independently verified.',
  })
  async create(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateMerchantAccountDto,
  ) {
    return this.merchantAccountsService.createForUser(
      request.user.userId,
      businessId,
      dto,
    );
  }

  @Patch(':accountId')
  @ApiOperation({
    summary: 'Update merchant account details',
    description:
      'Business owners and managers can update the account name and branch assignment. Account numbers and verification status cannot be changed here.',
  })
  async update(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() dto: UpdateMerchantAccountDto,
  ) {
    return this.merchantAccountsService.updateForUser(
      request.user.userId,
      businessId,
      accountId,
      dto,
    );
  }

  @Patch(':accountId/status')
  @ApiOperation({
    summary: 'Change merchant account lifecycle status',
    description:
      'Business owners and managers can suspend or revoke accounts. Reactivation is allowed only for previously verified suspended accounts. Pending accounts cannot be manually activated.',
  })
  async updateStatus(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() dto: UpdateMerchantAccountStatusDto,
  ) {
    return this.merchantAccountsService.updateStatusForUser(
      request.user.userId,
      businessId,
      accountId,
      dto,
    );
  }
}
