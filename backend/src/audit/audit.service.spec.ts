import { Prisma } from '../generated/prisma/client.js';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  let service: AuditService;

  const create = jest.fn();

  const tx = {
    auditLog: {
      create,
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuditService();
    create.mockResolvedValue({
      id: 'audit-uuid',
      actorUserId: 'admin-uuid',
      action: 'MERCHANT_ACCOUNT_APPROVED',
    });
  });

  it('creates an audit record using the supplied transaction', async () => {
    const input = {
      actorUserId: 'admin-uuid',
      action: 'MERCHANT_ACCOUNT_APPROVED',
      targetType: 'MERCHANT_ACCOUNT',
      targetId: 'account-uuid',
      businessId: 'business-uuid',
      metadata: {
        accountStatus: 'ACTIVE',
        verificationStatus: 'APPROVED',
        reasonCode: 'OWNERSHIP_CONFIRMED',
      },
    };

    await service.record(tx as unknown as Prisma.TransactionClient, input);

    expect(create).toHaveBeenCalledWith({
      data: input,
    });
  });

  it('propagates database errors', async () => {
    create.mockRejectedValue(new Error('Database unavailable.'));

    await expect(
      service.record(tx as unknown as Prisma.TransactionClient, {
        actorUserId: 'admin-uuid',
        action: 'MERCHANT_ACCOUNT_REJECTED',
        targetType: 'MERCHANT_ACCOUNT',
        targetId: 'account-uuid',
      }),
    ).rejects.toThrow('Database unavailable.');
  });
});
