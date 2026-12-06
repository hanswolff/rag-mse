import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { anmelden } from "./helpers";
import { E2E_ADMIN, E2E_GAST, E2E_GASTTERMIN } from "./testdaten";

const MINDEST_AUSFUELLZEIT_MS = 2_100;
const BESTAETIGUNGSLINK = /\/gastanmeldung\/bestaetigen\/[A-Za-z0-9_-]+/;

function mailVerzeichnis(): string {
  const verzeichnis = process.env.E2E_MAIL_DIR;
  if (!verzeichnis) {
    throw new Error("E2E_MAIL_DIR fehlt — wird in playwright.config.ts gesetzt.");
  }
  return verzeichnis;
}

function findeBestaetigungslink(empfaenger: string): string | null {
  const verzeichnis = mailVerzeichnis();
  let dateien: string[];
  try {
    dateien = readdirSync(verzeichnis).filter((datei) => datei.endsWith(".eml"));
  } catch {
    return null;
  }
  for (const datei of dateien) {
    const inhalt = readFileSync(path.join(verzeichnis, datei), "utf8");
    if (!inhalt.includes(`To: ${empfaenger}`)) {
      continue;
    }
    const treffer = inhalt.match(BESTAETIGUNGSLINK);
    if (treffer) {
      return treffer[0];
    }
  }
  return null;
}

test("Gast meldet sich an, bestätigt per Link und wird vom Admin zugelassen", async ({ page }) => {
  await page.goto("/termine");
  await page.getByRole("link", { name: new RegExp(E2E_GASTTERMIN.title) }).click();

  const formular = page.getByRole("form", { name: "Gastanmeldung" });
  await expect(formular).toBeVisible();
  await formular.getByLabel(/^Name/).fill(E2E_GAST.name);
  await formular.getByLabel(/^E-Mail/).fill(E2E_GAST.email);
  await formular.getByLabel(/^Telefon/).fill(E2E_GAST.phone);
  // Mindest-Ausfüllzeit des Spamschutzes abwarten, sonst wird die Anmeldung still verworfen.
  await page.waitForTimeout(MINDEST_AUSFUELLZEIT_MS);
  await formular.getByRole("button", { name: "Als Gast anmelden" }).click();

  await expect(page.getByText(/Bitte bestätigen Sie Ihre E-Mail-Adresse/)).toBeVisible();

  let bestaetigungslink: string | null = null;
  await expect
    .poll(() => (bestaetigungslink = findeBestaetigungslink(E2E_GAST.email)), {
      message: "Bestätigungsmail im Dev-Postausgang",
      timeout: 30_000,
    })
    .not.toBeNull();

  await page.goto(bestaetigungslink!);
  await expect(page.getByRole("heading", { name: "Gastanmeldung bestätigen" })).toBeVisible();
  await expect(page.getByText(E2E_GASTTERMIN.title)).toBeVisible();
  await page.getByRole("button", { name: "Anmeldung bestätigen" }).click();
  await expect(page.getByText(/Ihre Anmeldung ist bestätigt und wird jetzt geprüft/)).toBeVisible();

  await anmelden(page, E2E_ADMIN);
  await page.goto("/admin/gastanmeldungen");
  const zeile = page.getByTestId("guest-registration-row").filter({ hasText: E2E_GAST.name });
  await expect(zeile).toBeVisible();
  await expect(zeile.getByText("Offen", { exact: true })).toBeVisible();

  await zeile.getByRole("button", { name: `${E2E_GAST.name}: zulassen` }).click();
  await expect(page.getByText("Gastanmeldung zugelassen. Der Gast wird per E-Mail informiert.")).toBeVisible();
});
