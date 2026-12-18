import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';

@Injectable()
export class BranchService {
  constructor(private readonly prisma: PrismaService) {}

  private async requireMembership(
    userId: string,
    businessId: string,
    canManage = false,
  ) {
    const membership = await this.prisma.businessMember.findFirst({
      where: {
        userId,
        businessId,
        status: 'ACTIVE',
        ...(canManage
          ? { role: { in: ['BUSINESS_OWNER', 'MANAGER'] } }
          : { role: { in: ['BUSINESS_OWNER', 'MANAGER', 'CASHIER'] } }),
        business: {
          status: { in: ['DRAFT', 'ACTIVE'] },
        },
      },
      select: {
        businessId: true,
      },
    });

    if (!membership) {
      throw new NotFoundException('Business not found.');
    }

    return membership;
  }

  async findAllForUser(userId: string, businessId: string) {
    await this.requireMembership(userId, businessId);

    return this.prisma.branch.findMany({
      where: { businessId },
      select: {
        id: true,
        businessId: true,
        name: true,
        slug: true,
        phone: true,
        address: true,
        city: true,
        isMain: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [{ isMain: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async createForUser(
    userId: string,
    businessId: string,
    dto: CreateBranchDto,
  ) {
    await this.requireMembership(userId, businessId, true);

    const name = dto.name.trim();

    const slugBase =
      name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 130) || 'branch';

    const slug = `${slugBase}-${randomBytes(4).toString('hex')}`;

    const cleanOptional = (value?: string): string | null => {
      const cleaned = value?.trim();
      return cleaned || null;
    };

    return this.prisma.branch.create({
      data: {
        businessId,
        name,
        slug,
        phone: cleanOptional(dto.phone),
        address: cleanOptional(dto.address),
        city: cleanOptional(dto.city),
        isMain: false,
        isActive: true,
      },
      select: {
        id: true,
        businessId: true,
        name: true,
        slug: true,
        phone: true,
        address: true,
        city: true,
        isMain: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async updateForUser(
    userId: string,
    businessId: string,
    branchId: string,
    dto: UpdateBranchDto,
  ) {
    await this.requireMembership(userId, businessId, true);

    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, businessId },
      select: { id: true },
    });

    if (!branch) {
      throw new NotFoundException('Branch not found.');
    }

    const data: {
      name?: string;
      phone?: string | null;
      address?: string | null;
      city?: string | null;
    } = {};

    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.phone !== undefined) data.phone = dto.phone.trim() || null;
    if (dto.address !== undefined) data.address = dto.address.trim() || null;
    if (dto.city !== undefined) data.city = dto.city.trim() || null;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No branch changes provided.');
    }

    return this.prisma.branch.update({
      where: { id: branch.id },
      data,
      select: {
        id: true,
        businessId: true,
        name: true,
        slug: true,
        phone: true,
        address: true,
        city: true,
        isMain: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async updateStatusForUser(
    userId: string,
    businessId: string,
    branchId: string,
    isActive: boolean,
  ) {
    await this.requireMembership(userId, businessId, true);

    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, businessId },
      select: {
        id: true,
        businessId: true,
        name: true,
        slug: true,
        phone: true,
        address: true,
        city: true,
        isMain: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!branch) {
      throw new NotFoundException('Branch not found.');
    }

    if (branch.isMain && !isActive) {
      throw new BadRequestException('The main branch cannot be deactivated.');
    }

    if (branch.isActive === isActive) {
      return branch;
    }

    return this.prisma.branch.update({
      where: { id: branch.id },
      data: { isActive },
      select: {
        id: true,
        businessId: true,
        name: true,
        slug: true,
        phone: true,
        address: true,
        city: true,
        isMain: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }
}
