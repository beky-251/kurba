import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { InviteStaffDto } from './dto/invite-staff.dto';
import { UpdateStaffRoleDto } from './dto/update-staff-role.dto';

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  private async requireMembership(
    userId: string,
    businessId: string,
    canManage = false,
  ) {
    const membership = await this.prisma.businessMember.findFirst({
      where: {
        userId,
        businessId,
        status: 'ACTIVE',
        ...(canManage
          ? { role: { in: ['BUSINESS_OWNER', 'MANAGER'] } }
          : {
              role: {
                in: ['BUSINESS_OWNER', 'MANAGER', 'CASHIER'],
              },
            }),
        business: {
          status: { in: ['DRAFT', 'ACTIVE'] },
        },
      },
      select: {
        id: true,
        role: true,
        businessId: true,
      },
    });

    if (!membership) {
      throw new NotFoundException('Business not found.');
    }

    return membership;
  }

  private async requireTarget(businessId: string, membershipId: string) {
    const target = await this.prisma.businessMember.findFirst({
      where: {
        id: membershipId,
        businessId,
      },
      select: {
        id: true,
        businessId: true,
        userId: true,
        role: true,
        status: true,
        user: {
          select: {
            email: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!target) {
      throw new NotFoundException('Staff member not found.');
    }

    if (target.role === 'BUSINESS_OWNER') {
      throw new ForbiddenException(
        'Business owner membership cannot be modified.',
      );
    }

    return target;
  }

  private assertCanManageTarget(actorRole: string, targetRole: string) {
    if (actorRole === 'MANAGER' && targetRole !== 'CASHIER') {
      throw new ForbiddenException(
        'Managers can only manage cashier memberships.',
      );
    }
  }

  async findAllForUser(userId: string, businessId: string) {
    await this.requireMembership(userId, businessId);

    return this.prisma.businessMember.findMany({
      where: { businessId },
      select: {
        id: true,
        role: true,
        status: true,
        joinedAt: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    });
  }

  async inviteForUser(userId: string, businessId: string, dto: InviteStaffDto) {
    const actor = await this.requireMembership(userId, businessId, true);

    if (actor.role === 'MANAGER' && dto.role !== 'CASHIER') {
      throw new ForbiddenException('Managers can only invite cashiers.');
    }

    const email = dto.email.trim().toLowerCase();

    const invitedUser = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        status: true,
        emailVerifiedAt: true,
      },
    });

    if (
      !invitedUser ||
      invitedUser.status !== 'ACTIVE' ||
      !invitedUser.emailVerifiedAt
    ) {
      throw new NotFoundException(
        'An active, verified KURBA account with this email was not found.',
      );
    }

    if (invitedUser.id === userId) {
      throw new BadRequestException('You cannot invite yourself.');
    }

    const existingMembership = await this.prisma.businessMember.findUnique({
      where: {
        businessId_userId: {
          businessId,
          userId: invitedUser.id,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (existingMembership) {
      throw new ConflictException(
        'This user already has a membership in the business. Review the existing membership instead.',
      );
    }

    try {
      return await this.prisma.businessMember.create({
        data: {
          businessId,
          userId: invitedUser.id,
          role: dto.role,
          status: 'INVITED',
        },
        select: {
          id: true,
          businessId: true,
          role: true,
          status: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });
    } catch (error: unknown) {
      if (
        error !== null &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This user already has a membership in the business. Review the existing membership instead.',
        );
      }

      throw error;
    }
  }

  async findMyInvitations(userId: string) {
    return this.prisma.businessMember.findMany({
      where: {
        userId,
        status: 'INVITED',
        user: {
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
        },
        business: {
          status: { in: ['DRAFT', 'ACTIVE'] },
        },
      },
      select: {
        id: true,
        businessId: true,
        role: true,
        status: true,
        createdAt: true,
        business: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async acceptInvitation(userId: string, membershipId: string) {
    const invitation = await this.prisma.businessMember.findFirst({
      where: {
        id: membershipId,
        userId,
        status: 'INVITED',
        user: {
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
        },
        business: {
          status: { in: ['DRAFT', 'ACTIVE'] },
        },
      },
      select: {
        id: true,
        businessId: true,
      },
    });

    if (!invitation) {
      throw new NotFoundException('Pending invitation not found.');
    }

    const result = await this.prisma.businessMember.updateMany({
      where: {
        id: invitation.id,
        userId,
        status: 'INVITED',
      },
      data: {
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    });

    if (result.count !== 1) {
      throw new ConflictException(
        'This invitation has already been accepted or changed.',
      );
    }

    return this.prisma.businessMember.findUnique({
      where: { id: invitation.id },
      select: {
        id: true,
        businessId: true,
        role: true,
        status: true,
        joinedAt: true,
      },
    });
  }

  async updateRoleForUser(
    userId: string,
    businessId: string,
    membershipId: string,
    dto: UpdateStaffRoleDto,
  ) {
    const actor = await this.requireMembership(userId, businessId, true);

    const target = await this.requireTarget(businessId, membershipId);

    this.assertCanManageTarget(actor.role, target.role);

    if (actor.role === 'MANAGER' && dto.role !== 'CASHIER') {
      throw new ForbiddenException('Managers cannot promote staff to manager.');
    }

    if (target.userId === userId) {
      throw new ForbiddenException('You cannot change your own staff role.');
    }

    if (target.status === 'INVITED') {
      throw new BadRequestException(
        'Pending invitations must be accepted before changing roles.',
      );
    }

    return this.prisma.businessMember.update({
      where: { id: target.id },
      data: { role: dto.role },
      select: {
        id: true,
        businessId: true,
        role: true,
        status: true,
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });
  }

  async updateStatusForUser(
    userId: string,
    businessId: string,
    membershipId: string,
    status: 'ACTIVE' | 'SUSPENDED',
  ) {
    const actor = await this.requireMembership(userId, businessId, true);

    const target = await this.requireTarget(businessId, membershipId);

    this.assertCanManageTarget(actor.role, target.role);

    if (target.userId === userId) {
      throw new ForbiddenException(
        'You cannot change your own membership status.',
      );
    }

    if (target.status === 'INVITED') {
      throw new BadRequestException(
        'Pending invitations cannot be activated or suspended through this operation.',
      );
    }

    if (target.status === status) {
      return target;
    }

    return this.prisma.businessMember.update({
      where: { id: target.id },
      data: { status },
      select: {
        id: true,
        businessId: true,
        role: true,
        status: true,
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });
  }
}
