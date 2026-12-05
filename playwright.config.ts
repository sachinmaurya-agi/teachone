import { defineConfig, devices } from "@playwright/test";

// The suite runs against its own disposable database (teachone_e2e). Before the
// server starts, the web server command migrates it and reloads the fixtures in
// tests/e2e/fixtures.ts. Setting it here means the server, the fixtures and the
// tests all use it.
const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5433/teachone_e2e";
process.env.DATABASE_URL = E2E_DATABASE_URL;
process.env.DIRECT_URL = E2E_DATABASE_URL;

const PORT = 3100;

// Use an installed browser with PW_CHANNEL=chrome or PW_CHANNEL=msedge,
// or run `npx playwright install chromium` to use Playwright's bundled Chromium.
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  workers: 2,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel } },
  ],
  webServer: {
    command: `npx prisma migrate deploy && npx tsx tests/e2e/fixtures.ts && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    // The suite logs in to the same fixture accounts many times; never set this in production.
    env: { DATABASE_URL: E2E_DATABASE_URL, DIRECT_URL: E2E_DATABASE_URL, DISABLE_RATE_LIMIT: "true" },
  },
});
