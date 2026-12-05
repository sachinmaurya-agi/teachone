import Link from "next/link";
import { ActionForm } from "./action-form";
import { SessionList } from "./session-list";
import { TutorCard } from "./tutor-card";
import { Alert, Badge, ButtonLink, Card, CardContent, CardHeader, CardTitle, EmptyState } from "./ui";
import { cancelRequestAction, respondProposalAction } from "@/lib/actions/booking-actions";
import type { CurrentUser } from "@/lib/auth";
import { REQUEST_STATUS_LABEL } from "@/lib/constants";
import { listLearnerRequests } from "@/lib/services/booking-service";
import { listSessions } from "@/lib/services/session-service";
import { recommendTutors } from "@/lib/services/tutor-service";
import { formatDateTime } from "@/lib/time";

/** Requests, sessions and recommendations for one learner profile (used by learner and guardian dashboards). */
export async function LearnerOverview({ user, profileId, displayName }: { user: CurrentUser; profileId: string; displayName: string }) {
  const now = new Date();
  const [requests, upcoming, awaiting, completed, recommended] = await Promise.all([
    listLearnerRequests(user, [profileId]),
    listSessions({ learnerProfileId: profileId, status: "SCHEDULED", scheduledEnd: { gte: now } }, 10, "asc"),
    listSessions({ learnerProfileId: profileId, status: { in: ["AWAITING_CONFIRMATION", "UNDER_REVIEW"] } }, 10, "desc"),
    listSessions({ learnerProfileId: profileId, status: "COMPLETED" }, 5, "desc"),
    recommendTutors(user, profileId, 3),
  ]);
  const tz = user.timezone;

  return (
    <div className="flex flex-col gap-6">
      {awaiting.some((s) => s.status === "AWAITING_CONFIRMATION") ? (
        <Alert tone="warning" title="Please confirm completed sessions">
          A tutor has submitted a completion record. Open the session to confirm attendance — volunteer hours are only counted after you confirm.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card id="requests">
          <CardHeader>
            <CardTitle>Session requests</CardTitle>
          </CardHeader>
          <CardContent>
            {requests.length === 0 ? (
              <EmptyState title="No open requests" action={<ButtonLink href="/tutors" size="sm">Find a tutor</ButtonLink>} />
            ) : (
              <ul className="flex flex-col gap-3">
                {requests.map((r) => (
                  <li key={r.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{r.requestedTopic}</p>
                        <p className="text-sm text-muted">
                          {r.subject.name} · {r.tutor.displayName || r.tutor.user.name}
                        </p>
                      </div>
                      <Badge tone={r.status === "DECLINED" ? "neutral" : r.status === "RESCHEDULING_REQUESTED" ? "accent" : "brand"}>
                        {REQUEST_STATUS_LABEL[r.status]}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs text-muted">Requested time: {formatDateTime(r.preferredStart, tz)} · {r.durationMinutes} min</p>
                    {r.tutorMessage ? <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm">Tutor: “{r.tutorMessage}”</p> : null}
                    {r.status === "RESCHEDULING_REQUESTED" && r.proposedStart ? (
                      <div className="mt-3 rounded-lg bg-accent-soft p-3">
                        <p className="text-sm font-medium">Suggested new time: {formatDateTime(r.proposedStart, tz)}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <ActionForm action={respondProposalAction.bind(null, r.id, true)} submitLabel="Accept new time" inline />
                          <ActionForm action={respondProposalAction.bind(null, r.id, false)} submitLabel="Decline" submitVariant="outline" inline />
                        </div>
                      </div>
                    ) : null}
                    {r.status === "PENDING" ? (
                      <div className="mt-3">
                        <ActionForm
                          action={cancelRequestAction.bind(null, r.id)}
                          submitLabel="Cancel request"
                          submitVariant="outline"
                          confirmMessage="Cancel this request?"
                          inline
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <SessionList sessions={upcoming} timezone={tz} perspective="learner" empty="No upcoming sessions yet" />
          </CardContent>
        </Card>
      </div>

      {awaiting.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Waiting for confirmation or review</CardTitle>
          </CardHeader>
          <CardContent>
            <SessionList sessions={awaiting} timezone={tz} perspective="learner" empty="" />
          </CardContent>
        </Card>
      ) : null}

      <section aria-labelledby="recommended">
        <div className="mb-3 flex items-end justify-between gap-2">
          <h2 id="recommended" className="text-lg font-semibold">Recommended tutors for {displayName}</h2>
          <Link href={`/tutors?for=${profileId}`} className="text-sm font-semibold text-brand hover:underline">See all matches</Link>
        </div>
        {recommended.length ? (
          <div className="grid gap-4 md:grid-cols-3">
            {recommended.map((r) => (
              <TutorCard key={r.tutor.id} tutor={r.tutor} match={r.match} nextAvailable={r.nextAvailable} viewerTimezone={tz} />
            ))}
          </div>
        ) : (
          <EmptyState title="No matches yet">Add subjects of interest to get recommendations.</EmptyState>
        )}
        <p className="mt-2 text-xs text-muted">Recommendations are based on subject, level, language, availability and experience. They are not a guarantee of teaching quality.</p>
      </section>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Recently completed</CardTitle>
          <Link href={`/learning?learner=${profileId}`} className="text-sm font-semibold text-brand hover:underline">Learning history</Link>
        </CardHeader>
        <CardContent>
          <SessionList sessions={completed} timezone={tz} perspective="learner" empty="Completed sessions will appear here" />
        </CardContent>
      </Card>
    </div>
  );
}
