import Link from "next/link";
import { BadgeCheck, Clock, Languages, Sparkles } from "lucide-react";
import type { MatchResult } from "@/lib/matching";
import type { PublicTutor } from "@/lib/services/tutor-service";
import { formatDateTime } from "@/lib/time";
import { formatHours } from "@/lib/utils";
import { Avatar, Badge, ButtonLink, Card } from "./ui";

export function VerifiedBadge({ status }: { status: string }) {
  return status === "APPROVED" ? (
    <Badge tone="success" title="Application reviewed and approved by TeachOne moderators">
      <BadgeCheck className="size-3.5" /> Verified volunteer
    </Badge>
  ) : (
    <Badge tone="accent">Not yet approved</Badge>
  );
}

export function TutorCard({
  tutor,
  match,
  nextAvailable,
  viewerTimezone,
  showRequest = true,
}: {
  tutor: PublicTutor;
  match?: MatchResult;
  nextAvailable?: Date | null;
  viewerTimezone?: string;
  showRequest?: boolean;
}) {
  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex items-start gap-3">
        <Avatar name={tutor.name} src={tutor.photoUrl} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">
            <Link href={`/tutors/${tutor.id}`} className="hover:text-brand">
              {tutor.name}
            </Link>
          </h3>
          <p className="truncate text-xs text-muted">{tutor.country}</p>
          <div className="mt-1.5">
            <VerifiedBadge status={tutor.verificationStatus} />
          </div>
        </div>
        {match ? (
          <div className="text-right" title="Match score out of 100">
            <p className="text-2xl font-bold text-brand">{match.score}</p>
            <p className="text-[10px] uppercase tracking-wide text-muted">match</p>
          </div>
        ) : null}
      </div>
      <p className="mt-3 line-clamp-2 text-sm text-muted">{tutor.biography}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {tutor.subjects.slice(0, 4).map((s) => (
          <Badge key={s.id} tone="brand">{s.name}</Badge>
        ))}
        {tutor.subjects.length > 4 ? <Badge>+{tutor.subjects.length - 4}</Badge> : null}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted">
        <div className="flex items-center gap-1.5">
          <Languages className="size-3.5" aria-hidden />
          <dt className="sr-only">Languages</dt>
          <dd className="truncate">{tutor.languages.join(", ")}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <Sparkles className="size-3.5" aria-hidden />
          <dt className="sr-only">Experience</dt>
          <dd>{tutor.yearsExperience} yrs experience</dd>
        </div>
        <div className="col-span-2 flex items-center gap-1.5">
          <Clock className="size-3.5" aria-hidden />
          <dt className="sr-only">Volunteering</dt>
          <dd>
            {tutor.sessionsCompleted} confirmed sessions · {formatHours(tutor.volunteerMinutes)} h volunteered
          </dd>
        </div>
        {nextAvailable !== undefined ? (
          <div className="col-span-2">
            <dt className="sr-only">Next available</dt>
            <dd className="font-medium text-ink">
              {nextAvailable ? `Next available: ${formatDateTime(nextAvailable, viewerTimezone ?? "UTC")}` : "No open slots in the next 3 weeks"}
            </dd>
          </div>
        ) : null}
      </dl>
      {match ? <p className="mt-3 rounded-xl bg-brand-soft p-3 text-xs text-brand">{match.explanation}</p> : null}
      <div className="mt-auto flex gap-2 pt-4">
        <ButtonLink href={`/tutors/${tutor.id}`} variant="outline" size="sm" className="flex-1">
          View profile
        </ButtonLink>
        {showRequest ? (
          <ButtonLink href={`/tutors/${tutor.id}/request`} size="sm" className="flex-1">
            Request session
          </ButtonLink>
        ) : null}
      </div>
    </Card>
  );
}
