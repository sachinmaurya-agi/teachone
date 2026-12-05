import Link from "next/link";
import type { SessionStatus } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { SessionStatusBadge } from "@/components/session-list";
import { Card, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import { resolveSessionAction, revokeContributionAction } from "@/lib/actions/admin-actions";
import { requireRole } from "@/lib/auth";
import { SESSION_STATUS_LABEL } from "@/lib/constants";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sessions" };

const STATUSES = Object.keys(SESSION_STATUS_LABEL) as SessionStatus[];

export default async function AdminSessionsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const actor = await requireRole(["ADMIN", "MODERATOR"]);
  const { status = "UNDER_REVIEW" } = await searchParams;
  const filter = STATUSES.includes(status as SessionStatus) ? (status as SessionStatus) : undefined;
  const sessions = await db.learningSession.findMany({
    where: filter ? { status: filter } : undefined,
    include: {
      subject: true,
      tutor: { include: { user: { select: { name: true } } } },
      learnerProfile: { select: { displayName: true, profileType: true } },
      completion: true,
      contribution: true,
    },
    orderBy: { scheduledStart: "desc" },
    take: 50,
  });

  return (
    <>
      <PageHeader title="Sessions" description="Resolve disputed completion records. Hour corrections are made by revoking a contribution — never by editing hours." />
      <nav aria-label="Filter by status" className="mb-6 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Link key={s} href={`/admin/sessions?status=${s}`} aria-current={status === s ? "page" : undefined} className={`rounded-full border px-3 py-1.5 text-sm ${status === s ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
            {SESSION_STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>
      {sessions.length === 0 ? <EmptyState title="No sessions with this status" /> : null}
      <div className="flex flex-col gap-3">
        {sessions.map((s) => (
          <Card key={s.id} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Link href={`/sessions/${s.id}`} className="font-semibold hover:text-brand">{s.subject.name}: {s.topic}</Link>
                <p className="text-sm text-muted">
                  {s.tutor.displayName || s.tutor.user.name} → {s.learnerProfile.displayName}{s.learnerProfile.profileType === "MINOR" ? " (minor)" : ""} · {formatDateTime(s.scheduledStart, actor.timezone)}
                </p>
                {s.disputeReason ? <p className="mt-1 text-sm text-danger">Dispute: {s.disputeReason}</p> : null}
                {s.contribution ? <p className="mt-1 text-xs text-muted">Contribution: {s.contribution.confirmedMinutes} min ({s.contribution.confirmationStatus.toLowerCase()})</p> : null}
              </div>
              <SessionStatusBadge status={s.status} />
            </div>
            {s.status === "UNDER_REVIEW" || s.status === "AWAITING_CONFIRMATION" ? (
              <ActionForm action={resolveSessionAction.bind(null, s.id)} submitLabel="Resolve" className="mt-3 sm:flex-row sm:items-start" >
                <Select name="outcome" required defaultValue="" aria-label="Outcome" className="sm:w-56">
                  <option value="" disabled>Outcome…</option>
                  <option value="COMPLETED">Confirm as completed</option>
                  <option value="NO_SHOW">No show</option>
                  <option value="CANCELLED">Cancelled</option>
                </Select>
                <Input name="note" required placeholder="Decision note (audit log)" aria-label="Decision note" />
              </ActionForm>
            ) : null}
            {actor.role === "ADMIN" && s.contribution?.confirmationStatus === "CONFIRMED" ? (
              <details className="mt-3">
                <summary className="text-sm font-medium text-danger">Revoke volunteer hours</summary>
                <ActionForm action={revokeContributionAction.bind(null, s.id)} submitLabel="Revoke contribution" submitVariant="danger" confirmMessage="Revoke these hours? This is audit-logged." className="mt-2">
                  <Input name="reason" required placeholder="Reason (audit log)" aria-label="Reason" />
                </ActionForm>
              </details>
            ) : null}
          </Card>
        ))}
      </div>
    </>
  );
}
