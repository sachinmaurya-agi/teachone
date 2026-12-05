import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, CardContent, CardHeader, CardTitle, Checkbox, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { setAccountStatusAction, updateReportAction } from "@/lib/actions/admin-actions";
import { requireRole } from "@/lib/auth";
import { REPORT_STATUS_LABEL, reportCategoryLabel } from "@/lib/constants";
import { NotFoundError } from "@/lib/errors";
import { getReport } from "@/lib/services/report-service";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Safety report" };

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole(["ADMIN", "MODERATOR"]);
  const { id } = await params;
  let r;
  try {
    r = await getReport(actor, id);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title={`Report ${r.reference}`} description={reportCategoryLabel(r.category)} actions={<Badge tone={r.status === "RESOLVED" ? "success" : "accent"}>{REPORT_STATUS_LABEL[r.status]}</Badge>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              <div><dt className="text-muted">Report ID</dt><dd className="font-mono">{r.id}</dd></div>
              <div><dt className="text-muted">Submitted</dt><dd>{formatDateTime(r.createdAt, actor.timezone)}</dd></div>
              <div><dt className="text-muted">Reporter account</dt><dd>{r.reporter.name} · {r.reporter.role.toLowerCase()} · <span className="font-mono text-xs">{r.reporter.id}</span></dd></div>
              <div><dt className="text-muted">Involved account</dt><dd>{r.reportedUser ? <>{r.reportedUser.name} · {r.reportedUser.role.toLowerCase()} · {r.reportedUser.accountStatus.toLowerCase()} · <span className="font-mono text-xs">{r.reportedUser.id}</span></> : "—"}</dd></div>
              <div><dt className="text-muted">Session</dt><dd>{r.session ? <Link href={`/sessions/${r.session.id}`} className="text-brand underline">{r.session.topic} ({r.session.status.toLowerCase()})</Link> : "—"}</dd></div>
              <div><dt className="text-muted">Description</dt><dd className="whitespace-pre-line rounded-lg bg-canvas p-3">{r.description}</dd></div>
              {r.resolution ? <div><dt className="text-muted">Resolution</dt><dd>{r.resolution}</dd></div> : null}
            </dl>
          </CardContent>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle>Investigation</CardTitle></CardHeader>
            <CardContent>
              <ActionForm action={updateReportAction.bind(null, r.id)} submitLabel="Update report">
                <Field label="Status" htmlFor="status" required>
                  <Select id="status" name="status" defaultValue={r.status}>
                    {Object.entries(REPORT_STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Select>
                </Field>
                <Field label="Moderator notes (internal)" htmlFor="moderatorNotes"><Textarea id="moderatorNotes" name="moderatorNotes" defaultValue={r.moderatorNotes ?? ""} maxLength={4000} /></Field>
                <Field label="Resolution" htmlFor="resolution" hint="Required to resolve."><Textarea id="resolution" name="resolution" defaultValue={r.resolution ?? ""} maxLength={2000} /></Field>
                <Checkbox name="assignToMe" defaultChecked={!r.assignedModerator} label={`Assign to me${r.assignedModerator ? ` (currently ${r.assignedModerator.name})` : ""}`} />
              </ActionForm>
            </CardContent>
          </Card>
          {r.reportedUser && r.reportedUser.accountStatus === "ACTIVE" ? (
            <Card className="border-red-200">
              <CardHeader><CardTitle>Suspend involved account</CardTitle></CardHeader>
              <CardContent>
                <ActionForm action={setAccountStatusAction.bind(null, r.reportedUser.id)} submitLabel="Suspend account" submitVariant="danger" confirmMessage="Suspend this account now?">
                  <input type="hidden" name="status" value="SUSPENDED" />
                  <Input name="reason" required defaultValue={`Safety report ${r.reference}`} aria-label="Reason" />
                </ActionForm>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
