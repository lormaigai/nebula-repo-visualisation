import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
  },
  webServer: {
    command: "npm run build && npm run start -- -p 3100",
    url: "http://127.0.0.1:3100",
    // A build refetches every repository's detail from GitHub (~69
    // requests — more than the unauthenticated 60/hour budget), so
    // back-to-back `test:e2e` runs starve the app of data. Reusing an
    // already-running server (started against an existing build) keeps
    // repeated local runs inside the budget; with no server running the
    // build-and-start command above still applies.
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
    },
  ],
});
