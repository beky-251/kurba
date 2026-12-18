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
    expect(result.verificationRecord).toEqual(verificationRecord);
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
});
