import { ActionForm } from "@/components/action-form";
import { Alert, Card, Container, Field, PageHeader, Select, Textarea } from "@/components/ui";
import { reportConcernAction } from "@/lib/actions/session-actions";
import { requireUser } from "@/lib/auth";
import { REPORT_CATEGORIES } from "@/lib/constants";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Report a concern" };

export default async function ReportPage() {
  await requireUser("/report");
  const settings = await getSettings();
  return (
    <Container className="max-w-2xl py-10">
      <PageHeader title="Report a concern" description="Reports are confidential and only seen by our safeguarding team." />
      <Alert tone="danger" title="If someone is in immediate danger" className="mb-6">
        Contact your local emergency services first.
        {settings.safeguardingContact ? ` You can also contact our safeguarding lead at ${settings.safeguardingContact}.` : null}
      </Alert>
      <Card className="p-6">
        <ActionForm action={reportConcernAction} submitLabel="Send report" submitVariant="danger" resetOnSuccess>
          <Field label="Category" htmlFor="category" required>
            <Select id="category" name="category" required defaultValue="">
              <option value="" disabled>Choose…</option>
              {REPORT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          </Field>
          <Field label="What happened?" htmlFor="description" required hint="Include dates and which session or profile this relates to, if any.">
            <Textarea id="description" name="description" required minLength={10} maxLength={2000} className="min-h-40" />
          </Field>
        </ActionForm>
      </Card>
      <p className="mt-4 text-sm text-muted">To report something about a specific session, you can also use the form on that session&apos;s page.</p>
    </Container>
  );
}
