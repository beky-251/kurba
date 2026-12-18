import { UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy security', () => {
  let strategy: JwtStrategy;

  const prisma = {
    user: {
      findFirst: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    process.env.JWT_SECRET =
      'test-secret-for-jwt-strategy-security-tests-123456789';

    strategy = new JwtStrategy(prisma as unknown as PrismaService);
  });

  afterAll(() => {
    delete process.env.JWT_SECRET;
  });

  it('should authenticate an active user with a verified email', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-uuid',
      email: 'verified@example.com',
      platformRole: 'USER',
    });

    const result = await strategy.validate({
      sub: 'user-uuid',
      role: 'USER',
    });

    expect(result).toEqual({
      userId: 'user-uuid',
      email: 'verified@example.com',
      platformRole: 'USER',
    });

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'user-uuid',
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
      },
      select: {
        id: true,
        email: true,
        platformRole: true,
      },
    });
  });

  it('should reject an unverified or unavailable user', async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      strategy.validate({
        sub: 'unverified-user-uuid',
        role: 'USER',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should reject a token without a valid subject', async () => {
    await expect(
      strategy.validate({
        sub: '',
        role: 'USER',
      }),
    ).rejects.toThrow(UnauthorizedException);

    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });
});
