import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "e2e", workers: 1, timeout: 60_000, reporter: "list", outputDir: "test-results",
  use: { baseURL: "http://localhost:4322", locale: "pt-BR", ...(process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}) },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } }, { name: "celular", use: { ...devices["Pixel 7"] } }],
  webServer: { command: "pnpm exec astro preview --port 4322", url: "http://localhost:4322/sky-forge/", reuseExistingServer: false },
});
