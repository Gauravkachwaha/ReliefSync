import { defineConfig, devices } from "@playwright/test";

// Smoke tests drive a real browser against a running stack (API on :5000 with
// the demo seed, SPA on :5173). They use the machine's installed Chrome, so no
// browser download is needed:
//   cd Backend && node scripts/createDemoData.js && npm run dev
//   cd Frontend && npm run dev
//   cd Frontend && npm run e2e
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:5173",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "phone", use: { ...devices["Pixel 5"], channel: "chrome" } },
  ],
});
