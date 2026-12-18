import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { EmailService } from './email.service';

const VERIFICATION_TOKEN_EXPIRY_MINUTES = 30;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const firstName = dto.firstName.trim();
    const lastName = dto.lastName.trim();

    if (!firstName || !lastName) {
      throw new BadRequestException('First name and last name are required.');
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = this.hashVerificationToken(rawToken);

    const expiresAt = new Date(
      Date.now() + VERIFICATION_TOKEN_EXPIRY_MINUTES * 60 * 1000,
    );

    let user: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      platformRole: string;
    };

    try {
      user = await this.prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            email,
            passwordHash,
            firstName,
            lastName,
          },
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            platformRole: true,
          },
        });

        await tx.emailVerificationToken.create({
          data: {
            userId: createdUser.id,
            tokenHash,
            expiresAt,
          },
        });

        return createdUser;
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }

      throw error;
    }

    // The account and hashed token are saved before sending.
    // If SMTP delivery fails, a resend flow will be needed.
    await this.emailService.sendVerificationEmail(
      user.email,
      user.firstName,
      rawToken,
    );

    return {
      user,
      message:
        'Your account has been created. Check your email to verify your address before logging in.',
      emailVerificationRequired: true,
    };
  }

  async resendVerification(emailInput: string) {
    const email = emailInput.trim().toLowerCase();

    const genericResponse = {
      message:
        'If an eligible account exists, verification instructions will be sent.',
    };

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        firstName: true,
        status: true,
        emailVerifiedAt: true,
      },
    });

    if (!user || user.status !== 'ACTIVE' || user.emailVerifiedAt) {
      return genericResponse;
    }

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = this.hashVerificationToken(rawToken);

    const expiresAt = new Date(
      Date.now() + VERIFICATION_TOKEN_EXPIRY_MINUTES * 60 * 1000,
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.emailVerificationToken.updateMany({
        where: {
          userId: user.id,
          usedAt: null,
        },
        data: {
          usedAt: new Date(),
        },
      });

      await tx.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    try {
      await this.emailService.sendVerificationEmail(
        user.email,
        user.firstName,
        rawToken,
      );
    } catch {
      // Never expose account existence or verification tokens.
      // The user can safely request another verification email.
    }

    return genericResponse;
  }
  async verifyEmail(token: string) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      throw new BadRequestException(
        'The verification token is invalid or expired.',
      );
    }

    const tokenHash = this.hashVerificationToken(token);
    const now = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const verificationToken = await tx.emailVerificationToken.findFirst({
        where: {
          tokenHash,
          usedAt: null,
          expiresAt: {
            gt: now,
          },
        },
        select: {
          id: true,
          userId: true,
        },
      });

      if (!verificationToken) {
        throw new BadRequestException(
          'The verification token is invalid or expired.',
        );
      }

      // Atomic conditional update prevents token reuse.
      const consumed = await tx.emailVerificationToken.updateMany({
        where: {
          id: verificationToken.id,
          usedAt: null,
          expiresAt: {
            gt: now,
          },
        },
        data: {
          usedAt: now,
        },
      });

      if (consumed.count !== 1) {
        throw new BadRequestException(
          'The verification token is invalid or expired.',
        );
      }

      const verifiedUser = await tx.user.updateMany({
        where: {
          id: verificationToken.userId,
          emailVerifiedAt: null,
          status: 'ACTIVE',
        },
        data: {
          emailVerifiedAt: now,
        },
      });

      if (verifiedUser.count !== 1) {
        throw new ConflictException(
          'This account has already been verified or is unavailable.',
        );
      }

      return true;
    });

    return {
      verified: result,
      message: 'Your email address has been verified. You can now log in.',
    };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (
      !user ||
      user.status !== 'ACTIVE' ||
      !(await argon2.verify(user.passwordHash, dto.password))
    ) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (!user.emailVerifiedAt) {
      throw new UnauthorizedException(
        'Please verify your email address before logging in.',
      );
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        platformRole: user.platformRole,
      },
      accessToken: await this.createAccessToken(user.id, user.platformRole),
      tokenType: 'Bearer',
      expiresIn: 900,
    };
  }

  private hashVerificationToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async createAccessToken(
    userId: string,
    platformRole: string,
  ): Promise<string> {
    return this.jwtService.signAsync({
      sub: userId,
      role: platformRole,
    });
  }
}
