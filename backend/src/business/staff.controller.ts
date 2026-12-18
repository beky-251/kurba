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
import { InviteStaffDto } from './dto/invite-staff.dto';
import { UpdateStaffRoleDto } from './dto/update-staff-role.dto';
import { UpdateStaffStatusDto } from './dto/update-staff-status.dto';
import { StaffService } from './staff.service';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    platformRole: string;
  };
}

@ApiTags('Staff')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard)
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Get('businesses/:businessId/staff')
  async findAll(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
  ) {
    return this.staffService.findAllForUser(request.user.userId, businessId);
  }

  @Post('businesses/:businessId/staff')
  @HttpCode(HttpStatus.CREATED)
  async invite(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Body() dto: InviteStaffDto,
  ) {
    return this.staffService.inviteForUser(
      request.user.userId,
      businessId,
      dto,
    );
  }

  @Patch('businesses/:businessId/staff/:membershipId/role')
  @HttpCode(HttpStatus.OK)
  async updateRole(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Param('membershipId', new ParseUUIDPipe()) membershipId: string,
    @Body() dto: UpdateStaffRoleDto,
  ) {
    return this.staffService.updateRoleForUser(
      request.user.userId,
      businessId,
      membershipId,
      dto,
    );
  }

  @Patch('businesses/:businessId/staff/:membershipId/status')
  @HttpCode(HttpStatus.OK)
  async updateStatus(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Param('membershipId', new ParseUUIDPipe()) membershipId: string,
    @Body() dto: UpdateStaffStatusDto,
  ) {
    return this.staffService.updateStatusForUser(
      request.user.userId,
      businessId,
      membershipId,
      dto.status,
    );
  }

  @Get('staff/invitations/me')
  async findMyInvitations(@Req() request: AuthenticatedRequest) {
    return this.staffService.findMyInvitations(request.user.userId);
  }

  @Post('staff/invitations/:membershipId/accept')
  @HttpCode(HttpStatus.OK)
  async acceptInvitation(
    @Req() request: AuthenticatedRequest,
    @Param('membershipId', new ParseUUIDPipe()) membershipId: string,
  ) {
    return this.staffService.acceptInvitation(
      request.user.userId,
      membershipId,
    );
  }
}
