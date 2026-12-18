import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProvidersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const providers = await this.prisma.provider.findMany({
      where: {
        isActive: true,
      },
      orderBy: {
        name: 'asc',
      },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        countryCode: true,
        isActive: true,
      },
    });

    return providers.map((provider) => ({
      ...provider,
      integrationStatus: 'NOT_CONFIGURED',
      automatedVerificationAvailable: false,
    }));
  }
}
