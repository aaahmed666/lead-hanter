import { defineConfig, devices } from "@playwright/test";

const port = 3011;
const baseURL = `http://127.0.0.1:${port}`;

const desktop = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } };
const mobile = { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } };

/** The public site next door, built too, so a student's form is followed all the way to this dashboard. */
const site = "http://127.0.0.1:3021";

/** Runs the built app on a throwaway copy of the data (e2e/.data), never on the real leads or config.yaml. */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  // The flows add and move leads, so they start after the tests that count them.
  projects: [
    { name: "desktop", testMatch: "dashboard.spec.ts", use: desktop },
    { name: "mobile", testMatch: "dashboard.spec.ts", use: mobile },
    { name: "flows-desktop", testMatch: "phases.spec.ts", dependencies: ["desktop", "mobile"], use: desktop },
    { name: "flows-mobile", testMatch: "phases.spec.ts", dependencies: ["desktop", "mobile"], use: mobile },
  ],
  webServer: [
    {
      command: `node e2e/seed.mjs && pnpm exec next start -H 127.0.0.1 -p ${port}`,
      env: { LEAD_HUNTER_DIR: "e2e/.data" },
      url: baseURL,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: "pnpm exec next start -H 127.0.0.1 -p 3021",
      cwd: "../site",
      env: {
        SITE_DB: "../dashboard/e2e/.data/site-requests.db",
        SITE_TOKEN: "e2e-only-token-e2e-only-token-e2e",
      },
      url: site,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
