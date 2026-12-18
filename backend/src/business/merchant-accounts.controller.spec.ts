import { MerchantAccountsController } from './merchant-accounts.controller';
import { MerchantAccountsService } from './merchant-accounts.service';

describe('MerchantAccountsController', () => {
  let controller: MerchantAccountsController;

  const merchantAccountsService = {
    findAllForUser: jest.fn(),
    createForUser: jest.fn(),
    updateForUser: jest.fn(),
    updateStatusForUser: jest.fn(),
  };

  const request = {
    user: {
      userId: 'user-1',
    },
  };

  const businessId = 'business-1';
  const accountId = 'account-1';

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new MerchantAccountsController(
      merchantAccountsService as unknown as MerchantAccountsService,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('lists accounts using the authenticated user and business IDs', async () => {
    const accounts = [{ id: accountId, status: 'PENDING' }];
    merchantAccountsService.findAllForUser.mockResolvedValue(accounts);

    await expect(
      controller.findAll(request as never, businessId),
    ).resolves.toEqual(accounts);

    expect(merchantAccountsService.findAllForUser).toHaveBeenCalledWith(
      'user-1',
      businessId,
    );
  });

  it('creates an account using the authenticated user and request DTO', async () => {
    const dto = {
      providerId: 'provider-1',
      accountName: 'Main Account',
      accountNumber: '1234567890',
    };

    const account = { id: accountId, status: 'PENDING' };
    merchantAccountsService.createForUser.mockResolvedValue(account);

    await expect(
      controller.create(request as never, businessId, dto),
    ).resolves.toEqual(account);

    expect(merchantAccountsService.createForUser).toHaveBeenCalledWith(
      'user-1',
      businessId,
      dto,
    );
  });

  it('updates an account using the authenticated user and scoped IDs', async () => {
    const dto = { accountName: 'Updated Account' };
    const account = { id: accountId, accountName: 'Updated Account' };

    merchantAccountsService.updateForUser.mockResolvedValue(account);

    await expect(
      controller.update(request as never, businessId, accountId, dto),
    ).resolves.toEqual(account);

    expect(merchantAccountsService.updateForUser).toHaveBeenCalledWith(
      'user-1',
      businessId,
      accountId,
      dto,
    );
  });

  it('changes account lifecycle status using authenticated and scoped IDs', async () => {
    const dto = { action: 'SUSPEND' as const };
    const expected = { id: accountId, status: 'SUSPENDED' };

    merchantAccountsService.updateStatusForUser.mockResolvedValue(expected);

    await expect(
      controller.updateStatus(request as never, businessId, accountId, dto),
    ).resolves.toEqual(expected);

    expect(merchantAccountsService.updateStatusForUser).toHaveBeenCalledWith(
      request.user.userId,
      businessId,
      accountId,
      dto,
    );
  });

  it('passes the reactivation action to the service without changing it', async () => {
    const dto = { action: 'REACTIVATE' as const };

    merchantAccountsService.updateStatusForUser.mockResolvedValue({
      id: accountId,
      status: 'ACTIVE',
    });

    await controller.updateStatus(request as never, businessId, accountId, dto);

    expect(merchantAccountsService.updateStatusForUser).toHaveBeenCalledWith(
      request.user.userId,
      businessId,
      accountId,
      dto,
    );
  });
});
