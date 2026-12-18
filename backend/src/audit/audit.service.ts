import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

export interface CreateAuditLogInput {
  actorUserId: string;
  action: string;
  targetType: string;
  targetId: string;
  businessId?: string;
  metadata?: Prisma.InputJsonObject;
}

@Injectable()
export class AuditService {
  async record(tx: Prisma.TransactionClient, input: CreateAuditLogInput) {
    return tx.auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        businessId: input.businessId,
        metadata: input.metadata,
      },
    });
  }
}
