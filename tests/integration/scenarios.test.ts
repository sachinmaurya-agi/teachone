/**
 * SRS §15 — required test scenarios, run against a real PostgreSQL database
 * through the same service layer the server actions use (no mocks).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import type { Actor } from "@/lib/permissions";
import { acceptSessionRequest, cancelSession, createSessionRequest } from "@/lib/services/booking-service";
import { getImpactStats } from "@/lib/services/impact-service";
import { createGoal, createMinorProfile, getLearnerProfileForViewer, saveAdultLearnerProfile } from "@/lib/services/learner-service";
import { createSafetyReport, listReports, updateReport } from "@/lib/services/report-service";
import { confirmAttendance, getSessionForViewer, resolveSession, submitCompletion } from "@/lib/services/session-service";
import { listDirectoryTutors, recommendTutors, reviewTutorApplication, saveTutorApplication, setAvailability } from "@/lib/services/tutor-service";
import { ALL_WEEK, firstSlots, makeStaff, makeUser, moveSessionToPast, resetDb, seedSubjects } from "./helpers";

let subjects: Awaited<ReturnType<typeof seedSubjects>>;
let admin: Actor;
let moderator: Actor;

const application = (subjectIds: string[]) => ({
  displayName: undefined,
  biography: "I am a software engineer who loves teaching Python to beginners.",
  education: "B.Tech Computer Science",
  experienceDescription: "Mentored beginners in a coding club.",
  yearsExperience: 4,
  subjectIds,
  teachingLevels: ["UNDERGRADUATE", "SECONDARY", "ADULT"] as ("UNDERGRADUATE" | "SECONDARY" | "ADULT")[],
  languages: ["English", "Hindi"],
  preferredDuration: 60 as const,
  expertise: undefined,
  qualifications: undefined,
  profileLinks: [],
  teachingApproach: undefined,
  photoUrl: undefined,
  adultConfirm: true,
});

async function approvedTutor() {
  const tutor = await makeUser("TUTOR");
  await setAvailability(tutor, ALL_WEEK, "Asia/Kolkata");
  const profile = await saveTutorApplication(tutor, application([subjects.python.id, subjects.maths.id]), true);
  await reviewTutorApplication(admin, profile.id, { status: "APPROVED", method: "Video interview with moderator" });
  return { tutor, profileId: profile.id };
}

async function adultLearner() {
  const learner = await makeUser("LEARNER");
  const profile = await saveAdultLearnerProfile(learner, {
    displayName: "Riya",
    educationLevel: "UNDERGRADUATE",
    preferredLanguage: "Hindi",
    subjectIds: [subjects.python.id],
    preferredTimeSlots: ["WEEKEND"],
    confirmAdult: true,
    learningGoalsText: undefined,
    difficultTopics: undefined,
    preferredDuration: undefined,
    introduction: undefined,
  });
  return { learner, profileId: profile.id };
}

async function guardianWithMinor() {
  const guardian = await makeUser("GUARDIAN");
  const minor = await createMinorProfile(guardian, {
    displayName: "Aditya",
    educationLevel: "SECONDARY",
    preferredLanguage: "English",
    subjectIds: [subjects.maths.id],
    relationshipType: "PARENT",
    consent: true,
    supervisionPledge: true,
  });
  return { guardian, minorId: minor.id };
}

const requestInput = (learnerProfileId: string, tutorId: string, start: string, extra: Partial<Parameters<typeof createSessionRequest>[1]> = {}) => ({
  learnerProfileId,
  tutorId,
  subjectId: subjects.python.id,
  topic: "Loops",
  description: "I understand variables but loops confuse me.",
  familiarity: "KNOWS_BASICS" as const,
  start,
  durationMinutes: 60 as const,
  sessionMode: "ONLINE" as const,
  supervisionAcknowledged: false,
  ...extra,
});

beforeAll(async () => {
  await resetDb();
  subjects = await seedSubjects();
  admin = await makeStaff("ADMIN");
  moderator = await makeStaff("MODERATOR");
  await db.badge.create({ data: { name: "First Step", description: "First confirmed session", thresholdType: "SESSIONS_COMPLETED", thresholdValue: 1 } });
});

describe("Scenario 1: successful tutor registration", () => {
  it("creates a pending application that is not in the directory", async () => {
    const tutor = await makeUser("TUTOR");
    await setAvailability(tutor, ALL_WEEK, "Asia/Kolkata");
    const profile = await saveTutorApplication(tutor, application([subjects.python.id]), true);
    expect(profile.verificationStatus).toBe("SUBMITTED");
    const dir = await listDirectoryTutors({}, 100);
    expect(dir.tutors.map((t) => t.id)).not.toContain(profile.id);
  });

  it("requires availability before submission", async () => {
    const tutor = await makeUser("TUTOR");
    await expect(saveTutorApplication(tutor, application([subjects.python.id]), true)).rejects.toThrow(ValidationError);
  });
});

describe("Scenario 2: tutor approval", () => {
  it("approves, records the method, and makes the tutor discoverable", async () => {
    const tutor = await makeUser("TUTOR");
    await setAvailability(tutor, ALL_WEEK, "Asia/Kolkata");
    const p = await saveTutorApplication(tutor, application([subjects.python.id]), true);

    await expect(reviewTutorApplication(admin, p.id, { status: "APPROVED" })).rejects.toThrow(/verified/);
    const learner = await makeUser("LEARNER");
    await expect(reviewTutorApplication(learner, p.id, { status: "APPROVED", method: "x" })).rejects.toThrow(ForbiddenError);

    const updated = await reviewTutorApplication(moderator, p.id, { status: "APPROVED", method: "Partner institution confirmation" });
    expect(updated.verificationStatus).toBe("APPROVED");
    expect(updated.verificationMethod).toBe("Partner institution confirmation");
    expect(updated.verificationReviewedAt).toBeInstanceOf(Date);
    const dir = await listDirectoryTutors({ subjectId: subjects.python.id }, 100);
    expect(dir.tutors.map((t) => t.id)).toContain(p.id);
    // Tutor can still manage availability.
    await setAvailability(tutor, [{ dayOfWeek: 6, startMinute: 600, endMinute: 720 }], "Asia/Kolkata");
    expect(await db.tutorAvailability.count({ where: { tutorId: p.id } })).toBe(1);
    expect(await db.auditLog.count({ where: { entityId: p.id, action: "TUTOR_APPROVED" } })).toBe(1);
    expect(await db.notification.count({ where: { userId: tutor.id, notificationType: "TUTOR_APPLICATION" } })).toBe(1);
  });
});

describe("Scenario 3: learner requests a tutor", () => {
  it("shows relevant tutors with matching reasons and allows a request", async () => {
    const { profileId: tutorProfileId } = await approvedTutor();
    const { learner, profileId } = await adultLearner();
    const results = await listDirectoryTutors({ subjectId: subjects.python.id }, 100);
    expect(results.tutors.some((t) => t.id === tutorProfileId)).toBe(true);

    const recs = await recommendTutors(learner, profileId, 10);
    const rec = recs.find((r) => r.tutor.id === tutorProfileId)!;
    expect(rec.match.score).toBeGreaterThanOrEqual(90);
    expect(rec.match.explanation).toContain("teaches Python");
    expect(rec.match.explanation).toContain("Hindi");

    const [slot] = await firstSlots(tutorProfileId);
    const req = await createSessionRequest(learner, requestInput(profileId, tutorProfileId, slot!));
    expect(req.status).toBe("PENDING");
  });

  it("rejects unapproved tutors and personal contact details", async () => {
    const { learner, profileId } = await adultLearner();
    const pendingTutor = await makeUser("TUTOR");
    await setAvailability(pendingTutor, ALL_WEEK, "Asia/Kolkata");
    const p = await saveTutorApplication(pendingTutor, application([subjects.python.id]), true);
    const soon = new Date(Date.now() + 26 * 3600 * 1000).toISOString();
    await expect(createSessionRequest(learner, requestInput(profileId, p.id, soon))).rejects.toThrow(/not currently accepting/);

    const { profileId: tutorId } = await approvedTutor();
    const [slot] = await firstSlots(tutorId);
    await expect(
      createSessionRequest(learner, requestInput(profileId, tutorId, slot!, { description: "Call me on 98765 43210 to plan" })),
    ).rejects.toThrow(/phone number/);
  });
});

describe("Scenario 4: tutor accepts a request", () => {
  it("schedules the session, reserves the slot and notifies both participants", async () => {
    const { tutor, profileId: tutorId } = await approvedTutor();
    const { learner, profileId } = await adultLearner();
    const [slot] = await firstSlots(tutorId);
    const req = await createSessionRequest(learner, requestInput(profileId, tutorId, slot!));

    const session = await acceptSessionRequest(tutor, req.id);
    expect(session.status).toBe("SCHEDULED");
    expect((await db.sessionRequest.findUniqueOrThrow({ where: { id: req.id } })).status).toBe("SCHEDULED");
    expect(await firstSlots(tutorId, 50)).not.toContain(slot);
    for (const userId of [tutor.id, learner.id]) {
      expect(await db.notification.count({ where: { userId, notificationType: "REQUEST_ACCEPTED" } })).toBe(1);
    }
  });

  it("does not let another tutor accept the request", async () => {
    const { profileId: tutorId } = await approvedTutor();
    const { tutor: otherTutor } = await approvedTutor();
    const { learner, profileId } = await adultLearner();
    const [slot] = await firstSlots(tutorId);
    const req = await createSessionRequest(learner, requestInput(profileId, tutorId, slot!));
    await expect(acceptSessionRequest(otherTutor, req.id)).rejects.toThrow(ForbiddenError);
  });
});

describe("Scenario 5: prevent double booking", () => {
  it("rejects a second confirmed booking for an overlapping time", async () => {
    const { tutor, profileId: tutorId } = await approvedTutor();
    const a = await adultLearner();
    const b = await adultLearner();
    const [slot] = await firstSlots(tutorId);
    const r1 = await createSessionRequest(a.learner, requestInput(a.profileId, tutorId, slot!));
    const r2 = await createSessionRequest(b.learner, requestInput(b.profileId, tutorId, slot!));
    await acceptSessionRequest(tutor, r1.id);
    await expect(acceptSessionRequest(tutor, r2.id)).rejects.toThrow(ConflictError);
  });

  it("allows only one of two concurrent acceptances", async () => {
    const { tutor, profileId: tutorId } = await approvedTutor();
    const a = await adultLearner();
    const b = await adultLearner();
    const [slot] = await firstSlots(tutorId);
    const r1 = await createSessionRequest(a.learner, requestInput(a.profileId, tutorId, slot!));
    const r2 = await createSessionRequest(b.learner, requestInput(b.profileId, tutorId, slot!));
    const results = await Promise.allSettled([acceptSessionRequest(tutor, r1.id), acceptSessionRequest(tutor, r2.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const overlapping = await db.learningSession.count({ where: { tutorId, scheduledStart: new Date(slot!), status: "SCHEDULED" } });
    expect(overlapping).toBe(1);
  });
});

describe("Scenario 6: session completion", () => {
  it("waits for learner confirmation before counting hours", async () => {
    const { tutor, profileId: tutorId } = await approvedTutor();
    const { learner, profileId } = await adultLearner();
    const [slot] = await firstSlots(tutorId);
    const session = await acceptSessionRequest(tutor, (await createSessionRequest(learner, requestInput(profileId, tutorId, slot!))).id);
    const record = { topicCovered: "Loops", conceptsExplained: "for and while loops", durationMinutes: 55, summary: "Worked through loop examples together.", nextTopic: "Functions" };

    await expect(submitCompletion(tutor, session.id, record)).rejects.toThrow(/started/);
    await moveSessionToPast(session.id);
    await expect(submitCompletion(learner, session.id, record)).rejects.toThrow(ForbiddenError);
    await submitCompletion(tutor, session.id, record);

    const s = await db.learningSession.findUniqueOrThrow({ where: { id: session.id } });
    expect(s.status).toBe("AWAITING_CONFIRMATION");
    expect(s.learnerOrGuardianCompletionConfirmed).toBe(false);
    expect(await db.volunteerContribution.count({ where: { sessionId: session.id } })).toBe(0);
    expect(await db.notification.count({ where: { userId: learner.id, notificationType: "SESSION_COMPLETION" } })).toBe(1);
  });
});

describe("Scenario 7: guardian confirms a minor's session", () => {
  it("completes the session, records hours exactly once and updates impact", async () => {
    const { tutor, profileId: tutorId } = await approvedTutor();
    const { guardian, minorId } = await guardianWithMinor();
    const before = await getImpactStats();
    const [slot] = await firstSlots(tutorId);

    // Supervision acknowledgement is mandatory for minors.
    await expect(createSessionRequest(guardian, requestInput(minorId, tutorId, slot!, { subjectId: subjects.maths.id }))).rejects.toThrow(/present/);
    const req = await createSessionRequest(guardian, requestInput(minorId, tutorId, slot!, { subjectId: subjects.maths.id, supervisionAcknowledged: true }));
    const session = await acceptSessionRequest(tutor, req.id);
    expect(session.supervisionRequired).toBe(true);
    await moveSessionToPast(session.id);
    await submitCompletion(tutor, session.id, { topicCovered: "Fractions", conceptsExplained: "Equivalent fractions", durationMinutes: 60, summary: "Practised fractions with pictures.", nextTopic: "Decimals" });

    await expect(confirmAttendance(tutor, session.id, true)).rejects.toThrow(ForbiddenError);
    const result = await confirmAttendance(guardian, session.id, true);
    expect(result.status).toBe("COMPLETED");
    await expect(confirmAttendance(guardian, session.id, true)).rejects.toThrow(ConflictError);

    const contributions = await db.volunteerContribution.findMany({ where: { sessionId: session.id } });
    expect(contributions).toHaveLength(1);
    expect(contributions[0]!.confirmedMinutes).toBe(60);
    const after = await getImpactStats();
    expect(after.totalMinutes - before.totalMinutes).toBe(60);
    expect(after.completedSessions - before.completedSessions).toBe(1);
    expect(after.learnersSupported - before.learnersSupported).toBe(1);
    expect(await db.userBadge.count({ where: { userId: tutor.id } })).toBeGreaterThanOrEqual(1); // "First Step" if badges seeded
  });

  it("never counts cancelled or disputed sessions until resolved", async () => {
    const { tutor, profileId: tutorId } = await approvedTutor();
    const { learner, profileId } = await adultLearner();
    const [s1, s2] = await firstSlots(tutorId, 2);
    const cancelled = await acceptSessionRequest(tutor, (await createSessionRequest(learner, requestInput(profileId, tutorId, s1!))).id);
    await cancelSession(learner, cancelled.id, "Exam clash");
    expect(await db.volunteerContribution.count({ where: { sessionId: cancelled.id } })).toBe(0);

    const disputed = await acceptSessionRequest(tutor, (await createSessionRequest(learner, requestInput(profileId, tutorId, s2!))).id);
    await moveSessionToPast(disputed.id);
    await submitCompletion(tutor, disputed.id, { topicCovered: "x", conceptsExplained: "yy", durationMinutes: 60, summary: "A full session summary.", nextTopic: "zz" });
    await confirmAttendance(learner, disputed.id, false, "The tutor never joined the call.");
    expect((await db.learningSession.findUniqueOrThrow({ where: { id: disputed.id } })).status).toBe("UNDER_REVIEW");
    expect(await db.volunteerContribution.count({ where: { sessionId: disputed.id } })).toBe(0);

    await resolveSession(moderator, disputed.id, "NO_SHOW", "Tutor confirmed they could not join.");
    expect(await db.volunteerContribution.count({ where: { sessionId: disputed.id } })).toBe(0);
    expect(await db.auditLog.count({ where: { entityId: disputed.id, action: "SESSION_RESOLVED_NO_SHOW" } })).toBe(1);
  });
});

describe("Scenario 8: unauthorised access", () => {
  it("denies one learner access to another learner's profile, sessions and goals", async () => {
    const a = await adultLearner();
    const b = await adultLearner();
    await expect(getLearnerProfileForViewer(a.learner, b.profileId)).rejects.toThrow(ForbiddenError);
    await expect(createGoal(a.learner, b.profileId, { title: "Sneaky goal", subjectId: undefined, description: undefined, targetDate: undefined })).rejects.toThrow(ForbiddenError);

    const { tutor, profileId: tutorId } = await approvedTutor();
    const [slot] = await firstSlots(tutorId);
    const session = await acceptSessionRequest(tutor, (await createSessionRequest(b.learner, requestInput(b.profileId, tutorId, slot!))).id);
    await expect(getSessionForViewer(a.learner, session.id)).rejects.toThrow(ForbiddenError);
    const own = await getSessionForViewer(b.learner, session.id);
    expect(own.meeting?.url).toMatch(/^https:\/\//);
  });
});

describe("Scenario 9: minor safety", () => {
  it("prevents tutors from reaching a minor outside the supervised workflow", async () => {
    const { tutor, profileId: tutorId } = await approvedTutor();
    const { guardian, minorId } = await guardianWithMinor();

    // No relationship yet: the tutor cannot see the minor at all.
    await expect(getLearnerProfileForViewer(tutor, minorId)).rejects.toThrow(ForbiddenError);
    // Minors have no account of their own, so nobody can message them directly.
    expect((await db.learnerProfile.findUniqueOrThrow({ where: { id: minorId } })).userId).toBeNull();
    // Tutors cannot create bookings for minors.
    const [slot] = await firstSlots(tutorId);
    await expect(createSessionRequest(tutor, requestInput(minorId, tutorId, slot!, { supervisionAcknowledged: true }))).rejects.toThrow(ForbiddenError);

    const req = await createSessionRequest(guardian, requestInput(minorId, tutorId, slot!, { subjectId: subjects.maths.id, supervisionAcknowledged: true }));
    const session = await acceptSessionRequest(tutor, req.id);
    const view = await getLearnerProfileForViewer(tutor, minorId);
    expect(view.access).toBe("limited");
    expect(Object.keys(view.profile).sort()).toEqual(["displayName", "educationLevel", "id", "preferredLanguage", "profileType"]);

    const tutorView = await getSessionForViewer(tutor, session.id);
    expect(tutorView.supervisionRequired).toBe(true);
    const guardianEmail = (await db.user.findUniqueOrThrow({ where: { id: guardian.id } })).email;
    expect(JSON.stringify(tutorView)).not.toContain(guardianEmail);
    // Staff can review the session but never see the private meeting link.
    expect((await getSessionForViewer(admin, session.id)).meeting).toBeNull();
    // Notifications about the minor go to the guardian, never to a minor account.
    const n = await db.notification.findMany({ where: { notificationType: "REQUEST_ACCEPTED", description: { contains: "Loops" } }, select: { userId: true } });
    expect(n.map((x) => x.userId)).toEqual(expect.arrayContaining([guardian.id, tutor.id]));
  });
});

describe("Scenario 10: safety report", () => {
  it("creates a restricted report, acknowledges the reporter and lets moderators review it", async () => {
    const { tutor, profileId: tutorId } = await approvedTutor();
    const { guardian, minorId } = await guardianWithMinor();
    const [slot] = await firstSlots(tutorId);
    const session = await acceptSessionRequest(
      tutor,
      (await createSessionRequest(guardian, requestInput(minorId, tutorId, slot!, { subjectId: subjects.maths.id, supervisionAcknowledged: true }))).id,
    );

    const report = await createSafetyReport(guardian, { category: "UNWANTED_CONTACT", description: "The tutor asked my child to chat privately.", sessionId: session.id });
    expect(report.status).toBe("SUBMITTED");
    expect(report.reportedUserId).toBe(tutor.id);
    expect(await db.notification.count({ where: { userId: guardian.id, notificationType: "SAFETY" } })).toBe(1);

    expect((await listReports(moderator)).map((r) => r.id)).toContain(report.id);
    await expect(listReports(guardian)).rejects.toThrow(ForbiddenError);
    await expect(listReports(tutor)).rejects.toThrow(ForbiddenError);

    await expect(updateReport(moderator, report.id, { status: "RESOLVED" })).rejects.toThrow(/resolution/);
    await updateReport(moderator, report.id, { status: "RESOLVED", resolution: "Tutor suspended after review.", assignToMe: true });
    const updated = await db.safetyReport.findUniqueOrThrow({ where: { id: report.id } });
    expect(updated.status).toBe("RESOLVED");
    expect(updated.assignedModeratorId).toBe(moderator.id);

    // Non-participants cannot file reports against a session they are not part of.
    const stranger = await makeUser("LEARNER");
    await expect(createSafetyReport(stranger, { category: "HARASSMENT", description: "Not my session at all.", sessionId: session.id })).rejects.toThrow(ForbiddenError);
  });
});
