import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EncryptionService } from '../common/encryption.service';
import { PrismaService } from '../prisma/prisma.service';
import { MerchantAccountsService } from './merchant-accounts.service';

describe('MerchantAccountsService', () => {
  let service: MerchantAccountsService;

  const prisma = {
    businessMember: {
      findFirst: jest.fn(),
    },
    provider: {
      findFirst: jest.fn(),
    },
    branch: {
      findFirst: jest.fn(),
    },
    merchantAccount: {
      findMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      findFirstOrThrow: jest.fn(),
    },
  };

  const encryption = {
    encrypt: jest.fn(),
    mask: jest.fn(),
  };

  const userId = 'user-1';
  const businessId = 'business-1';
  const providerId = 'provider-1';
  const branchId = 'branch-1';

  const createDto = {
    providerId,
    branchId,
    accountName: ' Main Business Account ',
    accountNumber: ' 1000-1234-5678 ',
    currency: 'ETB',
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new MerchantAccountsService(
      prisma as unknown as PrismaService,
      encryption as unknown as EncryptionService,
    );

    prisma.businessMember.findFirst.mockResolvedValue({
      businessId,
    });

    prisma.provider.findFirst.mockResolvedValue({
      id: providerId,
    });

    prisma.branch.findFirst.mockResolvedValue({
      id: branchId,
    });

    encryption.encrypt.mockReturnValue(Buffer.from('encrypted-value'));
    encryption.mask.mockReturnValue('********5678');

    prisma.merchantAccount.create.mockImplementation(
      async ({ data, select }) => ({
        id: 'account-1',
        businessId: data.businessId,
        branchId: data.branchId,
        providerId: data.providerId,
        accountName: data.accountName,
        maskedAccountNumber: data.maskedAccountNumber,
        currency: data.currency,
        status: data.status,
        isDefault: data.isDefault,
        verifiedAt: data.verifiedAt,
        createdAt: new Date(),
        updatedAt: new Date(),
        provider: { id: providerId, code: 'CBE', name: 'CBE' },
        branch: { id: branchId, name: 'Main Branch' },
      }),
    );
  });

  it('requires active business membership when listing accounts', async () => {
    prisma.merchantAccount.findMany.mockResolvedValue([]);

    await service.findAllForUser(userId, businessId);

    expect(prisma.businessMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId,
          businessId,
          status: 'ACTIVE',
        }),
      }),
    );

    expect(prisma.merchantAccount.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { businessId },
      }),
    );
  });

  it('rejects users without an authorized business membership', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(null);

    await expect(
      service.findAllForUser(userId, businessId),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.merchantAccount.findMany).not.toHaveBeenCalled();
  });

  it('allows only owners and managers to create accounts', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(null);

    await expect(
      service.createForUser(userId, businessId, createDto),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.merchantAccount.create).not.toHaveBeenCalled();
    expect(encryption.encrypt).not.toHaveBeenCalled();
  });

  it('rejects an inactive or unavailable provider', async () => {
    prisma.provider.findFirst.mockResolvedValue(null);

    await expect(
      service.createForUser(userId, businessId, createDto),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.merchantAccount.create).not.toHaveBeenCalled();
  });

  it('rejects a branch that does not belong to the business or is inactive', async () => {
    prisma.branch.findFirst.mockResolvedValue(null);

    await expect(
      service.createForUser(userId, businessId, createDto),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.merchantAccount.create).not.toHaveBeenCalled();
  });

  it('encrypts the account number and creates a pending account', async () => {
    const result = await service.createForUser(userId, businessId, createDto);

    expect(encryption.encrypt).toHaveBeenCalledWith('100012345678');
    expect(encryption.mask).toHaveBeenCalledWith('100012345678');

    const createCall = prisma.merchantAccount.create.mock.calls[0][0];

    expect(createCall.data).toEqual(
      expect.objectContaining({
        businessId,
        branchId,
        providerId,
        accountName: 'Main Business Account',
        maskedAccountNumber: '********5678',
        currency: 'ETB',
        status: 'PENDING',
        isDefault: false,
        verifiedAt: null,
        providerConnectionId: null,
      }),
    );

    expect(createCall.data.encryptedAccountNumber).toBeInstanceOf(Uint8Array);

    expect(result).not.toHaveProperty('encryptedAccountNumber');
    expect(result).not.toHaveProperty('accountNumber');
    expect(result.maskedAccountNumber).toBe('********5678');
    expect(result.status).toBe('PENDING');
  });

  it('prevents updating an account outside the authorized business', async () => {
    prisma.merchantAccount.findFirst.mockResolvedValue(null);

    await expect(
      service.updateForUser(userId, businessId, 'foreign-account', {
        accountName: 'Changed Account',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.merchantAccount.update).not.toHaveBeenCalled();
  });

  it('rejects an update with no supplied changes', async () => {
    prisma.merchantAccount.findFirst.mockResolvedValue({
      id: 'account-1',
    });

    await expect(
      service.updateForUser(userId, businessId, 'account-1', {}),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.merchantAccount.update).not.toHaveBeenCalled();
  });

  it('suspends a pending merchant account', async () => {
    prisma.merchantAccount.findFirst.mockResolvedValue({
      id: 'account-1',
      status: 'PENDING',
      verifiedAt: null,
    });
    prisma.merchantAccount.updateMany.mockResolvedValue({ count: 1 });
    prisma.merchantAccount.findFirstOrThrow.mockResolvedValue({
      id: 'account-1',
      status: 'SUSPENDED',
    });

    const result = await service.updateStatusForUser(
      userId,
      businessId,
      'account-1',
      { action: 'SUSPEND' },
    );

    expect(prisma.merchantAccount.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'account-1',
        businessId,
        status: 'PENDING',
      },
      data: { status: 'SUSPENDED' },
    });
    expect(result.status).toBe('SUSPENDED');
  });

  it('prevents reactivation of an unverified suspended account', async () => {
    prisma.merchantAccount.findFirst.mockResolvedValue({
      id: 'account-1',
      status: 'SUSPENDED',
      verifiedAt: null,
    });

    await expect(
      service.updateStatusForUser(userId, businessId, 'account-1', {
        action: 'REACTIVATE',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.merchantAccount.updateMany).not.toHaveBeenCalled();
  });

  it('reactivates a verified suspended merchant account', async () => {
    prisma.merchantAccount.findFirst.mockResolvedValue({
      id: 'account-1',
      status: 'SUSPENDED',
      verifiedAt: new Date(),
    });
    prisma.merchantAccount.updateMany.mockResolvedValue({ count: 1 });
    prisma.merchantAccount.findFirstOrThrow.mockResolvedValue({
      id: 'account-1',
      status: 'ACTIVE',
    });

    const result = await service.updateStatusForUser(
      userId,
      businessId,
      'account-1',
      { action: 'REACTIVATE' },
    );

    expect(prisma.merchantAccount.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'account-1',
        businessId,
        status: 'SUSPENDED',
      },
      data: { status: 'ACTIVE' },
    });
    expect(result.status).toBe('ACTIVE');
  });

  it('does not allow a rejected account to be reactivated', async () => {
    prisma.merchantAccount.findFirst.mockResolvedValue({
      id: 'account-1',
      status: 'REJECTED',
      verifiedAt: null,
    });

    await expect(
      service.updateStatusForUser(userId, businessId, 'account-1', {
        action: 'REACTIVATE',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.merchantAccount.updateMany).not.toHaveBeenCalled();
  });
  it('does not allow a revoked account to be reactivated', async () => {
    prisma.merchantAccount.findFirst.mockResolvedValue({
      id: 'account-1',
      status: 'REVOKED',
      verifiedAt: new Date(),
    });

    await expect(
      service.updateStatusForUser(userId, businessId, 'account-1', {
        action: 'REACTIVATE',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.merchantAccount.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a concurrent lifecycle update', async () => {
    prisma.merchantAccount.findFirst.mockResolvedValue({
      id: 'account-1',
      status: 'ACTIVE',
      verifiedAt: new Date(),
    });
    prisma.merchantAccount.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.updateStatusForUser(userId, businessId, 'account-1', {
        action: 'SUSPEND',
      }),
    ).rejects.toThrow(
      'The merchant account changed before this action could be completed. Refresh and try again.',
    );

    expect(prisma.merchantAccount.findFirstOrThrow).not.toHaveBeenCalled();
  });

  it('prevents users without management permission from changing account status', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(null);

    await expect(
      service.updateStatusForUser(userId, businessId, 'account-1', {
        action: 'SUSPEND',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.merchantAccount.findFirst).not.toHaveBeenCalled();
    expect(prisma.merchantAccount.updateMany).not.toHaveBeenCalled();
  });
});
