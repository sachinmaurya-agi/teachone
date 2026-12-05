import { Trash2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { AvailabilityEditor } from "@/components/availability-editor";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Container, EmptyState, Field, Input, PageHeader } from "@/components/ui";
import { addBlockedDateAction, removeBlockedDateAction, saveAvailabilityAction } from "@/lib/actions/tutor-actions";
import { requireRole } from "@/lib/auth";
import { getTutorProfileByUser } from "@/lib/services/tutor-service";
import { zonedParts } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manage availability" };

export default async function AvailabilityPage() {
  const user = await requireRole(["TUTOR"], "/tutor/availability");
  const profile = await getTutorProfileByUser(user.id);
  const windows = profile?.availability.filter((a) => a.isActive).map((a) => ({ dayOfWeek: a.dayOfWeek, startMinute: a.startMinute, endMinute: a.endMinute })) ?? [];
  const today = zonedParts(new Date(), user.timezone).dateKey;
  const upcomingBlocked = profile?.blockedDates.filter((b) => b.date >= today) ?? [];

  return (
    <Container className="max-w-3xl py-12">
      <PageHeader title="Manage availability" description="Learners can only request times inside these windows. Sessions are 30 or 60 minutes." />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Weekly availability</CardTitle>
          <CardDescription>Add as many windows as you like. Example: Monday 6–7 PM, Saturday 10 AM–12 PM.</CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm action={saveAvailabilityAction} submitLabel="Save availability">
            <AvailabilityEditor initial={windows} timezone={user.timezone} />
          </ActionForm>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Blocked dates</CardTitle>
          <CardDescription>Going away? Block a date and no one can request a session on it.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ActionForm action={addBlockedDateAction} submitLabel="Block date" resetOnSuccess className="sm:flex-row sm:items-end">
            <Field label="Date" htmlFor="date" required>
              <Input id="date" name="date" type="date" min={today} required />
            </Field>
            <Field label="Reason (private)" htmlFor="reason" className="flex-1">
              <Input id="reason" name="reason" maxLength={120} />
            </Field>
          </ActionForm>
          {upcomingBlocked.length ? (
            <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
              {upcomingBlocked.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <span><span className="font-medium">{b.date}</span>{b.reason ? <span className="text-muted"> · {b.reason}</span> : null}</span>
                  <ActionForm action={removeBlockedDateAction.bind(null, b.id)} submitLabel="Remove" submitVariant="ghost" inline />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No blocked dates" />
          )}
          <p className="flex items-center gap-1 text-xs text-muted"><Trash2 className="size-3" aria-hidden /> Blocking a date does not cancel sessions already scheduled — cancel those from the session page.</p>
        </CardContent>
      </Card>
    </Container>
  );
}
