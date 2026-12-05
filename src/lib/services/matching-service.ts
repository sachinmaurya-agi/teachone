import { db } from "../db";
import { ForbiddenError, NotFoundError } from "../errors";
import { rankTutors, scoreTutor, type MatchResult } from "../matching";
import { canManageLearner, type Actor } from "../permissions";

interface MatchableTutor {
  id: string;
  subjects: { id: string; name: string }[];
  teachingLevels: import("@prisma/client").EducationLevel[];
  languages: string[];
  availability: { dayOfWeek: number; startMinute: number; endMinute: number; isActive: boolean }[];
  yearsExperience: number;
  sessionsCompleted: number;
}

/** Scores tutors for one learner profile the actor manages. */
export async function matchFor<T extends MatchableTutor>(
  actor: Actor,
  learnerProfileId: string,
  tutors: T[],
  subjectId?: string,
): Promise<{ tutor: T; match: MatchResult; completedSessions: number }[]> {
  const profile = await db.learnerProfile.findUnique({
    where: { id: learnerProfileId },
    include: { subjects: true, guardianLinks: { select: { guardianId: true, consentStatus: true } } },
  });
  if (!profile) throw new NotFoundError();
  if (!canManageLearner(actor, profile)) throw new ForbiddenError();
  const learner = {
    subjectIds: subjectId ? [subjectId] : profile.subjects.map((s) => s.subjectId),
    educationLevel: profile.educationLevel,
    preferredLanguage: profile.preferredLanguage,
    preferredTimeSlots: profile.preferredTimeSlots,
  };
  return rankTutors(
    tutors.map((t) => ({
      tutor: t,
      completedSessions: t.sessionsCompleted,
      match: scoreTutor(learner, {
        subjects: t.subjects,
        teachingLevels: t.teachingLevels,
        languages: t.languages,
        availability: t.availability,
        yearsExperience: t.yearsExperience,
        completedSessions: t.sessionsCompleted,
      }),
    })),
  );
}
