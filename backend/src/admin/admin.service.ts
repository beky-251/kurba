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
import { MerchantAccountQueueQueryDto } from './dto/merchant-account-queue-query.dto';

function sanitizeAuditMetadata(
  action: string,
  metadata: unknown,
): Record<string, string | null> | null {
  const allowedActions = [
    'MERCHANT_ACCOUNT_APPROVED',
    'MERCHANT_ACCOUNT_REJECTED',
  ];

  if (!allowedActions.includes(action)) {
    return null;
  }
  if (
    typeof metadata !== 'object' ||
    metadata === null ||
    Array.isArray(metadata)
  ) {
    return null;
  }

  const source = metadata as Record<string, unknown>;
  const safe: Record<string, string | null> = {};

  if (
    typeof source.accountStatus === 'string' &&
    source.accountStatus.length <= 30
  ) {
    safe.accountStatus = source.accountStatus;
  }

  if (
    typeof source.verificationStatus === 'string' &&
    source.verificationStatus.length <= 30
  ) {
    safe.verificationStatus = source.verificationStatus;
  }

  if (
    source.reasonCode === null ||
    (typeof source.reasonCode === 'string' &&
      /^[A-Z0-9_]{1,100}$/.test(source.reasonCode))
  ) {
    safe.reasonCode = source.reasonCode as string | null;
  }

  const allowedEvidenceTypes = [
    'OFFICIAL_PROVIDER_CHANNEL',
    'IN_PERSON_PROVIDER_VERIFICATION',
    'AUTHENTICATED_OFFICIAL_DOCUMENT',
  ];

  if (
    typeof source.evidenceType === 'string' &&
    allowedEvidenceTypes.includes(source.evidenceType)
  ) {
    safe.evidenceType = source.evidenceType;
  }

  return Object.keys(safe).length > 0 ? safe : null;
}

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

    if (approved && (!dto.evidenceType || !dto.evidenceReference?.trim())) {
      throw new BadRequestException(
        'Evidence type and evidence reference are required for approval.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const update = await tx.merchantAccount.updateMany({
        where: {
          id: accountId,
          status: 'PENDING',
          verifiedAt: null,
        },
        data: {
          status: approved ? 'ACTIVE' : 'REJECTED',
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
          evidenceType: dto.evidenceType,
          evidenceReference: dto.evidenceReference?.trim(),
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
          evidenceType: dto.evidenceType ?? null,
        },
      });

      return {
        merchantAccount,
        verificationRecord,
      };
    });
  }

  async getMerchantAccountQueue(query: MerchantAccountQueueQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const status = query.status ?? 'PENDING';
    const where = { status };

    const [items, total] = await Promise.all([
      this.prisma.merchantAccount.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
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
          business: {
            select: {
              id: true,
              name: true,
              slug: true,
              status: true,
            },
          },
          branch: {
            select: {
              id: true,
              name: true,
              isMain: true,
              isActive: true,
            },
          },
          provider: {
            select: {
              id: true,
              code: true,
              name: true,
              countryCode: true,
            },
          },
          verificationRecords: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              status: true,
              method: true,
              evidenceType: true,
              reasonCode: true,
              reviewedAt: true,
              createdAt: true,
              reviewedBy: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.merchantAccount.count({ where }),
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
  async getAuditLogs(query: AuditLogQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;

    if (Boolean(from) !== Boolean(to)) {
      throw new BadRequestException(
        'Both from and to dates must be provided together.',
      );
    }

    if (from && to && from > to) {
      throw new BadRequestException(
        'The from date must be earlier than or equal to the to date.',
      );
    }

    const maximumDateRangeMs = 366 * 24 * 60 * 60 * 1000;

    if (from && to && to.getTime() - from.getTime() > maximumDateRangeMs) {
      throw new BadRequestException(
        'The audit log date range cannot exceed 366 days.',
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

    const safeItems = items.map(({ metadata, ...item }) => ({
      ...item,
      metadata: sanitizeAuditMetadata(item.action, metadata),
    }));

    return {
      items: safeItems,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
