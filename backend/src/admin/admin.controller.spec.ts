import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

describe('AdminController', () => {
  let controller: AdminController;

  const adminService = {
    reviewMerchantAccount: jest.fn(),
    getAuditLogs: jest.fn(),
    getMerchantAccountQueue: jest.fn(),
  };

  const request = {
    user: {
      userId: 'super-admin-uuid',
      email: 'admin@example.com',
      platformRole: 'SUPER_ADMIN',
    },
  };

  const accountId = '123e4567-e89b-42d3-a456-426614174000';

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new AdminController(adminService as unknown as AdminService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('approves an account using the authenticated administrator identity', async () => {
    const dto = {
      action: 'APPROVE' as const,
      evidenceType: 'OFFICIAL_PROVIDER_CHANNEL' as const,
      evidenceReference: 'provider-confirmation-controller-001',
      reasonCode: 'OWNERSHIP_CONFIRMED',
      notes: 'Independent ownership evidence reviewed.',
    };

    const expected = {
      merchantAccount: {
        id: accountId,
        status: 'ACTIVE',
      },
      verificationRecord: {
        status: 'APPROVED',
        reviewedByUserId: request.user.userId,
      },
    };

    adminService.reviewMerchantAccount.mockResolvedValue(expected);

    await expect(
      controller.reviewMerchantAccount(accountId, dto, request as never),
    ).resolves.toEqual(expected);

    expect(adminService.reviewMerchantAccount).toHaveBeenCalledWith(
      accountId,
      request.user.userId,
      dto,
    );
  });

  it('rejects an account using the authenticated administrator identity', async () => {
    const dto = {
      action: 'REJECT' as const,
      reasonCode: 'OWNERSHIP_NOT_CONFIRMED',
    };

    const expected = {
      merchantAccount: {
        id: accountId,
        status: 'REJECTED',
      },
      verificationRecord: {
        status: 'REJECTED',
        reviewedByUserId: request.user.userId,
      },
    };

    adminService.reviewMerchantAccount.mockResolvedValue(expected);

    await expect(
      controller.reviewMerchantAccount(accountId, dto, request as never),
    ).resolves.toEqual(expected);

    expect(adminService.reviewMerchantAccount).toHaveBeenCalledWith(
      accountId,
      request.user.userId,
      dto,
    );
  });

  it('does not accept reviewer identity from the DTO', async () => {
    const dto = {
      action: 'APPROVE' as const,
      evidenceType: 'OFFICIAL_PROVIDER_CHANNEL' as const,
      evidenceReference: 'provider-confirmation-controller-002',
      reviewedByUserId: 'forged-user-id',
    };

    adminService.reviewMerchantAccount.mockResolvedValue({
      merchantAccount: { id: accountId },
    });

    await controller.reviewMerchantAccount(
      accountId,
      dto as never,
      request as never,
    );

    expect(adminService.reviewMerchantAccount).toHaveBeenCalledWith(
      accountId,
      request.user.userId,
      dto,
    );

    expect(adminService.reviewMerchantAccount).not.toHaveBeenCalledWith(
      accountId,
      'forged-user-id',
      dto,
    );
  });
  it('retrieves audit logs using validated query parameters', async () => {
    const query = {
      page: 2,
      limit: 10,
      action: 'MERCHANT_ACCOUNT_APPROVED',
    };

    const expected = {
      items: [{ id: 'audit-uuid' }],
      pagination: {
        page: 2,
        limit: 10,
        total: 1,
        totalPages: 1,
      },
    };

    adminService.getAuditLogs.mockResolvedValue(expected);

    await expect(controller.getAuditLogs(query)).resolves.toEqual(expected);

    expect(adminService.getAuditLogs).toHaveBeenCalledWith(query);
  });

  it('retrieves merchant account queue using validated query parameters', async () => {
    const query = {
      status: 'PENDING' as const,
      page: 2,
      limit: 10,
    };

    const expected = {
      items: [{ id: accountId, status: 'PENDING' }],
      pagination: {
        page: 2,
        limit: 10,
        total: 1,
        totalPages: 1,
      },
    };

    adminService.getMerchantAccountQueue.mockResolvedValue(expected);

    await expect(controller.getMerchantAccountQueue(query)).resolves.toEqual(
      expected,
    );

    expect(adminService.getMerchantAccountQueue).toHaveBeenCalledWith(query);
  });
});
