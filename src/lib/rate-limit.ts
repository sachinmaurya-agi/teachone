import { db } from "./db";
import { RateLimitError } from "./errors";

/**
 * Fixed-window rate limiter stored in Postgres so it works on serverless
 * hosting (no shared memory between invocations).
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  if (process.env.DISABLE_RATE_LIMIT === "true") return;
  const now = new Date();
  const windowStartCutoff = new Date(now.getTime() - windowSeconds * 1000);
  const existing = await db.rateLimit.findUnique({ where: { key } });
  if (!existing || existing.windowStart < windowStartCutoff) {
    await db.rateLimit.upsert({
      where: { key },
      create: { key, count: 1, windowStart: now },
      update: { count: 1, windowStart: now },
    });
    return;
  }
  if (existing.count >= limit) throw new RateLimitError();
  await db.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
}
