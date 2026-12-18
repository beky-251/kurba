import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StaffService } from './staff.service';

describe('StaffService', () => {
  let service: StaffService;

  const userId = '11111111-1111-4111-8111-111111111111';
  const businessId = '22222222-2222-4222-8222-222222222222';
  const membershipId = '33333333-3333-4333-8333-333333333333';
  const invitedUserId = '44444444-4444-4444-8444-444444444444';

  const prisma = {
    businessMember: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  };

  const owner = {
    id: 'owner-membership',
    role: 'BUSINESS_OWNER',
    businessId,
  };

  const cashier = {
    id: membershipId,
    userId: invitedUserId,
    role: 'CASHIER',
    status: 'ACTIVE',
    user: {
      email: 'cashier@example.com',
      firstName: 'Test',
      lastName: 'Cashier',
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new StaffService(prisma as unknown as PrismaService);
  });

  it('lists staff only after checking active business membership', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(owner);
    prisma.businessMember.findMany.mockResolvedValue([cashier]);

    const result = await service.findAllForUser(userId, businessId);

    expect(result).toEqual([cashier]);
    expect(prisma.businessMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId,
          businessId,
          status: 'ACTIVE',
        }),
      }),
    );
    expect(prisma.businessMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { businessId },
      }),
    );
  });

  it('rejects staff listing when the actor has no active membership', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(null);

    await expect(
      service.findAllForUser(userId, businessId),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.businessMember.findMany).not.toHaveBeenCalled();
  });

  it('creates an invitation for an existing verified user', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(owner);
    prisma.user.findUnique.mockResolvedValue({
      id: invitedUserId,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    });
    prisma.businessMember.findUnique.mockResolvedValue(null);
    prisma.businessMember.create.mockResolvedValue({
      id: membershipId,
      businessId,
      role: 'CASHIER',
      status: 'INVITED',
    });

    const result = await service.inviteForUser(userId, businessId, {
      email: ' CASHIER@EXAMPLE.COM ',
      role: 'CASHIER',
    });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'cashier@example.com' },
      select: {
        id: true,
        status: true,
        emailVerifiedAt: true,
      },
    });

    expect(prisma.businessMember.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          businessId,
          userId: invitedUserId,
          role: 'CASHIER',
          status: 'INVITED',
        },
      }),
    );

    expect(result.status).toBe('INVITED');
  });

  it('rejects invitations for unverified users', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(owner);
    prisma.user.findUnique.mockResolvedValue({
      id: invitedUserId,
      status: 'ACTIVE',
      emailVerifiedAt: null,
    });

    await expect(
      service.inviteForUser(userId, businessId, {
        email: 'cashier@example.com',
        role: 'CASHIER',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.businessMember.create).not.toHaveBeenCalled();
  });

  it('rejects invitations for inactive users', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(owner);
    prisma.user.findUnique.mockResolvedValue({
      id: invitedUserId,
      status: 'SUSPENDED',
      emailVerifiedAt: new Date(),
    });

    await expect(
      service.inviteForUser(userId, businessId, {
        email: 'cashier@example.com',
        role: 'CASHIER',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('prevents managers from inviting managers', async () => {
    prisma.businessMember.findFirst.mockResolvedValue({
      ...owner,
      role: 'MANAGER',
    });

    await expect(
      service.inviteForUser(userId, businessId, {
        email: 'manager@example.com',
        role: 'MANAGER',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('prevents users from inviting themselves', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(owner);
    prisma.user.findUnique.mockResolvedValue({
      id: userId,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    });

    await expect(
      service.inviteForUser(userId, businessId, {
        email: 'owner@example.com',
        role: 'CASHIER',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an invitation when a membership already exists', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(owner);
    prisma.user.findUnique.mockResolvedValue({
      id: invitedUserId,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    });
    prisma.businessMember.findUnique.mockResolvedValue({
      id: membershipId,
      status: 'SUSPENDED',
    });

    await expect(
      service.inviteForUser(userId, businessId, {
        email: 'cashier@example.com',
        role: 'CASHIER',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.businessMember.create).not.toHaveBeenCalled();
  });

  it('returns a conflict when concurrent invitation creation violates the unique constraint', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(owner);
    prisma.user.findUnique.mockResolvedValue({
      id: invitedUserId,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    });
    prisma.businessMember.findUnique.mockResolvedValue(null);
    prisma.businessMember.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.inviteForUser(userId, businessId, {
        email: 'cashier@example.com',
        role: 'CASHIER',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns a consistent business-scoped result when status is unchanged', async () => {
    const suspendedCashier = {
      ...cashier,
      businessId,
      status: 'SUSPENDED',
    };

    prisma.businessMember.findFirst
      .mockResolvedValueOnce(owner)
      .mockResolvedValueOnce(suspendedCashier);

    const result = await service.updateStatusForUser(
      userId,
      businessId,
      membershipId,
      'SUSPENDED',
    );

    expect(result.businessId).toBe(businessId);
    expect(result.status).toBe('SUSPENDED');
    expect(prisma.businessMember.update).not.toHaveBeenCalled();
  });
  it('accepts an invitation only for the authenticated user', async () => {
    prisma.businessMember.findFirst.mockResolvedValue({
      id: membershipId,
      businessId,
    });
    prisma.businessMember.updateMany.mockResolvedValue({ count: 1 });
    prisma.businessMember.findUnique.mockResolvedValue({
      id: membershipId,
      businessId,
      role: 'CASHIER',
      status: 'ACTIVE',
    });

    const result = await service.acceptInvitation(invitedUserId, membershipId);

    expect(prisma.businessMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: membershipId,
          userId: invitedUserId,
          status: 'INVITED',
        }),
      }),
    );

    expect(prisma.businessMember.updateMany).toHaveBeenCalledWith({
      where: {
        id: membershipId,
        userId: invitedUserId,
        status: 'INVITED',
      },
      data: expect.objectContaining({
        status: 'ACTIVE',
      }),
    });

    expect(result.status).toBe('ACTIVE');
  });

  it('rejects acceptance when the invitation does not belong to the user', async () => {
    prisma.businessMember.findFirst.mockResolvedValue(null);

    await expect(
      service.acceptInvitation(userId, membershipId),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.businessMember.updateMany).not.toHaveBeenCalled();
  });

  it('rejects acceptance when another request already consumed the invitation', async () => {
    prisma.businessMember.findFirst.mockResolvedValue({
      id: membershipId,
      businessId,
    });
    prisma.businessMember.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.acceptInvitation(invitedUserId, membershipId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('prevents changing a business owner role', async () => {
    prisma.businessMember.findFirst
      .mockResolvedValueOnce(owner)
      .mockResolvedValueOnce({
        ...cashier,
        role: 'BUSINESS_OWNER',
      });

    await expect(
      service.updateRoleForUser(userId, businessId, membershipId, {
        role: 'CASHIER',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.businessMember.update).not.toHaveBeenCalled();
  });

  it('prevents managers from promoting cashiers to managers', async () => {
    prisma.businessMember.findFirst
      .mockResolvedValueOnce({
        ...owner,
        role: 'MANAGER',
      })
      .mockResolvedValueOnce(cashier);

    await expect(
      service.updateRoleForUser(userId, businessId, membershipId, {
        role: 'MANAGER',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.businessMember.update).not.toHaveBeenCalled();
  });

  it('allows an owner to change an active cashier role', async () => {
    prisma.businessMember.findFirst
      .mockResolvedValueOnce(owner)
      .mockResolvedValueOnce(cashier);
    prisma.businessMember.update.mockResolvedValue({
      ...cashier,
      role: 'MANAGER',
    });

    const result = await service.updateRoleForUser(
      userId,
      businessId,
      membershipId,
      { role: 'MANAGER' },
    );

    expect(prisma.businessMember.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: membershipId },
        data: { role: 'MANAGER' },
      }),
    );
    expect(result.role).toBe('MANAGER');
  });

  it('prevents managers from suspending manager memberships', async () => {
    prisma.businessMember.findFirst
      .mockResolvedValueOnce({
        ...owner,
        role: 'MANAGER',
      })
      .mockResolvedValueOnce({
        ...cashier,
        role: 'MANAGER',
      });

    await expect(
      service.updateStatusForUser(
        userId,
        businessId,
        membershipId,
        'SUSPENDED',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.businessMember.update).not.toHaveBeenCalled();
  });

  it('allows an owner to suspend an active cashier', async () => {
    prisma.businessMember.findFirst
      .mockResolvedValueOnce(owner)
      .mockResolvedValueOnce(cashier);
    prisma.businessMember.update.mockResolvedValue({
      ...cashier,
      status: 'SUSPENDED',
    });

    const result = await service.updateStatusForUser(
      userId,
      businessId,
      membershipId,
      'SUSPENDED',
    );

    expect(prisma.businessMember.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: membershipId },
        data: { status: 'SUSPENDED' },
      }),
    );
    expect(result.status).toBe('SUSPENDED');
  });
});
