import { ConflictException, Injectable } from '@nestjs/common';
import { VerificationMethod } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service';
import { VerificationAuthorizationService } from './verification-authorization.service';
import { CreateVerificationDto } from './dto/create-verification.dto';

export type VerificationOutcome =
  | 'SUCCESS'
  | 'PENDING'
  | 'MISMATCH'
  | 'DUPLICATE'
  | 'NOT_FOUND'
  | 'UNAVAILABLE'
  | 'FAILED';

export interface VerificationResponse {
  status: VerificationOutcome;
  reasonCode: string;
  message: string;
}

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: VerificationAuthorizationService,
  ) {}

  async createRequest(
    userId: string,
    businessId: string,
    dto: CreateVerificationDto,
    idempotencyKey: string,
    branchId?: string,
  ) {
    await this.authorization.authorizeRequest(
      userId,
      businessId,
      dto.merchantAccountId,
      branchId,
    );

    const expectedAmountMinor =
      dto.expectedAmountMinor === undefined
        ? null
        : BigInt(dto.expectedAmountMinor);

    const existing = await this.prisma.verificationRequest.findUnique({
      where: {
        businessId_idempotencyKey: {
          businessId,
          idempotencyKey,
        },
      },
    });

    if (existing) {
      return this.resolveExistingRequest(
        existing,
        dto,
        expectedAmountMinor,
        branchId,
      );
    }

    try {
      const request = await this.prisma.verificationRequest.create({
        data: {
          businessId,
          branchId: branchId ?? null,
          merchantAccountId: dto.merchantAccountId,
          requestedByUserId: userId,
          submittedReference: dto.submittedReference,
          expectedAmountMinor,
          currency: dto.currency,
          method: dto.method as VerificationMethod,
          idempotencyKey,
        },
      });

      return {
        request,
        reused: false,
      };
    } catch (error: unknown) {
      const isUniqueConstraintError =
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002';

      if (!isUniqueConstraintError) {
        throw error;
      }

      const concurrentRequest =
        await this.prisma.verificationRequest.findUnique({
          where: {
            businessId_idempotencyKey: {
              businessId,
              idempotencyKey,
            },
          },
        });

      if (!concurrentRequest) {
        throw error;
      }

      return this.resolveExistingRequest(
        concurrentRequest,
        dto,
        expectedAmountMinor,
        branchId,
      );
    }
  }

  private resolveExistingRequest(
    existing: {
      merchantAccountId: string;
      branchId: string | null;
      submittedReference: string;
      expectedAmountMinor: bigint | null;
      currency: string;
      method: string;
    },
    dto: CreateVerificationDto,
    expectedAmountMinor: bigint | null,
    branchId?: string,
  ) {
    const samePayload =
      existing.merchantAccountId === dto.merchantAccountId &&
      existing.branchId === (branchId ?? null) &&
      existing.submittedReference === dto.submittedReference &&
      existing.expectedAmountMinor === expectedAmountMinor &&
      existing.currency === dto.currency &&
      existing.method === dto.method;

    if (!samePayload) {
      throw new ConflictException(
        'This Idempotency-Key has already been used with different request data.',
      );
    }

    return {
      request: existing,
      reused: true,
    };
  }

  /**
   * Fail-safe response when trusted provider confirmation is unavailable.
   * Customer references, QR contents, screenshots and OCR cannot establish
   * payment success.
   */
  getProviderUnavailableResult(): VerificationResponse {
    return {
      status: 'UNAVAILABLE',
      reasonCode: 'PROVIDER_INTEGRATION_UNAVAILABLE',
      message:
        'Payment could not be verified because trusted provider confirmation is unavailable.',
    };
  }
}
