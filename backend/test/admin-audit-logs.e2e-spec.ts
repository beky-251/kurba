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

  const prismaMock = {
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
});
