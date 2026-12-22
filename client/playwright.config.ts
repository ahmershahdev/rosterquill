import { defineConfig } from "@playwright/test";

const browser = process.env["RQ_BROWSER"] || "chromium";
if (browser !== "chromium" && browser !== "firefox" && browser !== "webkit")
  throw new Error("RQ_BROWSER must be chromium, firefox or webkit.");

export default defineConfig({
  testDir: "./e2e",
  outputDir: `test-results/${browser}${process.env["RQ_TEST_CAPTCHA"] === "1" ? "-captcha" : process.env["RQ_TEST_EMAIL"] === "1" ? "-email" : ""}`,
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  reporter: "list",
  use: {
    baseURL: process.env["RQ_TEST_URL"] || "http://127.0.0.1:5080",
    browserName: browser,
    viewport: { width: 1440, height: 900 },
    launchOptions: browser === "chromium" && process.env["RQ_CHROMIUM_EXECUTABLE"]
      ? { executablePath: process.env["RQ_CHROMIUM_EXECUTABLE"] }
      : {},
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
