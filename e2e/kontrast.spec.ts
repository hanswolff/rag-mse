import { writeFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import {
  test,
  expect,
  type Page,
  type TestInfo,
  type Locator,
} from "@playwright/test";
import { anmelden } from "./helpers";
import { E2E_ADMIN, E2E_MITGLIED, E2E_TERMIN } from "./testdaten";
import { CONTRAST_TOKEN } from "./contrast-fixtures";

const publicRoutes = [
  "/",
  "/ueber-uns",
  "/termine",
  "/termine/vergangenheit",
  "/kalender",
  "/news",
  "/ausschreibungen",
  "/kontakt",
  "/login",
  "/passwort-vergessen",
  "/impressum",
  "/datenschutz",
  "/info/formulare",
  "/info/leitfaden-waffenteile",
  "/info/sachkundepruefung",
  "/info/schiesssportordnung",
  "/info/sicherheitsbelehrung",
  "/info/waffentechnische-begriffe",
];
const memberRoutes = [
  "/profil",
  "/passwort-aendern",
  "/benachrichtigungen",
  "/mitglieder-dokumente",
  "/umfragen",
  "/umfragen/archiv",
  "/umfragen/e2epoll1",
  "/u/e2epoll1",
];
const adminRoutes = [
  "/admin/dashboard",
  "/admin/termine",
  "/admin/benutzerverwaltung",
  "/admin/standorte",
  "/admin/fremdtermine",
  "/admin/umfragen",
  "/admin/news",
  "/admin/dokumente",
  "/admin/mitglied-dokumente",
  "/admin/ausschreibungen",
  "/admin/e-mail-versand",
  "/admin/benachrichtigungen",
];

async function checkContrast(page: Page, routes: string[], testInfo: TestInfo) {
  const findings = [];
  for (const route of routes) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBeLessThan(400);
    await page.waitForLoadState("networkidle");
    const accept = page.getByRole("button", {
      name: "Akzeptieren",
      exact: true,
    });
    if (await accept.isVisible()) await accept.click();
    if (route === "/" || route === "/login") {
      await page.screenshot({
        path: testInfo.outputPath(
          route === "/" ? "startseite.png" : "login.png"
        ),
        fullPage: true,
      });
      for (const text of await page
        .locator("footer p, footer h3, footer a")
        .all()) {
        expect(await opaqueContrast(text)).toBeGreaterThanOrEqual(4.5);
      }
    }
    if (route === "/" && process.env.E2E_CONTRAST_AUDIT === "true") {
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 844 });
        const title = await page
          .getByRole("heading", { name: "Ausschreibungen", exact: true })
          .boundingBox();
        const note = await page
          .getByText("Nächste Ausschreibung", { exact: true })
          .locator("..")
          .boundingBox();
        expect(title).not.toBeNull();
        expect(note).not.toBeNull();
        expect(note!.y + note!.height).toBeLessThanOrEqual(title!.y);
        await page.screenshot({
          path: testInfo.outputPath(`startseite-${width}.png`),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    if (route === "/umfragen/e2epoll1") {
      const option = page.getByRole("radio").first();
      const indicator = option.locator(".border-2");
      expect(
        await opaqueContrast(indicator, "borderTopColor")
      ).toBeGreaterThanOrEqual(3);
      await option.click();
      expect(
        await opaqueContrast(indicator.locator("svg"))
      ).toBeGreaterThanOrEqual(3);
    }
    const result = await new AxeBuilder({ page })
      .withRules(["color-contrast"])
      .analyze();
    findings.push({
      route,
      violations: result.violations,
      incomplete: result.incomplete,
    });
    await writeFile(
      testInfo.outputPath("kontrastbericht.json"),
      JSON.stringify(findings, null, 2)
    );
  }
  await testInfo.attach("kontrastbericht", {
    body: JSON.stringify(findings, null, 2),
    contentType: "application/json",
  });
  const failures = summarizeViolations(findings);
  expect(
    failures,
    "Textkontrast mindestens 4,5:1; große Schrift mindestens 3:1"
  ).toEqual([]);
}

function summarizeViolations(
  findings: {
    route: string;
    violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"];
  }[]
) {
  return findings
    .filter(({ violations }) => violations.length)
    .map(({ route, violations }) => ({
      route,
      nodes: violations.flatMap(({ nodes }) =>
        nodes.map(({ target, failureSummary }) => ({ target, failureSummary }))
      ),
    }));
}

async function opaqueContrast(
  locator: Locator,
  property: "color" | "borderTopColor" | "outlineColor" = "color",
  pseudo?: string
): Promise<number> {
  return locator.evaluate(
    (element, options) => {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d")!;
      function rgba(color: string): number[] {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        return Array.from(context.getImageData(0, 0, 1, 1).data);
      }
      function luminance(color: number[]): number {
        const linear = color.slice(0, 3).map((value) => {
          const channel = value / 255;
          return channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4;
        });
        return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
      }
      const style = getComputedStyle(element, options.pseudo);
      const foreground = rgba(style[options.property]);
      if (foreground[3] !== 255 || Number(style.opacity) !== 1)
        throw new Error("Messung benötigt deckende Vordergrundfarbe");
      let background: number[] | undefined;
      for (
        let ancestor: Element | null = element;
        ancestor;
        ancestor = ancestor.parentElement
      ) {
        const ancestorStyle = getComputedStyle(ancestor);
        if (Number(ancestorStyle.opacity) !== 1)
          throw new Error("Messung benötigt Vorfahren ohne Transparenz");
        if (!background) {
          if (ancestorStyle.backgroundImage !== "none")
            throw new Error("Bildhintergrund benötigt Sichtprüfung");
          const candidate = rgba(ancestorStyle.backgroundColor);
          if (candidate[3] === 255) background = candidate;
          else if (candidate[3] !== 0)
            throw new Error(
              "Halbtransparenter Hintergrund benötigt gesonderte Messung"
            );
        }
      }
      if (!background)
        throw new Error(
          "Kein deckender Hintergrund für Kontrastmessung gefunden"
        );
      const first = luminance(foreground);
      const second = luminance(background);
      return (
        (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
      );
    },
    { property, pseudo }
  );
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`Kontrast bei Systemeinstellung ${colorScheme}`, () => {
    test.use({ colorScheme });
    test.setTimeout(180_000);
    test.beforeEach(async ({ page }) => {
      expect(
        await page.evaluate(
          () => matchMedia("(prefers-color-scheme: dark)").matches
        )
      ).toBe(colorScheme === "dark");
      await page.route(/^https:\/\//, (route) => route.abort());
    });
    test("öffentliche Seiten", async ({ page }, testInfo) => {
      const routes = [...publicRoutes];
      if (process.env.E2E_CONTRAST_AUDIT === "true")
        routes.push(
          "/news/e2econtrastnews",
          `/einladung/${CONTRAST_TOKEN}`,
          `/passwort-zuruecksetzen/${CONTRAST_TOKEN}`,
          `/anmeldung/${CONTRAST_TOKEN}`,
          `/benachrichtigungen/abmelden/${CONTRAST_TOKEN}`
        );
      await checkContrast(page, routes, testInfo);
    });
    test("Mitgliederbereich und Termindetail", async ({ page }, testInfo) => {
      await anmelden(page, E2E_MITGLIED);
      const response = await page.request.get("/api/events");
      const { events } = await response.json();
      const event = events.find(
        (entry: { title: string }) => entry.title === E2E_TERMIN.title
      );
      expect(event).toBeDefined();
      await checkContrast(
        page,
        [...memberRoutes, `/termine/${event.id}`, "/kalender"],
        testInfo
      );
    });
    test("Adminbereich", async ({ page }, testInfo) => {
      await anmelden(page, E2E_ADMIN);
      const routes = [...adminRoutes];
      if (process.env.E2E_CONTRAST_AUDIT === "true")
        routes.push("/admin/news/e2econtrastnews/edit");
      await checkContrast(page, routes, testInfo);
    });
    test("Pagination bleibt aktiv, deaktiviert und bei Hover lesbar", async ({
      page,
    }, testInfo) => {
      test.skip(
        process.env.E2E_CONTRAST_AUDIT !== "true",
        "Benötigt zusätzliche Audit-Termine in der Wegwerfdatenbank"
      );
      await page.goto("/termine/vergangenheit");
      await page
        .getByRole("button", { name: "Akzeptieren", exact: true })
        .click();
      const previous = page.getByText("Zurück", { exact: true });
      const next = page.getByRole("link", { name: "Weiter", exact: true });
      await expect(next).toBeVisible();
      expect(await opaqueContrast(previous)).toBeGreaterThanOrEqual(4.5);
      expect(await opaqueContrast(next)).toBeGreaterThanOrEqual(4.5);
      await next.hover();
      expect(await opaqueContrast(next)).toBeGreaterThanOrEqual(4.5);
      await page.keyboard.press("Tab");
      await next.focus();
      expect(await opaqueContrast(next, "outlineColor")).toBeGreaterThanOrEqual(
        3
      );
      expect(
        await next.evaluate((element) => getComputedStyle(element).outlineStyle)
      ).toBe("solid");
      await next.click();
      await expect(
        page.getByRole("link", { name: "Zurück", exact: true })
      ).toBeVisible();
      expect(
        await opaqueContrast(page.getByText("Weiter", { exact: true }))
      ).toBeGreaterThanOrEqual(4.5);

      await anmelden(page, E2E_ADMIN);
      await page.goto("/admin/termine");
      const forward = page.getByRole("button", { name: "Weiter", exact: true });
      const back = page.getByRole("button", { name: "Zurück", exact: true });
      await expect(forward).toBeEnabled();
      expect(await opaqueContrast(back)).toBeGreaterThanOrEqual(4.5);
      expect(await opaqueContrast(forward)).toBeGreaterThanOrEqual(4.5);
      await forward.hover();
      expect(await opaqueContrast(forward)).toBeGreaterThanOrEqual(4.5);
      await page.keyboard.press("Tab");
      await forward.focus();
      await page.screenshot({
        path: testInfo.outputPath("pagination-desktop.png"),
        fullPage: true,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({
        path: testInfo.outputPath("pagination-mobil.png"),
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        )
      ).toBe(true);
      await page
        .getByRole("navigation", { name: "Seitennavigation" })
        .getByRole("button")
        .last()
        .click();
      await expect(forward).toBeDisabled();
      expect(await opaqueContrast(forward)).toBeGreaterThanOrEqual(4.5);
    });

    test("Formulare, Hover und Tastaturfokus", async ({ page }, testInfo) => {
      await anmelden(page, E2E_ADMIN);
      const accept = page.getByRole("button", {
        name: "Akzeptieren",
        exact: true,
      });
      if (await accept.isVisible()) await accept.click();
      const findings = [];
      for (const [route, label] of [
        ["/admin/termine", "Neuen Termin erstellen"],
        ["/admin/umfragen", "Neue Umfrage"],
        ["/admin/standorte", "+ Neuer Standort"],
        ["/admin/news", "Neue News erstellen"],
        ["/admin/fremdtermine", "+ Neuer Fremdtermin"],
        ["/admin/benutzerverwaltung", "Neuen Benutzer erstellen"],
      ]) {
        await page.goto(route);
        await page.getByRole("button", { name: label, exact: true }).click();
        const modal = page.locator('[role="dialog"][aria-labelledby]');
        await expect(modal).toBeVisible();
        await expect(modal).toHaveCSS("opacity", "1");
        for (const input of await modal
          .locator("input[placeholder]:not([disabled])")
          .all()) {
          if (await input.isVisible()) {
            expect(
              await opaqueContrast(input, "color", "::placeholder")
            ).toBeGreaterThanOrEqual(4.5);
            expect(
              await opaqueContrast(input, "borderTopColor")
            ).toBeGreaterThanOrEqual(3);
          }
        }
        const submit = modal.locator('button[type="submit"]');
        await submit.click();
        await submit.hover();
        await submit.focus();
        const result = await new AxeBuilder({ page })
          .withRules(["color-contrast"])
          .analyze();
        findings.push({
          route,
          violations: result.violations,
          incomplete: result.incomplete,
        });
      }
      await testInfo.attach("formular-kontrastbericht", {
        body: JSON.stringify(findings, null, 2),
        contentType: "application/json",
      });
      await writeFile(
        testInfo.outputPath("formular-kontrastbericht.json"),
        JSON.stringify(findings, null, 2)
      );
      expect(summarizeViolations(findings)).toEqual([]);
    });
  });
}
