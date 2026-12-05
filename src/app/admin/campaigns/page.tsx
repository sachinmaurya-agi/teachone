import { ActionForm } from "@/components/action-form";
import { Badge, Card, CardContent, CardHeader, CardTitle, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { campaignStatusAction, createCampaignAction } from "@/lib/actions/admin-actions";
import { requireRole } from "@/lib/auth";
import { listSubjectCatalog } from "@/lib/services/admin-service";
import { getCampaignsWithProgress } from "@/lib/services/impact-service";
import { formatDate } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campaigns" };

export default async function AdminCampaignsPage() {
  await requireRole(["ADMIN"]);
  const [campaigns, catalog] = await Promise.all([getCampaignsWithProgress(false), listSubjectCatalog()]);
  return (
    <>
      <PageHeader title="Volunteering campaigns" description="Progress counts confirmed sessions by registered tutors within the campaign dates." />
      <Card className="mb-6">
        <CardHeader><CardTitle>Create a campaign</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={createCampaignAction} submitLabel="Create campaign" resetOnSuccess>
            <Field label="Title" htmlFor="title" required><Input id="title" name="title" required placeholder="Teach Python to 20 beginners" /></Field>
            <Field label="Description" htmlFor="description" required><Textarea id="description" name="description" required /></Field>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Subject" htmlFor="subjectId">
                <Select id="subjectId" name="subjectId" defaultValue="">
                  <option value="">Any subject</option>
                  {catalog.map((c) => <optgroup key={c.id} label={c.name}>{c.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}
                </Select>
              </Field>
              <Field label="Target sessions" htmlFor="targetSessions" required><Input id="targetSessions" name="targetSessions" type="number" min={1} required defaultValue={20} /></Field>
              <Field label="Start date" htmlFor="startDate" required><Input id="startDate" name="startDate" type="date" required /></Field>
              <Field label="End date" htmlFor="endDate" required><Input id="endDate" name="endDate" type="date" required /></Field>
            </div>
          </ActionForm>
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {campaigns.map((c) => (
          <Card key={c.id} className="flex flex-col gap-2 p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold">{c.title}</p>
              <Badge tone={c.status === "ACTIVE" ? "success" : "neutral"}>{c.status.toLowerCase()}</Badge>
            </div>
            <p className="text-sm text-muted">{c.description}</p>
            <p className="text-xs text-muted">{c.subject?.name ?? "Any subject"} · {formatDate(c.startDate, "UTC")} – {formatDate(c.endDate, "UTC")}</p>
            <p className="text-sm font-medium">{c.progress} / {c.targetSessions} confirmed sessions · {c.volunteers} volunteers</p>
            <div className="flex flex-wrap gap-2">
              {(["ACTIVE", "COMPLETED", "ARCHIVED"] as const).filter((s) => s !== c.status).map((s) => (
                <ActionForm key={s} action={campaignStatusAction.bind(null, c.id, s)} submitLabel={`Mark ${s.toLowerCase()}`} submitVariant="outline" inline />
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
