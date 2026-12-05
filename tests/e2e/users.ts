/** Accounts created by tests/e2e/fixtures.ts in the disposable e2e database. */
export const E2E_PASSWORD = "E2e-Passw0rd";

export const E2E_USERS = {
  admin: { name: "Ada Admin", email: "admin@e2e.test" },
  tutor: { name: "Tara Tutor", email: "tutor@e2e.test" },
  applicant: { name: "Pat Applicant", email: "applicant@e2e.test" },
  learner: { name: "Lee Learner", email: "learner@e2e.test" },
  guardian: { name: "Gita Guardian", email: "guardian@e2e.test" },
} as const;
