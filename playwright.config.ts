// E2E on phone and desktop layouts with the pre-installed Chromium (no browser download).
// Run: npm run build:local && npx playwright test --trace off
import { defineConfig, devices } from "@playwright/test";

const executablePath = process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium";
const chromium = { browserName: "chromium" as const, launchOptions: { executablePath } };

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,                  // the mocked GitHub repo is shared state
  retries: 0,
  reporter: [["list"]],
  timeout: 45_000,
  use: { baseURL: "http://localhost:8888", trace: "off", locale: "en-US" },
  webServer: { command: "node scripts/local-demo.mjs", url: "http://localhost:8888/", reuseExistingServer: false, timeout: 30_000 },
  projects: [
    { name: "iphone", use: { ...devices["iPhone 15"], ...chromium, timezoneId: "America/New_York" } },
    { name: "pixel", use: { ...devices["Pixel 7"], ...chromium, timezoneId: "Asia/Tokyo" } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...chromium, timezoneId: "Europe/London" } },
  ],
});
