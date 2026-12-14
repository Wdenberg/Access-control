import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:13004";

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["z04.spec.ts", "z05.spec.ts", "z06.spec.ts"],
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: "list",
  use: { browserName: "chromium", baseURL, locale: "pt-BR" },
  webServer: {
    command: "node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 13004",
    env: {
      NODE_ENV: "development",
      APP_URL: baseURL,
      TRUST_PROXY_IP: "false",
      CORS_ORIGINS: "",
      NEXT_TELEMETRY_DISABLED: "1",
      CONTROL_ID_DEVICES: "",
      VEHICLE_DEVICES: "",
      VEHICLE_SIMULATION: "true",
      FACIAL_SIMULATION: "true",
    },
    url: baseURL + "/api/v1/health/ready",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
