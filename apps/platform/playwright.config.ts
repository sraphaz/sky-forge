import { defineConfig, devices } from "@playwright/test";
const port = 4399;
export default defineConfig({
  testDir: "e2e", workers: 1, timeout: 90_000, reporter: "list", outputDir: "test-results",
  use: { baseURL: `http://127.0.0.1:${port}`, locale: "pt-BR", ...(process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}), trace: "retain-on-failure" },
  projects: [{ name: "desktop", testMatch: /jornada/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } }, { name: "celular", use: { ...devices["Pixel 7"] }, testMatch: /responsivo/ }],
  webServer: { command: "node --input-type=module -e \"import { rmSync } from 'node:fs'; for (const file of ['.data/e2e.db', '.data/e2e.db-shm', '.data/e2e.db-wal']) rmSync(file, { force: true }); import('./dist/server/entry.mjs')\"", url: `http://127.0.0.1:${port}/api/health`, reuseExistingServer: false,
    env: { SKY_MODE: "demo", SKY_DB_PATH: ".data/e2e.db", HOST: "127.0.0.1", PORT: String(port), SKY_BASE_URL: `http://127.0.0.1:${port}`, SKY_ADMIN_LOGINS: "demo-caio", SKY_DEMO_DELAY_MS: "900" } },
});
