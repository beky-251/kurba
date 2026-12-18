import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EncryptionService } from '../common/encryption.service';
import { CreateMerchantAccountDto } from './dto/create-merchant-account.dto';
import { UpdateMerchantAccountDto } from './dto/update-merchant-account.dto';
import { UpdateMerchantAccountStatusDto } from './dto/update-merchant-account-status.dto';

const merchantAccountSelect = {
  id: true,
  businessId: true,
  branchId: true,
  providerId: true,
  accountName: true,
  maskedAccountNumber: true,
  currency: true,
  status: true,
  isDefault: true,
  verifiedAt: true,
  createdAt: true,
  updatedAt: true,
  provider: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
  branch: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

@Injectable()
export class MerchantAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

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

  private async validateBranch(
    businessId: string,
    branchId?: string | null,
  ): Promise<void> {
    if (!branchId) return;

    const branch = await this.prisma.branch.findFirst({
      where: {
        id: branchId,
        businessId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!branch) {
      throw new BadRequestException(
        'The selected branch is unavailable for this business.',
      );
    }
  }

  async findAllForUser(userId: string, businessId: string) {
    await this.requireMembership(userId, businessId);

    return this.prisma.merchantAccount.findMany({
      where: { businessId },
      select: merchantAccountSelect,
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  async createForUser(
    userId: string,
    businessId: string,
    dto: CreateMerchantAccountDto,
  ) {
    await this.requireMembership(userId, businessId, true);

    const provider = await this.prisma.provider.findFirst({
      where: {
        id: dto.providerId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!provider) {
      throw new BadRequestException('The selected provider is unavailable.');
    }

    await this.validateBranch(businessId, dto.branchId);

    const normalizedAccountNumber = dto.accountNumber.replace(/[\s-]/g, '');

    if (
      normalizedAccountNumber.length < 4 ||
      normalizedAccountNumber.length > 34
    ) {
      throw new BadRequestException('The account number length is invalid.');
    }

    return this.prisma.merchantAccount.create({
      data: {
        businessId,
        branchId: dto.branchId ?? null,
        providerId: provider.id,
        accountName: dto.accountName.trim(),
        encryptedAccountNumber: new Uint8Array(
          this.encryption.encrypt(normalizedAccountNumber),
        ),
        maskedAccountNumber: this.encryption.mask(normalizedAccountNumber),
        currency: dto.currency ?? 'ETB',
        status: 'PENDING',
        isDefault: false,
        verifiedAt: null,
        providerConnectionId: null,
      },
      select: merchantAccountSelect,
    });
  }

  async updateForUser(
    userId: string,
    businessId: string,
    accountId: string,
    dto: UpdateMerchantAccountDto,
  ) {
    await this.requireMembership(userId, businessId, true);

    const account = await this.prisma.merchantAccount.findFirst({
      where: {
        id: accountId,
        businessId,
      },
      select: { id: true },
    });

    if (!account) {
      throw new NotFoundException('Merchant account not found.');
    }

    if (dto.branchId !== undefined) {
      await this.validateBranch(businessId, dto.branchId);
    }

    const data: {
      accountName?: string;
      branchId?: string | null;
    } = {};

    if (dto.accountName !== undefined) {
      data.accountName = dto.accountName.trim();
    }

    if (dto.branchId !== undefined) {
      data.branchId = dto.branchId;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'No merchant account changes were provided.',
      );
    }

    return this.prisma.merchantAccount.update({
      where: { id: account.id },
      data,
      select: merchantAccountSelect,
    });
  }

  async updateStatusForUser(
    userId: string,
    businessId: string,
    accountId: string,
    dto: UpdateMerchantAccountStatusDto,
  ) {
    await this.requireMembership(userId, businessId, true);

    const account = await this.prisma.merchantAccount.findFirst({
      where: {
        id: accountId,
        businessId,
      },
      select: {
        id: true,
        status: true,
        verifiedAt: true,
      },
    });

    if (!account) {
      throw new NotFoundException('Merchant account not found.');
    }

    let nextStatus: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';

    switch (dto.action) {
      case 'SUSPEND':
        if (account.status !== 'PENDING' && account.status !== 'ACTIVE') {
          throw new BadRequestException(
            'Only pending or active accounts can be suspended.',
          );
        }
        nextStatus = 'SUSPENDED';
        break;

      case 'REACTIVATE':
        if (account.status !== 'SUSPENDED') {
          throw new BadRequestException(
            'Only suspended accounts can be reactivated.',
          );
        }

        if (!account.verifiedAt) {
          throw new BadRequestException(
            'An account must be independently verified before reactivation.',
          );
        }

        nextStatus = 'ACTIVE';
        break;

      case 'REVOKE':
        if (account.status === 'REVOKED') {
          throw new BadRequestException(
            'This merchant account has already been revoked.',
          );
        }
        nextStatus = 'REVOKED';
        break;

      default:
        throw new BadRequestException('Unsupported account action.');
    }

    const result = await this.prisma.merchantAccount.updateMany({
      where: {
        id: account.id,
        businessId,
        status: account.status,
      },
      data: {
        status: nextStatus,
      },
    });

    if (result.count !== 1) {
      throw new ConflictException(
        'The merchant account changed before this action could be completed. Refresh and try again.',
      );
    }

    return this.prisma.merchantAccount.findFirstOrThrow({
      where: {
        id: account.id,
        businessId,
      },
      select: merchantAccountSelect,
    });
  }
}
