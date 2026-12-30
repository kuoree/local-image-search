import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  timeout: 5 * 60_000,
  expect: { timeout: 60_000 },
  workers: 1,
  reporter: [["list"]],
  projects: [{ name: "앱", testMatch: "app.spec.js" }, { name: "웹", testMatch: "web.spec.js" }],
  webServer: { command: "npm run preview:web", url: "http://localhost:4173/", reuseExistingServer: false },
});
