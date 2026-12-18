import { BusinessController } from './business.controller';
import { BusinessService } from './business.service';

describe('BusinessController', () => {
  let controller: BusinessController;

  const businessService = {
    create: jest.fn(),
    findAllForUser: jest.fn(),
    findOneForUser: jest.fn(),
    updateForUser: jest.fn(),
  };

  const authenticatedUserId = '11111111-1111-4111-8111-111111111111';
  const businessId = '22222222-2222-4222-8222-222222222222';

  const request = {
    user: {
      userId: authenticatedUserId,
      email: 'owner@example.com',
      platformRole: 'USER',
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new BusinessController(
      businessService as unknown as BusinessService,
    );

    businessService.create.mockResolvedValue({
      business: {
        id: businessId,
        name: 'Test Restaurant',
        status: 'DRAFT',
      },
      branch: {
        id: 'branch-123',
        name: 'Main Branch',
        isMain: true,
      },
      membership: {
        role: 'BUSINESS_OWNER',
        status: 'ACTIVE',
      },
    });

    businessService.findAllForUser.mockResolvedValue([
      {
        id: businessId,
        name: 'Test Restaurant',
        membership: { role: 'BUSINESS_OWNER', status: 'ACTIVE' },
      },
    ]);

    businessService.updateForUser.mockResolvedValue({
      id: businessId,
      name: 'Updated Restaurant',
    });

    businessService.findOneForUser.mockResolvedValue({
      id: businessId,
      name: 'Test Restaurant',
      membership: { role: 'BUSINESS_OWNER', status: 'ACTIVE' },
    });
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('creates a business for the authenticated user', async () => {
    const dto = { name: 'Test Restaurant' };

    const result = await controller.create(request as never, dto);

    expect(businessService.create).toHaveBeenCalledWith(
      authenticatedUserId,
      dto,
    );
    expect(result.business.status).toBe('DRAFT');
  });

  it('does not use a user ID supplied in the request body', async () => {
    const dto = {
      name: 'Another Restaurant',
      userId: '99999999-9999-4999-8999-999999999999',
    };

    await controller.create(request as never, dto as never);

    expect(businessService.create).toHaveBeenCalledWith(
      authenticatedUserId,
      dto,
    );
  });

  it('lists businesses for the authenticated user', async () => {
    const result = await controller.findAll(request as never);

    expect(businessService.findAllForUser).toHaveBeenCalledWith(
      authenticatedUserId,
    );
    expect(result).toHaveLength(1);
  });

  it('retrieves a business using the authenticated user ID', async () => {
    const result = await controller.findOne(request as never, businessId);

    expect(businessService.findOneForUser).toHaveBeenCalledWith(
      authenticatedUserId,
      businessId,
    );
    expect(result.id).toBe(businessId);
  });

  it('has the JWT authentication guard attached', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      BusinessController,
    ) as unknown[];

    expect(guards).toBeDefined();
    expect(guards).toHaveLength(1);
  });

  it('updates a business using the authenticated user ID', async () => {
    const dto = {
      name: 'Updated Restaurant',
      city: 'Addis Ababa',
    };

    const result = await controller.update(request as never, businessId, dto);

    expect(businessService.updateForUser).toHaveBeenCalledWith(
      authenticatedUserId,
      businessId,
      dto,
    );

    expect(result.name).toBe('Updated Restaurant');
  });
});
