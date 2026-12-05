import Link from "next/link";
import type { SessionStatus } from "@prisma/client";
import { ChevronRight } from "lucide-react";
import { SESSION_STATUS_LABEL } from "@/lib/constants";
import { formatDateTime } from "@/lib/time";
import { Badge, EmptyState, type Tone } from "./ui";

export const SESSION_TONE: Record<SessionStatus, Tone> = {
  SCHEDULED: "brand",
  AWAITING_CONFIRMATION: "accent",
  COMPLETED: "success",
  CANCELLED: "neutral",
  NO_SHOW: "danger",
  UNDER_REVIEW: "danger",
};

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  return <Badge tone={SESSION_TONE[status]}>{SESSION_STATUS_LABEL[status]}</Badge>;
}

export interface SessionListItem {
  id: string;
  topic: string;
  status: SessionStatus;
  scheduledStart: Date;
  scheduledEnd: Date;
  subject: { name: string };
  tutor: { displayName: string | null; user: { name: string } };
  learnerProfile: { displayName: string; profileType: string };
}

export function SessionList({
  sessions,
  timezone,
  perspective,
  empty,
}: {
  sessions: SessionListItem[];
  timezone: string;
  perspective: "tutor" | "learner";
  empty: string;
}) {
  if (!sessions.length) return <EmptyState title={empty} />;
  return (
    <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-white">
      {sessions.map((s) => (
        <li key={s.id}>
          <Link href={`/sessions/${s.id}`} className="flex items-center gap-3 p-4 hover:bg-slate-50">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{s.topic}</p>
              <p className="truncate text-sm text-muted">
                {s.subject.name} ·{" "}
                {perspective === "tutor"
                  ? `with ${s.learnerProfile.displayName}${s.learnerProfile.profileType === "MINOR" ? " (supervised)" : ""}`
                  : `with ${s.tutor.displayName || s.tutor.user.name}`}
              </p>
              <p className="text-xs text-muted">
                {formatDateTime(s.scheduledStart, timezone)} · {Math.round((s.scheduledEnd.getTime() - s.scheduledStart.getTime()) / 60000)} min
              </p>
            </div>
            <SessionStatusBadge status={s.status} />
            <ChevronRight className="size-4 text-muted" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
