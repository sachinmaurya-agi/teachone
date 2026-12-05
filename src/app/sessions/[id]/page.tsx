import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CalendarDays, Clock, ShieldCheck, Video } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SessionStatusBadge } from "@/components/session-list";
import {
  Alert,
  ButtonLink,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChoiceGroup,
  Checkbox,
  Container,
  Field,
  Input,
  Select,
  Textarea,
} from "@/components/ui";
import { cancelSessionAction } from "@/lib/actions/booking-actions";
import {
  confirmAttendanceAction,
  markNoShowAction,
  reportConcernAction,
  submitCompletionAction,
  submitFeedbackAction,
} from "@/lib/actions/session-actions";
import { updateMeetingLinkAction } from "@/lib/actions/tutor-actions";
import { requireUser } from "@/lib/auth";
import { REPORT_CATEGORIES, educationLabel, familiarityLabel } from "@/lib/constants";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getSessionForViewer } from "@/lib/services/session-service";
import { formatDateTime, formatTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Session details" };

const RATING_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }));

export default async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ scheduled?: string }> }) {
  const { id } = await params;
  const { scheduled } = await searchParams;
  const user = await requireUser(`/sessions/${id}`);
  let s;
  try {
    s = await getSessionForViewer(user, id);
  } catch (e) {
    if (e instanceof NotFoundError || e instanceof ForbiddenError) notFound();
    throw e;
  }
  const tz = user.timezone;
  const now = new Date();
  const started = s.scheduledStart <= now;
  const { isTutor, isLearnerSide, isStaff } = s.role;
  const participant = isTutor || isLearnerSide;
  const joinOpen = s.scheduledStart.getTime() - now.getTime() < 15 * 60000 && s.scheduledEnd > now;

  return (
    <Container className="max-w-4xl py-10">
      {scheduled && s.status === "SCHEDULED" ? <Alert tone="success" title="Session scheduled" className="mb-6">Both participants have been notified. The private meeting room is ready below.</Alert> : null}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">{s.subject}</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{s.topic}</h1>
          <p className="mt-1 text-muted">
            with {isTutor ? s.learner.displayName : s.tutor.name}
            {isStaff && !participant ? ` · Tutor: ${s.tutor.name} · Learner: ${s.learner.displayName}` : ""}
          </p>
        </div>
        <SessionStatusBadge status={s.status} />
      </div>

      {isStaff && !participant ? (
        <Alert tone="info" className="mb-6">You are viewing this session as {user.role.toLowerCase()}. Meeting links are only visible to participants.</Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle>Session information</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="flex gap-3"><CalendarDays className="mt-0.5 size-5 text-brand" aria-hidden /><div><dt className="text-xs text-muted">Date and time (your time)</dt><dd className="font-medium">{formatDateTime(s.scheduledStart, tz)} – {formatTime(s.scheduledEnd, tz)}</dd></div></div>
                <div className="flex gap-3"><Clock className="mt-0.5 size-5 text-brand" aria-hidden /><div><dt className="text-xs text-muted">Duration</dt><dd className="font-medium">{s.durationMinutes} minutes · Online</dd></div></div>
                <div><dt className="text-xs text-muted">Volunteer tutor</dt><dd className="font-medium"><Link href={`/tutors/${s.tutor.id}`} className="hover:text-brand">{s.tutor.name}</Link></dd></div>
                <div><dt className="text-xs text-muted">Learner</dt><dd className="font-medium">{s.learner.displayName} · {educationLabel(s.learner.educationLevel)}</dd></div>
              </dl>
              {participant ? (
                <div className="mt-4 rounded-xl bg-canvas p-4 text-sm">
                  <p className="font-medium">What the learner asked for</p>
                  <p className="mt-1 text-muted">{familiarityLabel(s.request.familiarity)}</p>
                  <p className="mt-2 whitespace-pre-line">{s.request.description}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {s.supervisionRequired ? (
            <Alert tone="warning" title="Supervised session — learner under 18">
              The guardian (or an approved institutional supervisor) must be present for the whole session. Tutors must not contact the learner outside TeachOne.
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Session instructions</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="list-inside list-disc space-y-1.5 text-sm text-muted">
                <li>Join from a quiet place a few minutes early. The room opens 15 minutes before the start time.</li>
                <li>Sessions are <strong className="text-ink">not recorded</strong>. Please don&apos;t record without everyone&apos;s explicit consent.</li>
                <li>Keep all coordination on TeachOne — never share phone numbers, emails or social media handles.</li>
                {s.supervisionRequired ? <li>The guardian joins the call and stays for the whole session.</li> : null}
                <li>If anything feels wrong, leave the call and use “Report a concern” below.</li>
              </ul>
            </CardContent>
          </Card>

          {/* Tutor completion */}
          {isTutor && s.status === "SCHEDULED" && started ? (
            <Card>
              <CardHeader>
                <CardTitle>Submit completion record</CardTitle>
                <CardDescription>The learner or guardian will be asked to confirm before hours count.</CardDescription>
              </CardHeader>
              <CardContent>
                <ActionForm action={submitCompletionAction.bind(null, s.id)} submitLabel="Submit completion record">
                  <Field label="Topic covered" htmlFor="topicCovered" required><Input id="topicCovered" name="topicCovered" defaultValue={s.topic} required maxLength={200} /></Field>
                  <Field label="Concepts explained" htmlFor="conceptsExplained" required><Textarea id="conceptsExplained" name="conceptsExplained" required maxLength={1000} /></Field>
                  <Field label="Actual duration (minutes)" htmlFor="durationMinutes" required>
                    <Input id="durationMinutes" name="durationMinutes" type="number" min={5} max={s.durationMinutes} defaultValue={s.durationMinutes} required />
                  </Field>
                  <Field label="Short session summary" htmlFor="summary" required><Textarea id="summary" name="summary" required minLength={10} maxLength={1500} /></Field>
                  <Field label="Suggested next topic" htmlFor="nextTopic" required><Input id="nextTopic" name="nextTopic" required maxLength={200} /></Field>
                </ActionForm>
                <div className="mt-4 border-t border-line pt-4">
                  <ActionForm action={markNoShowAction.bind(null, s.id)} submitLabel="The learner did not attend" submitVariant="outline" confirmMessage="Record this session as a no-show?" inline />
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* Learner / guardian confirmation */}
          {s.status === "AWAITING_CONFIRMATION" && s.canConfirm ? (
            <Card className="border-accent">
              <CardHeader>
                <CardTitle>Confirm this session</CardTitle>
                <CardDescription>
                  {s.learner.profileType === "MINOR" ? "As the guardian, please confirm the learner attended." : "Please confirm you attended."} Volunteer hours are recorded only after confirmation.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ActionForm action={confirmAttendanceAction.bind(null, s.id)} hideSubmit>
                  <input type="hidden" name="attended" value="yes" />
                  <SubmitButton variant="success">Yes, the session took place</SubmitButton>
                </ActionForm>
                <details className="mt-4 rounded-xl border border-line p-4">
                  <summary className="text-sm font-medium">No — something&apos;s not right</summary>
                  <ActionForm action={confirmAttendanceAction.bind(null, s.id)} submitLabel="Flag for review" submitVariant="danger" className="mt-3">
                    <input type="hidden" name="attended" value="no" />
                    <Field label="What happened?" htmlFor="note" required>
                      <Textarea id="note" name="note" required minLength={5} maxLength={1000} />
                    </Field>
                  </ActionForm>
                </details>
              </CardContent>
            </Card>
          ) : null}

          {s.status === "AWAITING_CONFIRMATION" && isTutor ? (
            <Alert tone="info">Waiting for the learner or guardian to confirm. Hours will be added once they do.</Alert>
          ) : null}
          {s.status === "UNDER_REVIEW" ? (
            <Alert tone="warning" title="Under review">A moderator is reviewing this session. Volunteer hours are not counted until the review is resolved.{s.disputeReason && (isStaff || isLearnerSide) ? ` Reason given: ${s.disputeReason}` : ""}</Alert>
          ) : null}

          {s.completion ? (
            <Card>
              <CardHeader>
                <CardTitle>Completion record</CardTitle>
                {s.contributionMinutes !== null ? <CardDescription>{s.contributionMinutes} confirmed volunteer minutes recorded.</CardDescription> : null}
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3 text-sm">
                  <div><dt className="text-xs text-muted">Topic covered</dt><dd>{s.completion.topicCovered}</dd></div>
                  <div><dt className="text-xs text-muted">Concepts explained</dt><dd className="whitespace-pre-line">{s.completion.conceptsExplained}</dd></div>
                  <div><dt className="text-xs text-muted">Summary</dt><dd className="whitespace-pre-line">{s.completion.summary}</dd></div>
                  <div><dt className="text-xs text-muted">Suggested next topic</dt><dd>{s.completion.nextTopic}</dd></div>
                  <div><dt className="text-xs text-muted">Duration</dt><dd>{s.completion.durationMinutes} minutes</dd></div>
                </dl>
              </CardContent>
            </Card>
          ) : null}

          {/* Feedback */}
          {s.status === "COMPLETED" && s.canConfirm && !s.myFeedback ? (
            <Card id="feedback" className="scroll-mt-20">
              <CardHeader>
                <CardTitle>Share feedback</CardTitle>
                <CardDescription>1 = not at all, 5 = very much. Feedback is private to the tutor and moderators — never published.</CardDescription>
              </CardHeader>
              <CardContent>
                <ActionForm action={submitFeedbackAction.bind(null, s.id)} submitLabel="Submit feedback">
                  <ChoiceGroup legend="Was the tutor helpful?" name="rating" type="radio" columns={3} options={RATING_OPTIONS} required />
                  <ChoiceGroup legend="Was the topic explained clearly?" name="clarityRating" type="radio" columns={3} options={RATING_OPTIONS} required />
                  <ChoiceGroup legend="Did you understand something new?" name="helpfulnessRating" type="radio" columns={3} options={RATING_OPTIONS} required />
                  <Checkbox name="wantsAnotherSession" label="I would like another session" />
                  <Field label="Any suggestions?" htmlFor="comments"><Textarea id="comments" name="comments" maxLength={1000} /></Field>
                </ActionForm>
              </CardContent>
            </Card>
          ) : null}
          {s.feedback.length && (isTutor || isStaff || s.myFeedback) ? (
            <Card>
              <CardHeader>
                <CardTitle>Feedback</CardTitle>
                {s.myFeedback && !isTutor && !isStaff ? (
                  <CardDescription>Thank you for your feedback! It is shared only with the tutor and moderators.</CardDescription>
                ) : null}
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {s.feedback.map((f) => (
                  <div key={f.id} className="rounded-xl bg-canvas p-4 text-sm">
                    <p>Helpful {f.rating}/5 · Clear {f.clarityRating}/5 · Learned something new {f.helpfulnessRating}/5 {f.wantsAnotherSession ? "· Wants another session" : ""}</p>
                    {f.comments ? <p className="mt-1 text-muted">“{f.comments}”</p> : null}
                    {f.moderationStatus !== "VISIBLE" ? <p className="mt-1 text-xs font-medium text-amber-800">Moderation: {f.moderationStatus.toLowerCase()}</p> : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <aside className="flex flex-col gap-6">
          {participant ? (
            <Card className="p-5">
              <h2 className="flex items-center gap-2 font-semibold"><Video className="size-5 text-brand" aria-hidden /> Meeting information</h2>
              {s.meeting ? (
                <>
                  <p className="mt-2 text-sm text-muted">Private {s.meeting.provider} room, visible only to this session&apos;s participants.</p>
                  {joinOpen ? (
                    <ButtonLink href={s.meeting.url} target="_blank" rel="noopener noreferrer" className="mt-4 w-full" variant="success">Join session</ButtonLink>
                  ) : (
                    <p className="mt-4 rounded-xl bg-canvas p-3 text-sm">The join button appears 15 minutes before the session starts.</p>
                  )}
                  {isTutor ? (
                    <details className="mt-4">
                      <summary className="text-xs font-medium text-brand">Use a different meeting link</summary>
                      <ActionForm action={updateMeetingLinkAction.bind(null, s.id)} submitLabel="Update link" className="mt-2">
                        <Input name="url" type="url" required placeholder="https://meet.google.com/…" aria-label="Meeting link" />
                        <p className="text-xs text-muted">Jitsi Meet, Google Meet, Zoom or Microsoft Teams only.</p>
                      </ActionForm>
                    </details>
                  ) : null}
                </>
              ) : (
                <p className="mt-2 text-sm text-muted">Meeting details are only available while the session is scheduled.</p>
              )}
            </Card>
          ) : null}

          {participant && s.status === "SCHEDULED" && !started ? (
            <Card className="p-5">
              <h2 className="font-semibold">Need to cancel?</h2>
              <ActionForm action={cancelSessionAction.bind(null, s.id)} submitLabel="Cancel session" submitVariant="outline" confirmMessage="Cancel this session? The other participant will be notified." className="mt-3">
                <Input name="reason" placeholder="Optional reason" maxLength={300} aria-label="Reason for cancelling" />
              </ActionForm>
            </Card>
          ) : null}

          {participant ? (
            <Card className="p-5">
              <h2 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-5 text-danger" aria-hidden /> Report a concern</h2>
              <p className="mt-1 text-xs text-muted">Reports go only to our safeguarding team. If anyone is in immediate danger, contact local emergency services.</p>
              <ActionForm action={reportConcernAction} submitLabel="Send report" submitVariant="danger" resetOnSuccess className="mt-3">
                <input type="hidden" name="sessionId" value={s.id} />
                <Field label="Category" htmlFor="category" required>
                  <Select id="category" name="category" required defaultValue="">
                    <option value="" disabled>Choose…</option>
                    {REPORT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </Select>
                </Field>
                <Field label="What happened?" htmlFor="report-description" required>
                  <Textarea id="report-description" name="description" required minLength={10} maxLength={2000} />
                </Field>
              </ActionForm>
            </Card>
          ) : null}

          <Card className="p-5 text-sm text-muted">
            <p className="flex items-center gap-2 font-semibold text-ink"><ShieldCheck className="size-4 text-success" aria-hidden /> Safe by design</p>
            <p className="mt-1">No private messaging, no public learner profiles, and no session recordings by default.</p>
          </Card>
        </aside>
      </div>
    </Container>
  );
}
