import { ActionForm } from "@/components/action-form";
import { SubjectPicker } from "@/components/subject-picker";
import { Alert, Card, Checkbox, Container, Field, Input, PageHeader, Select } from "@/components/ui";
import { createMinorProfileAction } from "@/lib/actions/learner-actions";
import { requireRole } from "@/lib/auth";
import { EDUCATION_LEVELS, LANGUAGES } from "@/lib/constants";
import { listSubjectCatalog } from "@/lib/services/admin-service";
import { getSetting } from "@/lib/settings";

export const metadata = { title: "Add a learner" };

export default async function NewLearnerPage() {
  const user = await requireRole(["GUARDIAN"], "/guardian/learners/new");
  const [catalog, age] = await Promise.all([listSubjectCatalog(), getSetting("minimumIndependentAge")]);
  return (
    <Container className="max-w-3xl py-12">
      <PageHeader
        title="Add a learner"
        description={`Create a private profile for a learner under ${age}. We only ask for what tutors need to help — no photos, surnames, school names or contact details.`}
      />
      <Alert tone="info" className="mb-6">
        This profile is never public. Tutors only see the display name, level and language — and only for sessions you book.
      </Alert>
      <Card className="p-6">
        <ActionForm action={createMinorProfileAction} submitLabel="Create learner profile">
          <Field label="First name or preferred display name" htmlFor="displayName" required>
            <Input id="displayName" name="displayName" required maxLength={40} autoComplete="off" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Educational level" htmlFor="educationLevel" required>
              <Select id="educationLevel" name="educationLevel" defaultValue="SECONDARY" required>
                {EDUCATION_LEVELS.filter((l) => l.value !== "ADULT").map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </Select>
            </Field>
            <Field label="Preferred language" htmlFor="preferredLanguage" required>
              <Select id="preferredLanguage" name="preferredLanguage" defaultValue={user.preferredLanguage} required>
                {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Your relationship to the learner" htmlFor="relationshipType" required>
            <Select id="relationshipType" name="relationshipType" defaultValue="PARENT" required>
              <option value="PARENT">Parent</option>
              <option value="LEGAL_GUARDIAN">Legal guardian</option>
              <option value="INSTITUTION_SUPERVISOR">Approved school / NGO supervisor</option>
            </Select>
          </Field>
          <SubjectPicker catalog={catalog} legend="Learning subjects" />
          <div className="flex flex-col gap-3 rounded-xl border border-line bg-canvas p-4">
            <p className="text-sm font-semibold">Consent</p>
            <Checkbox
              name="consent"
              required
              label="I am the parent, legal guardian or approved supervisor of this learner, and I consent to them taking part in free, online TeachOne sessions that I book."
            />
            <Checkbox
              name="supervisionPledge"
              required
              label="I will be present for every session (or arrange approved institutional supervision), and I understand tutors cannot contact the learner privately."
            />
          </div>
        </ActionForm>
      </Card>
    </Container>
  );
}
