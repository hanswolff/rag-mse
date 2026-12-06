import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Gemeinsames Mail-Verzeichnis für Server (start-app.ts) und Spezifikationen;
// Worker erben den Wert aus dem Hauptprozess, start-app.ts räumt es auf.
process.env.E2E_MAIL_DIR ??= mkdtempSync(path.join(tmpdir(), "rag-mse-e2e-mails-"));

// Lokale Browser-Kernsuite gegen den selbst gestarteten Production-Build
// (bewusst kein Deploy-Gate, siehe README/AGENTS.md). Der webServer-Befehl
// prüft den Build, legt eine Wegwerf-SQLite an, seedet Fixtures und startet
// `next start` auf Port 3900.
export default defineConfig({
  testDir: "e2e",
  testIgnore: "kontrast.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3900",
    trace: "retain-on-failure",
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "pnpm exec tsx e2e/start-app.ts",
    url: "http://127.0.0.1:3900/api/health",
    reuseExistingServer: false,
    timeout: 120_000,
    // SIGTERM statt SIGKILL, damit start-app.ts die Wegwerf-DB aufräumen kann.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    stdout: "pipe",
    stderr: "pipe",
  },
});
