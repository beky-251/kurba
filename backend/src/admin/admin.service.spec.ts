import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  let service: AdminService;

  const accountId = 'account-uuid';
  const reviewerUserId = 'admin-uuid';

  const account = {
    id: accountId,
    businessId: 'business-uuid',
    branchId: null,
    providerId: 'provider-uuid',
    accountName: 'Business Account',
    maskedAccountNumber: '********5678',
    currency: 'ETB',
    status: 'ACTIVE',
    isDefault: false,
    verifiedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const verificationRecord = {
    id: 'verification-uuid',
    merchantAccountId: accountId,
    method: 'ADMIN_MANUAL_REVIEW',
    evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
    evidenceReference: 'provider-confirmation-2026-001',
    status: 'APPROVED',
    reviewedByUserId: reviewerUserId,
    reasonCode: 'OWNERSHIP_CONFIRMED',
    notes: 'Independently reviewed.',
    reviewedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const tx = {
    merchantAccount: {
      updateMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    accountVerificationRecord: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    plan: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    billingPayment: {
      updateMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  const prisma = {
    $transaction: jest.fn(
      (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
    ),
    auditLog: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    merchantAccount: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    business: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    provider: {
      findMany: jest.fn(),
    },
    verificationRequest: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    subscription: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    plan: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    billingPayment: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };

  const auditService = {
    record: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new AdminService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );

    tx.merchantAccount.updateMany.mockResolvedValue({ count: 1 });
    tx.accountVerificationRecord.findFirst.mockResolvedValue(null);
    tx.accountVerificationRecord.create.mockResolvedValue(verificationRecord);
    tx.merchantAccount.findUniqueOrThrow.mockResolvedValue(account);
    auditService.record.mockResolvedValue({ id: 'audit-uuid' });
  });

  it('approves a pending merchant account and records independent review', async () => {
    const result = await service.reviewMerchantAccount(
      accountId,
      reviewerUserId,
      {
        action: 'APPROVE',
        evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
        evidenceReference: 'provider-confirmation-2026-001',
        reasonCode: 'OWNERSHIP_CONFIRMED',
        notes: 'Independently reviewed.',
      },
    );

    expect(tx.merchantAccount.updateMany).toHaveBeenCalledWith({
      where: {
        id: accountId,
        status: 'PENDING',
        verifiedAt: null,
      },
      data: expect.objectContaining({
        status: 'ACTIVE',
        verifiedAt: expect.any(Date),
      }),
    });

    expect(tx.accountVerificationRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        merchantAccountId: accountId,
        method: 'ADMIN_MANUAL_REVIEW',
        evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
        evidenceReference: 'provider-confirmation-2026-001',
        status: 'APPROVED',
        reviewedByUserId: reviewerUserId,
        reasonCode: 'OWNERSHIP_CONFIRMED',
        notes: 'Independently reviewed.',
        reviewedAt: expect.any(Date),
      }),
    });

    expect(auditService.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        actorUserId: reviewerUserId,
        action: 'MERCHANT_ACCOUNT_APPROVED',
        targetType: 'MERCHANT_ACCOUNT',
        targetId: accountId,
        businessId: account.businessId,
        metadata: {
          accountStatus: 'ACTIVE',
          verificationStatus: 'APPROVED',
          reasonCode: 'OWNERSHIP_CONFIRMED',
          evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
        },
      }),
    );

    const auditInput = auditService.record.mock.calls[0][1];
    expect(auditInput.metadata).not.toHaveProperty('notes');
    expect(auditInput.metadata).not.toHaveProperty('accountNumber');

    expect(result.merchantAccount).toEqual(account);
    expect(result.verificationRecord).toEqual({
      id: verificationRecord.id,
      merchantAccountId: verificationRecord.merchantAccountId,
      method: verificationRecord.method,
      evidenceType: verificationRecord.evidenceType,
      status: verificationRecord.status,
      reviewedByUserId: verificationRecord.reviewedByUserId,
      reasonCode: verificationRecord.reasonCode,
      reviewedAt: verificationRecord.reviewedAt,
      createdAt: verificationRecord.createdAt,
    });
    expect(result.verificationRecord).not.toHaveProperty('evidenceReference');
    expect(result.verificationRecord).not.toHaveProperty('notes');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects a merchant account without activating it and records the rejection', async () => {
    tx.accountVerificationRecord.create.mockResolvedValue({
      ...verificationRecord,
      status: 'REJECTED',
    });
    tx.merchantAccount.findUniqueOrThrow.mockResolvedValue({
      ...account,
      status: 'REJECTED',
      verifiedAt: null,
    });

    const result = await service.reviewMerchantAccount(
      accountId,
      reviewerUserId,
      {
        action: 'REJECT',
        reasonCode: 'OWNERSHIP_NOT_CONFIRMED',
      },
    );

    expect(tx.merchantAccount.updateMany).toHaveBeenCalledWith({
      where: {
        id: accountId,
        status: 'PENDING',
        verifiedAt: null,
      },
      data: expect.objectContaining({
        status: 'REJECTED',
        verifiedAt: null,
      }),
    });

    expect(auditService.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        actorUserId: reviewerUserId,
        action: 'MERCHANT_ACCOUNT_REJECTED',
        targetType: 'MERCHANT_ACCOUNT',
        targetId: accountId,
        businessId: account.businessId,
        metadata: {
          accountStatus: 'REJECTED',
          verificationStatus: 'REJECTED',
          reasonCode: 'OWNERSHIP_NOT_CONFIRMED',
          evidenceType: null,
        },
      }),
    );

    expect(result.merchantAccount.status).toBe('REJECTED');
  });

  it('requires evidence type and reference before approving an account', async () => {
    await expect(
      service.reviewMerchantAccount(accountId, reviewerUserId, {
        action: 'APPROVE',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.merchantAccount.updateMany).not.toHaveBeenCalled();
    expect(tx.accountVerificationRecord.create).not.toHaveBeenCalled();
    expect(auditService.record).not.toHaveBeenCalled();
  });
  it('does not review an account that does not exist', async () => {
    tx.merchantAccount.updateMany.mockResolvedValue({ count: 0 });
    tx.merchantAccount.findUnique.mockResolvedValue(null);

    await expect(
      service.reviewMerchantAccount(accountId, reviewerUserId, {
        action: 'APPROVE',
        evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
        evidenceReference: 'provider-confirmation-test-001',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(tx.accountVerificationRecord.create).not.toHaveBeenCalled();
    expect(auditService.record).not.toHaveBeenCalled();
  });

  it('does not review an account that is not eligible', async () => {
    tx.merchantAccount.updateMany.mockResolvedValue({ count: 0 });
    tx.merchantAccount.findUnique.mockResolvedValue({
      id: accountId,
    });

    await expect(
      service.reviewMerchantAccount(accountId, reviewerUserId, {
        action: 'APPROVE',
        evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
        evidenceReference: 'provider-confirmation-test-001',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.accountVerificationRecord.create).not.toHaveBeenCalled();
    expect(auditService.record).not.toHaveBeenCalled();
  });

  it('prevents a second completed review', async () => {
    tx.accountVerificationRecord.findFirst.mockResolvedValue({
      id: 'existing-review',
    });

    await expect(
      service.reviewMerchantAccount(accountId, reviewerUserId, {
        action: 'APPROVE',
        evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
        evidenceReference: 'provider-confirmation-test-001',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.accountVerificationRecord.create).not.toHaveBeenCalled();
    expect(auditService.record).not.toHaveBeenCalled();
  });

  it('does not create a verification record when the account update fails', async () => {
    tx.merchantAccount.updateMany.mockResolvedValue({ count: 0 });
    tx.merchantAccount.findUnique.mockResolvedValue({
      id: accountId,
    });

    await expect(
      service.reviewMerchantAccount(accountId, reviewerUserId, {
        action: 'REJECT',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.accountVerificationRecord.create).not.toHaveBeenCalled();
    expect(auditService.record).not.toHaveBeenCalled();
  });

  it('propagates audit failures so the database transaction can roll back', async () => {
    auditService.record.mockRejectedValue(
      new Error('Audit storage unavailable.'),
    );

    await expect(
      service.reviewMerchantAccount(accountId, reviewerUserId, {
        action: 'APPROVE',
        evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
        evidenceReference: 'provider-confirmation-test-001',
      }),
    ).rejects.toThrow('Audit storage unavailable.');

    expect(auditService.record).toHaveBeenCalledTimes(1);
  });
  describe('getMerchantAccountQueue', () => {
    it('returns the pending queue with safe account fields by default', async () => {
      const items = [
        {
          id: accountId,
          accountName: 'Business Account',
          maskedAccountNumber: '********5678',
          status: 'PENDING',
        },
      ];

      prisma.merchantAccount.findMany.mockResolvedValue(items);
      prisma.merchantAccount.count.mockResolvedValue(41);

      const result = await service.getMerchantAccountQueue({});

      expect(prisma.merchantAccount.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'PENDING' },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          skip: 0,
          take: 20,
        }),
      );

      expect(prisma.merchantAccount.count).toHaveBeenCalledWith({
        where: { status: 'PENDING' },
      });

      const findManyArgs = prisma.merchantAccount.findMany.mock.calls[0][0];

      expect(findManyArgs.select).not.toHaveProperty('encryptedAccountNumber');
      expect(findManyArgs.select).not.toHaveProperty('providerConnection');

      expect(findManyArgs.select.verificationRecords.select).not.toHaveProperty(
        'evidenceReference',
      );
      expect(findManyArgs.select.verificationRecords.select).not.toHaveProperty(
        'notes',
      );

      expect(result).toEqual({
        items,
        pagination: {
          page: 1,
          limit: 20,
          total: 41,
          totalPages: 3,
        },
      });
    });

    it('applies status filtering and pagination', async () => {
      prisma.merchantAccount.findMany.mockResolvedValue([]);
      prisma.merchantAccount.count.mockResolvedValue(11);

      const result = await service.getMerchantAccountQueue({
        status: 'REJECTED',
        page: 2,
        limit: 10,
      });

      expect(prisma.merchantAccount.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'REJECTED' },
          skip: 10,
          take: 10,
        }),
      );

      expect(prisma.merchantAccount.count).toHaveBeenCalledWith({
        where: { status: 'REJECTED' },
      });

      expect(result.pagination).toEqual({
        page: 2,
        limit: 10,
        total: 11,
        totalPages: 2,
      });
    });
  });
  describe('getAuditLogs', () => {
    it('returns paginated audit logs with safe actor fields', async () => {
      const entries = [
        {
          id: 'audit-uuid',
          actorUserId: reviewerUserId,
          action: 'MERCHANT_ACCOUNT_APPROVED',
          targetType: 'MERCHANT_ACCOUNT',
          targetId: accountId,
          businessId: 'business-uuid',
          metadata: { accountStatus: 'ACTIVE' },
          createdAt: new Date(),
          actor: {
            id: reviewerUserId,
            email: 'admin@example.com',
            firstName: 'Admin',
            lastName: 'User',
            platformRole: 'SUPER_ADMIN',
          },
        },
      ];

      prisma.auditLog.findMany.mockResolvedValue(entries);
      prisma.auditLog.count.mockResolvedValue(41);

      const result = await service.getAuditLogs({ page: 2, limit: 20 });

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 20,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: expect.objectContaining({
            actor: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                platformRole: true,
              },
            },
          }),
        }),
      );

      expect(prisma.auditLog.count).toHaveBeenCalledWith({ where: {} });

      expect(result).toEqual({
        items: entries,
        pagination: {
          page: 2,
          limit: 20,
          total: 41,
          totalPages: 3,
        },
      });
    });

    it('removes sensitive and unapproved metadata fields', async () => {
      prisma.auditLog.findMany.mockResolvedValue([
        {
          action: 'MERCHANT_ACCOUNT_APPROVED',
          metadata: {
            accountStatus: 'ACTIVE',
            verificationStatus: 'APPROVED',
            reasonCode: 'OWNERSHIP_CONFIRMED',
            accountNumber: '1234567890',
            password: 'secret-password',
            token: 'secret-token',
            notes: 'Private reviewer notes',
          },
        },
      ]);
      prisma.auditLog.count.mockResolvedValue(1);

      const result = await service.getAuditLogs({});

      expect(result.items[0].metadata).toEqual({
        accountStatus: 'ACTIVE',
        verificationStatus: 'APPROVED',
        reasonCode: 'OWNERSHIP_CONFIRMED',
      });

      expect(result.items[0].metadata).not.toHaveProperty('accountNumber');
      expect(result.items[0].metadata).not.toHaveProperty('password');
      expect(result.items[0].metadata).not.toHaveProperty('token');
      expect(result.items[0].metadata).not.toHaveProperty('notes');
    });

    it('exposes approved plan metadata while excluding sensitive fields', async () => {
      prisma.auditLog.findMany.mockResolvedValue([
        {
          action: 'PLAN_UPDATED',
          metadata: {
            changedFields: ['name', 'priceMonthlyMinor', 'password'],
            planCode: 'STARTER',
            isActive: false,
            password: 'secret-password',
            token: 'secret-token',
            accountNumber: '1234567890',
            notes: 'Private notes',
          },
        },
      ]);
      prisma.auditLog.count.mockResolvedValue(1);

      const result = await service.getAuditLogs({});

      expect(result.items[0].metadata).toEqual({
        changedFields: 'name, priceMonthlyMinor',
        planCode: 'STARTER',
        isActive: 'false',
      });

      expect(result.items[0].metadata).not.toHaveProperty('password');
      expect(result.items[0].metadata).not.toHaveProperty('token');
      expect(result.items[0].metadata).not.toHaveProperty('accountNumber');
      expect(result.items[0].metadata).not.toHaveProperty('notes');
    });
    it('returns null metadata for audit actions without an approved allowlist', async () => {
      prisma.auditLog.findMany.mockResolvedValue([
        {
          action: 'USER_LOGIN',
          metadata: {
            accountStatus: 'ACTIVE',
            password: 'secret-password',
            token: 'secret-token',
          },
        },
      ]);
      prisma.auditLog.count.mockResolvedValue(1);

      const result = await service.getAuditLogs({});

      expect(result.items[0].metadata).toBeNull();
    });

    it('requires both date boundaries when date filtering is used', async () => {
      const oneSidedQueries = [
        { from: '2026-12-01T00:00:00.000Z' },
        { to: '2026-12-18T00:00:00.000Z' },
      ];

      for (const query of oneSidedQueries) {
        await expect(service.getAuditLogs(query)).rejects.toThrow(
          'Both from and to dates must be provided together.',
        );
      }

      expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
      expect(prisma.auditLog.count).not.toHaveBeenCalled();
    });

    it('rejects date ranges exceeding 366 days', async () => {
      await expect(
        service.getAuditLogs({
          from: '2026-01-01T00:00:00.000Z',
          to: '2027-01-03T00:00:00.000Z',
        }),
      ).rejects.toThrow('The audit log date range cannot exceed 366 days.');

      expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
      expect(prisma.auditLog.count).not.toHaveBeenCalled();
    });
    it('applies action, business, actor, and date filters', async () => {
      prisma.auditLog.findMany.mockResolvedValue([]);
      prisma.auditLog.count.mockResolvedValue(0);

      const from = '2026-12-01T00:00:00.000Z';
      const to = '2026-12-18T23:59:59.000Z';

      await service.getAuditLogs({
        action: 'MERCHANT_ACCOUNT_APPROVED',
        businessId: '123e4567-e89b-42d3-a456-426614174000',
        actorUserId: '123e4567-e89b-42d3-a456-426614174001',
        from,
        to,
      });

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            action: 'MERCHANT_ACCOUNT_APPROVED',
            businessId: '123e4567-e89b-42d3-a456-426614174000',
            actorUserId: '123e4567-e89b-42d3-a456-426614174001',
            createdAt: {
              gte: new Date(from),
              lte: new Date(to),
            },
          },
        }),
      );
    });

    it('rejects an invalid date range', async () => {
      await expect(
        service.getAuditLogs({
          from: '2026-12-18T00:00:00.000Z',
          to: '2026-12-01T00:00:00.000Z',
        }),
      ).rejects.toThrow(
        'The from date must be earlier than or equal to the to date.',
      );

      expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
      expect(prisma.auditLog.count).not.toHaveBeenCalled();
    });
  });
  it('returns a paginated and searchable business directory', async () => {
    const items = [
      {
        id: 'business-uuid',
        name: 'Example Restaurant',
        slug: 'example-restaurant',
        email: 'restaurant@example.com',
        phone: '+251900000000',
        city: 'Addis Ababa',
        countryCode: 'ET',
        status: 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: {
          memberships: 3,
          branches: 2,
          merchantAccounts: 1,
        },
      },
    ];

    prisma.business.findMany.mockResolvedValue(items);
    prisma.business.count.mockResolvedValue(1);

    const query = {
      status: 'ACTIVE' as const,
      search: 'restaurant',
      page: 1,
      limit: 20,
    };

    await expect(service.getBusinessDirectory(query)).resolves.toEqual({
      items,
      pagination: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      },
    });

    expect(prisma.business.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'ACTIVE',
          OR: [
            { name: { contains: 'restaurant', mode: 'insensitive' } },
            { slug: { contains: 'restaurant', mode: 'insensitive' } },
            { email: { contains: 'restaurant', mode: 'insensitive' } },
            { city: { contains: 'restaurant', mode: 'insensitive' } },
          ],
        },
        skip: 0,
        take: 20,
      }),
    );

    expect(prisma.business.count).toHaveBeenCalledWith({
      where: {
        status: 'ACTIVE',
        OR: [
          { name: { contains: 'restaurant', mode: 'insensitive' } },
          { slug: { contains: 'restaurant', mode: 'insensitive' } },
          { email: { contains: 'restaurant', mode: 'insensitive' } },
          { city: { contains: 'restaurant', mode: 'insensitive' } },
        ],
      },
    });
  });
  it('returns safe business details with branches, accounts, and team members', async () => {
    const business = {
      id: 'business-uuid',
      name: 'Example Restaurant',
      status: 'ACTIVE',
      branches: [{ id: 'branch-uuid', name: 'Main Branch' }],
      merchantAccounts: [
        {
          id: 'account-uuid',
          accountName: 'Main Account',
          maskedAccountNumber: '********5678',
          status: 'ACTIVE',
        },
      ],
      memberships: [
        {
          id: 'membership-uuid',
          role: 'BUSINESS_OWNER',
          status: 'ACTIVE',
          user: {
            id: 'user-uuid',
            firstName: 'Example',
            lastName: 'Owner',
            email: 'owner@example.com',
          },
        },
      ],
      _count: {
        branches: 1,
        merchantAccounts: 1,
        memberships: 1,
      },
    };

    prisma.business.findUnique.mockResolvedValue(business);

    await expect(service.getBusinessDetails('business-uuid')).resolves.toEqual(
      business,
    );

    expect(prisma.business.findUnique).toHaveBeenCalledWith({
      where: { id: 'business-uuid' },
      select: expect.objectContaining({
        id: true,
        name: true,
        status: true,
        branches: expect.any(Object),
        merchantAccounts: expect.any(Object),
        memberships: expect.any(Object),
        _count: expect.any(Object),
      }),
    });

    const selection = prisma.business.findUnique.mock.calls[0][0].select;

    expect(selection.merchantAccounts.select).not.toHaveProperty(
      'encryptedAccountNumber',
    );
    expect(selection.merchantAccounts.select).not.toHaveProperty(
      'providerConnection',
    );
    expect(selection.memberships.select.user.select).not.toHaveProperty(
      'passwordHash',
    );
    expect(selection.memberships.select.user.select).not.toHaveProperty(
      'emailVerificationTokens',
    );
  });

  it('throws NotFoundException when business details do not exist', async () => {
    prisma.business.findUnique.mockResolvedValue(null);

    await expect(
      service.getBusinessDetails('missing-business-uuid'),
    ).rejects.toThrow(NotFoundException);
  });
  describe('getUserDirectory', () => {
    it('returns paginated users with safe fields and business memberships', async () => {
      const items = [
        {
          id: 'user-uuid',
          email: 'owner@example.com',
          firstName: 'Example',
          lastName: 'Owner',
          phone: '+251900000000',
          platformRole: 'USER',
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
          lastLoginAt: new Date(),
          createdAt: new Date(),
          memberships: [
            {
              id: 'membership-uuid',
              role: 'BUSINESS_OWNER',
              status: 'ACTIVE',
              joinedAt: new Date(),
              business: {
                id: 'business-uuid',
                name: 'Example Restaurant',
                slug: 'example-restaurant',
                status: 'ACTIVE',
              },
            },
          ],
        },
      ];

      prisma.user.findMany.mockResolvedValue(items);
      prisma.user.count.mockResolvedValue(21);

      const query = {
        status: 'ACTIVE' as const,
        search: 'example',
        page: 2,
        limit: 10,
      };

      await expect(service.getUserDirectory(query)).resolves.toEqual({
        items,
        pagination: {
          page: 2,
          limit: 10,
          total: 21,
          totalPages: 3,
        },
      });

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: 'ACTIVE',
            OR: [
              { firstName: { contains: 'example', mode: 'insensitive' } },
              { lastName: { contains: 'example', mode: 'insensitive' } },
              { email: { contains: 'example', mode: 'insensitive' } },
              { phone: { contains: 'example', mode: 'insensitive' } },
            ],
          },
          skip: 10,
          take: 10,
        }),
      );

      expect(prisma.user.count).toHaveBeenCalledWith({
        where: expect.objectContaining({ status: 'ACTIVE' }),
      });

      const selection = prisma.user.findMany.mock.calls[0][0].select;

      expect(selection).toHaveProperty('memberships');
      expect(selection).not.toHaveProperty('passwordHash');
      expect(selection).not.toHaveProperty('emailVerificationTokens');
      expect(selection).not.toHaveProperty('verificationRequests');
    });

    it('returns an empty directory when no users match', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.count.mockResolvedValue(0);

      await expect(service.getUserDirectory({})).resolves.toEqual({
        items: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        },
      });
    });
  });
  it('returns aggregate dashboard statistics', async () => {
    prisma.business.count.mockResolvedValue(12);
    prisma.merchantAccount.count
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(8);
    prisma.verificationRequest.count.mockResolvedValue(150);

    await expect(service.getDashboardStats()).resolves.toEqual({
      businesses: 12,
      pendingMerchantAccounts: 4,
      activeMerchantAccounts: 8,
      verificationRequests: 150,
    });

    expect(prisma.business.count).toHaveBeenCalledWith();
    expect(prisma.merchantAccount.count).toHaveBeenNthCalledWith(1, {
      where: { status: 'PENDING' },
    });
    expect(prisma.merchantAccount.count).toHaveBeenNthCalledWith(2, {
      where: { status: 'ACTIVE' },
    });
    expect(prisma.verificationRequest.count).toHaveBeenCalledWith();
  });

  describe('getProvidersDirectory', () => {
    it('returns active and inactive providers with safe aggregate counts', async () => {
      const providers = [
        {
          id: 'provider-active',
          code: 'EXAMPLE',
          name: 'Example Provider',
          description: 'Example payment provider',
          countryCode: 'ET',
          isActive: true,
          createdAt: new Date('2026-12-01T00:00:00.000Z'),
          updatedAt: new Date('2026-12-02T00:00:00.000Z'),
          _count: {
            connections: 3,
            merchantAccounts: 5,
            transactions: 12,
          },
        },
        {
          id: 'provider-inactive',
          code: 'OLD_PROVIDER',
          name: 'Inactive Provider',
          description: null,
          countryCode: 'ET',
          isActive: false,
          createdAt: new Date('2026-11-01T00:00:00.000Z'),
          updatedAt: new Date('2026-11-02T00:00:00.000Z'),
          _count: {
            connections: 1,
            merchantAccounts: 2,
            transactions: 4,
          },
        },
      ];

      prisma.provider.findMany.mockResolvedValue(providers);

      const result = await service.getProvidersDirectory();

      expect(result.items).toHaveLength(2);
      expect(result.items[0]).toEqual(
        expect.objectContaining({
          id: 'provider-active',
          isActive: true,
          connectionCount: 3,
          merchantAccountCount: 5,
          transactionCount: 12,
          integrationStatus: 'NOT_CONFIGURED',
          automatedVerificationAvailable: false,
        }),
      );
      expect(result.items[1]).toEqual(
        expect.objectContaining({
          id: 'provider-inactive',
          isActive: false,
          integrationStatus: 'NOT_CONFIGURED',
          automatedVerificationAvailable: false,
        }),
      );

      const query = prisma.provider.findMany.mock.calls[0][0];
      expect(query.where).toBeUndefined();
      expect(query.select).not.toHaveProperty('connections');
      expect(query.select).not.toHaveProperty('encryptedCredentials');
      expect(query.select).not.toHaveProperty('externalConnectionId');
      expect(query.select._count.select).toEqual({
        connections: true,
        merchantAccounts: true,
        transactions: true,
      });

      expect(JSON.stringify(result)).not.toContain('encryptedCredentials');
      expect(JSON.stringify(result)).not.toContain('externalConnectionId');
    });

    it('returns an empty directory when no providers are registered', async () => {
      prisma.provider.findMany.mockResolvedValue([]);

      await expect(service.getProvidersDirectory()).resolves.toEqual({
        items: [],
      });
    });
  });
  describe('getVerificationActivity', () => {
    it('returns safe activity and serializes BigInt amounts', async () => {
      const createdAt = new Date('2026-12-19T10:00:00.000Z');

      prisma.verificationRequest.findMany.mockResolvedValue([
        {
          id: 'request-uuid',
          businessId: 'business-uuid',
          branchId: null,
          merchantAccountId: 'account-uuid',
          requestedByUserId: 'user-uuid',
          submittedReference: 'PAY-12345',
          expectedAmountMinor: 12550n,
          currency: 'ETB',
          method: 'MANUAL_REFERENCE',
          status: 'PENDING',
          createdAt,
          updatedAt: createdAt,
          business: {
            id: 'business-uuid',
            name: 'Example Business',
            slug: 'example',
          },
          branch: null,
          merchantAccount: {
            id: 'account-uuid',
            accountName: 'Main Account',
            maskedAccountNumber: '********1234',
            currency: 'ETB',
            provider: {
              id: 'provider-uuid',
              name: 'Example Provider',
              code: 'EXAMPLE',
            },
          },
          requestedBy: {
            id: 'user-uuid',
            firstName: 'Example',
            lastName: 'User',
            email: 'user@example.com',
          },
          result: {
            id: 'result-uuid',
            status: 'UNAVAILABLE',
            source: null,
            providerStatus: null,
            amountMinor: 12550n,
            currency: 'ETB',
            reasonCode: 'PROVIDER_INTEGRATION_UNAVAILABLE',
            verifiedAt: null,
            createdAt,
          },
        },
      ]);
      prisma.verificationRequest.count.mockResolvedValue(1);

      const result = await service.getVerificationActivity({
        page: 1,
        limit: 20,
      });

      expect(result.items[0].expectedAmountMinor).toBe('12550');
      expect(result.items[0].result.amountMinor).toBe('12550');
      expect(result.items[0].merchantAccount.maskedAccountNumber).toBe(
        '********1234',
      );
      expect(result.items[0].result.status).toBe('UNAVAILABLE');
      expect(JSON.stringify(result)).toContain('"amountMinor":"12550"');

      const selection =
        prisma.verificationRequest.findMany.mock.calls[0][0].select;
      expect(selection).not.toHaveProperty('idempotencyKey');
      expect(selection.merchantAccount.select).not.toHaveProperty(
        'encryptedAccountNumber',
      );
      expect(selection.merchantAccount.select).not.toHaveProperty(
        'providerConnection',
      );
    });

    it('applies status and search filters with pagination', async () => {
      prisma.verificationRequest.findMany.mockResolvedValue([]);
      prisma.verificationRequest.count.mockResolvedValue(0);

      await service.getVerificationActivity({
        status: 'UNAVAILABLE',
        search: 'PAY-123',
        page: 2,
        limit: 10,
      });

      expect(prisma.verificationRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'UNAVAILABLE',
            OR: expect.arrayContaining([
              expect.objectContaining({
                submittedReference: {
                  contains: 'PAY-123',
                  mode: 'insensitive',
                },
              }),
            ]),
          }),
          skip: 10,
          take: 10,
        }),
      );
    });

    it('returns an empty activity page when no requests exist', async () => {
      prisma.verificationRequest.findMany.mockResolvedValue([]);
      prisma.verificationRequest.count.mockResolvedValue(0);

      await expect(
        service.getVerificationActivity({ page: 1, limit: 20 }),
      ).resolves.toEqual({
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      });
    });
  });

  describe('getSubscriptionDirectory', () => {
    it('returns safe subscription details and serializes BigInt amounts', async () => {
      const createdAt = new Date('2026-12-19T00:00:00.000Z');

      prisma.subscription.findMany.mockResolvedValue([
        {
          id: 'subscription-uuid',
          businessId: 'business-uuid',
          planId: 'plan-uuid',
          status: 'TRIALING',
          billingInterval: 'MONTHLY',
          currency: 'ETB',
          amountMinor: 29900n,
          trialStartAt: createdAt,
          trialEndAt: new Date('2026-12-26T00:00:00.000Z'),
          currentPeriodStart: null,
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          canceledAt: null,
          createdAt,
          updatedAt: createdAt,
          business: {
            id: 'business-uuid',
            name: 'Example Business',
            slug: 'example',
            status: 'ACTIVE',
          },
          plan: {
            id: 'plan-uuid',
            code: 'STARTER',
            name: 'Starter',
          },
          _count: { payments: 2 },
        },
      ]);
      prisma.subscription.count.mockResolvedValue(1);

      const result = await service.getSubscriptionDirectory({
        page: 1,
        limit: 20,
      });

      expect(result.items[0].amountMinor).toBe('29900');
      expect(result.items[0].paymentCount).toBe(2);
      expect(result.items[0].business.name).toBe('Example Business');
      expect(result.items[0].plan.code).toBe('STARTER');
      expect(JSON.stringify(result)).toContain('"amountMinor":"29900"');

      const selection = prisma.subscription.findMany.mock.calls[0][0].select;
      expect(selection).not.toHaveProperty('payments');
      expect(selection).not.toHaveProperty('providerConnection');
    });

    it('applies status and search filters with pagination', async () => {
      prisma.subscription.findMany.mockResolvedValue([]);
      prisma.subscription.count.mockResolvedValue(0);

      await service.getSubscriptionDirectory({
        status: 'ACTIVE',
        search: 'Starter',
        page: 2,
        limit: 10,
      });

      expect(prisma.subscription.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'ACTIVE',
            OR: expect.arrayContaining([
              expect.objectContaining({
                business: {
                  is: {
                    name: {
                      contains: 'Starter',
                      mode: 'insensitive',
                    },
                  },
                },
              }),
              expect.objectContaining({
                plan: {
                  is: {
                    name: {
                      contains: 'Starter',
                      mode: 'insensitive',
                    },
                  },
                },
              }),
            ]),
          }),
          skip: 10,
          take: 10,
        }),
      );
    });

    it('returns an empty subscription page when no records exist', async () => {
      prisma.subscription.findMany.mockResolvedValue([]);
      prisma.subscription.count.mockResolvedValue(0);

      await expect(
        service.getSubscriptionDirectory({ page: 1, limit: 20 }),
      ).resolves.toEqual({
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      });
    });
  });

  describe('updatePlan', () => {
    const existingPlan = {
      id: 'plan-uuid',
      code: 'STARTER',
      name: 'Starter',
      description: 'Starter plan',
      priceMonthlyMinor: 29900n,
      priceYearlyMinor: 299000n,
      currency: 'ETB',
      maxBranches: 3,
      maxStaff: 10,
      maxMonthlyVerifications: 1000,
      trialDays: 7,
      isActive: false,
    };

    it('updates plan fields, serializes prices, and records an audit event', async () => {
      const updatedPlan = {
        ...existingPlan,
        name: 'Starter Plus',
        priceMonthlyMinor: 39900n,
        sortOrder: 2,
        createdAt: new Date('2026-12-19T00:00:00.000Z'),
        updatedAt: new Date('2026-12-19T01:00:00.000Z'),
      };

      tx.plan.findUnique.mockResolvedValue(existingPlan);
      tx.plan.update.mockResolvedValue(updatedPlan);

      const result = await service.updatePlan('plan-uuid', reviewerUserId, {
        name: 'Starter Plus',
        priceMonthlyMinor: '39900',
      });

      expect(tx.plan.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'plan-uuid' },
          data: {
            name: 'Starter Plus',
            priceMonthlyMinor: 39900n,
          },
        }),
      );

      expect(result.priceMonthlyMinor).toBe('39900');
      expect(result.priceYearlyMinor).toBe('299000');
      expect(auditService.record).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          actorUserId: reviewerUserId,
          action: 'PLAN_UPDATED',
          targetType: 'PLAN',
          targetId: 'plan-uuid',
          metadata: expect.objectContaining({
            changedFields: ['name', 'priceMonthlyMinor'],
            planCode: 'STARTER',
            isActive: false,
          }),
        }),
      );
    });

    it('rejects updates when the plan does not exist', async () => {
      tx.plan.findUnique.mockResolvedValue(null);

      await expect(
        service.updatePlan('missing-plan', reviewerUserId, {
          name: 'Updated',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(tx.plan.update).not.toHaveBeenCalled();
      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('rejects an empty update without starting a transaction', async () => {
      await expect(
        service.updatePlan('plan-uuid', reviewerUserId, {}),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('prevents activating a plan with incomplete prices or limits', async () => {
      tx.plan.findUnique.mockResolvedValue({
        ...existingPlan,
        priceYearlyMinor: null,
        maxStaff: null,
      });

      await expect(
        service.updatePlan('plan-uuid', reviewerUserId, {
          isActive: true,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(tx.plan.update).not.toHaveBeenCalled();
      expect(auditService.record).not.toHaveBeenCalled();
    });
  });
  describe('getPlanDirectory', () => {
    it('returns safe plan details and serializes prices', async () => {
      const createdAt = new Date('2026-12-19T00:00:00.000Z');

      prisma.plan.findMany.mockResolvedValue([
        {
          id: 'plan-uuid',
          code: 'STARTER',
          name: 'Starter',
          description: 'Starter plan',
          priceMonthlyMinor: 29900n,
          priceYearlyMinor: 299000n,
          currency: 'ETB',
          maxBranches: 3,
          maxStaff: 10,
          maxMonthlyVerifications: 1000,
          trialDays: 7,
          isActive: false,
          sortOrder: 2,
          createdAt,
          updatedAt: createdAt,
          _count: { subscriptions: 4 },
        },
      ]);
      prisma.plan.count.mockResolvedValue(1);

      const result = await service.getPlanDirectory({
        page: 1,
        limit: 20,
      });

      expect(result.items[0].priceMonthlyMinor).toBe('29900');
      expect(result.items[0].priceYearlyMinor).toBe('299000');
      expect(result.items[0].subscriptionCount).toBe(4);
      expect(result.items[0].isActive).toBe(false);
      expect(JSON.stringify(result)).toContain('"priceMonthlyMinor":"29900"');

      const selection = prisma.plan.findMany.mock.calls[0][0].select;
      expect(selection).toHaveProperty('priceMonthlyMinor', true);
      expect(selection).toHaveProperty('priceYearlyMinor', true);
      expect(selection).not.toHaveProperty('subscriptions');
    });

    it('applies search and pagination', async () => {
      prisma.plan.findMany.mockResolvedValue([]);
      prisma.plan.count.mockResolvedValue(0);

      await service.getPlanDirectory({
        search: 'Starter',
        page: 2,
        limit: 10,
      });

      expect(prisma.plan.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: expect.arrayContaining([
              {
                code: {
                  contains: 'Starter',
                  mode: 'insensitive',
                },
              },
              {
                name: {
                  contains: 'Starter',
                  mode: 'insensitive',
                },
              },
              {
                description: {
                  contains: 'Starter',
                  mode: 'insensitive',
                },
              },
            ]),
          },
          skip: 10,
          take: 10,
        }),
      );
    });

    it('returns an empty plan page when no records exist', async () => {
      prisma.plan.findMany.mockResolvedValue([]);
      prisma.plan.count.mockResolvedValue(0);

      await expect(
        service.getPlanDirectory({ page: 1, limit: 20 }),
      ).resolves.toEqual({
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      });
    });
  });
  describe('billing payment review', () => {
    const paymentId = 'payment-uuid';

    const payment = {
      id: paymentId,
      subscriptionId: 'subscription-uuid',
      amountMinor: 12500n,
      currency: 'ETB',
      method: 'BANK_TRANSFER',
      status: 'CONFIRMED',
      reference: 'BANK-REF-123',
      reviewedByUserId: reviewerUserId,
      reviewedAt: new Date('2026-12-20T10:00:00.000Z'),
      createdAt: new Date('2026-12-19T10:00:00.000Z'),
      updatedAt: new Date('2026-12-20T10:00:00.000Z'),
      subscription: {
        id: 'subscription-uuid',
        businessId: 'business-uuid',
        status: 'TRIALING',
        billingInterval: 'MONTHLY',
        currency: 'ETB',
        amountMinor: 12500n,
        business: {
          id: 'business-uuid',
          name: 'Example Business',
          slug: 'example-business',
          status: 'ACTIVE',
        },
        plan: {
          id: 'plan-uuid',
          code: 'STARTER',
          name: 'Starter',
        },
      },
      reviewedBy: {
        id: reviewerUserId,
        email: 'admin@example.com',
        firstName: 'Admin',
        lastName: 'User',
      },
    };

    it('returns pending billing payments by default with safe fields', async () => {
      prisma.billingPayment.findMany.mockResolvedValue([
        {
          ...payment,
          status: 'PENDING_REVIEW',
          reviewedByUserId: null,
          reviewedAt: null,
          reviewedBy: null,
        },
      ]);
      prisma.billingPayment.count.mockResolvedValue(1);

      const result = await service.getBillingPaymentDirectory({});

      expect(prisma.billingPayment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'PENDING_REVIEW' },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          skip: 0,
          take: 20,
        }),
      );

      expect(prisma.billingPayment.count).toHaveBeenCalledWith({
        where: { status: 'PENDING_REVIEW' },
      });

      expect(result.items[0].amountMinor).toBe('12500');
      expect(result.items[0].subscription.amountMinor).toBe('12500');
      expect(JSON.stringify(result)).not.toContain(
        'merchant-submitted private notes',
      );

      const selection = prisma.billingPayment.findMany.mock.calls[0][0].select;
      expect(selection).not.toHaveProperty('notes');
      expect(selection).not.toHaveProperty('encryptedCredentials');

      expect(result.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      });
    });

    it('applies payment status, search, and pagination filters', async () => {
      prisma.billingPayment.findMany.mockResolvedValue([]);
      prisma.billingPayment.count.mockResolvedValue(0);

      await service.getBillingPaymentDirectory({
        status: 'CONFIRMED',
        search: 'BANK-REF-123',
        page: 2,
        limit: 10,
      });

      expect(prisma.billingPayment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'CONFIRMED',
            OR: expect.any(Array),
          }),
          skip: 10,
          take: 10,
        }),
      );
    });

    it('confirms a pending payment, records the reviewer, and audits the decision', async () => {
      tx.billingPayment.updateMany.mockResolvedValue({ count: 1 });
      tx.billingPayment.findUnique.mockResolvedValue(payment);

      const result = await service.reviewBillingPayment(
        paymentId,
        reviewerUserId,
        {
          action: 'CONFIRM',
          reasonCode: 'PAYMENT_RECORD_REVIEWED',
        },
      );

      expect(tx.billingPayment.updateMany).toHaveBeenCalledWith({
        where: {
          id: paymentId,
          status: 'PENDING_REVIEW',
        },
        data: expect.objectContaining({
          status: 'CONFIRMED',
          reviewedByUserId: reviewerUserId,
          reviewedAt: expect.any(Date),
        }),
      });

      expect(tx.billingPayment.findUnique).toHaveBeenCalled();

      expect(auditService.record).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          actorUserId: reviewerUserId,
          action: 'BILLING_PAYMENT_CONFIRMED',
          targetType: 'BILLING_PAYMENT',
          targetId: paymentId,
          businessId: 'business-uuid',
          metadata: {
            paymentStatus: 'CONFIRMED',
            reasonCode: 'PAYMENT_RECORD_REVIEWED',
          },
        }),
      );

      expect(result.amountMinor).toBe('12500');
      expect(result.status).toBe('CONFIRMED');
      expect(result).not.toHaveProperty('notes');
    });

    it('rejects a pending payment and records the rejection', async () => {
      tx.billingPayment.updateMany.mockResolvedValue({ count: 1 });
      tx.billingPayment.findUnique.mockResolvedValue({
        ...payment,
        status: 'REJECTED',
      });

      const result = await service.reviewBillingPayment(
        paymentId,
        reviewerUserId,
        {
          action: 'REJECT',
          reasonCode: 'PAYMENT_NOT_ACCEPTED',
        },
      );

      expect(tx.billingPayment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: paymentId,
            status: 'PENDING_REVIEW',
          },
          data: expect.objectContaining({
            status: 'REJECTED',
            reviewedByUserId: reviewerUserId,
          }),
        }),
      );

      expect(auditService.record).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          action: 'BILLING_PAYMENT_REJECTED',
          targetType: 'BILLING_PAYMENT',
          targetId: paymentId,
          metadata: {
            paymentStatus: 'REJECTED',
            reasonCode: 'PAYMENT_NOT_ACCEPTED',
          },
        }),
      );

      expect(result.status).toBe('REJECTED');
    });

    it('prevents a second review of an already reviewed payment', async () => {
      tx.billingPayment.updateMany.mockResolvedValue({ count: 0 });
      tx.billingPayment.findUnique.mockResolvedValue({
        id: paymentId,
        status: 'CONFIRMED',
      });

      await expect(
        service.reviewBillingPayment(paymentId, reviewerUserId, {
          action: 'REJECT',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('returns NotFoundException when the billing payment does not exist', async () => {
      tx.billingPayment.updateMany.mockResolvedValue({ count: 0 });
      tx.billingPayment.findUnique.mockResolvedValue(null);

      await expect(
        service.reviewBillingPayment(paymentId, reviewerUserId, {
          action: 'CONFIRM',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(auditService.record).not.toHaveBeenCalled();
    });

    it('propagates audit failures so the payment review transaction can roll back', async () => {
      tx.billingPayment.updateMany.mockResolvedValue({ count: 1 });
      tx.billingPayment.findUnique.mockResolvedValue(payment);
      auditService.record.mockRejectedValue(
        new Error('Audit storage unavailable.'),
      );

      await expect(
        service.reviewBillingPayment(paymentId, reviewerUserId, {
          action: 'CONFIRM',
        }),
      ).rejects.toThrow('Audit storage unavailable.');
    });
  });
});
