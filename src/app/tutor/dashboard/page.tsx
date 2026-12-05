import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, CalendarClock, Clock, Inbox, Lock, Star, UserCog } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { RecentActivity } from "@/components/recent-activity";
import { SessionList } from "@/components/session-list";
import { VerifyEmailBanner } from "@/components/verify-banner";
import {
  Alert,
  Badge,
  ButtonLink,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Container,
  EmptyState,
  Input,
  PageHeader,
  Select,
  StatCard,
} from "@/components/ui";
import { acceptRequestAction, declineRequestAction, proposeTimeAction } from "@/lib/actions/booking-actions";
import { joinCampaignAction } from "@/lib/actions/tutor-actions";
import { requireRole } from "@/lib/auth";
import { REQUEST_STATUS_LABEL, VERIFICATION_LABEL, educationLabel, familiarityLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { listTutorRequests } from "@/lib/services/booking-service";
import { getCampaignsWithProgress } from "@/lib/services/impact-service";
import { getTutorStats } from "@/lib/services/recognition-service";
import { listSessions } from "@/lib/services/session-service";
import { getBookableSlots, getTutorProfileByUser } from "@/lib/services/tutor-service";
import { formatDateTime } from "@/lib/time";
import { formatHours } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tutor dashboard" };

const THRESHOLD_TEXT: Record<string, (v: number) => string> = {
  SESSIONS_COMPLETED: (v) => `Complete ${v} confirmed session${v === 1 ? "" : "s"}`,
  CONFIRMED_HOURS: (v) => `Contribute ${v} confirmed hours`,
  LANGUAGES_TAUGHT: (v) => `Teach in ${v} or more languages`,
  ACTIVE_MONTHS: (v) => `Volunteer in ${v} different months`,
};

export default async function TutorDashboardPage() {
  const user = await requireRole(["TUTOR"], "/tutor/dashboard");
  const profile = await getTutorProfileByUser(user.id);
  if (!profile || !profile.biography) redirect("/become-a-tutor");
  const approved = profile.verificationStatus === "APPROVED";
  const now = new Date();
  const tz = user.timezone;

  const [stats, requests, upcoming, needsCompletion, completed, badges, owned, campaigns, myCampaigns, slots] = await Promise.all([
    getTutorStats(profile.id),
    approved ? listTutorRequests(user) : Promise.resolve([]),
    listSessions({ tutorId: profile.id, status: "SCHEDULED", scheduledStart: { gte: now } }, 10, "asc"),
    listSessions({ tutorId: profile.id, status: "SCHEDULED", scheduledStart: { lt: now } }, 10, "asc"),
    listSessions({ tutorId: profile.id, status: { in: ["COMPLETED", "AWAITING_CONFIRMATION", "UNDER_REVIEW"] } }, 8, "desc"),
    db.badge.findMany({ orderBy: [{ thresholdType: "asc" }, { thresholdValue: "asc" }] }),
    db.userBadge.findMany({ where: { userId: user.id } }),
    approved ? getCampaignsWithProgress(true) : Promise.resolve([]),
    db.campaignRegistration.findMany({ where: { tutorId: profile.id }, select: { campaignId: true } }),
    approved ? getBookableSlots(profile.id) : Promise.resolve([]),
  ]);
  const ownedMap = new Map(owned.map((o) => [o.badgeId, o.awardedAt]));
  const joined = new Set(myCampaigns.map((c) => c.campaignId));

  return (
    <Container className="py-10">
      <PageHeader
        title={`Thank you for volunteering, ${user.name.split(" ")[0]}`}
        description="Your teaching at a glance. Hours count once learners confirm sessions."
        actions={
          <>
            <ButtonLink href="/tutor/availability" variant="outline"><CalendarClock /> Manage availability</ButtonLink>
            <ButtonLink href="#requests" variant="outline"><Inbox /> View requests</ButtonLink>
            {upcoming[0] ? <ButtonLink href={`/sessions/${upcoming[0].id}`}>Open upcoming session</ButtonLink> : null}
            <ButtonLink href="/become-a-tutor" variant="ghost"><UserCog /> Update profile</ButtonLink>
          </>
        }
      />
      <VerifyEmailBanner verified={Boolean(user.emailVerified)} />
      {!approved ? (
        <Alert tone="warning" title={`Application status: ${VERIFICATION_LABEL[profile.verificationStatus]}`} className="mb-6">
          You will start receiving requests after a moderator approves your application. Meanwhile, keep your availability up to date.
        </Alert>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Confirmed volunteer hours" value={formatHours(stats.totalMinutes)} icon={<Clock />} hint="From learner-confirmed sessions only" />
        <StatCard label="Sessions completed" value={stats.sessionsCompleted} icon={<Award />} />
        <StatCard label="Pending requests" value={requests.length} icon={<Inbox />} />
        <StatCard
          label="Average helpfulness"
          value={stats.averageRating ? stats.averageRating.toFixed(1) : "—"}
          icon={<Star />}
          hint={stats.feedbackCount ? `From ${stats.feedbackCount} feedback forms` : "No feedback yet"}
        />
      </div>

      {needsCompletion.length ? (
        <Alert tone="warning" title="Submit completion records" className="mb-6">
          <p>These sessions have started. Submit what you covered so the learner can confirm.</p>
          <ul className="mt-2 list-inside list-disc">
            {needsCompletion.map((s) => (
              <li key={s.id}>
                <Link href={`/sessions/${s.id}`} className="font-semibold underline">{s.topic}</Link> — {formatDateTime(s.scheduledStart, tz)}
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card id="requests" className="scroll-mt-20">
          <CardHeader>
            <CardTitle>Teaching requests</CardTitle>
            <CardDescription>Accept, decline or suggest another time. Overlapping bookings are blocked automatically.</CardDescription>
          </CardHeader>
          <CardContent>
            {requests.length === 0 ? (
              <EmptyState title={approved ? "No pending requests" : "Requests open after approval"} />
            ) : (
              <ul className="flex flex-col gap-4">
                {requests.map((r) => (
                  <li key={r.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{r.requestedTopic}</p>
                        <p className="text-sm text-muted">
                          {r.subject.name} · {r.learnerProfile.displayName} ({educationLabel(r.learnerProfile.educationLevel)})
                          {r.learnerProfile.profileType === "MINOR" ? " · supervised by guardian" : ""}
                        </p>
                      </div>
                      <Badge tone={r.status === "RESCHEDULING_REQUESTED" ? "accent" : "brand"}>{REQUEST_STATUS_LABEL[r.status]}</Badge>
                    </div>
                    <p className="mt-2 text-sm">{r.learningDescription}</p>
                    <p className="mt-2 text-xs text-muted">
                      {familiarityLabel(r.familiarity)} · {r.durationMinutes} min · Requested: {formatDateTime(r.preferredStart, tz)}
                      {r.proposedStart ? ` · You suggested: ${formatDateTime(r.proposedStart, tz)}` : ""}
                    </p>
                    {r.status === "PENDING" ? (
                      <div className="mt-3 flex flex-col gap-3">
                        <ActionForm action={acceptRequestAction.bind(null, r.id)} submitLabel="Accept request" submitVariant="success" inline />
                        <details className="rounded-lg border border-line p-3">
                          <summary className="text-sm font-medium">Suggest another time</summary>
                          <ActionForm action={proposeTimeAction.bind(null, r.id)} submitLabel="Send suggestion" className="mt-3">
                            <Select name="start" required defaultValue="" aria-label="New time">
                              <option value="" disabled>Choose one of your open slots…</option>
                              {slots
                                .filter((s) => s.maxDuration >= r.durationMinutes)
                                .slice(0, 60)
                                .map((s) => (
                                  <option key={s.start.toISOString()} value={s.start.toISOString()}>{formatDateTime(s.start, tz)}</option>
                                ))}
                            </Select>
                            <Input name="message" placeholder="Optional short note (no contact details)" maxLength={300} aria-label="Note to learner" />
                          </ActionForm>
                        </details>
                        <details className="rounded-lg border border-line p-3">
                          <summary className="text-sm font-medium">Decline</summary>
                          <ActionForm action={declineRequestAction.bind(null, r.id)} submitLabel="Decline request" submitVariant="danger" className="mt-3">
                            <Input name="message" placeholder="Optional kind note to the learner" maxLength={300} aria-label="Message" />
                          </ActionForm>
                        </details>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-muted">Waiting for the learner to respond to your suggested time.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle>Upcoming sessions</CardTitle></CardHeader>
            <CardContent>
              <SessionList sessions={upcoming} timezone={tz} perspective="tutor" empty="No upcoming sessions" />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Subjects taught</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-1.5">
              {profile.subjects.map((s) => <Badge key={s.subjectId} tone="brand">{s.subject.name}</Badge>)}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Completed & awaiting confirmation</CardTitle>
            <Link href="/tutor/certificate" className="text-sm font-semibold text-brand hover:underline">Volunteer certificate</Link>
          </CardHeader>
          <CardContent>
            <SessionList sessions={completed} timezone={tz} perspective="tutor" empty="Completed sessions will appear here" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Learner feedback</CardTitle>
            <CardDescription>Averages from feedback that passed moderation.</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.feedbackCount ? (
              <>
                <dl className="grid grid-cols-3 gap-3 text-center">
                  {[
                    { l: "Helpful", v: stats.averageRating },
                    { l: "Clear", v: stats.averageClarity },
                    { l: "Learned something new", v: stats.averageNewUnderstanding },
                  ].map((x) => (
                    <div key={x.l} className="rounded-xl bg-canvas p-3">
                      <dt className="text-xs text-muted">{x.l}</dt>
                      <dd className="text-xl font-bold">{x.v ? x.v.toFixed(1) : "—"}<span className="text-xs text-muted">/5</span></dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-sm text-muted">{stats.wouldBookAgain} of {stats.feedbackCount} learners would like another session.</p>
                <ul className="mt-3 flex flex-col gap-2">
                  {stats.recentComments.map((c, i) => (
                    <li key={i} className="rounded-lg bg-canvas p-3 text-sm">“{c.comments}”</li>
                  ))}
                </ul>
              </>
            ) : (
              <EmptyState title="No feedback yet" />
            )}
          </CardContent>
        </Card>
      </div>

      <Card id="badges" className="mt-6 scroll-mt-20">
        <CardHeader>
          <CardTitle>Contribution badges</CardTitle>
          <CardDescription>Badges reward reliable, confirmed volunteering — there are no leaderboards.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {badges.map((b) => {
            const awarded = ownedMap.get(b.id);
            return (
              <div key={b.id} className={`rounded-xl border p-4 ${awarded ? "border-accent bg-accent-soft" : "border-line opacity-70"}`}>
                <div className="flex items-center gap-2">
                  {awarded ? <Award className="size-5 text-accent" aria-hidden /> : <Lock className="size-4 text-muted" aria-hidden />}
                  <p className="font-semibold">{b.name}</p>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {THRESHOLD_TEXT[b.thresholdType]?.(b.thresholdValue)}
                  {b.minAverageRating ? ` with an average rating of ${b.minAverageRating}+` : ""}
                </p>
                {awarded ? <p className="mt-1 text-xs font-medium">Earned {formatDateTime(awarded, tz, { hour: undefined, minute: undefined, weekday: undefined })}</p> : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {campaigns.length ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Community campaigns</CardTitle>
            <CardDescription>Join a campaign — progress counts confirmed sessions by registered volunteers.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {campaigns.map((c) => (
              <div key={c.id} className="flex flex-col gap-2 rounded-xl border border-line p-4">
                <p className="font-semibold">{c.title}</p>
                <p className="text-sm text-muted">{c.description}</p>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={c.progress} aria-valuemin={0} aria-valuemax={c.targetSessions} aria-label={`${c.title} progress`}>
                  <div className="h-full bg-accent" style={{ width: `${Math.min(100, (c.progress / c.targetSessions) * 100)}%` }} />
                </div>
                <p className="text-xs text-muted">{c.progress} / {c.targetSessions} confirmed sessions · {c.volunteers} volunteers</p>
                {joined.has(c.id) ? <Badge tone="success" className="self-start">You joined</Badge> : <ActionForm action={joinCampaignAction.bind(null, c.id)} submitLabel="Join campaign" submitVariant="outline" inline />}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-6">
        <RecentActivity userId={user.id} timezone={tz} />
      </div>
    </Container>
  );
}
