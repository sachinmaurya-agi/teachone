/**
 * Transparent, rule-based tutor matching (FR-011).
 *
 *   Subject compatibility ........ 40
 *   Educational-level fit ......... 20  (10 for an adjacent level)
 *   Language compatibility ........ 15
 *   Availability compatibility .... 15  (8 if available but outside preferred times)
 *   Relevant experience ........... 10  (5 for some experience)
 *
 * Only learning-related inputs are used. Income, gender, religion, disability
 * and other sensitive characteristics are never collected or considered.
 */
import type { EducationLevel } from "@prisma/client";
import { DAYS, EDUCATION_ORDER, educationLabel } from "./constants";

export interface LearnerMatchInput {
  subjectIds: string[]; // interests, or the one subject being searched for
  educationLevel: EducationLevel;
  preferredLanguage: string;
  preferredTimeSlots: string[]; // MORNING | AFTERNOON | EVENING | WEEKEND
}

export interface TutorMatchInput {
  subjects: { id: string; name: string }[];
  teachingLevels: EducationLevel[];
  languages: string[];
  availability: { dayOfWeek: number; startMinute: number; endMinute: number; isActive: boolean }[];
  yearsExperience: number;
  completedSessions: number;
}

export interface MatchResult {
  score: number;
  breakdown: { subject: number; level: number; language: number; availability: number; experience: number };
  reasons: string[];
  explanation: string;
}

const SLOT_RANGES: Record<string, [number, number]> = {
  MORNING: [0, 12 * 60],
  AFTERNOON: [12 * 60, 17 * 60],
  EVENING: [17 * 60, 24 * 60],
};

function windowMatchesSlots(w: { dayOfWeek: number; startMinute: number; endMinute: number }, slots: string[]) {
  return slots.some((slot) => {
    if (slot === "WEEKEND") return w.dayOfWeek === 0 || w.dayOfWeek === 6;
    const range = SLOT_RANGES[slot];
    return range ? w.startMinute < range[1] && w.endMinute > range[0] : false;
  });
}

function partOfDay(minute: number) {
  if (minute < 12 * 60) return "mornings";
  if (minute < 17 * 60) return "afternoons";
  return "evenings";
}

export function scoreTutor(learner: LearnerMatchInput, tutor: TutorMatchInput): MatchResult {
  const reasons: string[] = [];
  const breakdown = { subject: 0, level: 0, language: 0, availability: 0, experience: 0 };

  // 1. Subject (40)
  const matchingSubjects = tutor.subjects.filter((s) => learner.subjectIds.includes(s.id));
  if (matchingSubjects.length > 0) {
    breakdown.subject = 40;
    reasons.push(`teaches ${matchingSubjects.map((s) => s.name).slice(0, 2).join(" and ")}`);
  }

  // 2. Education level (20)
  if (tutor.teachingLevels.includes(learner.educationLevel)) {
    breakdown.level = 20;
    reasons.push(`supports ${educationLabel(learner.educationLevel).toLowerCase()} learners`);
  } else {
    const idx = EDUCATION_ORDER.indexOf(learner.educationLevel);
    const adjacent = tutor.teachingLevels.some((l) => Math.abs(EDUCATION_ORDER.indexOf(l) - idx) === 1);
    if (adjacent) {
      breakdown.level = 10;
      reasons.push("teaches learners at a similar level");
    }
  }

  // 3. Language (15)
  const lang = learner.preferredLanguage.trim().toLowerCase();
  if (tutor.languages.some((l) => l.toLowerCase() === lang)) {
    breakdown.language = 15;
    reasons.push(`speaks your preferred language (${learner.preferredLanguage})`);
  }

  // 4. Availability (15)
  const active = tutor.availability.filter((w) => w.isActive);
  if (active.length > 0) {
    const preferred = learner.preferredTimeSlots.length
      ? active.filter((w) => windowMatchesSlots(w, learner.preferredTimeSlots))
      : active;
    if (preferred.length > 0) {
      breakdown.availability = 15;
      const first = preferred[0]!;
      reasons.push(`has availability on ${DAYS[first.dayOfWeek]} ${partOfDay(first.startMinute)}`);
    } else {
      breakdown.availability = 8;
      reasons.push("has weekly availability (outside your preferred times)");
    }
  }

  // 5. Experience (10)
  if (tutor.yearsExperience >= 3 || tutor.completedSessions >= 10) {
    breakdown.experience = 10;
    reasons.push(
      tutor.completedSessions >= 10
        ? `has completed ${tutor.completedSessions} confirmed sessions`
        : `has ${tutor.yearsExperience} years of teaching experience`,
    );
  } else if (tutor.yearsExperience >= 1 || tutor.completedSessions >= 1) {
    breakdown.experience = 5;
    reasons.push("has some teaching experience");
  }

  const score = Object.values(breakdown).reduce((a, b) => a + b, 0);
  return { score, breakdown, reasons, explanation: buildExplanation(reasons) };
}

export function buildExplanation(reasons: string[]) {
  if (reasons.length === 0) return "Shown because this tutor is an approved volunteer.";
  if (reasons.length === 1) return `Recommended because this tutor ${reasons[0]}.`;
  const head = reasons.slice(0, -1).join(", ");
  return `Recommended because this tutor ${head} and ${reasons[reasons.length - 1]}.`;
}

/** Sorts candidates by score (desc), then completed sessions as a tie-breaker. */
export function rankTutors<T extends { match: MatchResult; completedSessions: number }>(items: T[]) {
  return [...items].sort((a, b) => b.match.score - a.match.score || b.completedSessions - a.completedSessions);
}
