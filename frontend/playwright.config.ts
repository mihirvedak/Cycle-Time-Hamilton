import { defineConfig, devices } from "@playwright/test";

// Makes IOSENSE_SSO_TOKEN from .env.local available to tests.
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: the signed-in test skips itself.
}

export default defineConfig({
  testDir: "./src/tests",
  outputDir: "./test-results",
  timeout: 60_000,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
