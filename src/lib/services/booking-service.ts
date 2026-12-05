import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import { BLOCKING_SESSION_STATUSES, BOOKING_HORIZON_DAYS, MIN_BOOKING_NOTICE_MINUTES } from "../constants";
import { db } from "../db";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { createMeeting } from "../meeting";
import { contactDetailsMessage, findContactDetails } from "../moderation";
import { learnerSideUserIds, notify } from "../notify";
import { assertActive, assertRole, canBookForLearner, type Actor } from "../permissions";
import { addMinutes, fitsAvailability, formatDateTime } from "../time";
import type { sessionRequestSchema } from "../validation";
import { loadLearnerAccess } from "./learner-service";

type Tx = Prisma.TransactionClient;

const REQUEST_INCLUDE = {
  learnerProfile: { include: { guardianLinks: { select: { guardianId: true, consentStatus: true } } } },
  tutor: {
    include: {
      user: { select: { id: true, name: true, timezone: true, accountStatus: true } },
      availability: { where: { isActive: true } },
      blockedDates: true,
    },
  },
  subject: true,
} satisfies Prisma.SessionRequestInclude;

function assertNoContactDetails(...texts: (string | undefined | null)[]) {
  const found = findContactDetails(texts.filter(Boolean).join(" \n "));
  if (found) throw new ValidationError(contactDetailsMessage(found));
}

/** Serialises booking decisions per tutor and per learner (prevents double booking). */
async function lockBookingKeys(tx: Tx, tutorId: string, learnerProfileId: string) {
  await tx.$queryRaw`SELECT 1 AS ok FROM pg_advisory_xact_lock(hashtext(${`tutor:${tutorId}`}))`;
  await tx.$queryRaw`SELECT 1 AS ok FROM pg_advisory_xact_lock(hashtext(${`learner:${learnerProfileId}`}))`;
}

export async function findBookingConflict(
  tx: Tx | typeof db,
  tutorId: string,
  learnerProfileId: string,
  start: Date,
  end: Date,
) {
  return tx.learningSession.findFirst({
    where: {
      status: { in: BLOCKING_SESSION_STATUSES },
      OR: [{ tutorId }, { learnerProfileId }],
      scheduledStart: { lt: end },
      scheduledEnd: { gt: start },
    },
    select: { id: true, tutorId: true },
  });
}

function assertBookableTime(
  start: Date,
  duration: number,
  tutor: { availability: Parameters<typeof fitsAvailability>[2]; blockedDates: { date: string }[] },
) {
  const now = new Date();
  if (start < addMinutes(now, MIN_BOOKING_NOTICE_MINUTES)) {
    throw new ValidationError("Please choose a time at least 2 hours from now.");
  }
  if (start > addMinutes(now, (BOOKING_HORIZON_DAYS + 1) * 24 * 60)) {
    throw new ValidationError(`Sessions can be booked up to ${BOOKING_HORIZON_DAYS} days ahead.`);
  }
  if (!fitsAvailability(start, duration, tutor.availability, tutor.blockedDates.map((b) => b.date))) {
    throw new ValidationError("The tutor is not available at that time. Please choose one of the listed slots.");
  }
}

/** FR-013: a learner or guardian requests a session with an approved tutor. */
export async function createSessionRequest(actor: Actor, input: z.infer<typeof sessionRequestSchema>) {
  assertRole(actor, "LEARNER", "GUARDIAN");
  if (process.env.REQUIRE_EMAIL_VERIFICATION === "true" && !actor.emailVerified) {
    throw new ValidationError("Please verify your email address before requesting sessions.");
  }
  const profile = await loadLearnerAccess(input.learnerProfileId);
  if (!canBookForLearner(actor, profile)) {
    throw new ForbiddenError(
      profile.profileType === "MINOR"
        ? "Only a guardian with recorded consent can request sessions for a learner under 18."
        : "You cannot request sessions for this learner.",
    );
  }
  if (profile.profileType === "MINOR" && !input.supervisionAcknowledged) {
    throw new ValidationError("Please confirm that you or an approved supervisor will be present for the whole session.");
  }
  const tutor = await db.tutorProfile.findUnique({
    where: { id: input.tutorId },
    include: { user: true, subjects: true, availability: { where: { isActive: true } }, blockedDates: true },
  });
  if (!tutor || tutor.verificationStatus !== "APPROVED" || tutor.user.accountStatus !== "ACTIVE") {
    throw new ValidationError("This tutor is not currently accepting requests.");
  }
  if (tutor.userId === actor.id) throw new ValidationError("You cannot request a session with yourself.");
  if (!tutor.subjects.some((s) => s.subjectId === input.subjectId)) {
    throw new ValidationError("This tutor does not teach the selected subject.");
  }
  assertNoContactDetails(input.topic, input.description);

  const start = new Date(input.start);
  const end = addMinutes(start, input.durationMinutes);
  assertBookableTime(start, input.durationMinutes, tutor);
  if (await findBookingConflict(db, tutor.id, profile.id, start, end)) {
    throw new ConflictError("That time is no longer available. Please choose another slot.");
  }
  const duplicate = await db.sessionRequest.findFirst({
    where: { learnerProfileId: profile.id, tutorId: tutor.id, preferredStart: start, status: { in: ["PENDING", "RESCHEDULING_REQUESTED"] } },
  });
  if (duplicate) throw new ConflictError("You have already requested this time with this tutor.");

  const request = await db.sessionRequest.create({
    data: {
      learnerProfileId: profile.id,
      requestedById: actor.id,
      tutorId: tutor.id,
      subjectId: input.subjectId,
      requestedTopic: input.topic,
      learningDescription: input.description,
      familiarity: input.familiarity,
      preferredStart: start,
      durationMinutes: input.durationMinutes,
      sessionMode: "ONLINE",
      supervisionAcknowledged: profile.profileType === "MINOR" ? true : input.supervisionAcknowledged,
    },
  });
  await notify(
    [tutor.userId],
    {
      title: "New learning request",
      description: `${profile.displayName} asked for help with "${input.topic}" on ${formatDateTime(start, tutor.user.timezone)}.`,
      type: "NEW_REQUEST",
      link: "/tutor/dashboard#requests",
    },
    { email: "optional" },
  );
  return request;
}

async function loadRequest(tx: Tx | typeof db, id: string) {
  const request = await tx.sessionRequest.findUnique({ where: { id }, include: REQUEST_INCLUDE });
  if (!request) throw new NotFoundError("Request not found.");
  return request;
}

function assertTutorOf(actor: Actor, request: { tutor: { userId: string; verificationStatus: string } }) {
  assertRole(actor, "TUTOR");
  if (request.tutor.userId !== actor.id) throw new ForbiddenError();
  if (request.tutor.verificationStatus !== "APPROVED") throw new ForbiddenError("Only approved tutors can manage requests.");
}

/** Creates the scheduled session inside a locked transaction (FR-015). */
async function scheduleFromRequest(requestId: string, expected: "PENDING" | "RESCHEDULING_REQUESTED", useProposed: boolean) {
  const base = await loadRequest(db, requestId);
  return db.$transaction(async (tx) => {
    await lockBookingKeys(tx, base.tutorId, base.learnerProfileId);
    const request = await loadRequest(tx, requestId);
    if (request.status !== expected) throw new ConflictError("This request has already been handled.");
    const start = useProposed ? request.proposedStart : request.preferredStart;
    if (!start) throw new ValidationError("No time has been proposed.");
    const end = addMinutes(start, request.durationMinutes);
    if (start <= new Date()) throw new ValidationError("This time has already passed. Please propose a new time.");
    if (!fitsAvailability(start, request.durationMinutes, request.tutor.availability, request.tutor.blockedDates.map((b) => b.date))) {
      throw new ValidationError("This time is outside the tutor's current availability.");
    }
    if (await findBookingConflict(tx, request.tutorId, request.learnerProfileId, start, end)) {
      throw new ConflictError("This time overlaps another confirmed session. Please propose a different time.");
    }
    const meeting = createMeeting();
    const session = await tx.learningSession.create({
      data: {
        sessionRequestId: request.id,
        tutorId: request.tutorId,
        learnerProfileId: request.learnerProfileId,
        subjectId: request.subjectId,
        topic: request.requestedTopic,
        scheduledStart: start,
        scheduledEnd: end,
        meetingProvider: meeting.provider,
        meetingReference: meeting.reference,
        supervisionRequired: request.learnerProfile.profileType === "MINOR",
      },
    });
    await tx.sessionRequest.update({ where: { id: request.id }, data: { status: "SCHEDULED", preferredStart: start } });
    return { session, request };
  });
}

async function announceScheduled(session: { id: string; scheduledStart: Date }, request: Awaited<ReturnType<typeof loadRequest>>) {
  const when = formatDateTime(session.scheduledStart, request.tutor.user.timezone);
  const n = {
    title: "Session scheduled",
    description: `"${request.requestedTopic}" (${request.subject.name}) is confirmed for ${when} (tutor's time). Open the session page for joining instructions.`,
    type: "REQUEST_ACCEPTED" as const,
    link: `/sessions/${session.id}`,
  };
  await notify([request.tutor.userId, ...learnerSideUserIds(request.learnerProfile)], n, { email: "essential" });
}

/** FR-014: tutor accepts a pending request. */
export async function acceptSessionRequest(actor: Actor, requestId: string) {
  const request = await loadRequest(db, requestId);
  assertTutorOf(actor, request);
  const { session } = await scheduleFromRequest(requestId, "PENDING", false);
  await announceScheduled(session, request);
  return session;
}

export async function declineSessionRequest(actor: Actor, requestId: string, message?: string) {
  const request = await loadRequest(db, requestId);
  assertTutorOf(actor, request);
  if (!["PENDING", "RESCHEDULING_REQUESTED"].includes(request.status)) throw new ConflictError("This request has already been handled.");
  assertNoContactDetails(message);
  await db.sessionRequest.update({ where: { id: requestId }, data: { status: "DECLINED", tutorMessage: message || null } });
  await notify(learnerSideUserIds(request.learnerProfile), {
    title: "Request declined",
    description: `${request.tutor.displayName || request.tutor.user.name} can't take "${request.requestedTopic}" this time.${message ? ` Message: ${message}` : ""} You can request another tutor.`,
    type: "REQUEST_DECLINED",
    link: "/tutors",
  }, { email: "optional" });
}

/** Tutor suggests another time from their availability. */
export async function proposeNewTime(actor: Actor, requestId: string, startIso: string, message?: string) {
  const request = await loadRequest(db, requestId);
  assertTutorOf(actor, request);
  if (request.status !== "PENDING") throw new ConflictError("Only pending requests can be rescheduled.");
  assertNoContactDetails(message);
  const start = new Date(startIso);
  assertBookableTime(start, request.durationMinutes, request.tutor);
  if (await findBookingConflict(db, request.tutorId, request.learnerProfileId, start, addMinutes(start, request.durationMinutes))) {
    throw new ConflictError("That time overlaps another session.");
  }
  await db.sessionRequest.update({
    where: { id: requestId },
    data: { status: "RESCHEDULING_REQUESTED", proposedStart: start, tutorMessage: message || null },
  });
  await notify(learnerSideUserIds(request.learnerProfile), {
    title: "New time suggested",
    description: `${request.tutor.displayName || request.tutor.user.name} suggested another time for "${request.requestedTopic}". Please accept or decline it on your dashboard.`,
    type: "RESCHEDULING",
    link: "/dashboard",
  }, { email: "optional" });
}

/** Learner/guardian accepts or declines the tutor's proposed time. */
export async function respondToProposal(actor: Actor, requestId: string, accept: boolean) {
  assertActive(actor);
  const request = await loadRequest(db, requestId);
  if (!canBookForLearner(actor, request.learnerProfile)) throw new ForbiddenError();
  if (request.status !== "RESCHEDULING_REQUESTED") throw new ConflictError("There is no pending time suggestion.");
  if (!accept) {
    await db.sessionRequest.update({ where: { id: requestId }, data: { status: "CANCELLED" } });
    await notify([request.tutor.userId], {
      title: "Suggested time declined",
      description: `The learner declined the suggested time for "${request.requestedTopic}".`,
      type: "RESCHEDULING",
      link: "/tutor/dashboard",
    });
    return null;
  }
  const { session } = await scheduleFromRequest(requestId, "RESCHEDULING_REQUESTED", true);
  await announceScheduled(session, request);
  return session;
}

export async function cancelSessionRequest(actor: Actor, requestId: string) {
  assertActive(actor);
  const request = await loadRequest(db, requestId);
  if (!canBookForLearner(actor, request.learnerProfile)) throw new ForbiddenError();
  if (!["PENDING", "RESCHEDULING_REQUESTED"].includes(request.status)) throw new ConflictError("Only pending requests can be cancelled.");
  await db.sessionRequest.update({ where: { id: requestId }, data: { status: "CANCELLED" } });
  await notify([request.tutor.userId], {
    title: "Request cancelled",
    description: `The request for "${request.requestedTopic}" was cancelled by the learner.`,
    type: "SESSION_CANCELLED",
    link: "/tutor/dashboard",
  });
}

/** Either participant may cancel a scheduled session before it starts. */
export async function cancelSession(actor: Actor, sessionId: string, reason?: string) {
  assertActive(actor);
  const session = await db.learningSession.findUnique({
    where: { id: sessionId },
    include: { tutor: true, learnerProfile: { include: { guardianLinks: { select: { guardianId: true, consentStatus: true } } } } },
  });
  if (!session) throw new NotFoundError();
  const isTutor = session.tutor.userId === actor.id;
  const isLearnerSide = canBookForLearner(actor, session.learnerProfile);
  if (!isTutor && !isLearnerSide) throw new ForbiddenError();
  if (session.status !== "SCHEDULED") throw new ConflictError("Only scheduled sessions can be cancelled.");
  if (session.scheduledStart <= new Date()) throw new ValidationError("This session has already started.");
  assertNoContactDetails(reason);
  await db.$transaction([
    db.learningSession.update({ where: { id: sessionId }, data: { status: "CANCELLED" } }),
    db.sessionRequest.update({ where: { id: session.sessionRequestId }, data: { status: "CANCELLED" } }),
  ]);
  const others = isTutor ? learnerSideUserIds(session.learnerProfile) : [session.tutor.userId];
  await notify(others, {
    title: "Session cancelled",
    description: `The session "${session.topic}" was cancelled by the ${isTutor ? "tutor" : "learner"}.${reason ? ` Reason: ${reason}` : ""}`,
    type: "SESSION_CANCELLED",
    link: `/sessions/${sessionId}`,
  }, { email: "essential" });
}

export async function listTutorRequests(actor: Actor) {
  assertRole(actor, "TUTOR");
  return db.sessionRequest.findMany({
    where: { tutor: { userId: actor.id }, status: { in: ["PENDING", "RESCHEDULING_REQUESTED"] } },
    include: { subject: true, learnerProfile: { select: { displayName: true, educationLevel: true, profileType: true } } },
    orderBy: { preferredStart: "asc" },
  });
}

export async function listLearnerRequests(actor: Actor, learnerProfileIds: string[]) {
  assertActive(actor);
  return db.sessionRequest.findMany({
    where: { learnerProfileId: { in: learnerProfileIds }, status: { in: ["PENDING", "RESCHEDULING_REQUESTED", "DECLINED"] }, updatedAt: { gt: addMinutes(new Date(), -60 * 24 * 14) } },
    include: { subject: true, tutor: { include: { user: { select: { name: true } } } }, learnerProfile: { select: { displayName: true } } },
    orderBy: { updatedAt: "desc" },
  });
}
