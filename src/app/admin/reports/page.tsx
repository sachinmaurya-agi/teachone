import Link from "next/link";
import type { ReportStatus } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui";
import { feedbackModerationAction } from "@/lib/actions/admin-actions";
import { requireRole } from "@/lib/auth";
import { REPORT_STATUS_LABEL, reportCategoryLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { listReports } from "@/lib/services/report-service";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Safeguarding" };

const STATUSES = Object.keys(REPORT_STATUS_LABEL) as ReportStatus[];

export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const actor = await requireRole(["ADMIN", "MODERATOR"]);
  const { status } = await searchParams;
  const filter = STATUSES.includes(status as ReportStatus) ? (status as ReportStatus) : undefined;
  const [reports, flagged] = await Promise.all([
    listReports(actor, filter),
    db.sessionFeedback.findMany({ where: { moderationStatus: "FLAGGED" }, include: { session: { select: { id: true, topic: true } } }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <>
      <PageHeader title="Safeguarding dashboard" description="Restricted to moderators and administrators. Viewing a report is audit-logged." />
      <nav aria-label="Filter by status" className="mb-6 flex flex-wrap gap-2">
        <Link href="/admin/reports" aria-current={!filter ? "page" : undefined} className={`rounded-full border px-3 py-1.5 text-sm ${!filter ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>All</Link>
        {STATUSES.map((s) => (
          <Link key={s} href={`/admin/reports?status=${s}`} aria-current={filter === s ? "page" : undefined} className={`rounded-full border px-3 py-1.5 text-sm ${filter === s ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
            {REPORT_STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>
      {reports.length ? (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase text-muted">
              <tr><th className="p-3">Report</th><th className="p-3">Category</th><th className="p-3">Submitted</th><th className="p-3">Status</th><th className="p-3">Assigned</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-canvas">
                  <td className="p-3"><Link href={`/admin/reports/${r.id}`} className="font-mono font-semibold text-brand hover:underline">{r.reference}</Link></td>
                  <td className="p-3">{reportCategoryLabel(r.category)}</td>
                  <td className="p-3 text-muted">{formatDateTime(r.createdAt, actor.timezone)}</td>
                  <td className="p-3"><Badge tone={r.status === "RESOLVED" ? "success" : r.status === "ESCALATED" ? "danger" : "accent"}>{REPORT_STATUS_LABEL[r.status]}</Badge></td>
                  <td className="p-3 text-muted">{r.assignedModerator?.name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <EmptyState title="No reports" />
      )}

      <Card id="feedback" className="mt-8 scroll-mt-20">
        <CardHeader><CardTitle>Feedback held for moderation</CardTitle></CardHeader>
        <CardContent>
          {flagged.length ? (
            <ul className="flex flex-col gap-3">
              {flagged.map((f) => (
                <li key={f.id} className="rounded-xl border border-line p-3 text-sm">
                  <p className="text-muted">On <Link href={`/sessions/${f.session.id}`} className="underline">{f.session.topic}</Link></p>
                  <p className="mt-1">“{f.comments}”</p>
                  <div className="mt-2 flex gap-2">
                    <ActionForm action={feedbackModerationAction.bind(null, f.id, "VISIBLE")} submitLabel="Approve" submitVariant="outline" inline />
                    <ActionForm action={feedbackModerationAction.bind(null, f.id, "HIDDEN")} submitLabel="Hide" submitVariant="danger" inline />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Nothing held for moderation" />
          )}
        </CardContent>
      </Card>
    </>
  );
}
