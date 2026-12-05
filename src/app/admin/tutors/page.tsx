import Link from "next/link";
import type { VerificationStatus } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, PageHeader, Select, Textarea } from "@/components/ui";
import { reviewTutorAction } from "@/lib/actions/admin-actions";
import { requireRole } from "@/lib/auth";
import { DAYS, VERIFICATION_LABEL, VERIFICATION_METHODS, educationLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { formatDateTime, minutesToLabel } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tutor applications" };

const FILTERS: (VerificationStatus | "OPEN")[] = ["OPEN", "SUBMITTED", "UNDER_REVIEW", "APPROVED", "REJECTED", "SUSPENDED", "DRAFT"];

export default async function AdminTutorsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await requireRole(["ADMIN", "MODERATOR"]);
  const { status = "OPEN" } = await searchParams;
  const where =
    status === "OPEN"
      ? { verificationStatus: { in: ["SUBMITTED", "UNDER_REVIEW"] as VerificationStatus[] } }
      : FILTERS.includes(status as VerificationStatus)
        ? { verificationStatus: status as VerificationStatus }
        : {};
  const tutors = await db.tutorProfile.findMany({
    where: { ...where, biography: { not: "" } },
    include: {
      user: { select: { name: true, email: true, country: true, createdAt: true, timezone: true } },
      subjects: { include: { subject: true } },
      languages: true,
      availability: true,
      reviewedBy: { select: { name: true } },
    },
    orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
    take: 50,
  });

  return (
    <>
      <PageHeader title="Tutor applications" description="Only approved tutors appear in the bookable directory. Record how each volunteer was verified." />
      <nav aria-label="Filter by status" className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link key={f} href={`/admin/tutors?status=${f}`} aria-current={status === f ? "page" : undefined} className={`rounded-full border px-3 py-1.5 text-sm ${status === f ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
            {f === "OPEN" ? "Needs review" : VERIFICATION_LABEL[f]}
          </Link>
        ))}
      </nav>
      {tutors.length === 0 ? <EmptyState title="No applications here" /> : null}
      <div className="flex flex-col gap-4">
        {tutors.map((t) => (
          <Card key={t.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold">{t.displayName || t.user.name} <span className="text-sm font-normal text-muted">({t.user.name})</span></p>
                <p className="text-sm text-muted">{t.user.email} · {t.user.country} · applied {t.submittedAt ? formatDateTime(t.submittedAt, user.timezone) : "—"}</p>
              </div>
              <Badge tone={t.verificationStatus === "APPROVED" ? "success" : t.verificationStatus === "REJECTED" || t.verificationStatus === "SUSPENDED" ? "danger" : "accent"}>{VERIFICATION_LABEL[t.verificationStatus]}</Badge>
            </div>
            <details className="mt-3">
              <summary className="text-sm font-semibold text-brand">View application</summary>
              <dl className="mt-3 grid gap-3 text-sm md:grid-cols-2">
                <div className="md:col-span-2"><dt className="text-muted">Introduction</dt><dd className="whitespace-pre-line">{t.biography}</dd></div>
                <div><dt className="text-muted">Background</dt><dd>{t.education}</dd></div>
                <div><dt className="text-muted">Experience ({t.yearsExperience} yrs)</dt><dd className="whitespace-pre-line">{t.experienceDescription}</dd></div>
                <div><dt className="text-muted">Subjects</dt><dd>{t.subjects.map((s) => s.subject.name).join(", ")}</dd></div>
                <div><dt className="text-muted">Levels</dt><dd>{t.teachingLevels.map(educationLabel).join(", ")}</dd></div>
                <div><dt className="text-muted">Languages</dt><dd>{t.languages.map((l) => l.language).join(", ")}</dd></div>
                <div><dt className="text-muted">Availability ({t.user.timezone})</dt><dd>{t.availability.map((a) => `${DAYS[a.dayOfWeek]!.slice(0, 3)} ${minutesToLabel(a.startMinute)}–${minutesToLabel(a.endMinute)}`).join("; ") || "None"}</dd></div>
                {t.qualifications ? <div><dt className="text-muted">Qualifications</dt><dd>{t.qualifications}</dd></div> : null}
                {t.profileLinks ? <div><dt className="text-muted">Links</dt><dd className="break-all">{t.profileLinks.split("\n").map((l) => <a key={l} href={l} target="_blank" rel="noopener noreferrer nofollow" className="mr-2 text-brand underline">{l}</a>)}</dd></div> : null}
                {t.verificationMethod ? <div><dt className="text-muted">Verification</dt><dd>{t.verificationMethod}{t.verificationReviewedAt ? ` · ${formatDateTime(t.verificationReviewedAt, user.timezone)}` : ""}{t.reviewedBy ? ` by ${t.reviewedBy.name}` : ""}</dd></div> : null}
                {t.verificationNotes ? <div><dt className="text-muted">Notes</dt><dd>{t.verificationNotes}</dd></div> : null}
              </dl>
            </details>
            <ActionForm action={reviewTutorAction.bind(null, t.id)} submitLabel="Record decision" className="mt-4 rounded-xl bg-canvas p-4">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Decision" htmlFor={`status-${t.id}`} required>
                  <Select id={`status-${t.id}`} name="status" required defaultValue="">
                    <option value="" disabled>Choose…</option>
                    <option value="UNDER_REVIEW">Mark under review</option>
                    <option value="APPROVED">Approve</option>
                    <option value="REJECTED">Reject</option>
                    <option value="SUSPENDED">Suspend</option>
                  </Select>
                </Field>
                <Field label="Verification method (required to approve)" htmlFor={`method-${t.id}`}>
                  <Select id={`method-${t.id}`} name="method" defaultValue={t.verificationMethod ?? ""}>
                    <option value="">—</option>
                    {VERIFICATION_METHODS.map((m) => <option key={m}>{m}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Notes (shared with the applicant if rejected)" htmlFor={`notes-${t.id}`}>
                <Textarea id={`notes-${t.id}`} name="notes" maxLength={500} className="min-h-16" />
              </Field>
            </ActionForm>
          </Card>
        ))}
      </div>
    </>
  );
}
