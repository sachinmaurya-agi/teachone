import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { learnerSideUserIds, notify } from "@/lib/notify";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

/** Daily (Vercel Cron) — reminds participants about sessions in the next 30 hours. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const now = new Date();
  const sessions = await db.learningSession.findMany({
    where: { status: "SCHEDULED", reminderSentAt: null, scheduledStart: { gt: now, lt: new Date(now.getTime() + 30 * 3600 * 1000) } },
    include: {
      tutor: { include: { user: { select: { timezone: true } } } },
      learnerProfile: { include: { guardianLinks: { select: { guardianId: true, consentStatus: true } } } },
    },
  });
  for (const s of sessions) {
    await notify(
      [s.tutor.userId, ...learnerSideUserIds(s.learnerProfile)],
      {
        title: "Upcoming session reminder",
        description: `"${s.topic}" starts ${formatDateTime(s.scheduledStart, s.tutor.user.timezone)} (tutor's time).${s.supervisionRequired ? " Guardian supervision is required." : ""}`,
        type: "SESSION_UPCOMING",
        link: `/sessions/${s.id}`,
      },
      { email: "optional" },
    );
    await db.learningSession.update({ where: { id: s.id }, data: { reminderSentAt: new Date() } });
  }
  return NextResponse.json({ reminded: sessions.length });
}
