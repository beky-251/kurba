import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';

@Injectable()
export class BusinessService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateBusinessDto) {
    const name = dto.name.trim();

    const slugBase =
      name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 130) || 'business';

    const slug = `${slugBase}-${randomBytes(4).toString('hex')}`;

    const cleanOptional = (value?: string): string | undefined => {
      const cleaned = value?.trim();
      return cleaned ? cleaned : undefined;
    };

    const phone = cleanOptional(dto.phone);
    const address = cleanOptional(dto.address);
    const city = cleanOptional(dto.city);

    const branchName = cleanOptional(dto.mainBranchName) ?? 'Main Branch';

    return this.prisma.$transaction(async (tx) => {
      const business = await tx.business.create({
        data: {
          name,
          slug,
          description: cleanOptional(dto.description),
          phone,
          email: cleanOptional(dto.email)?.toLowerCase(),
          address,
          city,
          defaultLanguage: dto.defaultLanguage ?? 'en',
          countryCode: 'ET',
          timezone: 'Africa/Addis_Ababa',
          status: 'DRAFT',
        },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          phone: true,
          email: true,
          address: true,
          city: true,
          countryCode: true,
          defaultLanguage: true,
          timezone: true,
          status: true,
          createdAt: true,
        },
      });

      await tx.businessMember.create({
        data: {
          businessId: business.id,
          userId,
          role: 'BUSINESS_OWNER',
          status: 'ACTIVE',
        },
      });

      const branch = await tx.branch.create({
        data: {
          businessId: business.id,
          name: branchName,
          slug: 'main',
          phone,
          address,
          city,
          isMain: true,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          slug: true,
          phone: true,
          address: true,
          city: true,
          isMain: true,
          isActive: true,
          createdAt: true,
        },
      });

      return {
        business,
        branch,
        membership: {
          role: 'BUSINESS_OWNER',
          status: 'ACTIVE',
        },
      };
    });
  }

  async updateForUser(
    userId: string,
    businessId: string,
    dto: UpdateBusinessDto,
  ) {
    const membership = await this.prisma.businessMember.findFirst({
      where: {
        userId,
        businessId,
        status: 'ACTIVE',
        role: {
          in: ['BUSINESS_OWNER', 'MANAGER'],
        },
        business: {
          status: {
            in: ['DRAFT', 'ACTIVE'],
          },
        },
      },
      select: {
        businessId: true,
      },
    });

    if (!membership) {
      throw new NotFoundException('Business not found.');
    }

    const data: {
      name?: string;
      description?: string | null;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      city?: string | null;
      defaultLanguage?: string;
    } = {};

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
    }

    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
    }

    if (dto.phone !== undefined) {
      data.phone = dto.phone.trim() || null;
    }

    if (dto.email !== undefined) {
      data.email = dto.email.trim().toLowerCase() || null;
    }

    if (dto.address !== undefined) {
      data.address = dto.address.trim() || null;
    }

    if (dto.city !== undefined) {
      data.city = dto.city.trim() || null;
    }

    if (dto.defaultLanguage !== undefined) {
      data.defaultLanguage = dto.defaultLanguage;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No business profile changes provided.');
    }

    return this.prisma.business.update({
      where: {
        id: membership.businessId,
      },
      data,
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        countryCode: true,
        defaultLanguage: true,
        timezone: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }
  async findAllForUser(userId: string) {
    const memberships = await this.prisma.businessMember.findMany({
      where: {
        userId,
        status: 'ACTIVE',
        business: {
          status: {
            in: ['DRAFT', 'ACTIVE'],
          },
        },
      },
      select: {
        role: true,
        status: true,
        business: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            phone: true,
            email: true,
            address: true,
            city: true,
            countryCode: true,
            defaultLanguage: true,
            timezone: true,
            status: true,
            createdAt: true,
            branches: {
              where: { isActive: true },
              select: {
                id: true,
                name: true,
                slug: true,
                isMain: true,
                isActive: true,
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return memberships.map((membership) => ({
      ...membership.business,
      membership: {
        role: membership.role,
        status: membership.status,
      },
    }));
  }

  async findOneForUser(userId: string, businessId: string) {
    const membership = await this.prisma.businessMember.findFirst({
      where: {
        userId,
        businessId,
        status: 'ACTIVE',
        business: {
          status: {
            in: ['DRAFT', 'ACTIVE'],
          },
        },
      },
      select: {
        role: true,
        status: true,
        business: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            phone: true,
            email: true,
            address: true,
            city: true,
            countryCode: true,
            defaultLanguage: true,
            timezone: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            branches: {
              where: { isActive: true },
              select: {
                id: true,
                name: true,
                slug: true,
                phone: true,
                address: true,
                city: true,
                isMain: true,
                isActive: true,
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    if (!membership) {
      throw new NotFoundException('Business not found.');
    }

    return {
      ...membership.business,
      membership: {
        role: membership.role,
        status: membership.status,
      },
    };
  }
}
