import { BranchController } from './branch.controller';
import { BranchService } from './branch.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

describe('BranchController', () => {
  let controller: BranchController;

  const branchService = {
    findAllForUser: jest.fn(),
    createForUser: jest.fn(),
    updateForUser: jest.fn(),
    updateStatusForUser: jest.fn(),
  };

  const userId = '11111111-1111-4111-8111-111111111111';
  const businessId = '22222222-2222-4222-8222-222222222222';
  const branchId = '33333333-3333-4333-8333-333333333333';

  const request = {
    user: {
      userId,
      email: 'owner@example.com',
      platformRole: 'USER',
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new BranchController(
      branchService as unknown as BranchService,
    );

    branchService.findAllForUser.mockResolvedValue([
      { id: branchId, name: 'Bole Branch' },
    ]);

    branchService.createForUser.mockResolvedValue({
      id: branchId,
      name: 'Bole Branch',
      isActive: true,
    });

    branchService.updateForUser.mockResolvedValue({
      id: branchId,
      name: 'Updated Branch',
    });

    branchService.updateStatusForUser.mockResolvedValue({
      id: branchId,
      isActive: false,
    });
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('lists branches for the authenticated user', async () => {
    const result = await controller.findAll(request as never, businessId);

    expect(branchService.findAllForUser).toHaveBeenCalledWith(
      userId,
      businessId,
    );
    expect(result).toHaveLength(1);
  });

  it('creates a branch using the authenticated user ID', async () => {
    const dto = {
      name: 'Bole Branch',
      city: 'Addis Ababa',
    };

    const result = await controller.create(request as never, businessId, dto);

    expect(branchService.createForUser).toHaveBeenCalledWith(
      userId,
      businessId,
      dto,
    );
    expect(result.name).toBe('Bole Branch');
  });

  it('does not trust a user ID supplied in the request body', async () => {
    const dto = {
      name: 'Bole Branch',
      userId: '99999999-9999-4999-8999-999999999999',
    };

    await controller.create(request as never, businessId, dto as never);

    expect(branchService.createForUser).toHaveBeenCalledWith(
      userId,
      businessId,
      dto,
    );
  });

  it('updates branch details within the specified business', async () => {
    const dto = { name: 'Updated Branch' };

    const result = await controller.update(
      request as never,
      businessId,
      branchId,
      dto,
    );

    expect(branchService.updateForUser).toHaveBeenCalledWith(
      userId,
      businessId,
      branchId,
      dto,
    );
    expect(result.name).toBe('Updated Branch');
  });

  it('updates branch activation status', async () => {
    const dto = { isActive: false };

    const result = await controller.updateStatus(
      request as never,
      businessId,
      branchId,
      dto,
    );

    expect(branchService.updateStatusForUser).toHaveBeenCalledWith(
      userId,
      businessId,
      branchId,
      false,
    );
    expect(result.isActive).toBe(false);
  });

  it('has the JWT authentication guard attached', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      BranchController,
    ) as unknown[];

    expect(guards).toBeDefined();
    expect(guards).toContain(JwtAuthGuard);
  });
});
