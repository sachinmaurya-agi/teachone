import { describe, expect, it } from "vitest";
import { buildExplanation, rankTutors, scoreTutor, type MatchResult } from "@/lib/matching";

const python = { id: "py", name: "Python" };
const maths = { id: "ma", name: "Mathematics" };
const learner = { subjectIds: ["py"], educationLevel: "UNDERGRADUATE" as const, preferredLanguage: "Hindi", preferredTimeSlots: ["WEEKEND"] };
const saturdayMorning = { dayOfWeek: 6, startMinute: 600, endMinute: 720, isActive: true };

describe("matching engine (FR-011)", () => {
  it("gives a perfect 100 when every criterion matches", () => {
    const r = scoreTutor(learner, {
      subjects: [python],
      teachingLevels: ["UNDERGRADUATE"],
      languages: ["English", "Hindi"],
      availability: [saturdayMorning],
      yearsExperience: 5,
      completedSessions: 2,
    });
    expect(r.score).toBe(100);
    expect(r.breakdown).toEqual({ subject: 40, level: 20, language: 15, availability: 15, experience: 10 });
    expect(r.explanation).toContain("teaches Python");
    expect(r.explanation).toContain("speaks your preferred language (Hindi)");
    expect(r.explanation).toContain("Saturday");
  });

  it("awards no subject points when the tutor does not teach the subject", () => {
    const r = scoreTutor(learner, { subjects: [maths], teachingLevels: [], languages: [], availability: [], yearsExperience: 0, completedSessions: 0 });
    expect(r.breakdown.subject).toBe(0);
    expect(r.score).toBe(0);
    expect(r.explanation).toMatch(/approved volunteer/);
  });

  it("gives partial credit for adjacent levels, non-preferred availability and some experience", () => {
    const r = scoreTutor(learner, {
      subjects: [python],
      teachingLevels: ["POSTGRADUATE"],
      languages: ["English"],
      availability: [{ dayOfWeek: 2, startMinute: 600, endMinute: 660, isActive: true }],
      yearsExperience: 1,
      completedSessions: 0,
    });
    expect(r.breakdown).toEqual({ subject: 40, level: 10, language: 0, availability: 8, experience: 5 });
    expect(r.score).toBe(63);
  });

  it("ignores inactive availability windows", () => {
    const r = scoreTutor(learner, { subjects: [python], teachingLevels: [], languages: [], availability: [{ ...saturdayMorning, isActive: false }], yearsExperience: 0, completedSessions: 0 });
    expect(r.breakdown.availability).toBe(0);
  });

  it("ranks by score then by completed sessions", () => {
    const mk = (score: number, completedSessions: number) => ({ match: { score } as MatchResult, completedSessions });
    const ranked = rankTutors([mk(50, 1), mk(90, 0), mk(50, 9)]);
    expect(ranked.map((r) => [r.match.score, r.completedSessions])).toEqual([[90, 0], [50, 9], [50, 1]]);
  });

  it("builds readable sentences", () => {
    expect(buildExplanation(["teaches Python", "speaks Hindi"])).toBe("Recommended because this tutor teaches Python and speaks Hindi.");
  });
});
