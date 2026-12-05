/**
 * Test fixtures for the Playwright suite. Runs against the disposable e2e
 * database only (see tests/e2e/global-setup.ts) — never against real data.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { asActor, makeUser, moveSessionToPast, firstSlots, ALL_WEEK } from "../integration/helpers";
import { seedReferenceData } from "../../prisma/reference-data";
import { acceptSessionRequest, createSessionRequest } from "@/lib/services/booking-service";
import { createMinorProfile, saveAdultLearnerProfile } from "@/lib/services/learner-service";
import { createSafetyReport } from "@/lib/services/report-service";
import { submitCompletion } from "@/lib/services/session-service";
import { reviewTutorApplication, saveTutorApplication, setAvailability } from "@/lib/services/tutor-service";
import { E2E_USERS, E2E_PASSWORD } from "./users";

async function main() {
  if (!process.env.DATABASE_URL?.includes("teachone_e2e") && process.env.E2E_ALLOW_ANY_DATABASE !== "true") {
    throw new Error("Refusing to load fixtures: DATABASE_URL is not the teachone_e2e test database.");
  }
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) await db.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  await seedReferenceData(db);

  const subject = async (slug: string) => (await db.subject.findUniqueOrThrow({ where: { slug } })).id;
  const python = await subject("python");
  const maths = await subject("mathematics");
  const passwordHash = await bcrypt.hash(E2E_PASSWORD, 10);
  const user = async (key: keyof typeof E2E_USERS, role: "LEARNER" | "GUARDIAN" | "TUTOR") => {
    const actor = await makeUser(role, E2E_USERS[key].name);
    await db.user.update({ where: { id: actor.id }, data: { email: E2E_USERS[key].email, passwordHash, emailVerified: new Date() } });
    return actor;
  };

  const admin = asActor(
    await db.user.create({
      data: { name: E2E_USERS.admin.name, email: E2E_USERS.admin.email, passwordHash, role: "ADMIN", emailVerified: new Date(), timezone: "Asia/Kolkata" },
    }),
  );

  const application = (subjectIds: string[]) => ({
    displayName: undefined,
    biography: "Software engineer who enjoys explaining Python and school mathematics step by step.",
    education: "B.Tech Computer Science",
    experienceDescription: "Mentored first-year students in a coding club.",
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

  // An approved tutor and a submitted application awaiting review.
  const tutor = await user("tutor", "TUTOR");
  await setAvailability(tutor, ALL_WEEK, "Asia/Kolkata");
  const tutorProfile = await saveTutorApplication(tutor, application([python, maths]), true);
  await reviewTutorApplication(admin, tutorProfile.id, { status: "APPROVED", method: "Video interview with moderator" });

  const applicant = await user("applicant", "TUTOR");
  await setAvailability(applicant, ALL_WEEK, "Asia/Kolkata");
  await saveTutorApplication(applicant, application([python]), true);

  // An adult learner and a guardian with one supervised learner.
  const learner = await user("learner", "LEARNER");
  const learnerProfile = await saveAdultLearnerProfile(learner, {
    displayName: E2E_USERS.learner.name,
    educationLevel: "UNDERGRADUATE",
    preferredLanguage: "English",
    subjectIds: [python],
    preferredTimeSlots: ["EVENING"],
    confirmAdult: true,
    learningGoalsText: undefined,
    difficultTopics: undefined,
    preferredDuration: undefined,
    introduction: undefined,
  });
  const guardian = await user("guardian", "GUARDIAN");
  const minor = await createMinorProfile(guardian, {
    displayName: "Mira",
    educationLevel: "SECONDARY",
    preferredLanguage: "English",
    subjectIds: [maths],
    relationshipType: "PARENT",
    consent: true,
    supervisionPledge: true,
  });

  const base = { durationMinutes: 60 as const, sessionMode: "ONLINE" as const, familiarity: "KNOWS_BASICS" as const };

  // The minor's past session, awaiting the guardian's confirmation.
  const [slot] = await firstSlots(tutorProfile.id, 1);
  const minorRequest = await createSessionRequest(guardian, {
    ...base,
    learnerProfileId: minor.id,
    tutorId: tutorProfile.id,
    subjectId: maths,
    topic: "Fractions",
    description: "Mira finds adding fractions with different denominators difficult.",
    start: slot!,
    supervisionAcknowledged: true,
  });
  const session = await acceptSessionRequest(tutor, minorRequest.id);
  await moveSessionToPast(session.id);
  await submitCompletion(tutor, session.id, {
    topicCovered: "Fractions",
    conceptsExplained: "Common denominators and equivalent fractions.",
    durationMinutes: 55,
    summary: "Worked through six examples together.",
    nextTopic: "Decimals",
  });

  // A pending request for the tutor to answer.
  const [pendingSlot] = await firstSlots(tutorProfile.id, 1);
  await createSessionRequest(learner, {
    ...base,
    learnerProfileId: learnerProfile.id,
    tutorId: tutorProfile.id,
    subjectId: python,
    topic: "Loops",
    description: "I understand variables but loops confuse me.",
    start: pendingSlot!,
    supervisionAcknowledged: false,
  });

  // A safeguarding report for the admin queue.
  await createSafetyReport(guardian, { category: "SAFETY_CONCERN", description: "Test report used by the end-to-end suite.", sessionId: session.id });

  console.log("E2E fixtures loaded.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
