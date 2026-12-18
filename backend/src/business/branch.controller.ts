import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BranchService } from './branch.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';
import { UpdateBranchStatusDto } from './dto/update-branch-status.dto';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    platformRole: string;
  };
}

@ApiTags('Branches')
@ApiBearerAuth()
@Controller('businesses/:businessId/branches')
@UseGuards(JwtAuthGuard)
export class BranchController {
  constructor(private readonly branchService: BranchService) {}

  @Get()
  async findAll(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
  ) {
    return this.branchService.findAllForUser(request.user.userId, businessId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Body() dto: CreateBranchDto,
  ) {
    return this.branchService.createForUser(
      request.user.userId,
      businessId,
      dto,
    );
  }

  @Patch(':branchId')
  @HttpCode(HttpStatus.OK)
  async update(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Param('branchId', new ParseUUIDPipe()) branchId: string,
    @Body() dto: UpdateBranchDto,
  ) {
    return this.branchService.updateForUser(
      request.user.userId,
      businessId,
      branchId,
      dto,
    );
  }

  @Patch(':branchId/status')
  @HttpCode(HttpStatus.OK)
  async updateStatus(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Param('branchId', new ParseUUIDPipe()) branchId: string,
    @Body() dto: UpdateBranchStatusDto,
  ) {
    return this.branchService.updateStatusForUser(
      request.user.userId,
      businessId,
      branchId,
      dto.isActive,
    );
  }
}
