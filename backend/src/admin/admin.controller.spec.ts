import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

describe('AdminController', () => {
  let controller: AdminController;

  const adminService = {
    reviewMerchantAccount: jest.fn(),
    getAuditLogs: jest.fn(),
    getMerchantAccountQueue: jest.fn(),
    getBusinessDirectory: jest.fn(),
    getUserDirectory: jest.fn(),
    getBusinessDetails: jest.fn(),
    getDashboardStats: jest.fn(),
    getVerificationActivity: jest.fn(),
    getProvidersDirectory: jest.fn(),
    getSubscriptionDirectory: jest.fn(),
    getPlanDirectory: jest.fn(),
    updatePlan: jest.fn(),
    getBillingPaymentDirectory: jest.fn(),
    reviewBillingPayment: jest.fn(),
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
  it('retrieves the business directory using supplied filters', async () => {
    const query = {
      status: 'ACTIVE' as const,
      search: 'restaurant',
      page: 2,
      limit: 10,
    };

    const expected = {
      items: [],
      pagination: {
        page: 2,
        limit: 10,
        total: 0,
        totalPages: 0,
      },
    };

    adminService.getBusinessDirectory.mockResolvedValue(expected);

    await expect(controller.getBusinessDirectory(query)).resolves.toEqual(
      expected,
    );

    expect(adminService.getBusinessDirectory).toHaveBeenCalledWith(query);
  });
  it('retrieves business details using the supplied business ID', async () => {
    const expected = {
      id: accountId,
      name: 'Example Restaurant',
      status: 'ACTIVE',
      branches: [],
      merchantAccounts: [],
      memberships: [],
    };

    adminService.getBusinessDetails.mockResolvedValue(expected);

    await expect(controller.getBusinessDetails(accountId)).resolves.toEqual(
      expected,
    );

    expect(adminService.getBusinessDetails).toHaveBeenCalledWith(accountId);
  });
  it('retrieves the user directory using supplied filters', async () => {
    const query = {
      status: 'ACTIVE' as const,
      search: 'example',
      page: 2,
      limit: 10,
    };

    const expected = {
      items: [{ id: 'user-uuid', email: 'owner@example.com' }],
      pagination: {
        page: 2,
        limit: 10,
        total: 1,
        totalPages: 1,
      },
    };

    adminService.getUserDirectory.mockResolvedValue(expected);

    await expect(controller.getUserDirectory(query)).resolves.toEqual(expected);

    expect(adminService.getUserDirectory).toHaveBeenCalledWith(query);
  });
  it('retrieves the provider directory', async () => {
    const expected = {
      items: [],
    };

    adminService.getProvidersDirectory.mockResolvedValue(expected);

    await expect(controller.getProvidersDirectory()).resolves.toEqual(expected);

    expect(adminService.getProvidersDirectory).toHaveBeenCalledTimes(1);
  });
  it('retrieves dashboard statistics', async () => {
    const expected = {
      businesses: 12,
      pendingMerchantAccounts: 4,
      activeMerchantAccounts: 8,
      verificationRequests: 150,
    };

    adminService.getDashboardStats.mockResolvedValue(expected);

    await expect(controller.getDashboardStats()).resolves.toEqual(expected);

    expect(adminService.getDashboardStats).toHaveBeenCalledTimes(1);
  });

  it('retrieves verification activity using supplied query parameters', async () => {
    const query = {
      status: 'UNAVAILABLE' as const,
      search: 'PAY-123',
      page: 2,
      limit: 10,
    };
    const expected = {
      items: [],
      pagination: { page: 2, limit: 10, total: 0, totalPages: 0 },
    };

    adminService.getVerificationActivity.mockResolvedValue(expected);

    await expect(controller.getVerificationActivity(query)).resolves.toEqual(
      expected,
    );
    expect(adminService.getVerificationActivity).toHaveBeenCalledWith(query);
  });

  it('retrieves the subscription directory using supplied query parameters', async () => {
    const query = {
      status: 'ACTIVE' as const,
      search: 'Starter',
      page: 2,
      limit: 10,
    };

    const expected = {
      items: [],
      pagination: { page: 2, limit: 10, total: 0, totalPages: 0 },
    };

    adminService.getSubscriptionDirectory.mockResolvedValue(expected);

    await expect(controller.getSubscriptionDirectory(query)).resolves.toEqual(
      expected,
    );

    expect(adminService.getSubscriptionDirectory).toHaveBeenCalledWith(query);
  });

  it('retrieves the plan directory using supplied query parameters', async () => {
    const query = {
      search: 'Starter',
      page: 2,
      limit: 10,
    };

    const expected = {
      items: [],
      pagination: { page: 2, limit: 10, total: 0, totalPages: 0 },
    };

    adminService.getPlanDirectory.mockResolvedValue(expected);

    await expect(controller.getPlanDirectory(query)).resolves.toEqual(expected);

    expect(adminService.getPlanDirectory).toHaveBeenCalledWith(query);
  });

  it('updates a plan using the authenticated administrator identity', async () => {
    const planId = 'plan-uuid';
    const dto = {
      name: 'Starter Updated',
      priceMonthlyMinor: '29900',
    };

    const expected = { id: planId, name: 'Starter Updated' };

    adminService.updatePlan.mockResolvedValue(expected);

    await expect(
      controller.updatePlan(planId, dto, request as never),
    ).resolves.toEqual(expected);

    expect(adminService.updatePlan).toHaveBeenCalledWith(
      planId,
      request.user.userId,
      dto,
    );
  });
  it('retrieves billing payments using supplied query parameters', async () => {
    const query = {
      status: 'PENDING_REVIEW' as const,
      search: 'PAY-123',
      page: 1,
      limit: 20,
    };

    const expected = {
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    };

    adminService.getBillingPaymentDirectory.mockResolvedValue(expected);

    await expect(controller.getBillingPaymentDirectory(query)).resolves.toEqual(
      expected,
    );

    expect(adminService.getBillingPaymentDirectory).toHaveBeenCalledWith(query);
  });

  it('reviews a billing payment using the authenticated administrator identity', async () => {
    const dto = {
      action: 'CONFIRM' as const,
      reasonCode: 'PAYMENT_RECORD_REVIEWED',
    };

    const expected = {
      id: accountId,
      status: 'CONFIRMED',
      reviewedByUserId: request.user.userId,
    };

    adminService.reviewBillingPayment.mockResolvedValue(expected);

    await expect(
      controller.reviewBillingPayment(accountId, dto, request as never),
    ).resolves.toEqual(expected);

    expect(adminService.reviewBillingPayment).toHaveBeenCalledWith(
      accountId,
      request.user.userId,
      dto,
    );
  });
});
