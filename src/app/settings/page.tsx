import { ActionForm } from "@/components/action-form";
import { TimezoneHint } from "@/components/timezone-hint";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Checkbox, Container, Field, Input, PageHeader, Select } from "@/components/ui";
import { updateAccountAction, deactivateAccountAction } from "@/lib/actions/account-actions";
import { changePasswordAction } from "@/lib/actions/auth-actions";
import { VerifyEmailBanner } from "@/components/verify-banner";
import { requireUser } from "@/lib/auth";
import { LANGUAGES } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account settings" };

const TIMEZONES = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["UTC"];

export default async function SettingsPage() {
  const user = await requireUser("/settings");
  return (
    <Container className="max-w-2xl py-10">
      <PageHeader title="Account settings" description={`Signed in as ${user.email}`} />
      <VerifyEmailBanner verified={Boolean(user.emailVerified)} />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader><CardTitle>Profile & preferences</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={updateAccountAction} submitLabel="Save settings">
              <Field label="Name" htmlFor="name" required><Input id="name" name="name" defaultValue={user.name} required /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Country" htmlFor="country" required><Input id="country" name="country" defaultValue={user.country} required /></Field>
                <Field label="Preferred language" htmlFor="preferredLanguage" required>
                  <Select id="preferredLanguage" name="preferredLanguage" defaultValue={user.preferredLanguage}>
                    {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Timezone" htmlFor="timezone" required hint="All times on TeachOne are shown in this timezone.">
                <Select id="timezone" name="timezone" defaultValue={user.timezone}>
                  {(TIMEZONES.includes(user.timezone) ? TIMEZONES : [user.timezone, ...TIMEZONES]).map((t) => <option key={t}>{t}</option>)}
                </Select>
              </Field>
              <TimezoneHint current={user.timezone} />
              <Checkbox
                name="emailNotifications"
                defaultChecked={user.emailNotifications}
                label="Send me non-essential emails (reminders, new requests, badges). Essential emails such as session confirmations and safety notices are always sent."
              />
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Change password</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={changePasswordAction} submitLabel="Update password" resetOnSuccess>
              <Field label="Current password" htmlFor="currentPassword" required><Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required /></Field>
              <Field label="New password" htmlFor="newPassword" required><Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={8} required /></Field>
              <Field label="Confirm new password" htmlFor="confirm" required><Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required /></Field>
            </ActionForm>
          </CardContent>
        </Card>

        <Card className="border-red-200">
          <CardHeader>
            <CardTitle>Deactivate account and delete personal data</CardTitle>
            <CardDescription>
              Your name, email and profile details are removed and you are signed out everywhere. Anonymised session and volunteer-hour records are kept so that other people&apos;s histories stay accurate.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={deactivateAccountAction} submitLabel="Deactivate my account" submitVariant="danger" confirmMessage="This cannot be undone. Continue?">
              <Field label='Type "DELETE" to confirm' htmlFor="confirm-delete" required><Input id="confirm-delete" name="confirm" required autoComplete="off" /></Field>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
    </Container>
  );
}
