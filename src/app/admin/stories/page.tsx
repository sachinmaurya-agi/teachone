import { ActionForm } from "@/components/action-form";
import { Badge, Card, CardContent, CardHeader, CardTitle, Checkbox, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { createStoryAction, storyPublishAction } from "@/lib/actions/admin-actions";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stories" };

export default async function AdminStoriesPage() {
  await requireRole(["ADMIN"]);
  const stories = await db.story.findMany({ orderBy: { createdAt: "desc" } });
  return (
    <>
      <PageHeader title="Learning stories" description="Stories need participant consent, must not identify minors, and must be labelled as illustrative or verified." />
      <Card className="mb-6">
        <CardHeader><CardTitle>New story</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={createStoryAction} submitLabel="Save story" resetOnSuccess>
            <Field label="Title" htmlFor="title" required><Input id="title" name="title" required /></Field>
            <Field label="Story" htmlFor="body" required hint="No surnames, school names, photos or other identifying details of minors."><Textarea id="body" name="body" required className="min-h-32" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Attribution" htmlFor="attribution" required><Input id="attribution" name="attribution" required placeholder="A volunteer tutor from Pune" /></Field>
              <Field label="Type" htmlFor="kind" required>
                <Select id="kind" name="kind" defaultValue="ILLUSTRATIVE">
                  <option value="ILLUSTRATIVE">Illustrative story</option>
                  <option value="VERIFIED_TESTIMONIAL">Verified real-life testimonial</option>
                </Select>
              </Field>
            </div>
            <Checkbox name="consentRecorded" label="Participant consent has been recorded (guardian consent for minors)." />
            <Checkbox name="published" label="Publish now" />
          </ActionForm>
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {stories.map((s) => (
          <Card key={s.id} className="flex flex-col gap-2 p-5">
            <div className="flex flex-wrap gap-2">
              <Badge tone={s.kind === "VERIFIED_TESTIMONIAL" ? "success" : "neutral"}>{s.kind === "VERIFIED_TESTIMONIAL" ? "Verified" : "Illustrative"}</Badge>
              <Badge tone={s.published ? "brand" : "neutral"}>{s.published ? "Published" : "Draft"}</Badge>
              {s.consentRecorded ? <Badge tone="success">Consent recorded</Badge> : null}
            </div>
            <p className="font-semibold">{s.title}</p>
            <p className="line-clamp-3 text-sm text-muted">{s.body}</p>
            <ActionForm action={storyPublishAction.bind(null, s.id, !s.published)} submitLabel={s.published ? "Unpublish" : "Publish"} submitVariant="outline" inline />
          </Card>
        ))}
      </div>
    </>
  );
}
