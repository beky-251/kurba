import { ConflictException, NotFoundException } from '@nestjs/common';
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
      status: 'PENDING',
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
        status: 'PENDING',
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
          accountStatus: 'PENDING',
          verificationStatus: 'REJECTED',
          reasonCode: 'OWNERSHIP_NOT_CONFIRMED',
        },
      }),
    );

    expect(result.merchantAccount.status).toBe('PENDING');
  });

  it('does not review an account that does not exist', async () => {
    tx.merchantAccount.updateMany.mockResolvedValue({ count: 0 });
    tx.merchantAccount.findUnique.mockResolvedValue(null);

    await expect(
      service.reviewMerchantAccount(accountId, reviewerUserId, {
        action: 'APPROVE',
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
      }),
    ).rejects.toThrow('Audit storage unavailable.');

    expect(auditService.record).toHaveBeenCalledTimes(1);
  });
});
