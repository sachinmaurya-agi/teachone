import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * On Neon (production) queries go through Neon's serverless driver over
 * WebSockets, which suits short-lived serverless functions: no TCP pool that
 * goes stale when the database scales to zero. Anywhere else (local
 * development, tests) Prisma's standard engine connects directly.
 */
function createClient() {
  const url = process.env.DATABASE_URL ?? "";
  if (/\.neon\.tech[:/]/.test(url)) {
    return new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) });
  }
  return new PrismaClient();
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
