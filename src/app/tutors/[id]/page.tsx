import { notFound } from "next/navigation";
import { BadgeCheck, CalendarDays, Clock, GraduationCap, Languages } from "lucide-react";
import { VerifiedBadge } from "@/components/tutor-card";
import { Alert, Avatar, Badge, ButtonLink, Card, CardContent, CardHeader, CardTitle, Container } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { DAYS, VERIFICATION_LABEL, educationLabel } from "@/lib/constants";
import { NotFoundError } from "@/lib/errors";
import { getBookableSlots, getPublicTutorProfile } from "@/lib/services/tutor-service";
import { formatDate, formatDateTime, minutesToLabel } from "@/lib/time";
import { formatHours } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function TutorProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  let tutor;
  try {
    tutor = await getPublicTutorProfile(id, user);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const slots = tutor.approved ? (await getBookableSlots(tutor.id)).slice(0, 6) : [];
  const viewerTz = user?.timezone ?? tutor.timezone;
  const canRequest = tutor.approved && (!user || user.role === "LEARNER" || user.role === "GUARDIAN");

  return (
    <Container className="py-12">
      {!tutor.approved ? (
        <Alert tone="warning" title={`Profile status: ${VERIFICATION_LABEL[tutor.verificationStatus]}`} className="mb-6">
          This profile is only visible to you and moderators until it is approved.
        </Alert>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-6">
          <Card className="p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar name={tutor.name} src={tutor.photoUrl} size={80} />
              <div className="flex-1">
                <h1 className="text-2xl font-bold tracking-tight">{tutor.name}</h1>
                <p className="text-sm text-muted">{tutor.country} · Volunteer tutor</p>
                <div className="mt-2"><VerifiedBadge status={tutor.verificationStatus} /></div>
              </div>
              {canRequest ? <ButtonLink href={`/tutors/${tutor.id}/request`} size="lg">Request a session</ButtonLink> : null}
            </div>
            <p className="mt-6 whitespace-pre-line text-muted">{tutor.biography}</p>
          </Card>

          <Card>
            <CardHeader><CardTitle>Subjects & skills</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-1.5">
                {tutor.subjects.map((s) => <Badge key={s.id} tone="brand">{s.name}</Badge>)}
              </div>
              {tutor.expertise ? <p className="text-sm"><span className="font-medium">Areas of expertise:</span> {tutor.expertise}</p> : null}
              <p className="text-sm">
                <span className="font-medium">Teaches learners at:</span> {tutor.teachingLevels.map(educationLabel).join(", ") || "—"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Background & experience</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <p className="flex gap-2"><GraduationCap className="size-4 shrink-0 text-brand" aria-hidden /> {tutor.education}</p>
              <p className="whitespace-pre-line">{tutor.experienceDescription}</p>
              {tutor.qualifications ? <p><span className="font-medium">Qualifications:</span> {tutor.qualifications}</p> : null}
              {tutor.teachingApproach ? <p><span className="font-medium">Teaching approach:</span> {tutor.teachingApproach}</p> : null}
              {tutor.profileLinks.length ? (
                <ul className="flex flex-wrap gap-3">
                  {tutor.profileLinks.map((l) => (
                    <li key={l}><a href={l} target="_blank" rel="noopener noreferrer nofollow" className="text-brand underline">{new URL(l).hostname}</a></li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <aside className="flex flex-col gap-6">
          <Card className="p-5">
            <h2 className="font-semibold">Volunteer statistics</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-brand-soft p-3"><dt className="text-xs text-muted">Confirmed sessions</dt><dd className="text-2xl font-bold">{tutor.sessionsCompleted}</dd></div>
              <div className="rounded-xl bg-accent-soft p-3"><dt className="text-xs text-muted">Volunteer hours</dt><dd className="text-2xl font-bold">{formatHours(tutor.volunteerMinutes)}</dd></div>
            </dl>
            <ul className="mt-4 flex flex-col gap-2 text-sm">
              <li className="flex items-center gap-2"><Languages className="size-4 text-brand" aria-hidden /> {tutor.languages.join(", ")}</li>
              <li className="flex items-center gap-2"><Clock className="size-4 text-brand" aria-hidden /> {tutor.yearsExperience} years teaching experience · prefers {tutor.preferredDuration}-min sessions</li>
              {tutor.verificationStatus === "APPROVED" ? (
                <li className="flex items-start gap-2">
                  <BadgeCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  <span>
                    Application reviewed{tutor.verificationReviewedAt ? ` on ${formatDate(tutor.verificationReviewedAt, viewerTz)}` : ""}
                    {tutor.verificationMethod ? ` (${tutor.verificationMethod})` : ""}. TeachOne does not claim background checks unless stated.
                  </span>
                </li>
              ) : null}
            </ul>
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="size-4 text-brand" aria-hidden /> Weekly availability</h2>
            <p className="text-xs text-muted">In the tutor&apos;s timezone ({tutor.timezone})</p>
            {tutor.availability.length ? (
              <ul className="mt-3 flex flex-col gap-1.5 text-sm">
                {tutor.availability.map((w) => (
                  <li key={w.id} className="flex justify-between gap-2">
                    <span className="font-medium">{DAYS[w.dayOfWeek]}</span>
                    <span className="text-muted">{minutesToLabel(w.startMinute)} – {minutesToLabel(w.endMinute)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">No availability set yet.</p>
            )}
            {slots.length ? (
              <>
                <h3 className="mt-5 text-sm font-semibold">Next open slots {user ? "(your time)" : `(${viewerTz})`}</h3>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-muted">
                  {slots.map((s) => <li key={s.start.toISOString()}>{formatDateTime(s.start, viewerTz)}</li>)}
                </ul>
              </>
            ) : null}
            {canRequest ? <ButtonLink href={`/tutors/${tutor.id}/request`} className="mt-5 w-full">Request a session</ButtonLink> : null}
          </Card>
        </aside>
      </div>
    </Container>
  );
}
