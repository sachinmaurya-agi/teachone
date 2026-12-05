import type { EducationLevel, Prisma, VerificationStatus } from "@prisma/client";
import type { z } from "zod";
import { audit } from "../audit";
import { BOOKING_HORIZON_DAYS, MIN_BOOKING_NOTICE_MINUTES, BLOCKING_SESSION_STATUSES } from "../constants";
import { db } from "../db";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { matchFor } from "./matching-service";
import { notify, staffIds } from "../notify";
import { assertActive, assertRole, isStaff, type Actor } from "../permissions";
import { generateSlots, safeTimezone, validateWindows } from "../time";
import type { tutorApplicationSchema } from "../validation";

export async function getTutorProfileByUser(userId: string) {
  return db.tutorProfile.findUnique({
    where: { userId },
    include: {
      subjects: { include: { subject: true } },
      languages: true,
      availability: { orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }] },
      blockedDates: { orderBy: { date: "asc" } },
    },
  });
}

/** FR-006/FR-007: save a draft or submit a tutor application. */
export async function saveTutorApplication(
  actor: Actor,
  input: z.infer<typeof tutorApplicationSchema>,
  submit: boolean,
) {
  assertRole(actor, "TUTOR");
  if (submit && process.env.REQUIRE_EMAIL_VERIFICATION === "true" && !actor.emailVerified) {
    throw new ValidationError("Please verify your email address before submitting your application.");
  }
  const subjects = await db.subject.count({ where: { id: { in: input.subjectIds }, activeStatus: true } });
  if (subjects !== new Set(input.subjectIds).size) throw new ValidationError("One of the selected subjects is not available.");

  const existing = await db.tutorProfile.findUnique({
    where: { userId: actor.id },
    include: { availability: { where: { isActive: true } } },
  });
  if (existing?.verificationStatus === "SUSPENDED") throw new ForbiddenError("Your tutor account is suspended.");
  if (submit && (!existing || existing.availability.length === 0)) {
    throw new ValidationError("Please add at least one weekly availability window before submitting.");
  }

  let status: VerificationStatus = existing?.verificationStatus ?? "DRAFT";
  if (submit && (status === "DRAFT" || status === "REJECTED")) status = "SUBMITTED";

  const data = {
    displayName: input.displayName ?? null,
    biography: input.biography,
    education: input.education,
    experienceDescription: input.experienceDescription,
    yearsExperience: input.yearsExperience,
    teachingLevels: input.teachingLevels as EducationLevel[],
    preferredDuration: input.preferredDuration,
    expertise: input.expertise ?? null,
    qualifications: input.qualifications ?? null,
    profileLinks: input.profileLinks.join("\n") || null,
    teachingApproach: input.teachingApproach ?? null,
    photoUrl: input.photoUrl ?? null,
    verificationStatus: status,
    submittedAt: status === "SUBMITTED" ? new Date() : existing?.submittedAt ?? null,
  };

  const profile = await db.$transaction(async (tx) => {
    const p = await tx.tutorProfile.upsert({ where: { userId: actor.id }, create: { ...data, userId: actor.id }, update: data });
    await tx.tutorSubject.deleteMany({ where: { tutorId: p.id } });
    await tx.tutorSubject.createMany({ data: input.subjectIds.map((subjectId) => ({ tutorId: p.id, subjectId })) });
    await tx.tutorLanguage.deleteMany({ where: { tutorId: p.id } });
    await tx.tutorLanguage.createMany({
      data: [...new Set(input.languages)].map((language) => ({ tutorId: p.id, language })),
    });
    return p;
  });

  if (submit && existing?.verificationStatus !== "SUBMITTED" && status === "SUBMITTED") {
    await notify(await staffIds(), {
      title: "New tutor application",
      description: `${actor.name ?? "A volunteer"} submitted a tutor application for review.`,
      type: "TUTOR_APPLICATION",
      link: "/admin/tutors",
    });
  }
  return profile;
}

/** Creates an empty draft profile so a new tutor can set availability before submitting. */
export async function ensureDraftTutorProfile(actor: Actor) {
  assertRole(actor, "TUTOR");
  return db.tutorProfile.upsert({
    where: { userId: actor.id },
    create: { userId: actor.id, biography: "", education: "", experienceDescription: "" },
    update: {},
  });
}

/** FR-007: staff record a verification decision. */
export async function reviewTutorApplication(
  actor: Actor,
  tutorProfileId: string,
  decision: { status: "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "SUSPENDED"; method?: string; notes?: string },
) {
  assertRole(actor, "ADMIN", "MODERATOR");
  const tutor = await db.tutorProfile.findUnique({ where: { id: tutorProfileId }, include: { user: true } });
  if (!tutor) throw new NotFoundError("Tutor application not found.");
  if (decision.status === "APPROVED" && !decision.method) {
    throw new ValidationError("Record how this volunteer was verified before approving.");
  }
  if (decision.status === "APPROVED" && !["SUBMITTED", "UNDER_REVIEW", "SUSPENDED"].includes(tutor.verificationStatus)) {
    throw new ValidationError("Only submitted applications can be approved.");
  }
  const now = new Date();
  const updated = await db.$transaction(async (tx) => {
    const u = await tx.tutorProfile.update({
      where: { id: tutorProfileId },
      data: {
        verificationStatus: decision.status,
        verificationMethod: decision.method ?? tutor.verificationMethod,
        verificationNotes: decision.notes ?? tutor.verificationNotes,
        verificationReviewedAt: now,
        reviewedById: actor.id,
        approvalDate: decision.status === "APPROVED" ? now : tutor.approvalDate,
      },
    });
    await audit(actor.id, `TUTOR_${decision.status}`, "TutorProfile", tutorProfileId, {
      from: tutor.verificationStatus,
      to: decision.status,
      method: decision.method ?? null,
    }, tx);
    if (decision.status === "SUSPENDED") {
      await tx.sessionRequest.updateMany({
        where: { tutorId: tutorProfileId, status: { in: ["PENDING", "RESCHEDULING_REQUESTED"] } },
        data: { status: "CANCELLED" },
      });
    }
    return u;
  });

  const messages: Record<string, string> = {
    UNDER_REVIEW: "Your volunteer application is now under review.",
    APPROVED: "Congratulations — your volunteer tutor application was approved. Learners can now find and request sessions with you.",
    REJECTED: `Your volunteer application was not approved at this time.${decision.notes ? ` Note from the team: ${decision.notes}` : ""} You can update and resubmit it.`,
    SUSPENDED: "Your tutor profile has been suspended pending review. Please contact support.",
  };
  await notify(
    [tutor.userId],
    { title: "Tutor application update", description: messages[decision.status]!, type: "TUTOR_APPLICATION", link: "/tutor/dashboard" },
    { email: "essential" },
  );
  return updated;
}

/** FR-009: replace weekly availability windows (stored in the tutor's own timezone). */
export async function setAvailability(
  actor: Actor,
  windows: { dayOfWeek: number; startMinute: number; endMinute: number }[],
  timezone: string,
) {
  assertRole(actor, "TUTOR");
  const error = validateWindows(windows);
  if (error) throw new ValidationError(error);
  const profile = await ensureDraftTutorProfile(actor);
  const tz = safeTimezone(timezone);
  await db.$transaction([
    db.tutorAvailability.deleteMany({ where: { tutorId: profile.id } }),
    db.tutorAvailability.createMany({ data: windows.map((w) => ({ ...w, tutorId: profile.id, timezone: tz })) }),
  ]);
}

export async function addBlockedDate(actor: Actor, date: string, reason?: string) {
  assertRole(actor, "TUTOR");
  const profile = await ensureDraftTutorProfile(actor);
  await db.tutorBlockedDate.upsert({
    where: { tutorId_date: { tutorId: profile.id, date } },
    create: { tutorId: profile.id, date, reason },
    update: { reason },
  });
}

export async function removeBlockedDate(actor: Actor, id: string) {
  assertRole(actor, "TUTOR");
  const blocked = await db.tutorBlockedDate.findUnique({ where: { id }, include: { tutor: true } });
  if (!blocked || blocked.tutor.userId !== actor.id) throw new NotFoundError();
  await db.tutorBlockedDate.delete({ where: { id } });
}

export async function updateMeetingLink(actor: Actor, sessionId: string, url: string) {
  assertRole(actor, "TUTOR");
  const { validateMeetingUrl } = await import("../meeting");
  if (!validateMeetingUrl(url)) {
    throw new ValidationError("Use an https link from Jitsi Meet, Google Meet, Zoom or Microsoft Teams.");
  }
  const session = await db.learningSession.findUnique({ where: { id: sessionId }, include: { tutor: true } });
  if (!session || session.tutor.userId !== actor.id) throw new NotFoundError();
  if (session.status !== "SCHEDULED") throw new ValidationError("Only scheduled sessions can be updated.");
  await db.learningSession.update({
    where: { id: sessionId },
    data: { meetingReference: url, meetingProvider: new URL(url).hostname },
  });
}

// ───────────────────────── Directory (FR-010) ─────────────────────────

export const PUBLIC_TUTOR_INCLUDE = {
  user: { select: { name: true, country: true, timezone: true, accountStatus: true } },
  subjects: { include: { subject: true } },
  languages: true,
  availability: { where: { isActive: true }, orderBy: [{ dayOfWeek: "asc" as const }, { startMinute: "asc" as const }] },
  blockedDates: true,
} satisfies Prisma.TutorProfileInclude;

export const APPROVED_TUTOR_WHERE = {
  verificationStatus: "APPROVED",
  user: { accountStatus: "ACTIVE" },
} satisfies Prisma.TutorProfileWhereInput;

export interface DirectoryFilters {
  q?: string;
  subjectId?: string;
  language?: string;
  level?: EducationLevel;
  day?: number;
  minExperience?: number;
  page?: number;
}

export async function listDirectoryTutors(filters: DirectoryFilters, pageSize = 12) {
  const where: Prisma.TutorProfileWhereInput = { ...APPROVED_TUTOR_WHERE, AND: [] };
  const and = where.AND as Prisma.TutorProfileWhereInput[];
  if (filters.subjectId) and.push({ subjects: { some: { subjectId: filters.subjectId } } });
  if (filters.language) and.push({ languages: { some: { language: { equals: filters.language, mode: "insensitive" } } } });
  if (filters.level) and.push({ teachingLevels: { has: filters.level } });
  if (filters.day !== undefined) and.push({ availability: { some: { dayOfWeek: filters.day, isActive: true } } });
  if (filters.minExperience) and.push({ yearsExperience: { gte: filters.minExperience } });
  if (filters.q) {
    const q = filters.q.trim();
    and.push({
      OR: [
        { user: { name: { contains: q, mode: "insensitive" } } },
        { displayName: { contains: q, mode: "insensitive" } },
        { biography: { contains: q, mode: "insensitive" } },
        { expertise: { contains: q, mode: "insensitive" } },
        { subjects: { some: { subject: { name: { contains: q, mode: "insensitive" } } } } },
      ],
    });
  }
  const page = Math.max(1, filters.page ?? 1);
  const [total, tutors] = await Promise.all([
    db.tutorProfile.count({ where }),
    db.tutorProfile.findMany({
      where,
      include: PUBLIC_TUTOR_INCLUDE,
      orderBy: [{ approvalDate: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const stats = await getTutorPublicStats(tutors.map((t) => t.id));
  return {
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    tutors: tutors.map((t) => toPublicTutor(t, stats.get(t.id))),
  };
}

type TutorWithPublic = Prisma.TutorProfileGetPayload<{ include: typeof PUBLIC_TUTOR_INCLUDE }>;

/** Only public, non-sensitive fields. Never includes email, phone or address. */
export function toPublicTutor(t: TutorWithPublic, stats?: { sessions: number; minutes: number }) {
  return {
    id: t.id,
    name: t.displayName || t.user.name,
    country: t.user.country,
    timezone: t.user.timezone,
    photoUrl: t.photoUrl,
    biography: t.biography,
    education: t.education,
    experienceDescription: t.experienceDescription,
    expertise: t.expertise,
    qualifications: t.qualifications,
    teachingApproach: t.teachingApproach,
    profileLinks: t.profileLinks?.split("\n").filter(Boolean) ?? [],
    yearsExperience: t.yearsExperience,
    teachingLevels: t.teachingLevels,
    preferredDuration: t.preferredDuration,
    verificationStatus: t.verificationStatus,
    verificationMethod: t.verificationMethod,
    verificationReviewedAt: t.verificationReviewedAt,
    subjects: t.subjects.map((s) => ({ id: s.subject.id, name: s.subject.name })),
    languages: t.languages.map((l) => l.language),
    availability: t.availability,
    blockedDates: t.blockedDates.map((b) => b.date),
    sessionsCompleted: stats?.sessions ?? 0,
    volunteerMinutes: stats?.minutes ?? 0,
  };
}
export type PublicTutor = ReturnType<typeof toPublicTutor>;

export async function getTutorPublicStats(tutorIds: string[]) {
  const rows = await db.volunteerContribution.groupBy({
    by: ["tutorId"],
    where: { tutorId: { in: tutorIds }, confirmationStatus: "CONFIRMED" },
    _sum: { confirmedMinutes: true },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.tutorId, { sessions: r._count._all, minutes: r._sum.confirmedMinutes ?? 0 }]));
}

/** Approved tutors are public. Unapproved profiles are visible only to the tutor and staff. */
export async function getPublicTutorProfile(id: string, viewer?: Actor | null) {
  const tutor = await db.tutorProfile.findUnique({ where: { id }, include: { ...PUBLIC_TUTOR_INCLUDE, user: { select: { name: true, country: true, timezone: true, accountStatus: true, id: true } } } });
  if (!tutor) throw new NotFoundError("Tutor not found.");
  const isOwner = viewer?.id === tutor.userId;
  const approved = tutor.verificationStatus === "APPROVED" && tutor.user.accountStatus === "ACTIVE";
  if (!approved && !isOwner && !(viewer && isStaff(viewer))) throw new NotFoundError("Tutor not found.");
  const stats = await getTutorPublicStats([tutor.id]);
  return { ...toPublicTutor(tutor, stats.get(tutor.id)), approved, isOwner };
}

/** Bookable slots for the next weeks, excluding blocked dates and existing sessions. */
export async function getBookableSlots(tutorId: string, from = new Date()) {
  const tutor = await db.tutorProfile.findUnique({
    where: { id: tutorId },
    include: { availability: { where: { isActive: true } }, blockedDates: true },
  });
  if (!tutor) throw new NotFoundError();
  const busy = await db.learningSession.findMany({
    where: { tutorId, status: { in: BLOCKING_SESSION_STATUSES }, scheduledEnd: { gt: from } },
    select: { scheduledStart: true, scheduledEnd: true },
  });
  return generateSlots({
    windows: tutor.availability,
    blockedDates: tutor.blockedDates.map((b) => b.date),
    busy: busy.map((b) => ({ start: b.scheduledStart, end: b.scheduledEnd })),
    from,
    days: BOOKING_HORIZON_DAYS,
    minNoticeMinutes: MIN_BOOKING_NOTICE_MINUTES,
  });
}

export async function getNextAvailable(tutorIds: string[]) {
  const out = new Map<string, Date | null>();
  await Promise.all(
    tutorIds.map(async (id) => {
      const slots = await getBookableSlots(id);
      out.set(id, slots[0]?.start ?? null);
    }),
  );
  return out;
}

/** FR-012: recommendations for a learner profile, with explanations. */
export async function recommendTutors(actor: Actor, learnerProfileId: string, limit = 3, subjectId?: string) {
  assertActive(actor);
  const tutors = await db.tutorProfile.findMany({ where: APPROVED_TUTOR_WHERE, include: PUBLIC_TUTOR_INCLUDE, take: 200 });
  const stats = await getTutorPublicStats(tutors.map((t) => t.id));
  const publicTutors = tutors.map((t) => toPublicTutor(t, stats.get(t.id)));
  const ranked = await matchFor(actor, learnerProfileId, publicTutors, subjectId);
  const top = ranked.filter((r) => r.match.score > 0).slice(0, limit);
  const next = await getNextAvailable(top.map((t) => t.tutor.id));
  return top.map((t) => ({ ...t, nextAvailable: next.get(t.tutor.id) ?? null }));
}
