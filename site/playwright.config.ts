import { defineConfig, devices } from "@playwright/test";

const port = 3022;
const baseURL = `http://127.0.0.1:${port}`;

/** Runs the built site on a database of its own (e2e/.data). */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: `rm -rf e2e/.data && pnpm exec next start -H 127.0.0.1 -p ${port}`,
    env: { SITE_DB: "e2e/.data/requests.db", SITE_TOKEN: "e2e-only-token-e2e-only-token-e2e" },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
