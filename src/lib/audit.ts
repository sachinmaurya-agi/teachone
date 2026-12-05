import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "./db";

type Tx = Prisma.TransactionClient | PrismaClient;

/** Records a sensitive action. Pass the transaction client to keep it atomic. */
export async function audit(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  metadata?: Prisma.InputJsonValue,
  tx: Tx = db,
) {
  await tx.auditLog.create({ data: { actorId, action, entityType, entityId, metadata } });
}
