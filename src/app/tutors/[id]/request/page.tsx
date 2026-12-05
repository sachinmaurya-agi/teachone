import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SlotPicker } from "@/components/slot-picker";
import { Alert, ButtonLink, Card, Checkbox, ChoiceGroup, Container, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { requestSessionAction } from "@/lib/actions/booking-actions";
import { requireUser } from "@/lib/auth";
import { FAMILIARITY } from "@/lib/constants";
import { NotFoundError } from "@/lib/errors";
import { getMyLearnerProfiles } from "@/lib/services/learner-service";
import { getBookableSlots, getPublicTutorProfile } from "@/lib/services/tutor-service";
import { formatTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Request a session" };

export default async function RequestSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ learner?: string; subject?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/tutors/${id}/request`);
  let tutor;
  try {
    tutor = await getPublicTutorProfile(id, user);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }

  if (user.role !== "LEARNER" && user.role !== "GUARDIAN") {
    return (
      <Container className="max-w-xl py-14">
        <Alert tone="warning" title="Only learners and guardians can request sessions">
          You are signed in as a {user.role.toLowerCase()}. Learner accounts and guardian accounts can request sessions.
        </Alert>
      </Container>
    );
  }
  if (!tutor.approved) {
    return (
      <Container className="max-w-xl py-14">
        <Alert tone="warning" title="This tutor is not accepting requests" />
      </Container>
    );
  }
  const profiles = (await getMyLearnerProfiles(user)).filter(
    (p) => p.profileType === "ADULT" || p.guardianLinks.some((g) => g.guardianId === user.id && g.consentStatus === "GRANTED"),
  );
  if (profiles.length === 0) {
    return (
      <Container className="max-w-xl py-14">
        <Alert tone="info" title={user.role === "GUARDIAN" ? "Add a learner first" : "Complete your learning profile first"}>
          {user.role === "GUARDIAN"
            ? "Create a private profile for the learner you support, with your consent, before booking."
            : "Tell us your subjects and level so tutors can prepare."}
        </Alert>
        <ButtonLink href={user.role === "GUARDIAN" ? "/guardian/learners/new" : "/onboarding/learner"} className="mt-6">
          Continue
        </ButtonLink>
      </Container>
    );
  }

  const slots = (await getBookableSlots(tutor.id)).map((s) => ({
    iso: s.start.toISOString(),
    day: new Intl.DateTimeFormat("en-GB", { timeZone: user.timezone, weekday: "long", day: "numeric", month: "long" }).format(s.start),
    label: formatTime(s.start, user.timezone),
    maxDuration: s.maxDuration,
  }));
  const isGuardian = user.role === "GUARDIAN";
  const selected = profiles.find((p) => p.id === sp.learner) ?? profiles[0]!;

  return (
    <Container className="max-w-3xl py-12">
      <PageHeader
        title={`Request a session with ${tutor.name}`}
        description="Sessions are free and online. The tutor will accept, decline or suggest another time — nothing is booked automatically."
      />
      <Card className="p-6">
        <ActionForm action={requestSessionAction} submitLabel="Send request" pendingLabel="Sending…">
          <input type="hidden" name="tutorId" value={tutor.id} />
          <input type="hidden" name="sessionMode" value="ONLINE" />
          {profiles.length > 1 || isGuardian ? (
            <Field label={isGuardian ? "Learner" : "Profile"} htmlFor="learnerProfileId" required>
              <Select id="learnerProfileId" name="learnerProfileId" defaultValue={selected.id} required>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.displayName}{p.profileType === "MINOR" ? " (under 18, supervised)" : ""}</option>
                ))}
              </Select>
            </Field>
          ) : (
            <input type="hidden" name="learnerProfileId" value={selected.id} />
          )}
          <Field label="Subject" htmlFor="subjectId" required>
            <Select id="subjectId" name="subjectId" defaultValue={tutor.subjects.some((s) => s.id === sp.subject) ? sp.subject : ""} required>
              <option value="" disabled>Choose a subject…</option>
              {tutor.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Learning topic" htmlFor="topic" required hint="For example: Quadratic equations">
            <Input id="topic" name="topic" required minLength={2} maxLength={120} />
          </Field>
          <Field label="What help is needed?" htmlFor="description" required hint="Explain what is difficult. Please don't include phone numbers, emails or social handles.">
            <Textarea
              id="description"
              name="description"
              required
              minLength={10}
              maxLength={1000}
              placeholder="I understand the basic formula but struggle to solve questions involving factorisation. I would like someone to explain it with examples."
            />
          </Field>
          <ChoiceGroup
            legend="Current level with this topic"
            name="familiarity"
            type="radio"
            required
            options={FAMILIARITY.map((f) => ({ value: f.value, label: f.label }))}
          />
          <SlotPicker slots={slots} defaultDuration={tutor.preferredDuration === 30 ? 30 : 60} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Session mode</legend>
            <label className="flex items-center gap-3 rounded-xl border border-brand bg-brand-soft p-3 text-sm">
              <input type="radio" checked readOnly className="accent-[#3730a3]" /> Online (private video room)
            </label>
            <p className="text-xs text-muted">In-person sessions are only offered through approved partner venues and are not available yet.</p>
          </fieldset>
          {isGuardian ? (
            <Alert tone="warning" title="Supervision is required for learners under 18">
              <Checkbox
                name="supervisionAcknowledged"
                required
                label="I (the guardian) or an approved institutional supervisor will be present for the whole session. I understand there is no private messaging between tutors and learners."
              />
            </Alert>
          ) : null}
          <p className="text-xs text-muted">
            By sending a request you agree to keep all coordination on TeachOne. See our <Link href="/safeguarding" className="underline">safeguarding policy</Link>.
          </p>
        </ActionForm>
      </Card>
    </Container>
  );
}
