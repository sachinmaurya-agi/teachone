import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SubjectPicker } from "@/components/subject-picker";
import { Alert, Card, Checkbox, ChoiceGroup, Container, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { saveLearnerProfileAction } from "@/lib/actions/learner-actions";
import { requireUser } from "@/lib/auth";
import { EDUCATION_LEVELS, LANGUAGES, TIME_SLOTS } from "@/lib/constants";
import { listSubjectCatalog } from "@/lib/services/admin-service";
import { getMyLearnerProfiles } from "@/lib/services/learner-service";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your learning profile" };

export default async function LearnerOnboardingPage() {
  const user = await requireUser("/onboarding/learner");
  if (user.role === "GUARDIAN") redirect("/guardian/learners/new");
  if (user.role !== "LEARNER") {
    return (
      <Container className="max-w-xl py-14">
        <Alert tone="warning" title="Learner onboarding is for learner accounts">Tutor and staff accounts don&apos;t need a learning profile.</Alert>
      </Container>
    );
  }
  const [catalog, [profile], age] = await Promise.all([listSubjectCatalog(), getMyLearnerProfiles(user), getSetting("minimumIndependentAge")]);

  return (
    <Container className="max-w-3xl py-12">
      <PageHeader
        title={profile ? "Edit your learning profile" : "Let's set up your learning profile"}
        description="This helps us recommend the right volunteers. Your profile is private — it is never shown publicly."
      />
      <Card className="p-6">
        <ActionForm action={saveLearnerProfileAction} submitLabel={profile ? "Save profile" : "Save and see my matches"}>
          <h2 className="text-base font-semibold">1. Basic information</h2>
          <Field label="Display name" htmlFor="displayName" required hint="Tutors see this name. A first name is enough.">
            <Input id="displayName" name="displayName" defaultValue={profile?.displayName ?? user.name.split(" ")[0]} required minLength={2} maxLength={60} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Education level" htmlFor="educationLevel" required>
              <Select id="educationLevel" name="educationLevel" defaultValue={profile?.educationLevel ?? "UNDERGRADUATE"} required>
                {EDUCATION_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </Select>
            </Field>
            <Field label="Preferred language" htmlFor="preferredLanguage" required>
              <Select id="preferredLanguage" name="preferredLanguage" defaultValue={profile?.preferredLanguage ?? user.preferredLanguage} required>
                {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
              </Select>
            </Field>
          </div>

          <h2 className="mt-2 text-base font-semibold">2. Subject interests</h2>
          <SubjectPicker catalog={catalog} defaultValues={profile?.subjects.map((s) => s.subjectId)} legend="What would you like help with?" />

          <h2 className="mt-2 text-base font-semibold">3. Learning goals</h2>
          <Field label="What do you want to achieve?" htmlFor="learningGoalsText">
            <Textarea id="learningGoalsText" name="learningGoalsText" defaultValue={profile?.learningGoalsText ?? ""} maxLength={500} placeholder="e.g. Understand basic Python programming" />
          </Field>
          <Field label="Topics you find difficult" htmlFor="difficultTopics">
            <Textarea id="difficultTopics" name="difficultTopics" defaultValue={profile?.difficultTopics ?? ""} maxLength={500} />
          </Field>

          <h2 className="mt-2 text-base font-semibold">4. Availability</h2>
          <ChoiceGroup legend="Preferred time slots" name="preferredTimeSlots" options={TIME_SLOTS.map((t) => ({ value: t.value, label: t.label }))} defaultValues={profile?.preferredTimeSlots ?? []} />
          <Field label="Preferred session length" htmlFor="preferredDuration">
            <Select id="preferredDuration" name="preferredDuration" defaultValue={profile?.preferredDuration?.toString() ?? ""}>
              <option value="">No preference</option>
              <option value="30">30 minutes</option>
              <option value="60">60 minutes</option>
            </Select>
          </Field>
          <Field label="Short introduction" htmlFor="introduction" hint="Do not include contact details, health or financial information.">
            <Textarea id="introduction" name="introduction" defaultValue={profile?.introduction ?? ""} maxLength={500} />
          </Field>
          <Checkbox name="confirmAdult" required defaultChecked={Boolean(profile)} label={`I am ${age} or older. (Younger learners join through a parent or guardian.)`} />
        </ActionForm>
      </Card>
    </Container>
  );
}
