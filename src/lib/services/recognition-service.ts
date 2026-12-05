import { db } from "../db";
import { NotFoundError, ValidationError } from "../errors";
import { notify } from "../notify";
import { assertRole, type Actor } from "../permissions";
import { randomCode } from "../tokens";

/** Volunteer statistics derived only from confirmed contributions (FR-023). */
export async function getTutorStats(tutorProfileId: string) {
  const contributions = await db.volunteerContribution.findMany({
    where: { tutorId: tutorProfileId, confirmationStatus: "CONFIRMED" },
    include: {
      session: {
        select: {
          scheduledStart: true,
          subject: { select: { name: true } },
          learnerProfile: { select: { preferredLanguage: true } },
        },
      },
    },
  });
  const feedback = await db.sessionFeedback.findMany({
    where: { session: { tutorId: tutorProfileId }, moderationStatus: { not: "HIDDEN" } },
    select: { rating: true, clarityRating: true, helpfulnessRating: true, wantsAnotherSession: true, comments: true, moderationStatus: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  const tutorLanguages = (await db.tutorLanguage.findMany({ where: { tutorId: tutorProfileId } })).map((l) => l.language.toLowerCase());

  const totalMinutes = contributions.reduce((s, c) => s + c.confirmedMinutes, 0);
  const subjects = [...new Set(contributions.map((c) => c.session.subject.name))];
  const languagesTaught = new Set(
    contributions
      .map((c) => c.session.learnerProfile.preferredLanguage.toLowerCase())
      .filter((l) => tutorLanguages.includes(l)),
  );
  const months = new Set(contributions.map((c) => c.session.scheduledStart.toISOString().slice(0, 7)));
  const avg = (key: "rating" | "clarityRating" | "helpfulnessRating") =>
    feedback.length ? feedback.reduce((s, f) => s + f[key], 0) / feedback.length : null;

  return {
    totalMinutes,
    sessionsCompleted: contributions.length,
    subjects,
    languagesTaught: languagesTaught.size,
    activeMonths: months.size,
    feedbackCount: feedback.length,
    averageRating: avg("rating"),
    averageClarity: avg("clarityRating"),
    averageNewUnderstanding: avg("helpfulnessRating"),
    wouldBookAgain: feedback.filter((f) => f.wantsAnotherSession).length,
    recentComments: feedback.filter((f) => f.comments && f.moderationStatus === "VISIBLE").slice(0, 5),
    firstSession: contributions.length ? new Date(Math.min(...contributions.map((c) => c.session.scheduledStart.getTime()))) : null,
    lastSession: contributions.length ? new Date(Math.max(...contributions.map((c) => c.session.scheduledStart.getTime()))) : null,
  };
}
export type TutorStats = Awaited<ReturnType<typeof getTutorStats>>;

/** FR-024: award any badges whose thresholds are met (quality-gated where configured). */
export async function evaluateBadges(tutorProfileId: string) {
  const tutor = await db.tutorProfile.findUnique({ where: { id: tutorProfileId }, select: { userId: true } });
  if (!tutor) return [];
  const [stats, badges, owned] = await Promise.all([
    getTutorStats(tutorProfileId),
    db.badge.findMany(),
    db.userBadge.findMany({ where: { userId: tutor.userId }, select: { badgeId: true } }),
  ]);
  const ownedIds = new Set(owned.map((o) => o.badgeId));
  const value = (type: string) =>
    type === "SESSIONS_COMPLETED"
      ? stats.sessionsCompleted
      : type === "CONFIRMED_HOURS"
        ? stats.totalMinutes / 60
        : type === "LANGUAGES_TAUGHT"
          ? stats.languagesTaught
          : stats.activeMonths;
  const earned = badges.filter((b) => {
    if (ownedIds.has(b.id)) return false;
    if (value(b.thresholdType) < b.thresholdValue) return false;
    if (b.minAverageRating != null && (stats.averageRating == null || stats.averageRating < b.minAverageRating)) return false;
    return true;
  });
  for (const b of earned) {
    await db.userBadge.upsert({
      where: { userId_badgeId: { userId: tutor.userId, badgeId: b.id } },
      create: { userId: tutor.userId, badgeId: b.id },
      update: {},
    });
    await notify([tutor.userId], {
      title: `Badge earned: ${b.name}`,
      description: b.description,
      type: "BADGE_AWARDED",
      link: "/tutor/dashboard#badges",
    }, { email: "optional" });
  }
  return earned;
}

/** FR-025: certificates are generated only from verified session records. */
export async function generateCertificate(actor: Actor) {
  assertRole(actor, "TUTOR");
  const tutor = await db.tutorProfile.findUnique({ where: { userId: actor.id }, include: { user: true } });
  if (!tutor || tutor.verificationStatus !== "APPROVED") throw new ValidationError("Only approved tutors can generate certificates.");
  const stats = await getTutorStats(tutor.id);
  if (stats.sessionsCompleted === 0) throw new ValidationError("Certificates need at least one confirmed completed session.");
  return db.volunteerCertificate.create({
    data: {
      code: `TO-${randomCode(4)}-${randomCode(4)}`,
      userId: actor.id,
      volunteerName: tutor.displayName || tutor.user.name,
      totalMinutes: stats.totalMinutes,
      sessionsCount: stats.sessionsCompleted,
      subjects: stats.subjects,
      periodStart: stats.firstSession!,
      periodEnd: stats.lastSession!,
    },
  });
}

/** Public verification shows only non-sensitive certificate fields. */
export async function getCertificateByCode(code: string) {
  const cert = await db.volunteerCertificate.findUnique({
    where: { code: code.toUpperCase() },
    select: { code: true, volunteerName: true, totalMinutes: true, sessionsCount: true, subjects: true, periodStart: true, periodEnd: true, issuedAt: true },
  });
  if (!cert) throw new NotFoundError("Certificate not found.");
  return cert;
}
