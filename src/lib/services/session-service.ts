import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import { audit } from "../audit";
import { db } from "../db";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { contactDetailsMessage, findContactDetails, screenFeedback } from "../moderation";
import { learnerSideUserIds, notify, staffIds } from "../notify";
import {
  assertActive,
  assertRole,
  canConfirmForLearner,
  canSeeMeetingLink,
  canViewSession,
  sessionRoleOf,
  type Actor,
} from "../permissions";
import type { completionSchema, feedbackSchema } from "../validation";
import { evaluateBadges } from "./recognition-service";

const SESSION_INCLUDE = {
  tutor: { include: { user: { select: { id: true, name: true, timezone: true } } } },
  learnerProfile: { include: { guardianLinks: { select: { guardianId: true, consentStatus: true } } } },
  subject: true,
  sessionRequest: true,
  completion: true,
  feedback: true,
  contribution: true,
  attendance: true,
} satisfies Prisma.LearningSessionInclude;

async function loadSession(id: string) {
  const s = await db.learningSession.findUnique({ where: { id }, include: SESSION_INCLUDE });
  if (!s) throw new NotFoundError("Session not found.");
  return s;
}

const accessOf = (s: Awaited<ReturnType<typeof loadSession>>) => ({ tutorUserId: s.tutor.userId, learner: s.learnerProfile });

/**
 * FR-016: session details for an authorised viewer only. Meeting links are
 * returned only to participants, and only while the session is scheduled.
 */
export async function getSessionForViewer(actor: Actor, id: string) {
  assertActive(actor);
  const s = await loadSession(id);
  if (!canViewSession(actor, accessOf(s))) throw new ForbiddenError("You cannot view this session.");
  const role = sessionRoleOf(actor, accessOf(s));
  const showMeeting = canSeeMeetingLink(actor, accessOf(s)) && s.status === "SCHEDULED";
  const myFeedback = s.feedback.find((f) => f.submittedById === actor.id) ?? null;
  return {
    id: s.id,
    status: s.status,
    topic: s.topic,
    subject: s.subject.name,
    scheduledStart: s.scheduledStart,
    scheduledEnd: s.scheduledEnd,
    durationMinutes: Math.round((s.scheduledEnd.getTime() - s.scheduledStart.getTime()) / 60000),
    supervisionRequired: s.supervisionRequired,
    tutor: { id: s.tutor.id, userId: s.tutor.userId, name: s.tutor.displayName || s.tutor.user.name, timezone: s.tutor.user.timezone },
    learner: { id: s.learnerProfile.id, displayName: s.learnerProfile.displayName, profileType: s.learnerProfile.profileType, educationLevel: s.learnerProfile.educationLevel },
    request: {
      familiarity: s.sessionRequest.familiarity,
      description: s.sessionRequest.learningDescription,
    },
    meeting: showMeeting ? { provider: s.meetingProvider, url: s.meetingReference } : null,
    completion: s.completion,
    tutorCompletionConfirmed: s.tutorCompletionConfirmed,
    learnerConfirmed: s.learnerOrGuardianCompletionConfirmed,
    disputeReason: role.isStaff || role.isTutor || role.isLearnerSide ? s.disputeReason : null,
    contributionMinutes: s.contribution?.confirmationStatus === "CONFIRMED" ? s.contribution.confirmedMinutes : null,
    // Tutors see only feedback that passed moderation; learner side sees their own.
    feedback: role.isStaff ? s.feedback : s.feedback.filter((f) => f.moderationStatus === "VISIBLE" || f.submittedById === actor.id),
    myFeedback,
    role,
    canConfirm: canConfirmForLearner(actor, s.learnerProfile),
  };
}
export type SessionView = Awaited<ReturnType<typeof getSessionForViewer>>;

function assertNoContact(...texts: string[]) {
  const found = findContactDetails(texts.join(" \n "));
  if (found) throw new ValidationError(contactDetailsMessage(found));
}

/** FR-017: tutor submits the completion record after the session starts. */
export async function submitCompletion(actor: Actor, sessionId: string, input: z.infer<typeof completionSchema>) {
  assertRole(actor, "TUTOR");
  const s = await loadSession(sessionId);
  if (s.tutor.userId !== actor.id) throw new ForbiddenError();
  if (s.status !== "SCHEDULED") throw new ConflictError("A completion record can only be submitted for a scheduled session.");
  if (s.scheduledStart > new Date()) throw new ValidationError("You can submit the completion record once the session has started.");
  const scheduled = Math.round((s.scheduledEnd.getTime() - s.scheduledStart.getTime()) / 60000);
  if (input.durationMinutes > scheduled) throw new ValidationError(`Duration cannot exceed the scheduled ${scheduled} minutes.`);
  assertNoContact(input.topicCovered, input.conceptsExplained, input.summary, input.nextTopic);

  await db.$transaction(async (tx) => {
    const fresh = await tx.learningSession.updateMany({
      where: { id: sessionId, status: "SCHEDULED" },
      data: { status: "AWAITING_CONFIRMATION", tutorCompletionConfirmed: true, actualDurationMinutes: input.durationMinutes },
    });
    if (fresh.count !== 1) throw new ConflictError("This session was already updated.");
    await tx.sessionCompletion.create({ data: { sessionId, submittedById: actor.id, ...input } });
    await tx.sessionAttendance.upsert({
      where: { sessionId_participantId: { sessionId, participantId: actor.id } },
      create: { sessionId, participantId: actor.id, attendanceStatus: "ATTENDED" },
      update: { attendanceStatus: "ATTENDED", confirmedAt: new Date() },
    });
  });
  await notify(learnerSideUserIds(s.learnerProfile), {
    title: "Please confirm your session",
    description: `${s.tutor.displayName || s.tutor.user.name} marked "${s.topic}" as completed. Please confirm attendance and share feedback — volunteer hours are only counted after your confirmation.`,
    type: "SESSION_COMPLETION",
    link: `/sessions/${sessionId}`,
  }, { email: "optional" });
}

/** Tutor reports that the learner did not attend. */
export async function markNoShow(actor: Actor, sessionId: string) {
  assertRole(actor, "TUTOR");
  const s = await loadSession(sessionId);
  if (s.tutor.userId !== actor.id) throw new ForbiddenError();
  if (s.status !== "SCHEDULED") throw new ConflictError("Only scheduled sessions can be marked as no-show.");
  if (s.scheduledStart > new Date()) throw new ValidationError("The session has not started yet.");
  await db.learningSession.update({ where: { id: sessionId }, data: { status: "NO_SHOW" } });
  await notify(learnerSideUserIds(s.learnerProfile), {
    title: "Session marked as missed",
    description: `The tutor recorded that "${s.topic}" did not take place. If this is wrong, please report it from the session page.`,
    type: "GENERAL",
    link: `/sessions/${sessionId}`,
  });
}

/**
 * FR-017/FR-023: the adult learner (or the guardian of a minor) confirms
 * attendance. Only then is the session completed and volunteer time recorded —
 * exactly once, guaranteed by the unique sessionId on VolunteerContribution.
 * A disagreement moves the session to UNDER_REVIEW for moderators.
 */
export async function confirmAttendance(actor: Actor, sessionId: string, attended: boolean, note?: string) {
  assertActive(actor);
  const s = await loadSession(sessionId);
  if (!canConfirmForLearner(actor, s.learnerProfile)) {
    throw new ForbiddenError(
      s.learnerProfile.profileType === "MINOR"
        ? "Only the learner's guardian can confirm attendance."
        : "Only the learner can confirm attendance.",
    );
  }
  if (s.status !== "AWAITING_CONFIRMATION") throw new ConflictError("This session is not awaiting confirmation.");

  if (!attended) {
    if (!note || note.trim().length < 5) throw new ValidationError("Please briefly describe what happened.");
    assertNoContact(note);
    await db.$transaction(async (tx) => {
      await tx.learningSession.update({ where: { id: sessionId }, data: { status: "UNDER_REVIEW", disputeReason: note.trim() } });
      await tx.sessionAttendance.upsert({
        where: { sessionId_participantId: { sessionId, participantId: actor.id } },
        create: { sessionId, participantId: actor.id, attendanceStatus: "ABSENT" },
        update: { attendanceStatus: "ABSENT", confirmedAt: new Date() },
      });
      await audit(actor.id, "SESSION_DISPUTED", "LearningSession", sessionId, { note: note.trim() }, tx);
    });
    await notify(await staffIds(), {
      title: "Session flagged for review",
      description: `A completion record was disputed (session ${sessionId.slice(-6)}).`,
      type: "SAFETY",
      link: "/admin/sessions?status=UNDER_REVIEW",
    });
    await notify([s.tutor.userId], {
      title: "Completion under review",
      description: `The completion record for "${s.topic}" was not confirmed and is being reviewed. Hours are not counted until resolved.`,
      type: "SESSION_COMPLETION",
      link: `/sessions/${sessionId}`,
    });
    return { status: "UNDER_REVIEW" as const };
  }

  await completeSession(sessionId, actor.id, s.actualDurationMinutes ?? s.completion?.durationMinutes ?? 0);
  await evaluateBadges(s.tutorId);
  await notify([s.tutor.userId], {
    title: "Session confirmed",
    description: `"${s.topic}" was confirmed. ${s.actualDurationMinutes ?? 0} minutes were added to your volunteer hours — thank you!`,
    type: "SESSION_COMPLETION",
    link: `/sessions/${sessionId}`,
  });
  await notify(learnerSideUserIds(s.learnerProfile), {
    title: "How was your session?",
    description: `Share quick feedback about "${s.topic}" to help your tutor.`,
    type: "FEEDBACK_REQUEST",
    link: `/sessions/${sessionId}#feedback`,
  });
  return { status: "COMPLETED" as const };
}

/** Marks a session completed and records the contribution exactly once. */
async function completeSession(sessionId: string, confirmerId: string | null, minutes: number) {
  await db.$transaction(async (tx) => {
    const session = await tx.learningSession.findUniqueOrThrow({ where: { id: sessionId } });
    const scheduled = Math.round((session.scheduledEnd.getTime() - session.scheduledStart.getTime()) / 60000);
    const confirmedMinutes = Math.max(0, Math.min(minutes || scheduled, scheduled));
    await tx.learningSession.update({
      where: { id: sessionId },
      data: { status: "COMPLETED", learnerOrGuardianCompletionConfirmed: true, completedAt: new Date() },
    });
    if (confirmerId) {
      await tx.sessionAttendance.upsert({
        where: { sessionId_participantId: { sessionId, participantId: confirmerId } },
        create: { sessionId, participantId: confirmerId, attendanceStatus: "ATTENDED" },
        update: { attendanceStatus: "ATTENDED", confirmedAt: new Date() },
      });
    }
    // Unique sessionId => hours can never be counted twice.
    await tx.volunteerContribution.upsert({
      where: { sessionId },
      create: { sessionId, tutorId: session.tutorId, confirmedMinutes },
      update: {},
    });
  });
}

/** FR-020: feedback from the adult learner or the guardian of a minor. */
export async function submitFeedback(actor: Actor, sessionId: string, input: z.infer<typeof feedbackSchema>) {
  assertActive(actor);
  const s = await loadSession(sessionId);
  if (!canConfirmForLearner(actor, s.learnerProfile)) throw new ForbiddenError("Only the learner or their guardian can give feedback.");
  if (s.status !== "COMPLETED") throw new ValidationError("Feedback opens once the session is confirmed as completed.");
  if (s.feedback.some((f) => f.submittedById === actor.id)) throw new ConflictError("You have already shared feedback for this session.");
  const moderationStatus = screenFeedback(input.comments);
  await db.sessionFeedback.create({
    data: {
      sessionId,
      submittedById: actor.id,
      rating: input.rating,
      clarityRating: input.clarityRating,
      helpfulnessRating: input.helpfulnessRating,
      wantsAnotherSession: input.wantsAnotherSession,
      comments: input.comments ?? null,
      moderationStatus,
    },
  });
  if (moderationStatus === "FLAGGED") {
    await notify(await staffIds(), {
      title: "Feedback held for moderation",
      description: "A feedback comment was automatically held for review.",
      type: "SAFETY",
      link: "/admin/reports#feedback",
    });
  }
  await evaluateBadges(s.tutorId);
  return { moderationStatus };
}

// ───────────────────────── Staff actions ─────────────────────────

/** Staff resolve a disputed / stuck session. All decisions are audited. */
export async function resolveSession(
  actor: Actor,
  sessionId: string,
  outcome: "COMPLETED" | "NO_SHOW" | "CANCELLED",
  note: string,
) {
  assertRole(actor, "ADMIN", "MODERATOR");
  const s = await loadSession(sessionId);
  if (!["UNDER_REVIEW", "AWAITING_CONFIRMATION"].includes(s.status)) {
    throw new ValidationError("Only sessions under review or awaiting confirmation can be resolved here.");
  }
  if (!note || note.trim().length < 3) throw new ValidationError("Add a short note explaining the decision.");
  if (outcome === "COMPLETED") {
    await completeSession(sessionId, null, s.actualDurationMinutes ?? 0);
    await evaluateBadges(s.tutorId);
  } else {
    await db.learningSession.update({ where: { id: sessionId }, data: { status: outcome } });
  }
  await audit(actor.id, `SESSION_RESOLVED_${outcome}`, "LearningSession", sessionId, { from: s.status, note });
  await notify([s.tutor.userId, ...learnerSideUserIds(s.learnerProfile)], {
    title: "Session review completed",
    description: `The review of "${s.topic}" is complete. Outcome: ${outcome.replace("_", " ").toLowerCase()}.`,
    type: "GENERAL",
    link: `/sessions/${sessionId}`,
  });
}

/** FR-023: hours are never edited directly — corrections revoke a contribution, with an audit entry. */
export async function revokeContribution(actor: Actor, sessionId: string, reason: string) {
  assertRole(actor, "ADMIN");
  if (!reason || reason.trim().length < 3) throw new ValidationError("A reason is required.");
  const c = await db.volunteerContribution.findUnique({ where: { sessionId } });
  if (!c || c.confirmationStatus === "REVOKED") throw new NotFoundError("No confirmed contribution for this session.");
  await db.$transaction(async (tx) => {
    await tx.volunteerContribution.update({ where: { sessionId }, data: { confirmationStatus: "REVOKED" } });
    await tx.learningSession.update({ where: { id: sessionId }, data: { status: "UNDER_REVIEW" } });
    await audit(actor.id, "CONTRIBUTION_REVOKED", "VolunteerContribution", c.id, { sessionId, minutes: c.confirmedMinutes, reason }, tx);
  });
}

export async function setFeedbackModeration(actor: Actor, feedbackId: string, status: "VISIBLE" | "HIDDEN") {
  assertRole(actor, "ADMIN", "MODERATOR");
  await db.sessionFeedback.update({ where: { id: feedbackId }, data: { moderationStatus: status } });
  await audit(actor.id, `FEEDBACK_${status}`, "SessionFeedback", feedbackId);
}

/** Sessions for dashboards. */
export async function listSessions(where: Prisma.LearningSessionWhereInput, take = 20, order: "asc" | "desc" = "asc") {
  return db.learningSession.findMany({
    where,
    include: {
      subject: true,
      tutor: { include: { user: { select: { name: true } } } },
      learnerProfile: { select: { displayName: true, profileType: true } },
    },
    orderBy: { scheduledStart: order },
    take,
  });
}
