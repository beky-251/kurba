import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BusinessService } from './business.service';
import { PrismaService } from '../prisma/prisma.service';

describe('BusinessService', () => {
  let service: BusinessService;

  const tx = {
    business: {
      create: jest.fn(),
    },
    businessMember: {
      create: jest.fn(),
    },
    branch: {
      create: jest.fn(),
    },
  };

  const prisma = {
    $transaction: jest.fn(),
    business: {
      update: jest.fn(),
    },
    businessMember: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  const userId = '11111111-1111-4111-8111-111111111111';
  const businessId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.business.update.mockResolvedValue({
      id: businessId,
      name: 'Updated Restaurant',
      slug: 'original-slug',
      status: 'DRAFT',
    });

    prisma.$transaction.mockImplementation(
      async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );

    tx.business.create.mockResolvedValue({
      id: 'business-123',
      name: 'Test Restaurant',
      slug: 'test-restaurant-a1b2c3d4',
      status: 'DRAFT',
    });

    tx.businessMember.create.mockResolvedValue({
      role: 'BUSINESS_OWNER',
      status: 'ACTIVE',
    });

    tx.branch.create.mockResolvedValue({
      id: 'branch-123',
      name: 'Main Branch',
      slug: 'main',
      isMain: true,
      isActive: true,
    });

    service = new BusinessService(prisma as unknown as PrismaService);
  });

  it('creates a business, owner membership and main branch', async () => {
    const result = await service.create(userId, {
      name: 'Test Restaurant',
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);

    expect(tx.business.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Test Restaurant',
          status: 'DRAFT',
          countryCode: 'ET',
          defaultLanguage: 'en',
          timezone: 'Africa/Addis_Ababa',
        }),
      }),
    );

    expect(tx.businessMember.create).toHaveBeenCalledWith({
      data: {
        businessId: 'business-123',
        userId,
        role: 'BUSINESS_OWNER',
        status: 'ACTIVE',
      },
    });

    expect(tx.branch.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          businessId: 'business-123',
          name: 'Main Branch',
          slug: 'main',
          isMain: true,
          isActive: true,
        }),
      }),
    );

    expect(result.membership.role).toBe('BUSINESS_OWNER');
    expect(result.branch.isMain).toBe(true);
  });

  it('generates a URL-friendly unique business slug', async () => {
    await service.create(userId, {
      name: 'My Great Restaurant!',
    });

    const call = tx.business.create.mock.calls[0][0] as {
      data: { slug: string };
    };

    expect(call.data.slug).toMatch(/^my-great-restaurant-[a-f0-9]{8}$/);
  });

  it('uses supplied optional business and branch details', async () => {
    await service.create(userId, {
      name: 'Coffee House',
      description: 'Coffee and snacks',
      phone: '+251911123456',
      email: 'INFO@EXAMPLE.COM',
      address: 'Bole',
      city: 'Addis Ababa',
      defaultLanguage: 'am',
      mainBranchName: 'Bole Branch',
    });

    expect(tx.business.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          description: 'Coffee and snacks',
          phone: '+251911123456',
          email: 'info@example.com',
          address: 'Bole',
          city: 'Addis Ababa',
          defaultLanguage: 'am',
        }),
      }),
    );

    expect(tx.branch.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Bole Branch',
          isMain: true,
        }),
      }),
    );
  });

  it('trims the business name and optional text fields', async () => {
    await service.create(userId, {
      name: '  Test Restaurant  ',
      description: '  A description  ',
      city: '  Addis Ababa  ',
    });

    expect(tx.business.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Test Restaurant',
          description: 'A description',
          city: 'Addis Ababa',
        }),
      }),
    );
  });

  it('propagates a failure when owner membership creation fails', async () => {
    tx.businessMember.create.mockRejectedValueOnce(
      new Error('Membership creation failed'),
    );

    await expect(
      service.create(userId, { name: 'Test Restaurant' }),
    ).rejects.toThrow('Membership creation failed');

    expect(tx.branch.create).not.toHaveBeenCalled();
  });

  it('propagates a failure when main branch creation fails', async () => {
    tx.branch.create.mockRejectedValueOnce(new Error('Branch creation failed'));

    await expect(
      service.create(userId, { name: 'Test Restaurant' }),
    ).rejects.toThrow('Branch creation failed');
  });

  it('lists only the authenticated user active memberships', async () => {
    prisma.businessMember.findMany.mockResolvedValue([
      {
        role: 'BUSINESS_OWNER',
        status: 'ACTIVE',
        business: {
          id: businessId,
          name: 'My Restaurant',
          status: 'DRAFT',
          branches: [],
        },
      },
    ]);

    const result = await service.findAllForUser(userId);

    expect(prisma.businessMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId,
          status: 'ACTIVE',
          business: {
            status: { in: ['DRAFT', 'ACTIVE'] },
          },
        },
      }),
    );

    expect(result).toHaveLength(1);
    expect(result[0].membership.role).toBe('BUSINESS_OWNER');
  });

  it('returns an empty list when the user has no active memberships', async () => {
    prisma.businessMember.findMany.mockResolvedValue([]);

    const result = await service.findAllForUser(userId);

    expect(result).toEqual([]);
  });

  it('retrieves a business only through the authenticated user membership', async () => {
    prisma.businessMember.findFirst.mockResolvedValue({
      role: 'MANAGER',
      status: 'ACTIVE',
      business: {
        id: businessId,
        name: 'My Restaurant',
        status: 'ACTIVE',
        branches: [],
      },
    });

    const result = await service.findOneForUser(userId, businessId);

    expect(prisma.businessMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId,
          businessId,
          status: 'ACTIVE',
          business: {
            status: { in: ['DRAFT', 'ACTIVE'] },
          },
        },
      }),
    );

    expect(result.membership.role).toBe('MANAGER');
    expect(result.id).toBe(businessId);
  });

  it('rejects access when the user is not a member of the business', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(null);

    await expect(service.findOneForUser(userId, businessId)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('does not return a business with an inactive membership', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(null);

    await expect(service.findOneForUser(userId, businessId)).rejects.toThrow(
      'Business not found.',
    );

    expect(prisma.businessMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'ACTIVE',
        }),
      }),
    );
  });

  describe('updateForUser', () => {
    const activeOwnerMembership = {
      businessId,
    };

    beforeEach(() => {
      prisma.businessMember.findFirst.mockResolvedValue(activeOwnerMembership);
    });

    it('allows an active business owner to update the profile', async () => {
      const result = await service.updateForUser(userId, businessId, {
        name: 'Updated Restaurant',
        city: 'Addis Ababa',
      });

      expect(prisma.businessMember.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId,
            businessId,
            status: 'ACTIVE',
            role: {
              in: ['BUSINESS_OWNER', 'MANAGER'],
            },
            business: {
              status: {
                in: ['DRAFT', 'ACTIVE'],
              },
            },
          },
        }),
      );

      expect(prisma.business.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: businessId },
          data: {
            name: 'Updated Restaurant',
            city: 'Addis Ababa',
          },
        }),
      );

      expect(result.name).toBe('Updated Restaurant');
    });

    it('allows an active manager to update the profile', async () => {
      prisma.businessMember.findFirst.mockResolvedValue(activeOwnerMembership);

      await service.updateForUser(userId, businessId, {
        description: 'Updated description',
      });

      expect(prisma.businessMember.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            role: {
              in: ['BUSINESS_OWNER', 'MANAGER'],
            },
          }),
        }),
      );

      expect(prisma.business.update).toHaveBeenCalled();
    });

    it('rejects a cashier who cannot edit business details', async () => {
      prisma.businessMember.findFirst.mockResolvedValue(null);

      await expect(
        service.updateForUser(userId, businessId, {
          name: 'Unauthorized Update',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.business.update).not.toHaveBeenCalled();

      expect(prisma.businessMember.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            role: {
              in: ['BUSINESS_OWNER', 'MANAGER'],
            },
          }),
        }),
      );
    });

    it('rejects users without an active business membership', async () => {
      prisma.businessMember.findFirst.mockResolvedValue(null);

      await expect(
        service.updateForUser(userId, businessId, {
          name: 'Unauthorized Update',
        }),
      ).rejects.toThrow('Business not found.');

      expect(prisma.business.update).not.toHaveBeenCalled();
    });

    it('trims text and normalizes email addresses', async () => {
      await service.updateForUser(userId, businessId, {
        name: '  Updated Restaurant  ',
        email: '  INFO@EXAMPLE.COM  ',
        city: '  Addis Ababa  ',
      });

      expect(prisma.business.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            name: 'Updated Restaurant',
            email: 'info@example.com',
            city: 'Addis Ababa',
          },
        }),
      );
    });

    it('converts empty optional text fields to null', async () => {
      await service.updateForUser(userId, businessId, {
        description: '   ',
        phone: '   ',
        address: '   ',
      });

      expect(prisma.business.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            description: null,
            phone: null,
            address: null,
          },
        }),
      );
    });

    it('rejects an empty update', async () => {
      await expect(
        service.updateForUser(userId, businessId, {}),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.business.update).not.toHaveBeenCalled();
    });

    it('does not update protected business fields', async () => {
      await service.updateForUser(userId, businessId, {
        name: 'Safe Update',
      } as never);

      const updateCall = prisma.business.update.mock.calls[0][0];

      expect(updateCall.data).toEqual({
        name: 'Safe Update',
      });

      expect(updateCall.data).not.toHaveProperty('status');
      expect(updateCall.data).not.toHaveProperty('slug');
      expect(updateCall.data).not.toHaveProperty('countryCode');
      expect(updateCall.data).not.toHaveProperty('timezone');
      expect(updateCall.data).not.toHaveProperty('ownerId');
    });
  });
});
