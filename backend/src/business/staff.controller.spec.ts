import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

describe('StaffController', () => {
  let controller: StaffController;

  const staffService = {
    findAllForUser: jest.fn(),
    inviteForUser: jest.fn(),
    updateRoleForUser: jest.fn(),
    updateStatusForUser: jest.fn(),
    findMyInvitations: jest.fn(),
    acceptInvitation: jest.fn(),
  };

  const userId = '11111111-1111-4111-8111-111111111111';
  const businessId = '22222222-2222-4222-8222-222222222222';
  const membershipId = '33333333-3333-4333-8333-333333333333';

  const request = {
    user: {
      userId,
      email: 'owner@example.com',
      platformRole: 'USER',
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new StaffController(staffService as unknown as StaffService);

    staffService.findAllForUser.mockResolvedValue([
      { id: membershipId, role: 'CASHIER', status: 'ACTIVE' },
    ]);

    staffService.inviteForUser.mockResolvedValue({
      id: membershipId,
      role: 'CASHIER',
      status: 'INVITED',
    });

    staffService.updateRoleForUser.mockResolvedValue({
      id: membershipId,
      role: 'MANAGER',
    });

    staffService.updateStatusForUser.mockResolvedValue({
      id: membershipId,
      status: 'SUSPENDED',
    });

    staffService.findMyInvitations.mockResolvedValue([
      { id: membershipId, status: 'INVITED' },
    ]);

    staffService.acceptInvitation.mockResolvedValue({
      id: membershipId,
      status: 'ACTIVE',
    });
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('lists staff for the authenticated user and business', async () => {
    const result = await controller.findAll(request as never, businessId);

    expect(staffService.findAllForUser).toHaveBeenCalledWith(
      userId,
      businessId,
    );
    expect(result).toHaveLength(1);
  });

  it('creates a staff invitation for the authenticated user', async () => {
    const dto = {
      email: 'cashier@example.com',
      role: 'CASHIER' as const,
    };

    const result = await controller.invite(request as never, businessId, dto);

    expect(staffService.inviteForUser).toHaveBeenCalledWith(
      userId,
      businessId,
      dto,
    );
    expect(result.status).toBe('INVITED');
  });

  it('does not trust a user ID supplied in the invitation body', async () => {
    const dto = {
      email: 'cashier@example.com',
      role: 'CASHIER' as const,
      userId: '99999999-9999-4999-8999-999999999999',
    };

    await controller.invite(request as never, businessId, dto as never);

    expect(staffService.inviteForUser).toHaveBeenCalledWith(
      userId,
      businessId,
      dto,
    );
  });

  it('updates a staff member role within the specified business', async () => {
    const dto = { role: 'MANAGER' as const };

    const result = await controller.updateRole(
      request as never,
      businessId,
      membershipId,
      dto,
    );

    expect(staffService.updateRoleForUser).toHaveBeenCalledWith(
      userId,
      businessId,
      membershipId,
      dto,
    );
    expect(result.role).toBe('MANAGER');
  });

  it('updates a staff member status within the specified business', async () => {
    const dto = { status: 'SUSPENDED' as const };

    const result = await controller.updateStatus(
      request as never,
      businessId,
      membershipId,
      dto,
    );

    expect(staffService.updateStatusForUser).toHaveBeenCalledWith(
      userId,
      businessId,
      membershipId,
      'SUSPENDED',
    );
    expect(result.status).toBe('SUSPENDED');
  });

  it('lists invitations belonging to the authenticated user', async () => {
    const result = await controller.findMyInvitations(request as never);

    expect(staffService.findMyInvitations).toHaveBeenCalledWith(userId);
    expect(result).toHaveLength(1);
  });

  it('accepts an invitation using the authenticated user ID', async () => {
    const result = await controller.acceptInvitation(
      request as never,
      membershipId,
    );

    expect(staffService.acceptInvitation).toHaveBeenCalledWith(
      userId,
      membershipId,
    );
    expect(result.status).toBe('ACTIVE');
  });

  it('has the JWT authentication guard attached', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      StaffController,
    ) as unknown[];

    expect(guards).toBeDefined();
    expect(guards).toContain(JwtAuthGuard);
  });
});
