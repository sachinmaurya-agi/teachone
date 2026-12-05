import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD, E2E_USERS } from "./users";

// Read-only journeys against the fixtures in tests/e2e/fixtures.ts.

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test("visitor sees the landing page with both calls to action", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("One Hour Can");
  await expect(page.getByRole("link", { name: "I Want to Learn" })).toBeVisible();
  await expect(page.getByRole("link", { name: "I Want to Teach" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Community impact" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Frequently asked questions" })).toBeVisible();
  await expect(page.getByText(/demo|fictional/i)).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
});

test("visitor can browse approved tutors without registering and no contact details leak", async ({ page }) => {
  await page.goto("/tutors");
  await expect(page.getByText(/approved tutors? found/)).toBeVisible();
  await page.getByLabel("Subject").selectOption({ label: "Python" });
  await page.getByRole("button", { name: "Search tutors" }).click();
  await expect(page.getByRole("link", { name: E2E_USERS.tutor.name })).toBeVisible();
  // Applications that are not yet approved never appear in the directory.
  await expect(page.getByRole("link", { name: E2E_USERS.applicant.name })).toHaveCount(0);
  await page.getByRole("link", { name: E2E_USERS.tutor.name }).click();
  await expect(page.getByRole("heading", { name: E2E_USERS.tutor.name })).toBeVisible();
  await expect(page.getByText("Verified volunteer").first()).toBeVisible();
  expect(await page.content()).not.toContain("@e2e.test");
});

test("protected pages require login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
});

test("learner sees explainable recommendations and cannot open admin pages", async ({ page }) => {
  await login(page, E2E_USERS.learner.email);
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { name: /Recommended tutors/ })).toBeVisible();
  await expect(page.getByText(/Recommended because this tutor/).first()).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/dashboard\?denied=1/);
});

test("learner request form only offers the tutor's real open slots", async ({ page }) => {
  await login(page, E2E_USERS.learner.email);
  await page.goto("/tutors");
  await page.getByRole("link", { name: E2E_USERS.tutor.name }).first().click();
  await page.getByRole("link", { name: "Request a session" }).first().click();
  await expect(page.getByRole("heading", { name: new RegExp(`Request a session with ${E2E_USERS.tutor.name}`) })).toBeVisible();
  const options = await page.locator("select#start option").count();
  expect(options).toBeGreaterThan(1);
});

test("guardian manages supervised learner profiles", async ({ page }) => {
  await login(page, E2E_USERS.guardian.email);
  await expect(page).toHaveURL(/\/guardian\/dashboard/);
  await expect(page.getByRole("navigation", { name: "Learner profiles" }).getByRole("link", { name: "Mira" })).toBeVisible();
  await expect(page.getByText(/Consent recorded/)).toBeVisible();
  await expect(page.getByText("Please confirm completed sessions")).toBeVisible();
});

test("tutor dashboard shows requests and confirmed hours", async ({ page }) => {
  await login(page, E2E_USERS.tutor.email);
  await expect(page).toHaveURL(/\/tutor\/dashboard/);
  await expect(page.getByRole("heading", { name: "Teaching requests" })).toBeVisible();
  await expect(page.getByText("Confirmed volunteer hours")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept request" }).first()).toBeVisible();
});

test("impact dashboard is calculated from records and explains its method", async ({ page }) => {
  await page.goto("/impact");
  await expect(page.getByRole("heading", { name: "Community impact" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How we calculate impact" })).toBeVisible();
  await expect(page.getByText(/demo|fictional/i)).toHaveCount(0);
});

test("admin can review tutor applications and safeguarding reports", async ({ page }) => {
  await login(page, E2E_USERS.admin.email);
  await expect(page).toHaveURL(/\/admin/);
  await page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Tutor applications" }).click();
  await expect(page.getByText(E2E_USERS.applicant.name, { exact: false }).first()).toBeVisible();
  await page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Safeguarding", exact: true }).click();
  await expect(page.getByRole("link", { name: /^SR-/ }).first()).toBeVisible();
});
