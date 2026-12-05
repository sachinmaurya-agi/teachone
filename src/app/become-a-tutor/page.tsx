import Link from "next/link";
import { CalendarClock, HandHeart, ShieldCheck } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SubjectPicker } from "@/components/subject-picker";
import { Alert, Badge, ButtonLink, Card, Checkbox, ChoiceGroup, Container, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { saveTutorApplicationAction } from "@/lib/actions/tutor-actions";
import { getCurrentUser } from "@/lib/auth";
import { EDUCATION_LEVELS, LANGUAGES, VERIFICATION_LABEL } from "@/lib/constants";
import { listSubjectCatalog } from "@/lib/services/admin-service";
import { getTutorProfileByUser } from "@/lib/services/tutor-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Become a volunteer tutor" };

const STATUS_HELP: Record<string, string> = {
  DRAFT: "Complete the form, add your weekly availability, then submit for review.",
  SUBMITTED: "Thank you! Your application is waiting for a moderator. We'll notify you of the decision.",
  UNDER_REVIEW: "A moderator is reviewing your application. We'll notify you of the decision.",
  APPROVED: "You're an approved volunteer. Learners can find you in the directory.",
  REJECTED: "Your application was not approved. You can update it and submit again.",
  SUSPENDED: "Your tutor profile is suspended. Please contact support.",
};

export default async function BecomeTutorPage() {
  const user = await getCurrentUser();

  if (!user || user.role !== "TUTOR") {
    return (
      <Container className="max-w-4xl py-14">
        <div className="text-center">
          <Badge tone="accent">30–60 minutes a week is enough</Badge>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight">Share What You Know. Change What Someone Can Become.</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-muted">
            Your one hour could help someone understand mathematics, learn programming, speak confidently or discover a new opportunity.
          </p>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            { icon: <HandHeart />, t: "Apply", d: "Tell us what you can teach, your background and when you're free." },
            { icon: <ShieldCheck />, t: "Get reviewed", d: "Moderators verify every volunteer before learners can book them." },
            { icon: <CalendarClock />, t: "Teach on your schedule", d: "Accept requests that fit. Hours are confirmed by learners." },
          ].map((s) => (
            <Card key={s.t} className="p-6">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand [&_svg]:size-5" aria-hidden>{s.icon}</span>
              <h2 className="mt-3 font-semibold">{s.t}</h2>
              <p className="mt-1 text-sm text-muted">{s.d}</p>
            </Card>
          ))}
        </div>
        <div className="mt-10 flex justify-center">
          {user ? (
            <Alert tone="info" className="max-w-xl">
              You&apos;re signed in as a {user.role.toLowerCase()}. Volunteer tutoring uses a separate tutor account — please log out and create one with a different email.
            </Alert>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/register?role=TUTOR" size="lg" variant="accent">Become a Volunteer Tutor</ButtonLink>
              <ButtonLink href="/login?next=/become-a-tutor" size="lg" variant="outline">I already have an account</ButtonLink>
            </div>
          )}
        </div>
      </Container>
    );
  }

  const [catalog, profile] = await Promise.all([listSubjectCatalog(), getTutorProfileByUser(user.id)]);
  const status = profile?.verificationStatus ?? "DRAFT";
  const canSubmit = status === "DRAFT" || status === "REJECTED";
  const windows = profile?.availability.filter((a) => a.isActive).length ?? 0;
  const p = profile && profile.biography ? profile : null;

  return (
    <Container className="max-w-3xl py-12">
      <PageHeader title="Volunteer tutor application" description="Tell learners and our moderators about yourself. Never include phone numbers, addresses or ID documents." />
      <Alert tone={status === "APPROVED" ? "success" : status === "REJECTED" || status === "SUSPENDED" ? "danger" : "info"} title={`Application status: ${VERIFICATION_LABEL[status]}`} className="mb-6">
        {STATUS_HELP[status]}
        {profile?.verificationNotes && status === "REJECTED" ? <p className="mt-1">Note from the team: {profile.verificationNotes}</p> : null}
        {status === "APPROVED" ? <p className="mt-2"><Link href="/tutor/dashboard" className="font-semibold underline">Go to your tutor dashboard</Link></p> : null}
      </Alert>

      <Card className="mb-6 flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="font-semibold">Weekly availability</p>
          <p className="text-sm text-muted">{windows ? `${windows} time window${windows === 1 ? "" : "s"} set` : "Required before you can submit."}</p>
        </div>
        <ButtonLink href="/tutor/availability" variant={windows ? "outline" : "accent"}>{windows ? "Edit availability" : "Set availability"}</ButtonLink>
      </Card>

      <Card className="p-6">
        <ActionForm action={saveTutorApplicationAction} hideSubmit>
          <h2 className="text-base font-semibold">About you</h2>
          <Field label="Display name" htmlFor="displayName" hint={`Leave blank to use "${user.name}".`}>
            <Input id="displayName" name="displayName" defaultValue={p?.displayName ?? ""} maxLength={60} />
          </Field>
          <Field label="Short introduction" htmlFor="biography" required hint="20–1000 characters. Shown on your public profile.">
            <Textarea id="biography" name="biography" defaultValue={p?.biography ?? ""} required minLength={20} maxLength={1000} />
          </Field>
          <Field label="Educational or professional background" htmlFor="education" required>
            <Input id="education" name="education" defaultValue={p?.education ?? ""} required maxLength={300} placeholder="e.g. B.Tech Computer Science, 3rd year" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label="Teaching experience" htmlFor="experienceDescription" required>
              <Textarea id="experienceDescription" name="experienceDescription" defaultValue={p?.experienceDescription ?? ""} required maxLength={1000} />
            </Field>
            <Field label="Years of teaching experience" htmlFor="yearsExperience" required>
              <Input id="yearsExperience" name="yearsExperience" type="number" min={0} max={60} defaultValue={p?.yearsExperience ?? 0} required />
            </Field>
          </div>

          <h2 className="mt-2 text-base font-semibold">What you can teach</h2>
          <SubjectPicker catalog={catalog} defaultValues={profile?.subjects.map((s) => s.subjectId)} legend="Subjects you can teach" />
          <ChoiceGroup
            legend="Learner levels you can support"
            name="teachingLevels"
            columns={3}
            options={EDUCATION_LEVELS.map((l) => ({ value: l.value, label: l.label }))}
            defaultValues={profile?.teachingLevels ?? []}
            required
          />
          <ChoiceGroup
            legend="Languages you can teach in"
            name="languages"
            columns={3}
            options={LANGUAGES.map((l) => ({ value: l, label: l }))}
            defaultValues={profile?.languages.length ? profile.languages.map((l) => l.language) : [user.preferredLanguage]}
            required
          />
          <Field label="Preferred session duration" htmlFor="preferredDuration" required>
            <Select id="preferredDuration" name="preferredDuration" defaultValue={String(profile?.preferredDuration ?? 60)}>
              <option value="30">30 minutes</option>
              <option value="60">60 minutes</option>
            </Select>
          </Field>

          <h2 className="mt-2 text-base font-semibold">Optional details</h2>
          <Field label="Areas of expertise" htmlFor="expertise">
            <Input id="expertise" name="expertise" defaultValue={p?.expertise ?? ""} maxLength={300} />
          </Field>
          <Field label="Relevant qualifications" htmlFor="qualifications" hint="Describe them — do not upload or paste ID documents.">
            <Textarea id="qualifications" name="qualifications" defaultValue={p?.qualifications ?? ""} maxLength={500} />
          </Field>
          <Field label="Teaching approach" htmlFor="teachingApproach">
            <Textarea id="teachingApproach" name="teachingApproach" defaultValue={p?.teachingApproach ?? ""} maxLength={500} />
          </Field>
          <Field label="Professional profile links" htmlFor="profileLinks" hint="Up to three https:// links, separated by spaces (e.g. LinkedIn, GitHub).">
            <Input id="profileLinks" name="profileLinks" defaultValue={p?.profileLinks?.replaceAll("\n", " ") ?? ""} />
          </Field>
          <Field label="Profile photo URL" htmlFor="photoUrl" hint="Entirely voluntary. An https:// image link.">
            <Input id="photoUrl" name="photoUrl" type="url" defaultValue={p?.photoUrl ?? ""} />
          </Field>
          <Checkbox name="adultConfirm" required defaultChecked={Boolean(p)} label="I am 18 or older and agree to follow the TeachOne safeguarding policy, including never contacting learners outside the platform." />

          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            {canSubmit ? (
              <>
                <SubmitButton name="intent" value="submit">Submit for review</SubmitButton>
                <SubmitButton name="intent" value="draft" variant="outline">Save draft</SubmitButton>
              </>
            ) : (
              <SubmitButton name="intent" value="draft">Save changes</SubmitButton>
            )}
          </div>
        </ActionForm>
      </Card>
    </Container>
  );
}
