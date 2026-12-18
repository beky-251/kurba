import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import { AdminModule } from '../src/admin/admin.module';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Admin Audit Logs API (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let regularUserToken: string;
  let superAdminToken: string;

  const regularUserId = '123e4567-e89b-42d3-a456-426614174001';
  const superAdminId = '123e4567-e89b-42d3-a456-426614174002';

  const users: Record<string, object> = {
    [regularUserId]: {
      id: regularUserId,
      email: 'user@example.com',
      platformRole: 'USER',
    },
    [superAdminId]: {
      id: superAdminId,
      email: 'admin@example.com',
      platformRole: 'SUPER_ADMIN',
    },
  };

  const auditEntry = {
    id: '123e4567-e89b-42d3-a456-426614174010',
    actorUserId: superAdminId,
    action: 'MERCHANT_ACCOUNT_APPROVED',
    targetType: 'MERCHANT_ACCOUNT',
    targetId: '123e4567-e89b-42d3-a456-426614174011',
    businessId: '123e4567-e89b-42d3-a456-426614174012',
    metadata: {
      accountStatus: 'ACTIVE',
      verificationStatus: 'APPROVED',
    },
    createdAt: new Date('2026-12-18T12:00:00.000Z'),
    actor: {
      id: superAdminId,
      email: 'admin@example.com',
      firstName: 'Admin',
      lastName: 'User',
      platformRole: 'SUPER_ADMIN',
    },
  };

  const reviewTxMock = {
    merchantAccount: {
      updateMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    accountVerificationRecord: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const prismaMock = {
    $transaction: jest.fn(
      async (callback: (tx: typeof reviewTxMock) => Promise<unknown>) =>
        callback(reviewTxMock),
    ),
    user: {
      findFirst: jest.fn(),
    },
    merchantAccount: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    auditLog: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AdminModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();

    app.setGlobalPrefix('api');

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();

    jwtService = moduleFixture.get(JwtService);

    regularUserToken = await jwtService.signAsync({
      sub: regularUserId,
    });

    superAdminToken = await jwtService.signAsync({
      sub: superAdminId,
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();

    prismaMock.user.findFirst.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve(users[where.id] ?? null),
    );

    prismaMock.merchantAccount.findMany.mockResolvedValue([]);
    prismaMock.merchantAccount.count.mockResolvedValue(0);

    reviewTxMock.merchantAccount.updateMany.mockResolvedValue({ count: 1 });
    reviewTxMock.merchantAccount.findUnique.mockResolvedValue({
      id: '123e4567-e89b-42d3-a456-426614174020',
    });
    reviewTxMock.merchantAccount.findUniqueOrThrow.mockResolvedValue({
      id: '123e4567-e89b-42d3-a456-426614174020',
      businessId: '123e4567-e89b-42d3-a456-426614174021',
      branchId: null,
      providerId: '123e4567-e89b-42d3-a456-426614174022',
      accountName: 'Main Merchant Account',
      maskedAccountNumber: '****1234',
      currency: 'ETB',
      status: 'ACTIVE',
      isDefault: true,
      verifiedAt: new Date('2026-12-18T12:00:00.000Z'),
    });

    reviewTxMock.accountVerificationRecord.findFirst.mockResolvedValue(null);
    reviewTxMock.accountVerificationRecord.create.mockResolvedValue({
      id: '123e4567-e89b-42d3-a456-426614174023',
      merchantAccountId: '123e4567-e89b-42d3-a456-426614174020',
      method: 'ADMIN_MANUAL_REVIEW',
      evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
      evidenceReference: 'provider-confirmation-2026-001',
      status: 'APPROVED',
      reviewedByUserId: '123e4567-e89b-42d3-a456-426614174002',
      reasonCode: 'OWNERSHIP_CONFIRMED',
      notes: 'Independently reviewed.',
      reviewedAt: new Date('2026-12-18T12:00:00.000Z'),
    });

    reviewTxMock.auditLog.create.mockResolvedValue(auditEntry);

    prismaMock.auditLog.findMany.mockResolvedValue([auditEntry]);
    prismaMock.auditLog.count.mockResolvedValue(1);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without authentication', async () => {
    await request(app.getHttpServer()).get('/api/admin/audit-logs').expect(401);

    expect(prismaMock.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('rejects authenticated regular users', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${regularUserToken}`)
      .expect(403);

    expect(prismaMock.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('allows super administrators to retrieve audit logs', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    expect(response.body).toEqual({
      items: [
        expect.objectContaining({
          id: auditEntry.id,
          action: 'MERCHANT_ACCOUNT_APPROVED',
          actor: expect.objectContaining({
            id: superAdminId,
            platformRole: 'SUPER_ADMIN',
          }),
        }),
      ],
      pagination: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      },
    });

    expect(prismaMock.auditLog.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.auditLog.count).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid pagination parameters', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/audit-logs?page=0')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(400);

    expect(prismaMock.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('rejects page numbers above the configured maximum', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/audit-logs?page=1000001')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(400);

    expect(prismaMock.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('rejects page sizes above 100', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/audit-logs?limit=101')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(400);

    expect(prismaMock.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('rejects unknown query parameters', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/audit-logs?unexpected=value')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(400);

    expect(prismaMock.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('applies pagination and action filters through HTTP', async () => {
    await request(app.getHttpServer())
      .get(
        '/api/admin/audit-logs?page=2&limit=10&action=MERCHANT_ACCOUNT_APPROVED',
      )
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    expect(prismaMock.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          action: 'MERCHANT_ACCOUNT_APPROVED',
        },
        skip: 10,
        take: 10,
      }),
    );

    expect(prismaMock.auditLog.count).toHaveBeenCalledWith({
      where: {
        action: 'MERCHANT_ACCOUNT_APPROVED',
      },
    });
  });

  describe('Merchant Account Review Queue API', () => {
    const merchantAccount = {
      id: '123e4567-e89b-42d3-a456-426614174020',
      businessId: '123e4567-e89b-42d3-a456-426614174021',
      branchId: null,
      providerId: '123e4567-e89b-42d3-a456-426614174022',
      accountName: 'Main Merchant Account',
      maskedAccountNumber: '****1234',
      currency: 'ETB',
      status: 'PENDING',
      isDefault: true,
      verifiedAt: null,
      createdAt: new Date('2026-12-18T10:00:00.000Z'),
      business: {
        id: '123e4567-e89b-42d3-a456-426614174021',
        name: 'Test Business',
        slug: 'test-business',
        status: 'ACTIVE',
      },
      branch: null,
      provider: {
        id: '123e4567-e89b-42d3-a456-426614174022',
        code: 'CBE',
        name: 'Commercial Bank of Ethiopia',
        countryCode: 'ET',
      },
      verificationRecords: [],
    };

    it('rejects unauthenticated queue requests', async () => {
      await request(app.getHttpServer())
        .get('/api/admin/merchant-accounts')
        .expect(401);

      expect(prismaMock.merchantAccount.findMany).not.toHaveBeenCalled();
    });

    it('rejects regular users from the queue', async () => {
      await request(app.getHttpServer())
        .get('/api/admin/merchant-accounts')
        .set('Authorization', `Bearer ${regularUserToken}`)
        .expect(403);

      expect(prismaMock.merchantAccount.findMany).not.toHaveBeenCalled();
    });

    it('rejects invalid queue status', async () => {
      await request(app.getHttpServer())
        .get('/api/admin/merchant-accounts?status=UNKNOWN')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(400);

      expect(prismaMock.merchantAccount.findMany).not.toHaveBeenCalled();
    });

    it('rejects page sizes above the configured maximum', async () => {
      await request(app.getHttpServer())
        .get('/api/admin/merchant-accounts?limit=101')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(400);

      expect(prismaMock.merchantAccount.findMany).not.toHaveBeenCalled();
    });

    it('allows super administrators to retrieve safe queue results', async () => {
      prismaMock.merchantAccount.findMany.mockResolvedValue([merchantAccount]);
      prismaMock.merchantAccount.count.mockResolvedValue(1);

      const response = await request(app.getHttpServer())
        .get('/api/admin/merchant-accounts')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);

      expect(response.body).toEqual({
        items: [
          expect.objectContaining({
            id: merchantAccount.id,
            accountName: 'Main Merchant Account',
            maskedAccountNumber: '****1234',
            status: 'PENDING',
          }),
        ],
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      });

      const query = prismaMock.merchantAccount.findMany.mock.calls[0][0];

      expect(query.select).not.toHaveProperty('encryptedAccountNumber');
      expect(query.select).not.toHaveProperty('providerConnection');
      expect(query.select.verificationRecords.select).not.toHaveProperty(
        'evidenceReference',
      );
      expect(query.select.verificationRecords.select).not.toHaveProperty(
        'notes',
      );
    });

    it('applies status filters and pagination through HTTP', async () => {
      await request(app.getHttpServer())
        .get('/api/admin/merchant-accounts?status=REJECTED&page=2&limit=10')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);

      expect(prismaMock.merchantAccount.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'REJECTED' },
          skip: 10,
          take: 10,
        }),
      );

      expect(prismaMock.merchantAccount.count).toHaveBeenCalledWith({
        where: { status: 'REJECTED' },
      });
    });
  });
  describe('Merchant Account Review API', () => {
    const accountId = '123e4567-e89b-42d3-a456-426614174020';
    const businessId = '123e4567-e89b-42d3-a456-426614174021';

    const approvalPayload = {
      action: 'APPROVE',
      evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
      evidenceReference: 'provider-case-REF-2026-A',
      reasonCode: 'OWNERSHIP_CONFIRMED',
      notes: 'Independently reviewed.',
    };

    it('rejects unauthenticated review requests', async () => {
      await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .send(approvalPayload)
        .expect(401);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('rejects regular users from reviewing merchant accounts', async () => {
      await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .set('Authorization', `Bearer ${regularUserToken}`)
        .send(approvalPayload)
        .expect(403);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('rejects malformed merchant account UUIDs', async () => {
      await request(app.getHttpServer())
        .patch('/api/admin/merchant-accounts/not-a-uuid/review')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send(approvalPayload)
        .expect(400);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('requires evidence when approving a merchant account', async () => {
      await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ action: 'APPROVE' })
        .expect(400);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('rejects invalid evidence types', async () => {
      await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          ...approvalPayload,
          evidenceType: 'UNVERIFIED_SOURCE',
        })
        .expect(400);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('rejects evidence references containing eight consecutive digits', async () => {
      await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          ...approvalPayload,
          evidenceReference: 'provider-12345678-confirmation',
        })
        .expect(400);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('approves eligible accounts and records verification and audit entries', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send(approvalPayload)
        .expect(200);

      expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);

      expect(reviewTxMock.merchantAccount.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: accountId,
            status: 'PENDING',
            verifiedAt: null,
          },
          data: expect.objectContaining({
            status: 'ACTIVE',
            verifiedAt: expect.any(Date),
          }),
        }),
      );

      expect(
        reviewTxMock.accountVerificationRecord.create,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            merchantAccountId: accountId,
            method: 'ADMIN_MANUAL_REVIEW',
            evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
            evidenceReference: approvalPayload.evidenceReference,
            status: 'APPROVED',
            reviewedByUserId: superAdminId,
          }),
        }),
      );

      expect(reviewTxMock.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorUserId: superAdminId,
            action: 'MERCHANT_ACCOUNT_APPROVED',
            targetType: 'MERCHANT_ACCOUNT',
            targetId: accountId,
            businessId,
            metadata: {
              accountStatus: 'ACTIVE',
              verificationStatus: 'APPROVED',
              reasonCode: 'OWNERSHIP_CONFIRMED',
              evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
            },
          }),
        }),
      );

      expect(response.body.merchantAccount).toEqual(
        expect.objectContaining({
          id: accountId,
          businessId,
          status: 'ACTIVE',
          maskedAccountNumber: '****1234',
        }),
      );

      expect(response.body.merchantAccount).not.toHaveProperty(
        'encryptedAccountNumber',
      );
      expect(response.body.merchantAccount).not.toHaveProperty('accountNumber');

      expect(response.body.verificationRecord).toEqual(
        expect.objectContaining({
          status: 'APPROVED',
          evidenceType: 'OFFICIAL_PROVIDER_CHANNEL',
        }),
      );

      const auditData = reviewTxMock.auditLog.create.mock.calls[0][0].data;

      expect(auditData.metadata).not.toHaveProperty('evidenceReference');
      expect(auditData.metadata).not.toHaveProperty('notes');
    });

    it('rejects eligible accounts and records the rejection', async () => {
      reviewTxMock.merchantAccount.findUniqueOrThrow.mockResolvedValueOnce({
        id: accountId,
        businessId,
        branchId: null,
        providerId: '123e4567-e89b-42d3-a456-426614174022',
        accountName: 'Main Merchant Account',
        maskedAccountNumber: '****1234',
        currency: 'ETB',
        status: 'REJECTED',
        isDefault: true,
        verifiedAt: null,
      });

      reviewTxMock.accountVerificationRecord.create.mockResolvedValueOnce({
        id: '123e4567-e89b-42d3-a456-426614174024',
        merchantAccountId: accountId,
        method: 'ADMIN_MANUAL_REVIEW',
        evidenceType: null,
        evidenceReference: null,
        status: 'REJECTED',
        reviewedByUserId: superAdminId,
        reasonCode: 'OWNERSHIP_NOT_CONFIRMED',
        notes: 'Ownership could not be confirmed.',
        reviewedAt: new Date('2026-12-18T12:00:00.000Z'),
      });

      const response = await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          action: 'REJECT',
          reasonCode: 'OWNERSHIP_NOT_CONFIRMED',
          notes: 'Ownership could not be confirmed.',
        })
        .expect(200);

      expect(reviewTxMock.merchantAccount.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'REJECTED',
            verifiedAt: null,
          }),
        }),
      );

      expect(
        reviewTxMock.accountVerificationRecord.create,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'REJECTED',
            reviewedByUserId: superAdminId,
          }),
        }),
      );

      expect(reviewTxMock.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'MERCHANT_ACCOUNT_REJECTED',
            targetId: accountId,
          }),
        }),
      );

      expect(response.body.merchantAccount.status).toBe('REJECTED');
      expect(response.body.verificationRecord.status).toBe('REJECTED');
    });

    it('rejects accounts that have already been reviewed', async () => {
      reviewTxMock.accountVerificationRecord.findFirst.mockResolvedValueOnce({
        id: '123e4567-e89b-42d3-a456-426614174025',
      });

      await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send(approvalPayload)
        .expect(409);

      expect(
        reviewTxMock.accountVerificationRecord.create,
      ).not.toHaveBeenCalled();
      expect(reviewTxMock.auditLog.create).not.toHaveBeenCalled();
    });

    it('rejects accounts that are no longer eligible for review', async () => {
      reviewTxMock.merchantAccount.updateMany.mockResolvedValueOnce({
        count: 0,
      });

      await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send(approvalPayload)
        .expect(409);

      expect(
        reviewTxMock.accountVerificationRecord.create,
      ).not.toHaveBeenCalled();
      expect(reviewTxMock.auditLog.create).not.toHaveBeenCalled();
    });

    it('returns not found when the merchant account does not exist', async () => {
      reviewTxMock.merchantAccount.updateMany.mockResolvedValueOnce({
        count: 0,
      });
      reviewTxMock.merchantAccount.findUnique.mockResolvedValueOnce(null);

      await request(app.getHttpServer())
        .patch(`/api/admin/merchant-accounts/${accountId}/review`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send(approvalPayload)
        .expect(404);

      expect(
        reviewTxMock.accountVerificationRecord.create,
      ).not.toHaveBeenCalled();
      expect(reviewTxMock.auditLog.create).not.toHaveBeenCalled();
    });
  });
});
