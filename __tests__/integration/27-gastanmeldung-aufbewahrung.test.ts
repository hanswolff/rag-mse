import { subDays } from "date-fns";
import type { Event, OutgoingEmail, OutgoingEmailStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runMaintenanceCleanup } from "@/lib/maintenance-worker";
import { parseDateAndTime } from "@/lib/date-picker-utils";
import { POST as retryOutgoingEmail } from "@/app/api/admin/outgoing-emails/[id]/retry/route";
import { ANONYMIZED_GUEST_EMAIL_PLACEHOLDER } from "@/lib/email/redact";
import { GUEST_EMAIL_ANONYMIZE_BATCH_SIZE } from "@/lib/guest-registration-retention";
import { processDueEmailOutboxBatch } from "@/lib/email/outbox-worker";
import * as logger from "@/lib/logger";
import * as devMode from "@/lib/email/dev-mode";
import { PRUNED_ATTACHMENTS_MARKER } from "@/lib/email/types";
import { apiRequest, routeContext } from "./helpers/api";
import { loginAs, logout } from "./helpers/auth";
import { createAdmin, createEvent } from "./helpers/factories";

const NOW = new Date("2026-11-20T12:00:00+01:00");
const HOUR_MS = 60 * 60 * 1000;

beforeEach(async () => {
  jest.useFakeTimers({
    now: NOW,
    doNotFake: [
      "hrtime",
      "nextTick",
      "performance",
      "queueMicrotask",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "requestIdleCallback",
      "cancelIdleCallback",
      "setImmediate",
      "clearImmediate",
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
    ],
  });
  await prisma.outgoingEmail.deleteMany();
  await prisma.guestRegistration.deleteMany();
  logout();
});

afterEach(() => {
  jest.useRealTimers();
});

function eventOn(day: string, timeFrom = "10:00"): Promise<Event> {
  return createEvent({ date: parseDateAndTime(day, timeFrom), timeFrom, guestRegistrationOpen: true });
}

let guestSequence = 0;

function createGuest(event: Event, overrides: Partial<Prisma.GuestRegistrationUncheckedCreateInput> = {}) {
  guestSequence += 1;
  return prisma.guestRegistration.create({
    data: {
      eventId: event.id,
      name: `Gast ${guestSequence}`,
      email: `gast${guestSequence}@example.com`,
      phone: "0170 1234567",
      vote: "JA",
      source: "SELF",
      status: "APPROVED",
      confirmedAt: subDays(NOW, 60),
      withdrawTokenHash: `withdraw-${guestSequence}`,
      withdrawTokenExpiresAt: event.date,
      ...overrides,
    },
  });
}

function findGuest(id: string) {
  return prisma.guestRegistration.findUnique({ where: { id } });
}

function createMail(overrides: Partial<Prisma.OutgoingEmailUncheckedCreateInput> = {}): Promise<OutgoingEmail> {
  return prisma.outgoingEmail.create({
    data: {
      template: "gastanmeldung-zugelassen",
      toRecipients: "erika@example.com",
      subject: "Ihre Gastanmeldung wurde zugelassen",
      textBody: "Hallo Erika Gast, Sie sind zugelassen.",
      htmlBody: "<p>Hallo Erika Gast, Sie sind zugelassen.</p>",
      status: "SENT",
      createdAt: subDays(NOW, 31),
      ...overrides,
    },
  });
}

function findMail(id: string) {
  return prisma.outgoingEmail.findUniqueOrThrow({ where: { id } });
}

describe("Aufbewahrung: unbestätigte Gastanmeldungen", () => {
  it("löscht Unbestätigte, deren 24-h-Bestätigungsfrist abgelaufen ist, und lässt laufende stehen", async () => {
    const event = await eventOn("2026-12-10");
    const expired = await createGuest(event, {
      status: "UNCONFIRMED",
      confirmedAt: null,
      withdrawTokenHash: null,
      withdrawTokenExpiresAt: null,
      confirmTokenHash: "confirm-expired",
      confirmTokenExpiresAt: new Date(NOW.getTime() - 1),
    });
    const exactlyDue = await createGuest(event, {
      status: "UNCONFIRMED",
      confirmedAt: null,
      confirmTokenHash: "confirm-exact",
      confirmTokenExpiresAt: NOW,
    });
    const running = await createGuest(event, {
      status: "UNCONFIRMED",
      confirmedAt: null,
      confirmTokenHash: "confirm-running",
      confirmTokenExpiresAt: new Date(NOW.getTime() + 60_000),
    });
    const pending = await createGuest(event, { status: "PENDING", createdAt: subDays(NOW, 5) });

    const result = await runMaintenanceCleanup(NOW);

    expect(result.deletedUnconfirmedGuestRegistrations).toBe(2);
    expect(await findGuest(expired.id)).toBeNull();
    expect(await findGuest(exactlyDue.id)).toBeNull();
    expect(await findGuest(running.id)).not.toBeNull();
    expect(await findGuest(pending.id)).not.toBeNull();
  });

  it("misst die Frist an der zuletzt neu gesetzten Ablaufzeit, nicht am Anlegezeitpunkt", async () => {
    const event = await eventOn("2026-12-10");
    const resubmitted = await createGuest(event, {
      status: "UNCONFIRMED",
      confirmedAt: null,
      createdAt: subDays(NOW, 3),
      confirmTokenHash: "confirm-resubmitted",
      confirmTokenExpiresAt: new Date(NOW.getTime() + 23 * HOUR_MS),
    });

    await runMaintenanceCleanup(NOW);

    expect(await findGuest(resubmitted.id)).not.toBeNull();
  });

  it("löscht Unbestätigte ohne Ablaufzeit erst 24 h nach der letzten Änderung", async () => {
    const event = await eventOn("2026-12-10");
    const stale = await createGuest(event, {
      status: "UNCONFIRMED",
      confirmedAt: null,
      confirmTokenExpiresAt: null,
      updatedAt: new Date(NOW.getTime() - 25 * HOUR_MS),
    });
    const fresh = await createGuest(event, { status: "UNCONFIRMED", confirmedAt: null, confirmTokenExpiresAt: null });

    await runMaintenanceCleanup(NOW);

    expect(await findGuest(stale.id)).toBeNull();
    expect(await findGuest(fresh.id)).not.toBeNull();
  });
});

describe("Aufbewahrung: 30 Tage nach dem Termin", () => {
  it("leert Kontaktdaten und Token Zugelassener, löscht Offene und Abgelehnte und lässt Admin-Gäste unberührt", async () => {
    const past = await eventOn("2026-10-20");
    const approved = await createGuest(past, { status: "APPROVED", rejectionReason: "Früher abgelehnt" });
    const pending = await createGuest(past, {
      status: "PENDING",
      confirmTokenHash: "pending-confirm",
      confirmTokenExpiresAt: subDays(NOW, 40),
    });
    const rejected = await createGuest(past, { status: "REJECTED", rejectionReason: "Voll", withdrawTokenHash: null });
    const adminGuest = await createGuest(past, {
      source: "ADMIN",
      status: "APPROVED",
      email: "admin-erfasst@example.com",
      phone: "030 123",
      withdrawTokenHash: null,
      withdrawTokenExpiresAt: null,
    });

    const result = await runMaintenanceCleanup(NOW);

    expect(result.deletedUnapprovedGuestRegistrations).toBe(2);
    expect(result.anonymizedGuestRegistrations).toBe(1);
    expect(await findGuest(rejected.id)).toBeNull();
    expect(await findGuest(pending.id)).toBeNull();
    expect(await findGuest(approved.id)).toMatchObject({
      name: approved.name,
      status: "APPROVED",
      vote: "JA",
      email: null,
      phone: null,
      rejectionReason: null,
      confirmTokenHash: null,
      confirmTokenExpiresAt: null,
      withdrawTokenHash: null,
      withdrawTokenExpiresAt: null,
    });
    expect(await findGuest(adminGuest.id)).toMatchObject({ email: "admin-erfasst@example.com", phone: "030 123" });
  });

  it("hält die Daten bis einschließlich des 30. Tages nach dem Termin", async () => {
    const boundary = await eventOn("2026-10-21", "00:00");
    const approved = await createGuest(boundary, { status: "APPROVED" });
    const rejected = await createGuest(boundary, { status: "REJECTED", rejectionReason: "Voll" });
    const pending = await createGuest(boundary, { status: "PENDING" });

    const result = await runMaintenanceCleanup(NOW);

    expect(result.anonymizedGuestRegistrations).toBe(0);
    expect(result.deletedUnapprovedGuestRegistrations).toBe(0);
    expect(await findGuest(approved.id)).toMatchObject({ email: approved.email, phone: approved.phone });
    expect(await findGuest(rejected.id)).not.toBeNull();
    expect(await findGuest(pending.id)).not.toBeNull();
  });

  it("rechnet mit dem Berliner Kalendertag, auch kurz nach Mitternacht", async () => {
    const expiredEvent = await eventOn("2026-10-20", "23:30");
    const keptEvent = await eventOn("2026-10-21", "00:30");
    const expired = await createGuest(expiredEvent);
    const kept = await createGuest(keptEvent);

    await runMaintenanceCleanup(new Date("2026-11-19T23:30:00.000Z"));

    expect(await findGuest(expired.id)).toMatchObject({ email: null, phone: null });
    expect(await findGuest(kept.id)).toMatchObject({ email: kept.email });
  });

  it("ist idempotent: ein zweiter Lauf fasst nichts mehr an", async () => {
    const past = await eventOn("2026-10-01");
    const approved = await createGuest(past);
    await createGuest(past, { status: "REJECTED", rejectionReason: "Voll" });

    await runMaintenanceCleanup(NOW);
    const afterFirstRun = await findGuest(approved.id);
    const second = await runMaintenanceCleanup(NOW);

    expect(second).toMatchObject({
      deletedUnconfirmedGuestRegistrations: 0,
      deletedUnapprovedGuestRegistrations: 0,
      anonymizedGuestRegistrations: 0,
      anonymizedGuestEmails: 0,
    });
    expect(await findGuest(approved.id)).toEqual(afterFirstRun);
  });
});

describe("Aufbewahrung: Postausgang", () => {
  it("anonymisiert versendete und endgültig fehlgeschlagene Gastanmeldungs-Mails nach 30 Tagen", async () => {
    const sent = await createMail({
      attachmentsJson: JSON.stringify([{ filename: "termin.ics", content: "QkVHSU4=" }]),
    });
    const failedAdminMail = await createMail({
      template: "gastanmeldung-admin-neu",
      toRecipients: "vorstand@example.com, kasse@example.com",
      subject: "Neue Gastanmeldung von Erika Gast",
      status: "FAILED",
      lastError: "550 Recipient address rejected: <vorstand@example.com> user unknown",
      sensitiveTokensJson: JSON.stringify(["token"]),
    });

    const result = await runMaintenanceCleanup(NOW);

    expect(result.anonymizedGuestEmails).toBe(2);
    expect(await findMail(sent.id)).toMatchObject({
      template: "gastanmeldung-zugelassen",
      status: "SENT",
      toRecipients: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
      subject: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
      textBody: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
      htmlBody: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
      attachmentsJson: PRUNED_ATTACHMENTS_MARKER,
    });
    const failed = await findMail(failedAdminMail.id);
    expect(failed).toMatchObject({
      status: "FAILED",
      toRecipients: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
      textBody: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
      attachmentsJson: null,
      sensitiveTokensJson: null,
    });
    expect(failed.lastError).toBe("SMTP-Statuscode 550");
  });

  it("lässt jüngere, laufende und fremde Mails unverändert", async () => {
    const young = await createMail({ createdAt: subDays(NOW, 29) });
    const boundary = await createMail({ createdAt: subDays(NOW, 30) });
    const running = await Promise.all(
      (["QUEUED", "PROCESSING", "RETRYING"] as OutgoingEmailStatus[]).map((status) => createMail({ status }))
    );
    const otherTemplate = await createMail({
      template: "passwort-zuruecksetzen",
      toRecipients: "mitglied@example.com",
      subject: "Passwort zurücksetzen",
      status: "FAILED",
      lastError: "550 mitglied@example.com unknown",
    });
    const untouched = [young, boundary, ...running, otherTemplate];

    const result = await runMaintenanceCleanup(NOW);

    expect(result.anonymizedGuestEmails).toBe(0);
    for (const mail of untouched) {
      expect(await findMail(mail.id)).toMatchObject({
        toRecipients: mail.toRecipients,
        subject: mail.subject,
        textBody: mail.textBody,
        htmlBody: mail.htmlBody,
        lastError: mail.lastError,
        status: mail.status,
      });
    }
  });

  it("anonymisiert jede Mail nur einmal", async () => {
    const mail = await createMail({ status: "FAILED", lastError: "timeout" });

    expect((await runMaintenanceCleanup(NOW)).anonymizedGuestEmails).toBe(1);
    const afterFirstRun = await findMail(mail.id);
    expect((await runMaintenanceCleanup(NOW)).anonymizedGuestEmails).toBe(0);
    expect(afterFirstRun.lastError).toBe(ANONYMIZED_GUEST_EMAIL_PLACEHOLDER);
    expect(await findMail(mail.id)).toEqual(afterFirstRun);
  });

  it("verteilt große Mengen auf mehrere Läufe zu je höchstens 200 Mails", async () => {
    await prisma.outgoingEmail.createMany({
      data: Array.from({ length: GUEST_EMAIL_ANONYMIZE_BATCH_SIZE + 5 }, (_, index) => ({
        template: "gastanmeldung-bestaetigen",
        toRecipients: `gast${index}@example.com`,
        subject: "Bitte bestätigen",
        textBody: "Text",
        htmlBody: "<p>Text</p>",
        attachmentsJson: index % 2 === 0 ? "[]" : null,
        status: "SENT" as const,
        createdAt: subDays(NOW, 40),
      })),
    });

    expect((await runMaintenanceCleanup(NOW)).anonymizedGuestEmails).toBe(GUEST_EMAIL_ANONYMIZE_BATCH_SIZE);
    expect((await runMaintenanceCleanup(NOW)).anonymizedGuestEmails).toBe(5);
    expect((await runMaintenanceCleanup(NOW)).anonymizedGuestEmails).toBe(0);
    expect(await prisma.outgoingEmail.count({ where: { toRecipients: { not: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER } } })).toBe(0);
    expect(await prisma.outgoingEmail.count({ where: { attachmentsJson: PRUNED_ATTACHMENTS_MARKER } })).toBe(103);
    expect(await prisma.outgoingEmail.count({ where: { attachmentsJson: null } })).toBe(102);
  });

  it("verweigert den erneuten Versand einer anonymisierten Mail", async () => {
    const mail = await createMail({ status: "FAILED", lastError: "timeout" });
    await runMaintenanceCleanup(NOW);
    loginAs(await createAdmin());

    const response = await retryOutgoingEmail(
      apiRequest("POST", `/api/admin/outgoing-emails/${mail.id}/retry`),
      routeContext({ id: mail.id })
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: expect.stringContaining("Gastanmeldung") });
    expect(await findMail(mail.id)).toMatchObject({ status: "FAILED" });
  });
});

describe("Aufbewahrung: Fehlerisolation", () => {
  it("führt die übrigen Schritte aus, wenn ein Schritt fehlschlägt, und protokolliert den Fehler", async () => {
    const past = await eventOn("2026-10-01");
    const approved = await createGuest(past);
    const mail = await createMail();
    const logErrorSpy = jest.spyOn(logger, "logError").mockImplementation(() => undefined);
    const deleteSpy = jest.spyOn(prisma.guestRegistration, "deleteMany").mockRejectedValueOnce(new Error("kaputt"));

    try {
      const result = await runMaintenanceCleanup(NOW);

      expect(result.deletedUnconfirmedGuestRegistrations).toBe(0);
      expect(result.anonymizedGuestRegistrations).toBe(1);
      expect(result.anonymizedGuestEmails).toBe(1);
      expect(await findGuest(approved.id)).toMatchObject({ email: null });
      expect(await findMail(mail.id)).toMatchObject({ toRecipients: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER });
      expect(logErrorSpy).toHaveBeenCalledWith(
        "guest_retention_step_failed",
        expect.any(String),
        expect.objectContaining({ step: "deleteUnconfirmed", error: "kaputt" })
      );
    } finally {
      deleteSpy.mockRestore();
      logErrorSpy.mockRestore();
    }
  });
});

describe("Retry-Route bei gleichzeitiger Änderung", () => {
  it("antwortet mit 409, wenn die Mail zwischen Prüfung und Einplanung anonymisiert wurde", async () => {
    const mail = await createMail({ status: "FAILED", lastError: "timeout" });
    await runMaintenanceCleanup(NOW);
    const staleSnapshot = { ...mail, toRecipients: "erika@example.com" };
    const findSpy = jest.spyOn(prisma.outgoingEmail, "findUnique").mockResolvedValueOnce(staleSnapshot as never);
    loginAs(await createAdmin());

    try {
      const response = await retryOutgoingEmail(
        apiRequest("POST", `/api/admin/outgoing-emails/${mail.id}/retry`),
        routeContext({ id: mail.id })
      );

      expect(response.status).toBe(409);
      expect(await findMail(mail.id)).toMatchObject({ status: "FAILED", toRecipients: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER });
    } finally {
      findSpy.mockRestore();
    }
  });
});

describe("Postausgang-Logs", () => {
  const previousEnv = { mode: process.env.EMAIL_DEV_MODE, method: process.env.EMAIL_DEV_LOG_METHOD };

  beforeAll(() => {
    process.env.EMAIL_DEV_MODE = "true";
    process.env.EMAIL_DEV_LOG_METHOD = "logger";
  });

  afterAll(() => {
    process.env.EMAIL_DEV_MODE = previousEnv.mode;
    process.env.EMAIL_DEV_LOG_METHOD = previousEnv.method;
  });

  it("maskiert die Empfänger in der geschriebenen Logzeile – für Gastanmeldungs- wie für andere Mails", async () => {
    const guestMail = await createMail({ status: "QUEUED", toRecipients: "erika@example.com, vorstand@verein.de" });
    const otherMail = await createMail({ template: "passwort-zuruecksetzen", status: "QUEUED", toRecipients: "mitglied@example.com" });
    // Geprüft wird die tatsächlich ausgegebene Zeile: maskiert wird zentral im Logger.
    const consoleSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);

    try {
      await processDueEmailOutboxBatch();

      const lines = consoleSpy.mock.calls.map(([line]) => String(line));
      const sentLineFor = (id: string) =>
        lines.find((line) => line.includes("[email_sent_dev_mode]") && line.includes(id));
      expect(sentLineFor(guestMail.id)).toContain('"to":"eri***a@example.com, vor***d@verein.de"');
      expect(sentLineFor(otherMail.id)).toContain('"to":"mit***d@example.com"');
      for (const address of ["erika@example.com", "vorstand@verein.de", "mitglied@example.com"]) {
        expect(lines.filter((line) => line.includes(address))).toEqual([]);
      }
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it("maskiert E-Mail-Adressen im geloggten SMTP-Fehler von Gastanmeldungs-Mails", async () => {
    const guestMail = await createMail({ status: "QUEUED", toRecipients: "erika@example.com" });
    const otherMail = await createMail({ template: "passwort-zuruecksetzen", status: "QUEUED", toRecipients: "mitglied@example.com" });
    const sendSpy = jest.spyOn(devMode, "logEmailInDevMode").mockImplementation(async (email) => {
      throw new Error(`550 5.1.1 <${email.toRecipients}>: Recipient address rejected`);
    });
    const logErrorSpy = jest.spyOn(logger, "logError").mockImplementation(() => undefined);

    try {
      await processDueEmailOutboxBatch();

      const failedLogs = logErrorSpy.mock.calls.filter(
        ([event]) => event === "email_send_failed" || event === "email_send_retry_scheduled"
      );
      const errorFor = (id: string) => failedLogs.find(([, , context]) => context?.outboxId === id)?.[2]?.error;
      expect(errorFor(guestMail.id)).toContain("<e***@example.com>");
      expect(errorFor(guestMail.id)).not.toContain("erika@example.com");
      expect(errorFor(otherMail.id)).toContain("<mitglied@example.com>");
    } finally {
      sendSpy.mockRestore();
      logErrorSpy.mockRestore();
    }
  });
});
