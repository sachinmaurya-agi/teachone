import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD, E2E_USERS } from "./users";

/**
 * SRS §12 end-to-end journey through the real UI and server actions:
 * volunteer registers → admin approves → learner requests → tutor accepts →
 * session happens → tutor submits completion → learner confirms → hours and
 * impact update.
 *
 * It writes to the disposable e2e database, which is reset before every run.
 */
test.describe.configure({ mode: "serial" });

const db = new PrismaClient();
const stamp = Date.now();
const tutorEmail = `journey-tutor-${stamp}@e2e.test`;
const PASSWORD = "Journey123";

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function logout(page: Page) {
  await page.context().clearCookies();
}

test("complete volunteer → learner → impact journey", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once, on desktop");
  test.setTimeout(180_000);
  page.on("dialog", (d) => d.accept());

  // 1. A volunteer registers.
  await page.goto("/register?role=TUTOR");
  await page.locator("input[name=name]").fill("Journey Tutor");
  await page.locator("input[name=email]").fill(tutorEmail);
  await page.locator("input[name=password]").fill(PASSWORD);
  await page.locator("input[name=country]").fill("India");
  await page.locator("input[name=confirmAdult]").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/become-a-tutor");

  // 2. They set availability (every day, 8 AM–10 PM) and submit the application.
  await page.goto("/tutor/availability");
  for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "Add a time window" }).click();
  const rows = page.locator("ul li").filter({ has: page.locator("select") });
  for (let i = 0; i < 7; i++) {
    const row = rows.nth(i);
    await row.locator("select").nth(0).selectOption(String(i));
    await row.locator("select").nth(1).selectOption(String(8 * 60));
    await row.locator("select").nth(2).selectOption(String(22 * 60));
  }
  await page.getByRole("button", { name: "Save availability" }).click();
  await expect(page.getByText("Availability saved.")).toBeVisible();

  await page.goto("/become-a-tutor");
  await page.locator("#biography").fill("I am a journey-test volunteer who teaches Python step by step with examples.");
  await page.locator("#education").fill("B.Sc Computer Science");
  await page.locator("#experienceDescription").fill("Mentored first-year students.");
  await page.locator("#yearsExperience").fill("3");
  await page.getByLabel("Python").check();
  await page.locator("input[name=teachingLevels][value=UNDERGRADUATE]").check();
  await page.locator("input[name=adultConfirm]").check();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Application submitted.")).toBeVisible();
  const tutorProfile = await db.tutorProfile.findFirstOrThrow({ where: { user: { email: tutorEmail } } });
  expect(tutorProfile.verificationStatus).toBe("SUBMITTED");

  // 3. An administrator approves them.
  await logout(page);
  await login(page, E2E_USERS.admin.email, E2E_PASSWORD);
  await page.goto("/admin/tutors");
  const card = page.locator("div.rounded-2xl").filter({ hasText: tutorEmail });
  await card.locator("select[name=status]").selectOption("APPROVED");
  await card.locator("select[name=method]").selectOption("Video interview with moderator");
  await card.getByRole("button", { name: "Record decision" }).click();
  await expect(card.getByText("Decision recorded.")).toBeVisible();

  // 4. The learner finds them and requests a session.
  await logout(page);
  await login(page, E2E_USERS.learner.email, E2E_PASSWORD);
  await page.goto(`/tutors/${tutorProfile.id}/request`);
  await page.locator("select[name=subjectId]").selectOption({ label: "Python" });
  await page.locator("input[name=topic]").fill("Recursion");
  await page.locator("textarea[name=description]").fill("I understand functions but recursion confuses me.");
  await page.locator("input[name=familiarity][value=KNOWS_BASICS]").check();
  await page.locator("select#start").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Send request" }).click();
  await page.waitForURL("**/dashboard?requested=1");

  // 5. The tutor accepts — a private session is scheduled.
  await logout(page);
  await login(page, tutorEmail, PASSWORD);
  await page.goto("/tutor/dashboard");
  await page.getByRole("button", { name: "Accept request" }).first().click();
  await page.waitForURL(/\/sessions\/.+\?scheduled=1/);
  const sessionId = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByText("Meeting information")).toBeVisible();

  // 6. Time passes (simulated) and the tutor submits a completion record.
  const s = await db.learningSession.findUniqueOrThrow({ where: { id: sessionId } });
  const len = s.scheduledEnd.getTime() - s.scheduledStart.getTime();
  const start = new Date(Date.now() - len - 60_000);
  await db.learningSession.update({ where: { id: sessionId }, data: { scheduledStart: start, scheduledEnd: new Date(start.getTime() + len) } });
  await page.reload();
  await page.locator("#conceptsExplained").fill("Base cases, recursive cases, call stack.");
  await page.locator("#summary").fill("We traced factorial and Fibonacci by hand.");
  await page.locator("#nextTopic").fill("Recursion practice");
  await page.getByRole("button", { name: "Submit completion record" }).click();
  await expect(page.getByText(/Waiting for the learner or guardian to confirm/)).toBeVisible();
  expect(await db.volunteerContribution.count({ where: { sessionId } })).toBe(0);

  // 7. The learner confirms attendance → hours are recorded exactly once.
  const before = await db.volunteerContribution.aggregate({ _sum: { confirmedMinutes: true }, where: { confirmationStatus: "CONFIRMED" } });
  await logout(page);
  await login(page, E2E_USERS.learner.email, E2E_PASSWORD);
  await page.goto(`/sessions/${sessionId}`);
  await page.getByRole("button", { name: "Yes, the session took place" }).click();
  // The form is replaced by the completion record once the page refreshes.
  await expect(page.getByText(/confirmed volunteer minutes recorded/)).toBeVisible();
  const after = await db.volunteerContribution.aggregate({ _sum: { confirmedMinutes: true }, where: { confirmationStatus: "CONFIRMED" } });
  expect((after._sum.confirmedMinutes ?? 0) - (before._sum.confirmedMinutes ?? 0)).toBe(Math.round(len / 60000));
  expect((await db.learningSession.findUniqueOrThrow({ where: { id: sessionId } })).status).toBe("COMPLETED");

  // 8. Feedback, then the tutor's dashboard reflects confirmed hours and the First Step badge.
  await page.locator("input[name=rating][value='5']").check();
  await page.locator("input[name=clarityRating][value='5']").check();
  await page.locator("input[name=helpfulnessRating][value='4']").check();
  await page.getByRole("button", { name: "Submit feedback" }).click();
  await expect(page.getByText(/Thank you for your feedback!/).first()).toBeVisible();

  await logout(page);
  await login(page, tutorEmail, PASSWORD);
  await page.goto("/tutor/dashboard");
  await expect(page.locator("#badges").getByText("Earned", { exact: false }).first()).toBeVisible();
  await db.$disconnect();
});
