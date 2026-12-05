import Link from "next/link";
import { ShieldCheck, UserPlus } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { LearnerOverview } from "@/components/learner-overview";
import { RecentActivity } from "@/components/recent-activity";
import { SubjectPicker } from "@/components/subject-picker";
import { VerifyEmailBanner } from "@/components/verify-banner";
import { Alert, Badge, ButtonLink, Card, CardContent, CardHeader, CardTitle, Container, EmptyState, Field, Input, PageHeader, Select } from "@/components/ui";
import { updateMinorProfileAction, withdrawConsentAction } from "@/lib/actions/learner-actions";
import { requireRole } from "@/lib/auth";
import { EDUCATION_LEVELS, LANGUAGES, educationLabel } from "@/lib/constants";
import { listSubjectCatalog } from "@/lib/services/admin-service";
import { getMyLearnerProfiles } from "@/lib/services/learner-service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Guardian dashboard" };

export default async function GuardianDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ learner?: string; requested?: string; withdrawn?: string }>;
}) {
  const user = await requireRole(["GUARDIAN"], "/guardian/dashboard");
  const sp = await searchParams;
  const profiles = await getMyLearnerProfiles(user);
  const selected = profiles.find((p) => p.id === sp.learner) ?? profiles[0];
  const catalog = selected ? await listSubjectCatalog() : [];
  const consent = selected?.guardianLinks.find((g) => g.guardianId === user.id)?.consentStatus;

  return (
    <Container className="py-10">
      <PageHeader
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description="You manage the learning profiles below. Every session for a learner under 18 is booked by you and supervised."
        actions={<ButtonLink href="/guardian/learners/new"><UserPlus /> Add a learner</ButtonLink>}
      />
      {sp.requested ? <Alert tone="success" title="Request sent" className="mb-6">The tutor has been notified. You'll be told when they respond.</Alert> : null}
      {sp.withdrawn ? <Alert tone="info" className="mb-6">Consent withdrawn. Pending requests and future sessions for that learner were cancelled.</Alert> : null}
      <VerifyEmailBanner verified={Boolean(user.emailVerified)} />

      {!selected ? (
        <EmptyState title="No learner profiles yet" action={<ButtonLink href="/guardian/learners/new">Create a learner profile</ButtonLink>}>
          Create a private profile for your child or the learner you support. Only a first name is needed.
        </EmptyState>
      ) : (
        <>
          <nav aria-label="Learner profiles" className="mb-6 flex flex-wrap gap-2">
            {profiles.map((p) => (
              <Link
                key={p.id}
                href={`/guardian/dashboard?learner=${p.id}`}
                aria-current={p.id === selected.id ? "page" : undefined}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-medium",
                  p.id === selected.id ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-brand",
                )}
              >
                {p.displayName}
              </Link>
            ))}
          </nav>

          <div className="mb-6 grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>{selected.displayName}&apos;s profile</CardTitle>
                <Badge tone={consent === "GRANTED" ? "success" : "accent"}>
                  <ShieldCheck className="size-3.5" /> Consent {consent === "GRANTED" ? "recorded" : (consent ?? "").toLowerCase()}
                </Badge>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-sm text-muted">
                  {selected.profileType === "MINOR" ? "Under 18 · private, guardian-managed" : "Adult"} · {educationLabel(selected.educationLevel)} · {selected.preferredLanguage}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selected.subjects.map((s) => <Badge key={s.subjectId} tone="brand">{s.subject.name}</Badge>)}
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <ButtonLink href={`/tutors?for=${selected.id}`} size="sm">Find tutors for {selected.displayName}</ButtonLink>
                  <ButtonLink href={`/learning?learner=${selected.id}`} size="sm" variant="outline">Goals & learning history</ButtonLink>
                </div>
                <details className="mt-2 rounded-xl border border-line p-4">
                  <summary className="text-sm font-semibold">Edit learner profile</summary>
                  <div className="mt-4">
                    <ActionForm action={updateMinorProfileAction.bind(null, selected.id)} submitLabel="Save changes">
                      <div className="grid gap-4 sm:grid-cols-3">
                        <Field label="First name or display name" htmlFor="displayName" required>
                          <Input id="displayName" name="displayName" defaultValue={selected.displayName} required maxLength={40} />
                        </Field>
                        <Field label="Education level" htmlFor="educationLevel" required>
                          <Select id="educationLevel" name="educationLevel" defaultValue={selected.educationLevel}>
                            {EDUCATION_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                          </Select>
                        </Field>
                        <Field label="Preferred language" htmlFor="preferredLanguage" required>
                          <Select id="preferredLanguage" name="preferredLanguage" defaultValue={selected.preferredLanguage}>
                            {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
                          </Select>
                        </Field>
                      </div>
                      <SubjectPicker catalog={catalog} defaultValues={selected.subjects.map((s) => s.subjectId)} />
                    </ActionForm>
                  </div>
                </details>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Safety & account</CardTitle></CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                <p className="text-muted">Tutors cannot message learners privately. All coordination happens through booking actions and notifications sent to you.</p>
                <Link href="/report" className="font-semibold text-brand hover:underline">Report a safeguarding concern</Link>
                <Link href="/settings" className="font-semibold text-brand hover:underline">Account & notification settings</Link>
                <Link href="/safeguarding" className="font-semibold text-brand hover:underline">Read our safeguarding policy</Link>
                <div className="border-t border-line pt-3">
                  <ActionForm
                    action={withdrawConsentAction.bind(null, selected.id)}
                    submitLabel={`Withdraw consent for ${selected.displayName}`}
                    submitVariant="outline"
                    confirmMessage="Withdrawing consent cancels all pending requests and future sessions for this learner. Continue?"
                    inline
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <LearnerOverview user={user} profileId={selected.id} displayName={selected.displayName} />
        </>
      )}
      <div className="mt-6">
        <RecentActivity userId={user.id} timezone={user.timezone} />
      </div>
    </Container>
  );
}
