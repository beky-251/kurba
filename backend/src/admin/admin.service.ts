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
import { BusinessDirectoryQueryDto } from './dto/business-directory-query.dto';
import { UserDirectoryQueryDto } from './dto/user-directory-query.dto';
import { VerificationActivityQueryDto } from './dto/verification-activity-query.dto';
import { SubscriptionDirectoryQueryDto } from './dto/subscription-directory-query.dto';
import { PlanDirectoryQueryDto } from './dto/plan-directory-query.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { BillingPaymentDirectoryQueryDto } from './dto/billing-payment-directory-query.dto';
import { ReviewBillingPaymentDto } from './dto/review-billing-payment.dto';

function sanitizeAuditMetadata(
  action: string,
  metadata: unknown,
): Record<string, string | null> | null {
  if (
    typeof metadata !== 'object' ||
    metadata === null ||
    Array.isArray(metadata)
  ) {
    return null;
  }

  const source = metadata as Record<string, unknown>;

  const planActions = ['PLAN_UPDATED', 'PLAN_ACTIVATED', 'PLAN_DEACTIVATED'];

  if (planActions.includes(action)) {
    const safe: Record<string, string | null> = {};
    const allowedPlanFields = [
      'name',
      'description',
      'priceMonthlyMinor',
      'priceYearlyMinor',
      'maxBranches',
      'maxStaff',
      'maxMonthlyVerifications',
      'trialDays',
      'isActive',
    ];

    if (Array.isArray(source.changedFields)) {
      const changedFields = source.changedFields.filter(
        (field): field is string =>
          typeof field === 'string' && allowedPlanFields.includes(field),
      );

      if (changedFields.length > 0) {
        safe.changedFields = [...new Set(changedFields)].join(', ');
      }
    }

    if (
      typeof source.planCode === 'string' &&
      /^[A-Z0-9_]{1,50}$/.test(source.planCode)
    ) {
      safe.planCode = source.planCode;
    }

    if (typeof source.isActive === 'boolean') {
      safe.isActive = String(source.isActive);
    }

    return Object.keys(safe).length > 0 ? safe : null;
  }

  const billingActions = [
    'BILLING_PAYMENT_CONFIRMED',
    'BILLING_PAYMENT_REJECTED',
  ];

  if (billingActions.includes(action)) {
    const safe: Record<string, string | null> = {};

    if (
      typeof source.paymentStatus === 'string' &&
      ['CONFIRMED', 'REJECTED'].includes(source.paymentStatus)
    ) {
      safe.paymentStatus = source.paymentStatus;
    }

    if (
      typeof source.reasonCode === 'string' &&
      /^[A-Z0-9_]{1,100}$/.test(source.reasonCode)
    ) {
      safe.reasonCode = source.reasonCode;
    }

    return Object.keys(safe).length > 0 ? safe : null;
  }

  const allowedActions = [
    'MERCHANT_ACCOUNT_APPROVED',
    'MERCHANT_ACCOUNT_REJECTED',
  ];

  if (!allowedActions.includes(action)) {
    return null;
  }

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
        verificationRecord: {
          id: verificationRecord.id,
          merchantAccountId: verificationRecord.merchantAccountId,
          method: verificationRecord.method,
          evidenceType: verificationRecord.evidenceType,
          status: verificationRecord.status,
          reviewedByUserId: verificationRecord.reviewedByUserId,
          reasonCode: verificationRecord.reasonCode,
          reviewedAt: verificationRecord.reviewedAt,
          createdAt: verificationRecord.createdAt,
        },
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
  async getBusinessDirectory(query: BusinessDirectoryQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { slug: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
              { city: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.business.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          slug: true,
          email: true,
          phone: true,
          city: true,
          countryCode: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              memberships: true,
              branches: true,
              merchantAccounts: true,
            },
          },
        },
      }),
      this.prisma.business.count({ where }),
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
  async getUserDirectory(query: UserDirectoryQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { firstName: { contains: search, mode: 'insensitive' as const } },
              { lastName: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
              { phone: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          platformRole: true,
          status: true,
          emailVerifiedAt: true,
          lastLoginAt: true,
          createdAt: true,
          memberships: {
            orderBy: { joinedAt: 'asc' },
            select: {
              id: true,
              role: true,
              status: true,
              joinedAt: true,
              business: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  status: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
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
  async getBusinessDetails(businessId: string) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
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
          orderBy: [{ isMain: 'desc' }, { createdAt: 'asc' }],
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
            updatedAt: true,
          },
        },
        merchantAccounts: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            accountName: true,
            maskedAccountNumber: true,
            currency: true,
            status: true,
            isDefault: true,
            verifiedAt: true,
            createdAt: true,
            branch: {
              select: { id: true, name: true },
            },
            provider: {
              select: { id: true, name: true, code: true },
            },
          },
        },
        memberships: {
          orderBy: { joinedAt: 'asc' },
          select: {
            id: true,
            role: true,
            status: true,
            joinedAt: true,
            createdAt: true,
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                phone: true,
                status: true,
                createdAt: true,
              },
            },
          },
        },
        _count: {
          select: {
            branches: true,
            merchantAccounts: true,
            memberships: true,
          },
        },
      },
    });

    if (!business) {
      throw new NotFoundException('Business not found.');
    }

    return business;
  }

  async getVerificationActivity(query: VerificationActivityQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              {
                submittedReference: {
                  contains: search,
                  mode: 'insensitive' as const,
                },
              },
              {
                business: {
                  is: {
                    name: { contains: search, mode: 'insensitive' as const },
                  },
                },
              },
              {
                merchantAccount: {
                  is: {
                    accountName: {
                      contains: search,
                      mode: 'insensitive' as const,
                    },
                  },
                },
              },
              {
                requestedBy: {
                  is: {
                    OR: [
                      {
                        email: {
                          contains: search,
                          mode: 'insensitive' as const,
                        },
                      },
                      {
                        firstName: {
                          contains: search,
                          mode: 'insensitive' as const,
                        },
                      },
                      {
                        lastName: {
                          contains: search,
                          mode: 'insensitive' as const,
                        },
                      },
                    ],
                  },
                },
              },
              {
                branch: {
                  is: {
                    name: { contains: search, mode: 'insensitive' as const },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.verificationRequest.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          businessId: true,
          branchId: true,
          merchantAccountId: true,
          requestedByUserId: true,
          submittedReference: true,
          expectedAmountMinor: true,
          currency: true,
          method: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          business: {
            select: { id: true, name: true, slug: true },
          },
          branch: {
            select: { id: true, name: true },
          },
          merchantAccount: {
            select: {
              id: true,
              accountName: true,
              maskedAccountNumber: true,
              currency: true,
              provider: {
                select: { id: true, name: true, code: true },
              },
            },
          },
          requestedBy: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          result: {
            select: {
              id: true,
              status: true,
              source: true,
              providerStatus: true,
              amountMinor: true,
              currency: true,
              reasonCode: true,
              verifiedAt: true,
              createdAt: true,
            },
          },
        },
      }),
      this.prisma.verificationRequest.count({ where }),
    ]);

    const safeItems = items.map((item) => ({
      ...item,
      expectedAmountMinor: item.expectedAmountMinor?.toString() ?? null,
      result: item.result
        ? {
            ...item.result,
            amountMinor: item.result.amountMinor?.toString() ?? null,
          }
        : null,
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

  async getProvidersDirectory() {
    const providers = await this.prisma.provider.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        countryCode: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            connections: true,
            merchantAccounts: true,
            transactions: true,
          },
        },
      },
    });

    return {
      items: providers.map((provider) => ({
        id: provider.id,
        code: provider.code,
        name: provider.name,
        description: provider.description,
        countryCode: provider.countryCode,
        isActive: provider.isActive,
        createdAt: provider.createdAt,
        updatedAt: provider.updatedAt,
        connectionCount: provider._count.connections,
        merchantAccountCount: provider._count.merchantAccounts,
        transactionCount: provider._count.transactions,
        integrationStatus: 'NOT_CONFIGURED',
        automatedVerificationAvailable: false,
      })),
    };
  }
  async getDashboardStats() {
    const [
      businesses,
      pendingMerchantAccounts,
      activeMerchantAccounts,
      verificationRequests,
    ] = await Promise.all([
      this.prisma.business.count(),
      this.prisma.merchantAccount.count({
        where: { status: 'PENDING' },
      }),
      this.prisma.merchantAccount.count({
        where: { status: 'ACTIVE' },
      }),
      this.prisma.verificationRequest.count(),
    ]);

    return {
      businesses,
      pendingMerchantAccounts,
      activeMerchantAccounts,
      verificationRequests,
    };
  }

  async getSubscriptionDirectory(query: SubscriptionDirectoryQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              {
                business: {
                  is: {
                    name: { contains: search, mode: 'insensitive' as const },
                  },
                },
              },
              {
                business: {
                  is: {
                    slug: { contains: search, mode: 'insensitive' as const },
                  },
                },
              },
              {
                plan: {
                  is: {
                    name: { contains: search, mode: 'insensitive' as const },
                  },
                },
              },
              {
                plan: {
                  is: {
                    code: { contains: search, mode: 'insensitive' as const },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.subscription.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          businessId: true,
          planId: true,
          status: true,
          billingInterval: true,
          currency: true,
          amountMinor: true,
          trialStartAt: true,
          trialEndAt: true,
          currentPeriodStart: true,
          currentPeriodEnd: true,
          cancelAtPeriodEnd: true,
          canceledAt: true,
          createdAt: true,
          updatedAt: true,
          business: {
            select: {
              id: true,
              name: true,
              slug: true,
              status: true,
            },
          },
          plan: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
          _count: {
            select: {
              payments: true,
            },
          },
        },
      }),
      this.prisma.subscription.count({ where }),
    ]);

    const safeItems = items.map((item) => ({
      ...item,
      amountMinor: item.amountMinor?.toString() ?? null,
      paymentCount: item._count.payments,
      _count: undefined,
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

  async updatePlan(planId: string, adminUserId: string, dto: UpdatePlanDto) {
    const suppliedFields = Object.keys(dto);

    if (suppliedFields.length === 0) {
      throw new BadRequestException(
        'At least one plan field must be supplied.',
      );
    }

    if (dto.name !== undefined && !dto.name.trim()) {
      throw new BadRequestException('Plan name cannot be blank.');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.plan.findUnique({
        where: { id: planId },
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          priceMonthlyMinor: true,
          priceYearlyMinor: true,
          currency: true,
          maxBranches: true,
          maxStaff: true,
          maxMonthlyVerifications: true,
          trialDays: true,
          isActive: true,
        },
      });

      if (!existing) {
        throw new NotFoundException('Plan not found.');
      }

      const data: {
        name?: string;
        description?: string | null;
        priceMonthlyMinor?: bigint | null;
        priceYearlyMinor?: bigint | null;
        maxBranches?: number | null;
        maxStaff?: number | null;
        maxMonthlyVerifications?: number | null;
        trialDays?: number;
        isActive?: boolean;
      } = {};

      if (dto.name !== undefined) data.name = dto.name.trim();
      if (dto.description !== undefined) {
        data.description = dto.description?.trim() || null;
      }
      if (dto.priceMonthlyMinor !== undefined) {
        data.priceMonthlyMinor =
          dto.priceMonthlyMinor === null ? null : BigInt(dto.priceMonthlyMinor);
      }
      if (dto.priceYearlyMinor !== undefined) {
        data.priceYearlyMinor =
          dto.priceYearlyMinor === null ? null : BigInt(dto.priceYearlyMinor);
      }
      if (dto.maxBranches !== undefined) data.maxBranches = dto.maxBranches;
      if (dto.maxStaff !== undefined) data.maxStaff = dto.maxStaff;
      if (dto.maxMonthlyVerifications !== undefined) {
        data.maxMonthlyVerifications = dto.maxMonthlyVerifications;
      }
      if (dto.trialDays !== undefined) data.trialDays = dto.trialDays;

      const nextMonthlyPrice =
        data.priceMonthlyMinor !== undefined
          ? data.priceMonthlyMinor
          : existing.priceMonthlyMinor;

      const nextYearlyPrice =
        data.priceYearlyMinor !== undefined
          ? data.priceYearlyMinor
          : existing.priceYearlyMinor;

      const nextBranches =
        data.maxBranches !== undefined
          ? data.maxBranches
          : existing.maxBranches;

      const nextStaff =
        data.maxStaff !== undefined ? data.maxStaff : existing.maxStaff;

      const nextVerifications =
        data.maxMonthlyVerifications !== undefined
          ? data.maxMonthlyVerifications
          : existing.maxMonthlyVerifications;

      const nextIsActive = dto.isActive ?? existing.isActive;

      if (
        nextIsActive &&
        (nextMonthlyPrice === null ||
          nextYearlyPrice === null ||
          nextBranches === null ||
          nextStaff === null ||
          nextVerifications === null)
      ) {
        throw new BadRequestException(
          'A plan requires configured monthly and yearly prices and all usage limits before activation.',
        );
      }

      if (dto.isActive !== undefined) {
        data.isActive = dto.isActive;
      }

      const updated = await tx.plan.update({
        where: { id: planId },
        data,
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          priceMonthlyMinor: true,
          priceYearlyMinor: true,
          currency: true,
          maxBranches: true,
          maxStaff: true,
          maxMonthlyVerifications: true,
          trialDays: true,
          isActive: true,
          sortOrder: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const activationChanged =
        dto.isActive !== undefined && dto.isActive !== existing.isActive;

      await this.auditService.record(tx, {
        actorUserId: adminUserId,
        action: activationChanged
          ? dto.isActive
            ? 'PLAN_ACTIVATED'
            : 'PLAN_DEACTIVATED'
          : 'PLAN_UPDATED',
        targetType: 'PLAN',
        targetId: planId,
        metadata: {
          changedFields: suppliedFields,
          planCode: existing.code,
          isActive: updated.isActive,
        },
      });

      return {
        ...updated,
        priceMonthlyMinor: updated.priceMonthlyMinor?.toString() ?? null,
        priceYearlyMinor: updated.priceYearlyMinor?.toString() ?? null,
      };
    });
  }
  async getPlanDirectory(query: PlanDirectoryQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where = search
      ? {
          OR: [
            { code: { contains: search, mode: 'insensitive' as const } },
            { name: { contains: search, mode: 'insensitive' as const } },
            {
              description: {
                contains: search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.plan.findMany({
        where,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          priceMonthlyMinor: true,
          priceYearlyMinor: true,
          currency: true,
          maxBranches: true,
          maxStaff: true,
          maxMonthlyVerifications: true,
          trialDays: true,
          isActive: true,
          sortOrder: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              subscriptions: true,
            },
          },
        },
      }),
      this.prisma.plan.count({ where }),
    ]);

    const safeItems = items.map((item) => ({
      ...item,
      priceMonthlyMinor: item.priceMonthlyMinor?.toString() ?? null,
      priceYearlyMinor: item.priceYearlyMinor?.toString() ?? null,
      subscriptionCount: item._count.subscriptions,
      _count: undefined,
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
  async getBillingPaymentDirectory(query: BillingPaymentDirectoryQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where = {
      ...(query.status
        ? { status: query.status }
        : { status: 'PENDING_REVIEW' as const }),
      ...(search
        ? {
            OR: [
              { reference: { contains: search, mode: 'insensitive' as const } },
              {
                subscription: {
                  is: {
                    business: {
                      is: {
                        name: {
                          contains: search,
                          mode: 'insensitive' as const,
                        },
                      },
                    },
                  },
                },
              },
              {
                subscription: {
                  is: {
                    business: {
                      is: {
                        slug: {
                          contains: search,
                          mode: 'insensitive' as const,
                        },
                      },
                    },
                  },
                },
              },
              {
                subscription: {
                  is: {
                    plan: {
                      is: {
                        name: {
                          contains: search,
                          mode: 'insensitive' as const,
                        },
                      },
                    },
                  },
                },
              },
              {
                subscription: {
                  is: {
                    plan: {
                      is: {
                        code: {
                          contains: search,
                          mode: 'insensitive' as const,
                        },
                      },
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.billingPayment.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          subscriptionId: true,
          amountMinor: true,
          currency: true,
          method: true,
          status: true,
          reference: true,
          reviewedByUserId: true,
          reviewedAt: true,
          createdAt: true,
          updatedAt: true,
          subscription: {
            select: {
              id: true,
              status: true,
              billingInterval: true,
              currency: true,
              amountMinor: true,
              business: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  status: true,
                },
              },
              plan: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                },
              },
            },
          },
          reviewedBy: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      }),
      this.prisma.billingPayment.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        ...item,
        amountMinor: item.amountMinor.toString(),
        subscription: {
          ...item.subscription,
          amountMinor: item.subscription.amountMinor?.toString() ?? null,
        },
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async reviewBillingPayment(
    paymentId: string,
    adminUserId: string,
    dto: ReviewBillingPaymentDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const nextStatus = dto.action === 'CONFIRM' ? 'CONFIRMED' : 'REJECTED';

      const now = new Date();

      const update = await tx.billingPayment.updateMany({
        where: {
          id: paymentId,
          status: 'PENDING_REVIEW',
        },
        data: {
          status: nextStatus,
          reviewedByUserId: adminUserId,
          reviewedAt: now,
        },
      });

      if (update.count !== 1) {
        const existing = await tx.billingPayment.findUnique({
          where: { id: paymentId },
          select: { id: true, status: true },
        });

        if (!existing) {
          throw new NotFoundException('Billing payment not found.');
        }

        throw new ConflictException(
          'This billing payment has already been reviewed or is no longer pending.',
        );
      }

      const payment = await tx.billingPayment.findUnique({
        where: { id: paymentId },
        select: {
          id: true,
          subscriptionId: true,
          amountMinor: true,
          currency: true,
          method: true,
          status: true,
          reference: true,
          reviewedByUserId: true,
          reviewedAt: true,
          createdAt: true,
          updatedAt: true,
          subscription: {
            select: {
              id: true,
              businessId: true,
              status: true,
              billingInterval: true,
              business: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  status: true,
                },
              },
              plan: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                },
              },
            },
          },
          reviewedBy: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

      if (!payment) {
        throw new NotFoundException('Billing payment not found.');
      }

      await this.auditService.record(tx, {
        actorUserId: adminUserId,
        action:
          nextStatus === 'CONFIRMED'
            ? 'BILLING_PAYMENT_CONFIRMED'
            : 'BILLING_PAYMENT_REJECTED',
        targetType: 'BILLING_PAYMENT',
        targetId: paymentId,
        businessId: payment.subscription.businessId,
        metadata: {
          paymentStatus: nextStatus,
          reasonCode: dto.reasonCode ?? null,
        },
      });

      return {
        ...payment,
        amountMinor: payment.amountMinor.toString(),
      };
    });
  }
}
