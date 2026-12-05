import { ActionForm } from "@/components/action-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, PageHeader } from "@/components/ui";
import { updateBadgeAction, updateSettingsAction } from "@/lib/actions/admin-actions";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Platform settings" };

export default async function AdminSettingsPage() {
  await requireRole(["ADMIN"]);
  const [settings, badges] = await Promise.all([getSettings(), db.badge.findMany({ orderBy: [{ thresholdType: "asc" }, { thresholdValue: "asc" }] })]);
  return (
    <>
      <PageHeader title="Platform settings" description="Configure jurisdiction-specific rules and recognition. Changes are audit-logged." />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Safeguarding & deployment</CardTitle>
          <CardDescription>Learners younger than the minimum age can only join through a guardian.</CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm action={updateSettingsAction} submitLabel="Save settings">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Minimum age for independent accounts" htmlFor="minimumIndependentAge" required>
                <Input id="minimumIndependentAge" name="minimumIndependentAge" type="number" min={13} max={21} defaultValue={settings.minimumIndependentAge} required />
              </Field>
              <Field label="Support email" htmlFor="supportEmail" hint="Shown to users who need help. Leave blank to hide."><Input id="supportEmail" name="supportEmail" type="email" defaultValue={settings.supportEmail} /></Field>
              <Field label="Safeguarding contact" htmlFor="safeguardingContact" hint="Email or phone of your safeguarding lead. Shown on the safeguarding and report pages."><Input id="safeguardingContact" name="safeguardingContact" defaultValue={settings.safeguardingContact} /></Field>
            </div>
          </ActionForm>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Badges</CardTitle>
          <CardDescription>Set thresholds and optional minimum average rating so badges reward reliability and quality.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {badges.map((b) => (
            <ActionForm key={b.id} action={updateBadgeAction.bind(null, b.id)} submitLabel="Save" submitVariant="outline" className="rounded-xl border border-line p-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <p className="font-medium">{b.name}</p>
                <p className="text-xs text-muted">{b.description} · {b.thresholdType.toLowerCase().replaceAll("_", " ")}</p>
              </div>
              <Field label="Threshold" htmlFor={`t-${b.id}`} required><Input id={`t-${b.id}`} name="thresholdValue" type="number" min={1} defaultValue={b.thresholdValue} className="w-28" /></Field>
              <Field label="Min. rating" htmlFor={`r-${b.id}`}><Input id={`r-${b.id}`} name="minAverageRating" type="number" min={1} max={5} step={0.1} defaultValue={b.minAverageRating ?? ""} className="w-28" /></Field>
            </ActionForm>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
