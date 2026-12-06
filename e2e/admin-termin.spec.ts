import { test, expect } from "@playwright/test";
import { anmelden } from "./helpers";
import { E2E_ADMIN, E2E_TERMIN, terminDatumInZukunft } from "./testdaten";

const NEUER_TERMIN_TITEL = "E2E Admin-Termin Neustrelitz";

function alsDeutschesDatum(datum: Date): string {
  const tag = String(datum.getDate()).padStart(2, "0");
  const monat = String(datum.getMonth() + 1).padStart(2, "0");
  return `${tag}.${monat}.${datum.getFullYear()}`;
}

test("Admin legt einen Termin an, der in der öffentlichen Liste erscheint", async ({
  page,
}) => {
  await anmelden(page, E2E_ADMIN);

  await page.goto("/admin/termine");
  await page.getByRole("button", { name: "Neuen Termin erstellen" }).click();

  const modal = page.getByRole("dialog");
  await expect(
    modal.getByRole("heading", { name: "Neuen Termin erstellen" })
  ).toBeVisible();

  // Escape schließt das Popup von react-datepicker bzw. der Zeitauswahl, das
  // sonst über dem nächsten Feld liegt.
  await modal.getByLabel("Datum").fill(alsDeutschesDatum(terminDatumInZukunft(28)));
  await page.keyboard.press("Escape");
  await modal.getByLabel("Uhrzeit von").fill("18:00");
  await page.keyboard.press("Escape");
  await modal.getByLabel("Uhrzeit bis").fill("20:00");
  await page.keyboard.press("Escape");
  await modal.getByLabel("Titel").fill(NEUER_TERMIN_TITEL);
  await modal.getByLabel("Ort").fill("Schießstand Neustrelitz");
  // Beschreibung ist ein Rich-Text-Editor: contenteditable statt Formularfeld.
  await modal
    .locator('div[contenteditable="true"]')
    .fill("Vom Admin über die E2E-Suite angelegter Termin.");

  await modal.getByRole("button", { name: "Erstellen" }).click();

  await expect(page.getByText("Termin wurde erfolgreich erstellt")).toBeVisible();

  await page.goto("/termine");
  await expect(
    page.getByRole("link", { name: new RegExp(NEUER_TERMIN_TITEL) })
  ).toBeVisible();
});


test("Admin verwendet einen Termin als Vorlage und speichert einen unabhängigen neuen Termin", async ({ page }, testInfo) => {
  await anmelden(page, E2E_ADMIN);
  await page.goto("/admin/termine");
  const sourceCard = page.locator(".border.rounded-md").filter({ has: page.getByRole("heading", { name: E2E_TERMIN.title, exact: true }) });
  await sourceCard.getByRole("button", { name: "Als Vorlage verwenden" }).click();
  const modal = page.getByRole("dialog");
  await expect(modal.getByRole("heading", { name: "Neuen Termin erstellen" })).toBeVisible();
  await expect(modal.getByLabel("Datum")).toHaveValue("");
  await expect(modal.getByLabel("Titel")).toHaveValue(E2E_TERMIN.title);
  await expect(modal.getByLabel("Ort")).toHaveValue(E2E_TERMIN.location);
  await expect(modal.getByLabel("Uhrzeit von")).toHaveValue(E2E_TERMIN.timeFrom);
  await expect(modal.getByRole("button", { name: /letzten Termin übernehmen/ })).toHaveCount(0);

  await modal.getByRole("button", { name: "Erstellen", exact: true }).click();
  await expect(modal.getByText("Datum ist erforderlich")).toBeVisible();
  await modal.getByLabel("Datum").fill(alsDeutschesDatum(terminDatumInZukunft(35)));
  await page.keyboard.press("Escape");
  await modal.getByLabel("Titel").fill("E2E Termin aus Vorlage");
  await modal.getByRole("button", { name: "Erstellen", exact: true }).click();
  await expect(page.getByText("Termin wurde erfolgreich erstellt")).toBeVisible();
  await expect(page.getByRole("heading", { name: E2E_TERMIN.title, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "E2E Termin aus Vorlage", exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("termin-vorlage-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sourceCard.getByRole("button", { name: "Als Vorlage verwenden" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("termin-vorlage-mobil.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
