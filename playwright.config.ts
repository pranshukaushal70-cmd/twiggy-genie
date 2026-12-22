import { defineConfig } from "@playwright/test";

const origin = "http://localhost:3221";
export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.e2e.mts",
  workers: 1,
  use: { baseURL: origin, channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || "chrome" },
  webServer: {
    command: "npm run build -w @twiggy/web && npm run start -w @twiggy/web -- --port 3221 --hostname 127.0.0.1",
    url: origin + "/genie",
    env: { NEXT_PUBLIC_API_URL: "http://127.0.0.1:4199" },
    timeout: 90_000,
  },
});
