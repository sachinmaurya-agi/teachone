import { db } from "../db";

const DAY = 24 * 60 * 60 * 1000;

/**
 * FR-026 / §11: every number comes from database records.
 * Activity = sessions/hours; participation = people; self-reported = goals.
 */
export async function getImpactStats() {
  const since90 = new Date(Date.now() - 90 * DAY);
  const [
    minutesAgg,
    completedSessions,
    approvedTutors,
    subjectsOffered,
    goalsCompleted,
    goalsDueOrCompleted,
    completed,
  ] = await Promise.all([
    db.volunteerContribution.aggregate({ where: { confirmationStatus: "CONFIRMED" }, _sum: { confirmedMinutes: true } }),
    db.learningSession.count({ where: { status: "COMPLETED" } }),
    db.tutorProfile.count({ where: { verificationStatus: "APPROVED" } }),
    db.subject.count({ where: { activeStatus: true } }),
    db.learningGoal.count({ where: { status: "COMPLETED" } }),
    db.learningGoal.count({ where: { OR: [{ status: "COMPLETED" }, { targetDate: { lt: new Date() } }] } }),
    db.learningSession.findMany({
      where: { status: "COMPLETED", contribution: { confirmationStatus: "CONFIRMED" } },
      select: {
        tutorId: true,
        learnerProfileId: true,
        scheduledStart: true,
        subject: { select: { name: true } },
        contribution: { select: { confirmedMinutes: true } },
        learnerProfile: { select: { user: { select: { country: true } }, guardianLinks: { select: { guardian: { select: { country: true } } } } } },
      },
    }),
  ]);

  const totalMinutes = minutesAgg._sum.confirmedMinutes ?? 0;
  const learnerCounts = new Map<string, number>();
  const countries = new Set<string>();
  const activeTutors = new Set<string>();
  const tutorMonths = new Map<string, Set<string>>();
  const bySubject = new Map<string, number>();
  const byMonth = new Map<string, number>();

  for (const s of completed) {
    learnerCounts.set(s.learnerProfileId, (learnerCounts.get(s.learnerProfileId) ?? 0) + 1);
    const country = s.learnerProfile.user?.country || s.learnerProfile.guardianLinks[0]?.guardian.country;
    if (country) countries.add(country.trim().toLowerCase());
    if (s.scheduledStart >= since90) activeTutors.add(s.tutorId);
    const month = s.scheduledStart.toISOString().slice(0, 7);
    if (!tutorMonths.has(s.tutorId)) tutorMonths.set(s.tutorId, new Set());
    tutorMonths.get(s.tutorId)!.add(month);
    const mins = s.contribution?.confirmedMinutes ?? 0;
    bySubject.set(s.subject.name, (bySubject.get(s.subject.name) ?? 0) + mins);
    byMonth.set(month, (byMonth.get(month) ?? 0) + mins);
  }

  const months: { month: string; hours: number }[] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    months.push({
      month: d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }),
      hours: Math.round(((byMonth.get(key) ?? 0) / 60) * 10) / 10,
    });
  }

  return {
    totalMinutes,
    completedSessions,
    approvedTutors,
    learnersSupported: learnerCounts.size,
    subjectsOffered,
    activeVolunteers: activeTutors.size,
    goalsCompleted,
    countriesServed: countries.size,
    averageSessionMinutes: completed.length ? Math.round(totalMinutes / completed.length) : 0,
    returningLearners: [...learnerCounts.values()].filter((n) => n >= 2).length,
    consistentTutors: [...tutorMonths.values()].filter((m) => m.size >= 3).length,
    tutorParticipationRate: approvedTutors ? Math.round((activeTutors.size / approvedTutors) * 100) : 0,
    goalCompletionRate: goalsDueOrCompleted ? Math.round((goalsCompleted / goalsDueOrCompleted) * 100) : 0,
    hoursBySubject: [...bySubject.entries()]
      .map(([subject, minutes]) => ({ subject, hours: Math.round((minutes / 60) * 10) / 10 }))
      .sort((a, b) => b.hours - a.hours)
      .slice(0, 10),
    hoursByMonth: months,
  };
}
export type ImpactStats = Awaited<ReturnType<typeof getImpactStats>>;

/** FR-028: campaign progress counts confirmed sessions by registered tutors in the campaign window. */
export async function getCampaignsWithProgress(onlyActive = true) {
  const campaigns = await db.campaign.findMany({
    where: onlyActive ? { status: "ACTIVE" } : undefined,
    include: { subject: true, registrations: { select: { tutorId: true } } },
    orderBy: { startDate: "desc" },
  });
  return Promise.all(
    campaigns.map(async (c) => {
      const tutorIds = c.registrations.map((r) => r.tutorId);
      const progress = tutorIds.length
        ? await db.learningSession.count({
            where: {
              status: "COMPLETED",
              contribution: { confirmationStatus: "CONFIRMED" },
              tutorId: { in: tutorIds },
              ...(c.subjectId ? { subjectId: c.subjectId } : {}),
              scheduledStart: { gte: c.startDate, lte: c.endDate },
            },
          })
        : 0;
      return { ...c, progress, volunteers: tutorIds.length };
    }),
  );
}
