import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BusinessService } from './business.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    platformRole: string;
  };
}

@ApiTags('Businesses')
@ApiBearerAuth()
@Controller('businesses')
@UseGuards(JwtAuthGuard)
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateBusinessDto,
  ) {
    return this.businessService.create(request.user.userId, dto);
  }

  @Get()
  async findAll(@Req() request: AuthenticatedRequest) {
    return this.businessService.findAllForUser(request.user.userId);
  }

  @Patch(':businessId')
  @HttpCode(HttpStatus.OK)
  async update(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Body() dto: UpdateBusinessDto,
  ) {
    return this.businessService.updateForUser(
      request.user.userId,
      businessId,
      dto,
    );
  }
  @Get(':businessId')
  async findOne(
    @Req() request: AuthenticatedRequest,
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
  ) {
    return this.businessService.findOneForUser(request.user.userId, businessId);
  }
}
