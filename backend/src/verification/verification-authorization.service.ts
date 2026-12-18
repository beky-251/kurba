import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class VerificationAuthorizationService {
  constructor(private readonly prisma: PrismaService) {}

  async authorizeRequest(
    userId: string,
    businessId: string,
    merchantAccountId: string,
    branchId?: string,
  ): Promise<void> {
    const membership = await this.prisma.businessMember.findFirst({
      where: {
        userId,
        businessId,
        status: 'ACTIVE',
        role: {
          in: ['BUSINESS_OWNER', 'MANAGER', 'CASHIER'],
        },
        user: {
          status: 'ACTIVE',
        },
        business: {
          status: 'ACTIVE',
        },
      },
      select: {
        id: true,
      },
    });

    if (!membership) {
      throw new ForbiddenException(
        'You do not have active permission to access this business.',
      );
    }

    const merchantAccount = await this.prisma.merchantAccount.findFirst({
      where: {
        id: merchantAccountId,
        businessId,
        status: 'ACTIVE',
        provider: {
          isActive: true,
        },
        OR: [
          { branchId: null },
          {
            branch: {
              is: {
                businessId,
              },
            },
          },
        ],
      },
      select: {
        id: true,
        branchId: true,
      },
    });

    if (!merchantAccount) {
      throw new NotFoundException(
        'The active merchant account was not found in this business.',
      );
    }

    if (branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: {
          id: branchId,
          businessId,
          isActive: true,
        },
        select: {
          id: true,
        },
      });

      if (!branch) {
        throw new NotFoundException(
          'The active branch was not found in this business.',
        );
      }

      if (
        merchantAccount.branchId !== null &&
        merchantAccount.branchId !== branchId
      ) {
        throw new ForbiddenException(
          'The merchant account does not belong to the selected branch.',
        );
      }
    } else if (merchantAccount.branchId !== null) {
      throw new ForbiddenException(
        'A branch must be specified when using a branch-specific merchant account.',
      );
    }
  }
}
