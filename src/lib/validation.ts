import { z } from "zod";
import { LANGUAGES } from "./constants";

/** Turns "" into undefined so optional fields behave naturally with forms. */
const optText = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(max).optional());
const text = (min: number, max: number, label: string) =>
  z
    .string({ required_error: `${label} is required.` })
    .trim()
    .min(min, min <= 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be at most ${max} characters.`);
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
const intFrom = (min: number, max: number, label: string) =>
  z.coerce.number({ invalid_type_error: `${label} must be a number.` }).int().min(min).max(max);

export const educationLevelSchema = z.enum([
  "PRIMARY",
  "SECONDARY",
  "HIGHER_SECONDARY",
  "UNDERGRADUATE",
  "POSTGRADUATE",
  "ADULT",
]);
export const durationSchema = z.coerce
  .number()
  .refine((v) => v === 30 || v === 60, "Sessions are 30 or 60 minutes.") as z.ZodType<30 | 60>;
const languageSchema = text(1, 40, "Language");
const timeSlotSchema = z.enum(["MORNING", "AFTERNOON", "EVENING", "WEEKEND"]);

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(100)
  .regex(/[A-Za-z]/, "Password must contain a letter.")
  .regex(/\d/, "Password must contain a number.");

export const registerSchema = z.object({
  name: text(2, 80, "Name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: passwordSchema,
  role: z.enum(["LEARNER", "GUARDIAN", "TUTOR"], { errorMap: () => ({ message: "Choose how you will use TeachOne." }) }),
  country: text(2, 60, "Country"),
  preferredLanguage: languageSchema,
  timezone: z.string().trim().max(60).default("UTC"),
  confirmAdult: checkbox,
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const adultLearnerSchema = z.object({
  displayName: text(2, 60, "Display name"),
  educationLevel: educationLevelSchema,
  preferredLanguage: languageSchema,
  subjectIds: z.array(z.string()).min(1, "Choose at least one subject."),
  learningGoalsText: optText(500),
  difficultTopics: optText(500),
  preferredDuration: z.preprocess((v) => (v === "" ? undefined : v), durationSchema.optional()),
  preferredTimeSlots: z.array(timeSlotSchema).default([]),
  introduction: optText(500),
  confirmAdult: checkbox.refine((v) => v, "Please confirm you meet the minimum age for an individual account."),
});

export const minorProfileSchema = z.object({
  displayName: text(1, 40, "First name or display name"),
  educationLevel: educationLevelSchema,
  preferredLanguage: languageSchema,
  subjectIds: z.array(z.string()).min(1, "Choose at least one subject."),
  relationshipType: z.enum(["PARENT", "LEGAL_GUARDIAN", "INSTITUTION_SUPERVISOR"]),
  consent: checkbox.refine((v) => v, "Guardian consent is required."),
  supervisionPledge: checkbox.refine((v) => v, "Please confirm you will supervise all sessions."),
});

const httpsUrl = z.string().trim().url("Enter a valid URL.").refine((u) => u.startsWith("https://"), "Links must start with https://");

export const tutorApplicationSchema = z.object({
  displayName: optText(60),
  biography: text(20, 1000, "Short introduction"),
  education: text(2, 300, "Educational or professional background"),
  experienceDescription: text(2, 1000, "Teaching experience"),
  yearsExperience: intFrom(0, 60, "Years of experience"),
  subjectIds: z.array(z.string()).min(1, "Choose at least one subject you can teach."),
  teachingLevels: z.array(educationLevelSchema).min(1, "Choose at least one learner level."),
  languages: z.array(languageSchema).min(1, "Choose at least one language."),
  preferredDuration: durationSchema,
  expertise: optText(300),
  qualifications: optText(500),
  profileLinks: z.preprocess(
    (v) => (typeof v === "string" ? v.split(/\s+/).filter(Boolean) : []),
    z.array(httpsUrl).max(3, "Add up to three links."),
  ),
  teachingApproach: optText(500),
  photoUrl: z.preprocess((v) => (v === "" ? undefined : v), httpsUrl.optional()),
  adultConfirm: checkbox.refine((v) => v, "Volunteer tutors must be adults (18+)."),
});

export const availabilityWindowSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startMinute: z.number().int().min(0).max(1440),
  endMinute: z.number().int().min(0).max(1440),
});
export const availabilitySchema = z.array(availabilityWindowSchema).max(28, "Too many windows.");

export const blockedDateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  reason: optText(120),
});

export const sessionRequestSchema = z.object({
  learnerProfileId: z.string().min(1, "Choose a learner."),
  tutorId: z.string().min(1),
  subjectId: z.string().min(1, "Choose a subject."),
  topic: text(2, 120, "Learning topic"),
  description: text(10, 1000, "What help is needed"),
  familiarity: z.enum(["COMPLETE_BEGINNER", "KNOWS_BASICS", "NEEDS_PROBLEM_HELP", "EXAM_PREPARATION"], {
    errorMap: () => ({ message: "Tell the tutor your current level." }),
  }),
  start: z.string().datetime({ message: "Choose an available time." }),
  durationMinutes: durationSchema,
  sessionMode: z.literal("ONLINE").default("ONLINE"),
  supervisionAcknowledged: checkbox,
});

export const proposeTimeSchema = z.object({
  start: z.string().datetime({ message: "Choose an available time." }),
  message: optText(300),
});

export const completionSchema = z.object({
  topicCovered: text(2, 200, "Topic covered"),
  conceptsExplained: text(2, 1000, "Concepts explained"),
  durationMinutes: intFrom(5, 60, "Duration"),
  summary: text(10, 1500, "Session summary"),
  nextTopic: text(2, 200, "Suggested next topic"),
});

const rating = (label: string) => intFrom(1, 5, label);
export const feedbackSchema = z.object({
  rating: rating("Was the tutor helpful?"),
  clarityRating: rating("Was the topic explained clearly?"),
  helpfulnessRating: rating("Did you understand something new?"),
  wantsAnotherSession: checkbox,
  comments: optText(1000),
});

export const goalSchema = z.object({
  title: text(2, 120, "Goal title"),
  subjectId: optText(40),
  description: optText(500),
  targetDate: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  ),
});

export const reportSchema = z.object({
  category: z.enum([
    "INAPPROPRIATE_BEHAVIOUR",
    "HARASSMENT",
    "MISREPRESENTATION",
    "UNWANTED_CONTACT",
    "INAPPROPRIATE_MATERIAL",
    "SAFETY_CONCERN",
    "SUSPICIOUS_ACTIVITY",
  ]),
  description: text(10, 2000, "Description"),
  sessionId: optText(40),
});

export const campaignSchema = z.object({
  title: text(3, 120, "Title"),
  description: text(10, 1000, "Description"),
  subjectId: optText(40),
  targetSessions: intFrom(1, 10000, "Target sessions"),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date."),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose an end date."),
});

export const storySchema = z.object({
  title: text(3, 120, "Title"),
  body: text(20, 3000, "Story"),
  attribution: text(2, 120, "Attribution"),
  kind: z.enum(["ILLUSTRATIVE", "VERIFIED_TESTIMONIAL"]),
  consentRecorded: checkbox,
  published: checkbox,
});

export const accountSchema = z.object({
  name: text(2, 80, "Name"),
  country: text(2, 60, "Country"),
  preferredLanguage: languageSchema,
  timezone: z.string().trim().max(60),
  emailNotifications: checkbox,
});

export { LANGUAGES };

// ───────────────────────── FormData helpers ─────────────────────────

/** Converts FormData to a plain object; keys listed in `arrays` use getAll(). */
export function formToObject(fd: FormData, arrays: string[] = []) {
  const out: Record<string, unknown> = {};
  for (const key of new Set(fd.keys())) {
    if (arrays.includes(key)) out[key] = fd.getAll(key).map(String).filter(Boolean);
    else {
      const v = fd.get(key);
      out[key] = typeof v === "string" ? v : undefined;
    }
  }
  for (const key of arrays) if (!(key in out)) out[key] = [];
  return out;
}

export function firstIssue(err: z.ZodError) {
  return err.issues[0]?.message ?? "Please check the form and try again.";
}
