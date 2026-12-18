import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ReviewMerchantAccountDto } from './dto/review-merchant-account.dto';
import { AuditLogQueryDto } from './dto/audit-log-query.dto';

const reviewedMerchantAccountSelect = {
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
} as const;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async reviewMerchantAccount(
    accountId: string,
    reviewerUserId: string,
    dto: ReviewMerchantAccountDto,
  ) {
    const now = new Date();
    const approved = dto.action === 'APPROVE';

    return this.prisma.$transaction(async (tx) => {
      const update = await tx.merchantAccount.updateMany({
        where: {
          id: accountId,
          status: 'PENDING',
          verifiedAt: null,
        },
        data: {
          status: approved ? 'ACTIVE' : 'PENDING',
          verifiedAt: approved ? now : null,
          updatedAt: now,
        },
      });

      if (update.count !== 1) {
        const account = await tx.merchantAccount.findUnique({
          where: { id: accountId },
          select: {
            id: true,
          },
        });

        if (!account) {
          throw new NotFoundException('Merchant account not found.');
        }

        throw new ConflictException(
          'Merchant account is not eligible for review.',
        );
      }

      const existingReview = await tx.accountVerificationRecord.findFirst({
        where: {
          merchantAccountId: accountId,
          status: {
            in: ['APPROVED', 'REJECTED', 'UNAVAILABLE'],
          },
        },
        select: {
          id: true,
        },
      });

      if (existingReview) {
        throw new ConflictException(
          'Merchant account has already been reviewed.',
        );
      }

      const verificationRecord = await tx.accountVerificationRecord.create({
        data: {
          merchantAccountId: accountId,
          method: 'ADMIN_MANUAL_REVIEW',
          status: approved ? 'APPROVED' : 'REJECTED',
          reviewedByUserId: reviewerUserId,
          reasonCode: dto.reasonCode,
          notes: dto.notes,
          reviewedAt: now,
        },
      });

      const merchantAccount = await tx.merchantAccount.findUniqueOrThrow({
        where: {
          id: accountId,
        },
        select: reviewedMerchantAccountSelect,
      });

      await this.auditService.record(tx, {
        actorUserId: reviewerUserId,
        action: approved
          ? 'MERCHANT_ACCOUNT_APPROVED'
          : 'MERCHANT_ACCOUNT_REJECTED',
        targetType: 'MERCHANT_ACCOUNT',
        targetId: accountId,
        businessId: merchantAccount.businessId,
        metadata: {
          accountStatus: merchantAccount.status,
          verificationStatus: verificationRecord.status,
          reasonCode: dto.reasonCode ?? null,
        },
      });

      return {
        merchantAccount,
        verificationRecord,
      };
    });
  }

  async getAuditLogs(query: AuditLogQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;

    if (from && to && from > to) {
      throw new BadRequestException(
        'The from date must be earlier than or equal to the to date.',
      );
    }

    const createdAt: { gte?: Date; lte?: Date } = {};

    if (from) createdAt.gte = from;
    if (to) createdAt.lte = to;

    const where = {
      ...(query.action ? { action: query.action } : {}),
      ...(query.businessId ? { businessId: query.businessId } : {}),
      ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
      ...(from || to ? { createdAt } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          actorUserId: true,
          action: true,
          targetType: true,
          targetId: true,
          businessId: true,
          metadata: true,
          createdAt: true,
          actor: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              platformRole: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
