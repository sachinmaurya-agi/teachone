import type { GoalStatus } from "@prisma/client";
import type { z } from "zod";
import { audit } from "../audit";
import { db } from "../db";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { assertActive, assertRole, canManageLearner, isStaff, type Actor } from "../permissions";
import type { adultLearnerSchema, goalSchema, minorProfileSchema } from "../validation";

const ACCESS_INCLUDE = { guardianLinks: { select: { guardianId: true, consentStatus: true } } } as const;

export async function loadLearnerAccess(profileId: string) {
  const profile = await db.learnerProfile.findUnique({ where: { id: profileId }, include: ACCESS_INCLUDE });
  if (!profile) throw new NotFoundError("Learner profile not found.");
  return profile;
}

/** Throws unless the actor is the adult learner or a linked guardian. */
export async function assertCanManageLearner(actor: Actor, profileId: string) {
  assertActive(actor);
  const profile = await loadLearnerAccess(profileId);
  if (!canManageLearner(actor, profile)) throw new ForbiddenError("You cannot access this learner profile.");
  return profile;
}

/** Profiles the actor manages: their own (learner) or their children's (guardian). */
export async function getMyLearnerProfiles(actor: Actor) {
  if (actor.role === "LEARNER") {
    return db.learnerProfile.findMany({
      where: { userId: actor.id },
      include: { ...ACCESS_INCLUDE, subjects: { include: { subject: true } } },
    });
  }
  if (actor.role === "GUARDIAN") {
    return db.learnerProfile.findMany({
      where: { guardianLinks: { some: { guardianId: actor.id, consentStatus: { not: "WITHDRAWN" } } } },
      include: { ...ACCESS_INCLUDE, subjects: { include: { subject: true } } },
      orderBy: { createdAt: "asc" },
    });
  }
  return [];
}

async function assertSubjectsExist(ids: string[]) {
  const count = await db.subject.count({ where: { id: { in: ids }, activeStatus: true } });
  if (count !== new Set(ids).size) throw new ValidationError("One of the selected subjects is not available.");
}

export async function saveAdultLearnerProfile(actor: Actor, input: z.infer<typeof adultLearnerSchema>) {
  assertRole(actor, "LEARNER");
  await assertSubjectsExist(input.subjectIds);
  const data = {
    displayName: input.displayName,
    educationLevel: input.educationLevel,
    preferredLanguage: input.preferredLanguage,
    learningGoalsText: input.learningGoalsText ?? null,
    difficultTopics: input.difficultTopics ?? null,
    preferredDuration: input.preferredDuration ?? null,
    preferredTimeSlots: input.preferredTimeSlots,
    introduction: input.introduction ?? null,
  };
  return db.$transaction(async (tx) => {
    const profile = await tx.learnerProfile.upsert({
      where: { userId: actor.id },
      create: { ...data, userId: actor.id, profileType: "ADULT" },
      update: data,
    });
    await tx.learnerSubject.deleteMany({ where: { learnerProfileId: profile.id } });
    await tx.learnerSubject.createMany({
      data: input.subjectIds.map((subjectId) => ({ learnerProfileId: profile.id, subjectId })),
    });
    return profile;
  });
}

/** FR-004: guardian creates a private profile for a learner under 18 and records consent. */
export async function createMinorProfile(actor: Actor, input: z.infer<typeof minorProfileSchema>) {
  assertRole(actor, "GUARDIAN");
  if (!input.consent || !input.supervisionPledge) throw new ValidationError("Guardian consent is required.");
  await assertSubjectsExist(input.subjectIds);
  return db.$transaction(async (tx) => {
    const profile = await tx.learnerProfile.create({
      data: {
        displayName: input.displayName,
        educationLevel: input.educationLevel,
        preferredLanguage: input.preferredLanguage,
        profileType: "MINOR",
        guardianId: actor.id,
        subjects: { create: input.subjectIds.map((subjectId) => ({ subjectId })) },
      },
    });
    await tx.guardianRelationship.create({
      data: {
        guardianId: actor.id,
        learnerProfileId: profile.id,
        relationshipType: input.relationshipType,
        consentStatus: "GRANTED",
        consentRecordedAt: new Date(),
      },
    });
    await audit(actor.id, "GUARDIAN_CONSENT_RECORDED", "LearnerProfile", profile.id, { relationship: input.relationshipType }, tx);
    return profile;
  });
}

export async function updateMinorProfile(
  actor: Actor,
  profileId: string,
  input: Pick<z.infer<typeof minorProfileSchema>, "displayName" | "educationLevel" | "preferredLanguage" | "subjectIds">,
) {
  assertRole(actor, "GUARDIAN");
  const profile = await assertCanManageLearner(actor, profileId);
  if (profile.profileType !== "MINOR") throw new ForbiddenError();
  await assertSubjectsExist(input.subjectIds);
  await db.$transaction([
    db.learnerProfile.update({
      where: { id: profileId },
      data: { displayName: input.displayName, educationLevel: input.educationLevel, preferredLanguage: input.preferredLanguage },
    }),
    db.learnerSubject.deleteMany({ where: { learnerProfileId: profileId } }),
    db.learnerSubject.createMany({ data: input.subjectIds.map((subjectId) => ({ learnerProfileId: profileId, subjectId })) }),
  ]);
}

/** Withdrawing consent cancels pending requests and future sessions for the minor. */
export async function withdrawConsent(actor: Actor, profileId: string) {
  assertRole(actor, "GUARDIAN");
  const profile = await assertCanManageLearner(actor, profileId);
  await db.$transaction(async (tx) => {
    await tx.guardianRelationship.update({
      where: { guardianId_learnerProfileId: { guardianId: actor.id, learnerProfileId: profile.id } },
      data: { consentStatus: "WITHDRAWN", consentRecordedAt: new Date() },
    });
    await tx.sessionRequest.updateMany({
      where: { learnerProfileId: profile.id, status: { in: ["PENDING", "RESCHEDULING_REQUESTED"] } },
      data: { status: "CANCELLED" },
    });
    await tx.learningSession.updateMany({
      where: { learnerProfileId: profile.id, status: "SCHEDULED", scheduledStart: { gt: new Date() } },
      data: { status: "CANCELLED" },
    });
    await audit(actor.id, "GUARDIAN_CONSENT_WITHDRAWN", "LearnerProfile", profile.id, undefined, tx);
  });
}

/**
 * Scenario 8 / FR-019: learner profiles are never public. Managers see the full
 * profile; a tutor sees only the minimal fields needed to teach, and only if
 * they have a request or session with this learner; staff can review.
 */
export async function getLearnerProfileForViewer(actor: Actor, profileId: string) {
  assertActive(actor);
  const profile = await db.learnerProfile.findUnique({
    where: { id: profileId },
    include: { ...ACCESS_INCLUDE, subjects: { include: { subject: true } } },
  });
  if (!profile) throw new NotFoundError();
  if (canManageLearner(actor, profile) || isStaff(actor)) return { access: "full" as const, profile };
  if (actor.role === "TUTOR") {
    const linked = await db.sessionRequest.count({
      where: { learnerProfileId: profileId, tutor: { userId: actor.id }, status: { notIn: ["DECLINED", "CANCELLED"] } },
    });
    if (linked > 0) {
      return {
        access: "limited" as const,
        profile: {
          id: profile.id,
          displayName: profile.displayName,
          educationLevel: profile.educationLevel,
          preferredLanguage: profile.preferredLanguage,
          profileType: profile.profileType,
        },
      };
    }
  }
  throw new ForbiddenError("You cannot access this learner profile.");
}

// ───────────────────────── Learning goals (FR-018) ─────────────────────────

export async function createGoal(actor: Actor, profileId: string, input: z.infer<typeof goalSchema>) {
  await assertCanManageLearner(actor, profileId);
  return db.learningGoal.create({
    data: {
      learnerProfileId: profileId,
      title: input.title,
      subjectId: input.subjectId || null,
      description: input.description ?? "",
      targetDate: input.targetDate ? new Date(`${input.targetDate}T00:00:00Z`) : null,
    },
  });
}

export async function updateGoalStatus(actor: Actor, goalId: string, status: GoalStatus) {
  const goal = await db.learningGoal.findUnique({ where: { id: goalId } });
  if (!goal) throw new NotFoundError();
  await assertCanManageLearner(actor, goal.learnerProfileId);
  return db.learningGoal.update({
    where: { id: goalId },
    data: { status, completedAt: status === "COMPLETED" ? new Date() : null },
  });
}

export async function deleteGoal(actor: Actor, goalId: string) {
  const goal = await db.learningGoal.findUnique({ where: { id: goalId } });
  if (!goal) throw new NotFoundError();
  await assertCanManageLearner(actor, goal.learnerProfileId);
  await db.learningGoal.delete({ where: { id: goalId } });
}

// ───────────────────────── Learning progress (FR-019, FR-021) ─────────────────────────

export async function getLearningProgress(actor: Actor, profileId: string) {
  const profile = await assertCanManageLearner(actor, profileId);
  const [goals, completed, interests] = await Promise.all([
    db.learningGoal.findMany({
      where: { learnerProfileId: profileId },
      include: { subject: true },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
    db.learningSession.findMany({
      where: { learnerProfileId: profileId, status: "COMPLETED" },
      include: {
        subject: true,
        tutor: { include: { user: { select: { name: true } } } },
        completion: true,
        feedback: true,
      },
      orderBy: { scheduledStart: "desc" },
    }),
    db.learnerSubject.findMany({ where: { learnerProfileId: profileId }, include: { subject: true } }),
  ]);
  const minutes = completed.reduce((sum, s) => sum + (s.actualDurationMinutes ?? 0), 0);
  const bySubject = new Map<string, { name: string; sessions: number; minutes: number }>();
  for (const s of completed) {
    const entry = bySubject.get(s.subjectId) ?? { name: s.subject.name, sessions: 0, minutes: 0 };
    entry.sessions += 1;
    entry.minutes += s.actualDurationMinutes ?? 0;
    bySubject.set(s.subjectId, entry);
  }
  return {
    profile,
    goals,
    completed,
    interests: interests.map((i) => i.subject),
    indicators: {
      sessionsCompleted: completed.length,
      subjectsExplored: bySubject.size,
      goalsCompleted: goals.filter((g) => g.status === "COMPLETED").length,
      minutesLearning: minutes,
    },
    bySubject: [...bySubject.values()].sort((a, b) => b.minutes - a.minutes),
  };
}
