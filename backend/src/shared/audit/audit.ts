import { prisma } from "../prisma/client.js";

export async function writeAudit(input: {
  tenantId: string;
  outletId?: string;
  actorUserId?: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeState?: unknown;
  afterState?: unknown;
  correlationId: string;
}) {
  await prisma.auditLog.create({
    data: {
      tenantId: input.tenantId,
      outletId: input.outletId,
      actorUserId: input.actorUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeState: input.beforeState as never,
      afterState: input.afterState as never,
      correlationId: input.correlationId
    }
  });
}
