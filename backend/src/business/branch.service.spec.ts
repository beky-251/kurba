import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BranchService } from './branch.service';
import { PrismaService } from '../prisma/prisma.service';

describe('BranchService', () => {
  let service: BranchService;

  const userId = '11111111-1111-4111-8111-111111111111';
  const businessId = '22222222-2222-4222-8222-222222222222';
  const branchId = '33333333-3333-4333-8333-333333333333';

  const prisma = {
    businessMember: {
      findFirst: jest.fn(),
    },
    branch: {
      findMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };

  const branchRecord = {
    id: branchId,
    businessId,
    name: 'Bole Branch',
    slug: 'bole-branch-a1b2c3d4',
    phone: null,
    address: null,
    city: 'Addis Ababa',
    isMain: false,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.businessMember.findFirst.mockResolvedValue({ businessId });
    prisma.branch.findMany.mockResolvedValue([branchRecord]);
    prisma.branch.create.mockResolvedValue(branchRecord);
    prisma.branch.findFirst.mockResolvedValue(branchRecord);
    prisma.branch.update.mockResolvedValue({
      ...branchRecord,
      name: 'Updated Branch',
    });

    service = new BranchService(prisma as unknown as PrismaService);
  });

  describe('findAllForUser', () => {
    it('lists branches for an authorized member', async () => {
      const result = await service.findAllForUser(userId, businessId);

      expect(prisma.branch.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { businessId } }),
      );
      expect(result).toHaveLength(1);
    });

    it('allows cashiers to view branches', async () => {
      await service.findAllForUser(userId, businessId);

      expect(prisma.businessMember.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            role: { in: ['BUSINESS_OWNER', 'MANAGER', 'CASHIER'] },
          }),
        }),
      );
    });

    it('rejects users without active membership', async () => {
      prisma.businessMember.findFirst.mockResolvedValue(null);

      await expect(service.findAllForUser(userId, businessId)).rejects.toThrow(
        NotFoundException,
      );

      expect(prisma.branch.findMany).not.toHaveBeenCalled();
    });
  });

  describe('createForUser', () => {
    it('creates a branch for an authorized manager', async () => {
      await service.createForUser(userId, businessId, {
        name: 'Bole Branch',
        city: 'Addis Ababa',
      });

      expect(prisma.branch.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            businessId,
            name: 'Bole Branch',
            city: 'Addis Ababa',
            isMain: false,
            isActive: true,
          }),
        }),
      );
    });

    it('generates a URL-friendly unique slug', async () => {
      await service.createForUser(userId, businessId, {
        name: 'Bole Coffee House!',
      });

      const call = prisma.branch.create.mock.calls[0][0] as {
        data: { slug: string };
      };

      expect(call.data.slug).toMatch(/^bole-coffee-house-[a-f0-9]{8}$/);
    });

    it('trims optional fields and converts blanks to null', async () => {
      await service.createForUser(userId, businessId, {
        name: 'Bole Branch',
        phone: '  ',
        address: '  Bole Road  ',
        city: '  Addis Ababa  ',
      });

      expect(prisma.branch.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            phone: null,
            address: 'Bole Road',
            city: 'Addis Ababa',
          }),
        }),
      );
    });

    it('rejects users without management permission', async () => {
      prisma.businessMember.findFirst.mockResolvedValue(null);

      await expect(
        service.createForUser(userId, businessId, {
          name: 'New Branch',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.branch.create).not.toHaveBeenCalled();
    });
  });

  describe('updateForUser', () => {
    it('updates branch details within the business', async () => {
      const result = await service.updateForUser(userId, businessId, branchId, {
        name: 'Updated Branch',
        city: 'Addis Ababa',
      });

      expect(prisma.branch.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: branchId, businessId },
        }),
      );

      expect(prisma.branch.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: branchId },
          data: {
            name: 'Updated Branch',
            city: 'Addis Ababa',
          },
        }),
      );

      expect(result.name).toBe('Updated Branch');
    });

    it('rejects a branch belonging to another business', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);

      await expect(
        service.updateForUser(userId, businessId, branchId, {
          name: 'Unauthorized Update',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.branch.update).not.toHaveBeenCalled();
    });

    it('rejects an empty update', async () => {
      await expect(
        service.updateForUser(userId, businessId, branchId, {}),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.branch.update).not.toHaveBeenCalled();
    });

    it('rejects users without management permission', async () => {
      prisma.businessMember.findFirst.mockResolvedValue(null);

      await expect(
        service.updateForUser(userId, businessId, branchId, {
          name: 'Unauthorized Update',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.branch.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('updateStatusForUser', () => {
    it('deactivates an ordinary branch', async () => {
      await service.updateStatusForUser(userId, businessId, branchId, false);

      expect(prisma.branch.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: branchId },
          data: { isActive: false },
        }),
      );
    });

    it('rejects deactivation of the main branch', async () => {
      prisma.branch.findFirst.mockResolvedValue({
        ...branchRecord,
        isMain: true,
      });

      await expect(
        service.updateStatusForUser(userId, businessId, branchId, false),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.branch.update).not.toHaveBeenCalled();
    });

    it('rejects a branch belonging to another business', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);

      await expect(
        service.updateStatusForUser(userId, businessId, branchId, false),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.branch.update).not.toHaveBeenCalled();
    });

    it('returns the complete branch when status is unchanged', async () => {
      const result = await service.updateStatusForUser(
        userId,
        businessId,
        branchId,
        true,
      );

      expect(prisma.branch.update).not.toHaveBeenCalled();
      expect(result).toHaveProperty('businessId', businessId);
      expect(result).toHaveProperty('name', 'Bole Branch');
      expect(result).toHaveProperty('slug');
      expect(result).toHaveProperty('createdAt');
    });

    it('rejects users without management permission', async () => {
      prisma.businessMember.findFirst.mockResolvedValue(null);

      await expect(
        service.updateStatusForUser(userId, businessId, branchId, false),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.branch.update).not.toHaveBeenCalled();
    });
  });
});
