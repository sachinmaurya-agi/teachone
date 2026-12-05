import Link from "next/link";
import { AlertTriangle, ClipboardList, Flag, MessageSquareWarning, Users } from "lucide-react";
import { HoursByMonthChart } from "@/components/impact-charts";
import { Alert, Card, CardContent, CardHeader, CardTitle, PageHeader, StatCard } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { SESSION_STATUS_LABEL } from "@/lib/constants";
import { db } from "@/lib/db";
import { getImpactStats } from "@/lib/services/impact-service";
import { formatHours } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin overview" };

export default async function AdminOverviewPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  await requireRole(["ADMIN", "MODERATOR"]);
  const { denied } = await searchParams;
  const [pendingApps, openReports, underReview, flagged, roleCounts, sessionCounts, impact] = await Promise.all([
    db.tutorProfile.count({ where: { verificationStatus: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
    db.safetyReport.count({ where: { status: { not: "RESOLVED" } } }),
    db.learningSession.count({ where: { status: "UNDER_REVIEW" } }),
    db.sessionFeedback.count({ where: { moderationStatus: "FLAGGED" } }),
    db.user.groupBy({ by: ["role"], _count: { _all: true } }),
    db.learningSession.groupBy({ by: ["status"], _count: { _all: true } }),
    getImpactStats(),
  ]);
  return (
    <>
      <PageHeader title="Operations overview" description="What needs attention today." />
      {denied ? <Alert tone="warning" className="mb-6">That page is restricted to administrators.</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/admin/tutors"><StatCard label="Applications to review" value={pendingApps} icon={<ClipboardList />} /></Link>
        <Link href="/admin/reports"><StatCard label="Open safety reports" value={openReports} icon={<Flag />} /></Link>
        <Link href="/admin/sessions?status=UNDER_REVIEW"><StatCard label="Sessions under review" value={underReview} icon={<AlertTriangle />} /></Link>
        <Link href="/admin/reports#feedback"><StatCard label="Feedback held for moderation" value={flagged} icon={<MessageSquareWarning />} /></Link>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Users by role</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid grid-cols-2 gap-3 text-sm">
              {roleCounts.map((r) => (
                <li key={r.role} className="flex justify-between rounded-lg bg-canvas px-3 py-2"><span>{r.role.toLowerCase()}</span><span className="font-semibold">{r._count._all}</span></li>
              ))}
            </ul>
            <Link href="/admin/users" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand"><Users className="size-4" /> Manage users</Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Sessions by status</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid grid-cols-2 gap-3 text-sm">
              {sessionCounts.map((s) => (
                <li key={s.status} className="flex justify-between rounded-lg bg-canvas px-3 py-2"><span>{SESSION_STATUS_LABEL[s.status]}</span><span className="font-semibold">{s._count._all}</span></li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <Card className="mt-6">
        <CardHeader><CardTitle>Confirmed hours per month · {formatHours(impact.totalMinutes)} h total</CardTitle></CardHeader>
        <CardContent><HoursByMonthChart data={impact.hoursByMonth} /></CardContent>
      </Card>
    </>
  );
}
