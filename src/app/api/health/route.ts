import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Uptime check: confirms the app can reach its database. */
export async function GET() {
  const start = performance.now();
  try {
    await db.$queryRaw`SELECT 1`;
    const ms = Math.round(performance.now() - start);
    return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store", "Server-Timing": `db;dur=${ms}` } });
  } catch {
    return Response.json({ status: "database unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
