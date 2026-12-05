/**
 * Reference data every TeachOne deployment needs: subject categories,
 * subjects and recognition badges. Contains no people and no activity.
 */
import type { PrismaClient } from "@prisma/client";
import { slugify } from "../src/lib/utils";

export const CATEGORIES: { name: string; description: string; subjects: string[] }[] = [
  {
    name: "School Education",
    description: "Core school subjects from primary to higher secondary.",
    subjects: ["Mathematics", "Physics", "Chemistry", "Biology", "English", "Hindi", "Social Science", "Computer Science"],
  },
  {
    name: "Programming and Technology",
    description: "Programming, data and digital technology skills.",
    subjects: ["Python", "Java", "C and C++", "Web Development", "Data Science", "Artificial Intelligence", "SQL", "Computer Fundamentals"],
  },
  {
    name: "Communication and Personal Development",
    description: "Confidence, communication and career readiness.",
    subjects: ["Spoken English", "Communication Skills", "Presentation Skills", "Resume Preparation", "Interview Preparation", "Basic Digital Literacy"],
  },
  {
    name: "Competitive Examinations",
    description: "Preparation support for entrance and recruitment examinations.",
    subjects: ["Exam Mathematics", "Logical Reasoning", "General Knowledge", "Programming Fundamentals", "Subject-specific Exam Preparation"],
  },
];

export const BADGES = [
  { name: "First Step", description: "Completed your first confirmed teaching session.", thresholdType: "SESSIONS_COMPLETED", thresholdValue: 1 },
  { name: "Knowledge Sharer", description: "Completed 5 confirmed sessions.", thresholdType: "SESSIONS_COMPLETED", thresholdValue: 5 },
  { name: "Community Educator", description: "Completed 10 confirmed sessions with consistently helpful feedback.", thresholdType: "SESSIONS_COMPLETED", thresholdValue: 10, minAverageRating: 4 },
  { name: "Dedicated Volunteer", description: "Contributed 10 confirmed volunteer hours.", thresholdType: "CONFIRMED_HOURS", thresholdValue: 10 },
  { name: "Learning Champion", description: "Contributed 25 confirmed volunteer hours.", thresholdType: "CONFIRMED_HOURS", thresholdValue: 25, minAverageRating: 4 },
  { name: "Language Bridge", description: "Taught learners in two or more languages.", thresholdType: "LANGUAGES_TAUGHT", thresholdValue: 2 },
  { name: "Consistency Award", description: "Volunteered in at least 3 different months.", thresholdType: "ACTIVE_MONTHS", thresholdValue: 3 },
] as const;

/**
 * Adds any missing categories, subjects and badges. Never deletes or
 * overwrites, so changes made by administrators are kept.
 */
export async function seedReferenceData(db: PrismaClient) {
  let subjectsAdded = 0;
  let badgesAdded = 0;
  for (const [i, c] of CATEGORIES.entries()) {
    const category = await db.subjectCategory.upsert({
      where: { name: c.name },
      create: { name: c.name, description: c.description, sortOrder: i },
      update: {},
    });
    for (const name of c.subjects) {
      const slug = slugify(name);
      if (await db.subject.findUnique({ where: { slug } })) continue;
      await db.subject.create({ data: { name, slug, categoryId: category.id, description: `${name} support from volunteer tutors.` } });
      subjectsAdded++;
    }
  }
  for (const b of BADGES) {
    if (await db.badge.findUnique({ where: { name: b.name } })) continue;
    await db.badge.create({ data: { ...b, minAverageRating: "minAverageRating" in b ? b.minAverageRating : null } });
    badgesAdded++;
  }
  return { subjectsAdded, badgesAdded };
}
