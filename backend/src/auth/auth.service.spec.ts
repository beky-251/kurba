import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

jest.mock('argon2', () => ({
  hash: jest.fn(),
  verify: jest.fn(),
}));

describe('AuthService security', () => {
  let service: AuthService;

  const tx = {
    user: {
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    emailVerificationToken: {
      create: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const prisma = {
    $transaction: jest.fn(),
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const jwt = {
    signAsync: jest.fn(),
  };

  const email = {
    sendVerificationEmail: jest.fn(),
  };

  const prismaService = prisma as unknown as PrismaService;

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation(
      (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
    );

    service = new AuthService(prismaService, jwt as never, email as never);

    (argon2.hash as jest.Mock).mockResolvedValue('argon2-hashed-password');
    (argon2.verify as jest.Mock).mockResolvedValue(true);

    jwt.signAsync.mockResolvedValue('test-jwt-token');
    email.sendVerificationEmail.mockResolvedValue(undefined);
  });

  it('should register without issuing a JWT', async () => {
    const user = {
      id: 'user-uuid',
      email: 'test@example.com',
      firstName: 'Test',
      lastName: 'User',
      platformRole: 'USER',
    };

    tx.user.create.mockResolvedValue(user);
    tx.emailVerificationToken.create.mockResolvedValue({});

    const result = await service.register({
      email: 'TEST@example.com',
      password: 'StrongPassword123',
      firstName: 'Test',
      lastName: 'User',
    });

    expect(result.emailVerificationRequired).toBe(true);
    expect(result.user.email).toBe('test@example.com');
    expect(result).not.toHaveProperty('accessToken');
    expect(jwt.signAsync).not.toHaveBeenCalled();
    expect(email.sendVerificationEmail).toHaveBeenCalledTimes(1);
  });

  it('should store only the SHA-256 hash of the verification token', async () => {
    tx.user.create.mockResolvedValue({
      id: 'user-uuid',
      email: 'test@example.com',
      firstName: 'Test',
      lastName: 'User',
      platformRole: 'USER',
    });

    tx.emailVerificationToken.create.mockResolvedValue({});

    await service.register({
      email: 'test@example.com',
      password: 'StrongPassword123',
      firstName: 'Test',
      lastName: 'User',
    });

    const rawToken = email.sendVerificationEmail.mock.calls[0][2] as string;

    const storedToken =
      tx.emailVerificationToken.create.mock.calls[0][0].data.tokenHash;

    const expectedHash = createHash('sha256').update(rawToken).digest('hex');

    expect(storedToken).toBe(expectedHash);
    expect(storedToken).not.toBe(rawToken);
  });

  it('should reject malformed verification tokens', async () => {
    await expect(service.verifyEmail('invalid-token')).rejects.toThrow(
      BadRequestException,
    );

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('should verify an account and consume its token once', async () => {
    tx.emailVerificationToken.findFirst.mockResolvedValue({
      id: 'token-uuid',
      userId: 'user-uuid',
    });

    tx.emailVerificationToken.updateMany.mockResolvedValue({
      count: 1,
    });

    tx.user.updateMany.mockResolvedValue({
      count: 1,
    });

    const result = await service.verifyEmail('A'.repeat(43));

    expect(result.verified).toBe(true);

    expect(tx.emailVerificationToken.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.user.updateMany).toHaveBeenCalledTimes(1);
  });

  it('should reject an already-consumed verification token', async () => {
    tx.emailVerificationToken.findFirst.mockResolvedValue({
      id: 'token-uuid',
      userId: 'user-uuid',
    });

    tx.emailVerificationToken.updateMany.mockResolvedValue({
      count: 0,
    });

    await expect(service.verifyEmail('A'.repeat(43))).rejects.toThrow(
      BadRequestException,
    );

    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });

  it('should reject expired or unknown verification tokens', async () => {
    tx.emailVerificationToken.findFirst.mockResolvedValue(null);

    await expect(service.verifyEmail('A'.repeat(43))).rejects.toThrow(
      BadRequestException,
    );

    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });

  it('should prevent unverified users from logging in', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-uuid',
      email: 'test@example.com',
      passwordHash: 'argon2-hashed-password',
      status: 'ACTIVE',
      emailVerifiedAt: null,
    });

    await expect(
      service.login({
        email: 'test@example.com',
        password: 'StrongPassword123',
      }),
    ).rejects.toThrow(UnauthorizedException);

    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('should issue a JWT to a verified user with valid credentials', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-uuid',
      email: 'test@example.com',
      firstName: 'Test',
      lastName: 'User',
      passwordHash: 'argon2-hashed-password',
      platformRole: 'USER',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    });

    prisma.user.update.mockResolvedValue({});

    const result = await service.login({
      email: 'test@example.com',
      password: 'StrongPassword123',
    });

    expect(result.accessToken).toBe('test-jwt-token');
    expect(result.tokenType).toBe('Bearer');
    expect(jwt.signAsync).toHaveBeenCalledTimes(1);
  });

  it('should return a generic response for an unknown resend email', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    const result = await service.resendVerification('unknown@example.com');

    expect(result.message).toBe(
      'If an eligible account exists, verification instructions will be sent.',
    );

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(email.sendVerificationEmail).not.toHaveBeenCalled();
  });
});
