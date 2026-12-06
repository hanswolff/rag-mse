import type { Event, OutgoingEmail } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { POST as guestRegistrationRoute } from "@/app/api/events/[id]/gastanmeldung/route";
import {
  GET as confirmationStatusRoute,
  POST as confirmRoute,
} from "@/app/api/gastanmeldung/bestaetigen/[token]/route";
import { buildEventDateTime } from "@/lib/dates";
import { hashGuestToken } from "@/lib/guest-registration";
import { GUEST_REGISTRATION_NEUTRAL_MESSAGE } from "@/lib/guest-registration-signup";
import { parseSensitiveTokens } from "@/lib/email/redact";
import { GET as eventDetailRoute } from "@/app/api/events/[id]/route";
import { GET as eventsListRoute } from "@/app/api/events/route";
import { GET as adminRegistrationsRoute } from "@/app/api/admin/events/[id]/registrations/route";
import { apiRequest, routeContext } from "./helpers/api";
import { loginAs } from "./helpers/auth";
import { createAdmin, createEvent, createUser } from "./helpers/factories";

const ADMIN_RECIPIENTS = ["vorstand@example.com", "kassenwart@example.com"];
const GUEST_EMAIL = "erika.gast@example.com";

interface SubmitBody {
  name?: string;
  email?: string;
  phone?: string | null;
  website?: string;
  fillDurationMs?: number;
}

function submit(eventId: string, overrides: SubmitBody = {}, headers?: Record<string, string>) {
  const body = {
    name: "Erika Gast",
    email: "Erika.Gast@Example.com",
    phone: "0171 1234567",
    website: "",
    fillDurationMs: 5_000,
    ...overrides,
  };
  return guestRegistrationRoute(
    apiRequest("POST", `/api/events/${eventId}/gastanmeldung`, { body, headers }),
    routeContext({ id: eventId })
  );
}

function confirmationStatus(token: string) {
  return confirmationStatusRoute(
    apiRequest("GET", `/api/gastanmeldung/bestaetigen/${token}`),
    routeContext({ token })
  );
}

function confirm(token: string) {
  return confirmRoute(
    apiRequest("POST", `/api/gastanmeldung/bestaetigen/${token}`),
    routeContext({ token })
  );
}

function openEvent(overrides: Parameters<typeof createEvent>[0] = {}) {
  return createEvent({ guestRegistrationOpen: true, title: "Lehrgang Pistole", ...overrides });
}

function outbox(): Promise<OutgoingEmail[]> {
  return prisma.outgoingEmail.findMany({ orderBy: { createdAt: "asc" } });
}

function confirmToken(email: OutgoingEmail): string {
  const tokens = parseSensitiveTokens(email.sensitiveTokensJson);
  expect(tokens).toHaveLength(2);
  expect(email.textBody).toContain("/gastanmeldung/bestaetigen/***TOKEN_0***");
  expect(email.textBody).toContain("/gastanmeldung/zurueckziehen/***TOKEN_1***");
  return tokens[0];
}

function onlyToken(email: OutgoingEmail): string {
  const tokens = parseSensitiveTokens(email.sensitiveTokensJson);
  expect(tokens).toHaveLength(1);
  return tokens[0];
}

async function expectNeutral(response: Response) {
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({ message: GUEST_REGISTRATION_NEUTRAL_MESSAGE });
}

async function registerUnconfirmed(event: Event): Promise<string> {
  await expectNeutral(await submit(event.id));
  const [mail] = await outbox();
  await prisma.outgoingEmail.deleteMany();
  return confirmToken(mail);
}

async function registerConfirmed(event: Event): Promise<string> {
  const token = await registerUnconfirmed(event);
  expect((await confirm(token)).status).toBe(200);
  await prisma.outgoingEmail.deleteMany();
  return token;
}

function yesterday(): Date {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return date;
}

beforeEach(async () => {
  process.env.ADMIN_EMAILS = ADMIN_RECIPIENTS.join(", ");
  await prisma.outgoingEmail.deleteMany();
  await prisma.guestRegistration.deleteMany();
  await prisma.user.deleteMany({ where: { email: GUEST_EMAIL } });
});

afterAll(() => {
  delete process.env.ADMIN_EMAILS;
});

describe("Gastanmeldung: Formular (PRD Tabelle 7)", () => {
  it("legt eine neue Gastanmeldung als Unbestätigt an und verschickt den Bestätigungslink", async () => {
    const event = await openEvent();
    const before = Date.now();

    await expectNeutral(await submit(event.id));

    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration).toMatchObject({
      name: "Erika Gast",
      email: GUEST_EMAIL,
      phone: "0171 1234567",
      vote: "JA",
      source: "SELF",
      status: "UNCONFIRMED",
      confirmedAt: null,
    });
    expect(registration.withdrawTokenExpiresAt).toEqual(buildEventDateTime(event.date, event.timeFrom));
    const expiresInMs = registration.confirmTokenExpiresAt!.getTime() - before;
    expect(expiresInMs).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000);
    expect(expiresInMs).toBeLessThan(24 * 60 * 60 * 1000 + 60_000);

    const mails = await outbox();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ template: "gastanmeldung-bestaetigen", toRecipients: GUEST_EMAIL });
    const token = confirmToken(mails[0]);
    expect(hashGuestToken(token)).toBe(registration.confirmTokenHash);
    const withdrawToken = parseSensitiveTokens(mails[0].sensitiveTokensJson)[1];
    expect(hashGuestToken(withdrawToken)).toBe(registration.withdrawTokenHash);
    expect(mails[0].textBody).toContain("/gastanmeldung/bestaetigen/***TOKEN_0***");
    expect(mails[0].textBody).not.toContain(token);
    expect(mails[0].htmlBody).not.toContain(token);
    expect(mails[0].textBody).toContain("Lehrgang Pistole");
  });

  it("speichert ein leeres Telefonfeld als null", async () => {
    const event = await openEvent();

    await expectNeutral(await submit(event.id, { phone: "  " }));

    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration.phone).toBeNull();
  });

  it("erneuert bei bereits Unbestätigt Token und Frist und verschickt einen neuen Link", async () => {
    const event = await openEvent();
    const oldToken = await registerUnconfirmed(event);
    await prisma.guestRegistration.updateMany({
      where: { eventId: event.id },
      data: { confirmTokenExpiresAt: new Date(Date.now() - 60_000) },
    });

    await expectNeutral(await submit(event.id, { name: "Erika Neu", phone: "" }));

    const registrations = await prisma.guestRegistration.findMany({ where: { eventId: event.id } });
    expect(registrations).toHaveLength(1);
    expect(registrations[0]).toMatchObject({ name: "Erika Neu", phone: null, status: "UNCONFIRMED" });
    expect(registrations[0].confirmTokenExpiresAt!.getTime()).toBeGreaterThan(Date.now());

    const mails = await outbox();
    expect(mails).toHaveLength(1);
    expect(mails[0].template).toBe("gastanmeldung-bestaetigen");
    const newToken = confirmToken(mails[0]);
    expect(newToken).not.toBe(oldToken);
    expect(hashGuestToken(newToken)).toBe(registrations[0].confirmTokenHash);
    expect((await confirmationStatus(oldToken)).status).toBe(404);
  });

  it.each(["PENDING", "APPROVED"] as const)(
    "schickt bei %s „bereits angemeldet“ mit neuem Zurückziehen-Link",
    async (status) => {
      const event = await openEvent();
      await registerConfirmed(event);
      await prisma.guestRegistration.updateMany({ where: { eventId: event.id }, data: { status } });

      await expectNeutral(await submit(event.id));

      const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
      expect(registration.status).toBe(status);
      const mails = await outbox();
      expect(mails).toHaveLength(1);
      expect(mails[0]).toMatchObject({ template: "gastanmeldung-bereits-angemeldet", toRecipients: GUEST_EMAIL });
      expect(mails[0].textBody).toContain("/gastanmeldung/zurueckziehen/***TOKEN_0***");
      expect(hashGuestToken(onlyToken(mails[0]))).toBe(registration.withdrawTokenHash);
      expect(mails[0].textBody).toContain("Links zum Zurückziehen aus früheren E-Mails sind damit ungültig");
      expect(mails[0].textBody).toContain("Ihre Anmeldung bleibt bestehen");
      expect(mails[0].textBody).not.toContain("ignorieren");
      expect(registration.withdrawTokenExpiresAt).toEqual(buildEventDateTime(event.date, event.timeFrom));
    }
  );

  it("schickt bei Abgelehnt „erneute Anmeldung nicht möglich“ mit Verweis auf das Kontaktformular", async () => {
    const event = await openEvent();
    await registerConfirmed(event);
    await prisma.guestRegistration.updateMany({
      where: { eventId: event.id },
      data: { status: "REJECTED", rejectionReason: "Kurs ist voll" },
    });
    const before = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });

    await expectNeutral(await submit(event.id, { name: "Erika Anders" }));

    const after = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(after).toEqual(before);
    const mails = await outbox();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ template: "gastanmeldung-nicht-moeglich", toRecipients: GUEST_EMAIL });
    expect(mails[0].textBody).toContain("http://localhost:3000/kontakt");
    expect(mails[0].sensitiveTokensJson).toBeNull();
  });

  it("schickt bei einer E-Mail mit Benutzerkonto den Hinweis zum Einloggen und speichert nichts", async () => {
    const event = await openEvent();
    await createUser({ email: GUEST_EMAIL });

    await expectNeutral(await submit(event.id));

    expect(await prisma.guestRegistration.count()).toBe(0);
    const mails = await outbox();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ template: "gastanmeldung-konto-vorhanden", toRecipients: GUEST_EMAIL });
    expect(mails[0].textBody).toContain(`http://localhost:3000/termine/${event.id}`);
  });

  it("schickt einem admin-erfassten Gast mit gleicher E-Mail „bereits angemeldet“ ohne Zurückziehen-Link", async () => {
    const event = await openEvent();
    await prisma.guestRegistration.create({
      data: { eventId: event.id, name: "Erika Gast", vote: "VIELLEICHT", email: GUEST_EMAIL },
    });

    await expectNeutral(await submit(event.id));

    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration).toMatchObject({ source: "ADMIN", status: "APPROVED", vote: "VIELLEICHT" });
    const mails = await outbox();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ template: "gastanmeldung-bereits-eingetragen", toRecipients: GUEST_EMAIL });
    expect(mails[0].textBody).toContain("http://localhost:3000/kontakt");
    expect(mails[0].textBody).not.toMatch(/\/gastanmeldung\//);
    expect(mails[0].sensitiveTokensJson).toBeNull();
    expect(registration).toMatchObject({ withdrawTokenHash: null, withdrawTokenExpiresAt: null });
  });

  it("erlaubt dieselbe E-Mail bei verschiedenen Terminen", async () => {
    const first = await openEvent();
    const second = await openEvent();

    await expectNeutral(await submit(first.id));
    await expectNeutral(await submit(second.id));

    expect(await prisma.guestRegistration.count({ where: { email: GUEST_EMAIL } })).toBe(2);
  });
});

describe("Gastanmeldung: Spamschutz und Validierung", () => {
  it("speichert und verschickt nichts, wenn der Honeypot gefüllt ist", async () => {
    const event = await openEvent();

    await expectNeutral(await submit(event.id, { website: "https://spam.example" }));

    expect(await prisma.guestRegistration.count()).toBe(0);
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it.each([
    ["zu schnell ausgefüllt", { fillDurationMs: 500 }],
    ["ohne Ausfüllzeit", { fillDurationMs: undefined }],
  ])("speichert und verschickt nichts, wenn das Formular %s ist", async (_label, overrides) => {
    const event = await openEvent();

    await expectNeutral(await submit(event.id, overrides));

    expect(await prisma.guestRegistration.count()).toBe(0);
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it("meldet ungültige Eingaben feldgenau mit 400", async () => {
    const event = await openEvent();

    const response = await submit(event.id, { name: "", email: "keine-mail", phone: "abc" });

    expect(response.status).toBe(400);
    const payload = await response.json();
    expect(payload.fieldErrors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "name" }),
        expect.objectContaining({ field: "email" }),
        expect.objectContaining({ field: "phone" }),
      ])
    );
    expect(await prisma.guestRegistration.count()).toBe(0);
  });

  it.each([
    "x<member@example.com>",
    "(c)member@example.com",
    "a,member@example.com",
    "member@example.com;andere@example.com",
    '"member"@example.com',
    "member @example.com",
    "member@example.com:25",
  ])("lehnt die E-Mail-Sonderform %s mit 400 ab und verschickt nichts", async (email) => {
    const event = await openEvent();
    await createUser({ email: "member@example.com" });

    const response = await submit(event.id, { email });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      fieldErrors: [expect.objectContaining({ field: "email" })],
    });
    expect(await prisma.guestRegistration.count()).toBe(0);
    expect(await prisma.outgoingEmail.count()).toBe(0);
    await prisma.user.deleteMany({ where: { email: "member@example.com" } });
  });

  it("lehnt überlange E-Mail-Adressen ab", async () => {
    const event = await openEvent();

    const response = await submit(event.id, { email: `${"a".repeat(250)}@example.com` });

    expect(response.status).toBe(400);
  });

  it.each([
    ["Name mit Zeilenumbruch", { name: "Erika\nGast" }, "name"],
    ["Name mit Tabulator", { name: "Erika\tGast" }, "name"],
    ["Telefon mit Zeilenumbruch", { phone: "0171\n1234567" }, "phone"],
  ])("lehnt %s ab", async (_label, overrides, field) => {
    const event = await openEvent();

    const response = await submit(event.id, overrides);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ fieldErrors: [expect.objectContaining({ field })] });
  });

  it("erkennt Benutzerkonten unabhängig von der Groß-/Kleinschreibung", async () => {
    const event = await openEvent();
    await createUser({ email: GUEST_EMAIL });

    await expectNeutral(await submit(event.id, { email: "ERIKA.GAST@example.COM" }));

    expect(await prisma.guestRegistration.count()).toBe(0);
    const mails = await outbox();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ template: "gastanmeldung-konto-vorhanden", toRecipients: GUEST_EMAIL });
  });

  it("legt bei anderer Groß-/Kleinschreibung keine zweite Gastanmeldung an", async () => {
    const event = await openEvent();

    await expectNeutral(await submit(event.id, { email: "erika.gast@example.com" }));
    await expectNeutral(await submit(event.id, { email: "ERIKA.GAST@EXAMPLE.COM" }));

    expect(await prisma.guestRegistration.count({ where: { eventId: event.id } })).toBe(1);
    const mails = await outbox();
    expect(mails.map((mail) => mail.toRecipients)).toEqual([GUEST_EMAIL, GUEST_EMAIL]);
  });

  it("lehnt einen fremden Origin aus dem Browser ab (CSRF)", async () => {
    const event = await openEvent();

    const response = await submit(event.id, {}, {
      origin: "https://boese.example",
      "user-agent": "Mozilla/5.0",
    });

    expect(response.status).toBe(403);
    expect(await prisma.guestRegistration.count()).toBe(0);
  });

  it("begrenzt Anfragen pro IP mit 429", async () => {
    const event = await openEvent();

    for (let i = 0; i < 10; i += 1) {
      await expectNeutral(await submit(event.id, { email: `gast-${i}@example.com` }));
    }
    const blocked = await submit(event.id, { email: "gast-11@example.com" });

    expect(blocked.status).toBe(429);
    expect(await prisma.guestRegistration.count()).toBe(10);
  });

  it("verschickt pro Ziel-E-Mail höchstens fünf Mails pro Stunde, antwortet aber weiter neutral", async () => {
    const event = await openEvent();

    for (let i = 0; i < 5; i += 1) {
      await expectNeutral(await submit(event.id));
    }
    await expectNeutral(await submit(event.id));

    expect(await prisma.outgoingEmail.count()).toBe(5);
  });
});

describe("Gastanmeldung: geschlossene Termine", () => {
  it("antwortet 409, wenn der Schalter aus ist", async () => {
    const event = await createEvent({ guestRegistrationOpen: false });

    const response = await submit(event.id);

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: "Die Gastanmeldung für diesen Termin ist geschlossen.",
    });
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it("antwortet 409, wenn der Termin bereits begonnen hat", async () => {
    const event = await openEvent({ date: yesterday() });

    expect((await submit(event.id)).status).toBe(409);
    expect(await prisma.guestRegistration.count()).toBe(0);
  });

  it("schließt am Termintag genau mit Beginn (timeFrom)", async () => {
    const event = await openEvent({ date: new Date(2027, 0, 15), timeFrom: "10:00" });
    jest.useFakeTimers({ now: new Date(2027, 0, 15, 9, 59), doNotFake: ["nextTick", "setImmediate"] });
    try {
      await expectNeutral(await submit(event.id));
      jest.setSystemTime(new Date(2027, 0, 15, 10, 0));
      expect((await submit(event.id, { email: "spaet@example.com" })).status).toBe(409);
    } finally {
      jest.useRealTimers();
    }
    expect(await prisma.guestRegistration.count({ where: { eventId: event.id } })).toBe(1);
  });

  it.each(["MEMBER", "HIDDEN"] as const)("behandelt %s-Termine wie nicht vorhanden", async (visibility) => {
    const event = await openEvent({ visibility });

    expect((await submit(event.id)).status).toBe(404);
    expect(await prisma.guestRegistration.count()).toBe(0);
  });

  it("antwortet 404 für unbekannte Termine", async () => {
    expect((await submit("gibt-es-nicht")).status).toBe(404);
  });
});

describe("Gastanmeldung: Bestätigung per Link", () => {
  it("zeigt per GET nur den Termin und bestätigt nichts", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);

    const response = await confirmationStatus(token);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      name: "Erika Gast",
      event: { title: "Lehrgang Pistole", timeFrom: "10:00", timeTo: "12:00", location: event.location },
    });
    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration.status).toBe("UNCONFIRMED");
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it("setzt per POST Offen, erzeugt den Zurückziehen-Token und benachrichtigt Gast und Admins", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);

    const response = await confirm(token);

    expect(response.status).toBe(200);
    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration.status).toBe("PENDING");
    expect(registration.confirmedAt).not.toBeNull();
    expect(registration.withdrawTokenExpiresAt).toEqual(buildEventDateTime(event.date, event.timeFrom));

    const mails = await outbox();
    expect(mails.map((mail) => mail.template).sort()).toEqual([
      "gastanmeldung-admin-neu",
      "gastanmeldung-eingegangen",
    ]);
    const guestMail = mails.find((mail) => mail.template === "gastanmeldung-eingegangen")!;
    expect(guestMail.toRecipients).toBe(GUEST_EMAIL);
    expect(guestMail.textBody).toContain("/gastanmeldung/zurueckziehen/***TOKEN_0***");
    expect(hashGuestToken(onlyToken(guestMail))).toBe(registration.withdrawTokenHash);

    const adminMail = mails.find((mail) => mail.template === "gastanmeldung-admin-neu")!;
    expect(adminMail.toRecipients).toBe(ADMIN_RECIPIENTS.join(", "));
    expect(adminMail.textBody).toContain("http://localhost:3000/admin/gastanmeldungen");
    expect(adminMail.textBody).toContain(GUEST_EMAIL);
    expect(adminMail.textBody).toContain("0171 1234567");
  });

  it("wirkt nur einmal: ein zweiter POST bestätigt nicht erneut und verschickt nichts", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);
    expect((await confirm(token)).status).toBe(200);
    await prisma.outgoingEmail.deleteMany();

    const second = await confirm(token);

    expect(second.status).toBe(404);
    await expect(second.json()).resolves.toEqual({ error: "Dieser Link ist ungültig oder wurde bereits verwendet." });
    expect(await prisma.outgoingEmail.count()).toBe(0);
    expect((await confirmationStatus(token)).status).toBe(404);
    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration).toMatchObject({ status: "PENDING", confirmTokenHash: null, confirmTokenExpiresAt: null });
  });

  it("bestätigt bei zwei gleichzeitigen POSTs genau einmal", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);

    const responses = await Promise.all([confirm(token), confirm(token)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 404]);
    expect(await prisma.outgoingEmail.count({ where: { template: "gastanmeldung-eingegangen" } })).toBe(1);
  });

  it("lehnt den Bestätigungs-POST mit fremdem Origin aus dem Browser ab (CSRF)", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);

    const response = await confirmRoute(
      apiRequest("POST", `/api/gastanmeldung/bestaetigen/${token}`, {
        headers: { origin: "https://boese.example", "user-agent": "Mozilla/5.0" },
      }),
      routeContext({ token })
    );

    expect(response.status).toBe(403);
    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration.status).toBe("UNCONFIRMED");
  });

  it("bestätigt nicht mehr, wenn der Termin inzwischen begonnen hat", async () => {
    const event = await openEvent({ date: new Date(2027, 0, 15), timeFrom: "10:00" });
    jest.useFakeTimers({ now: new Date(2027, 0, 15, 8, 0), doNotFake: ["nextTick", "setImmediate"] });
    try {
      const token = await registerUnconfirmed(event);
      jest.setSystemTime(new Date(2027, 0, 15, 10, 1));

      expect((await confirm(token)).status).toBe(409);
    } finally {
      jest.useRealTimers();
    }
    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration.status).toBe("UNCONFIRMED");
  });

  it("bestätigt nicht mehr, wenn der Termin nicht mehr öffentlich ist", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);
    await prisma.event.update({ where: { id: event.id }, data: { visibility: "MEMBER" } });

    expect((await confirm(token)).status).toBe(409);
  });

  it("lehnt abgelaufene Token mit 410 ab", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);
    await prisma.guestRegistration.updateMany({
      where: { eventId: event.id },
      data: { confirmTokenExpiresAt: new Date(Date.now() - 1_000) },
    });

    expect((await confirmationStatus(token)).status).toBe(410);
    expect((await confirm(token)).status).toBe(410);

    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration.status).toBe("UNCONFIRMED");
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it("lehnt die Bestätigung nach Ablauf der 24 Stunden bei fixierter Systemzeit ab", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);

    jest.useFakeTimers({ now: Date.now() + 24 * 60 * 60 * 1000 + 1_000, doNotFake: ["nextTick", "setImmediate"] });
    try {
      expect((await confirm(token)).status).toBe(410);
    } finally {
      jest.useRealTimers();
    }
  });

  it("lehnt unbekannte Token mit 404 ab", async () => {
    expect((await confirmationStatus("unbekannterToken")).status).toBe(404);
    expect((await confirm("unbekannterToken")).status).toBe(404);
  });

  it("bestätigt nicht mehr, wenn die Gastanmeldung inzwischen geschlossen wurde", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);
    await prisma.event.update({ where: { id: event.id }, data: { guestRegistrationOpen: false } });

    const response = await confirm(token);

    expect(response.status).toBe(409);
    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration.status).toBe("UNCONFIRMED");
  });

  it("bestätigt auch ohne konfigurierte Admin-Empfänger und benachrichtigt dann nur den Gast", async () => {
    const event = await openEvent();
    const token = await registerUnconfirmed(event);
    delete process.env.ADMIN_EMAILS;

    expect((await confirm(token)).status).toBe(200);

    const mails = await outbox();
    expect(mails.map((mail) => mail.template)).toEqual(["gastanmeldung-eingegangen"]);
  });
});

describe("Gastanmeldung: Termin-API und Belegung", () => {
  beforeEach(async () => {
    await prisma.event.deleteMany();
  });

  function eventDetail(eventId: string) {
    return eventDetailRoute(apiRequest("GET", `/api/events/${eventId}`), routeContext({ id: eventId }));
  }

  it.each([
    ["open", { guestRegistrationOpen: true }],
    ["closed", { guestRegistrationOpen: true, date: yesterday() }],
    [null, { guestRegistrationOpen: false }],
  ] as const)("liefert anonym guestRegistration = %s", async (expected, overrides) => {
    const event = await createEvent(overrides);

    const response = await eventDetail(event.id);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ guestRegistration: expected });
  });

  async function eventWithAllGuestStates(): Promise<Event> {
    const event = await openEvent();
    await prisma.guestRegistration.createMany({
      data: [
        { eventId: event.id, name: "Admin Gast", vote: "JA" },
        { eventId: event.id, name: "Unbestaetigt", vote: "JA", source: "SELF", status: "UNCONFIRMED", email: "u@example.com" },
        { eventId: event.id, name: "Offen", vote: "JA", source: "SELF", status: "PENDING", email: "o@example.com" },
        { eventId: event.id, name: "Abgelehnt", vote: "JA", source: "SELF", status: "REJECTED", email: "a@example.com" },
        { eventId: event.id, name: "Zugelassen", vote: "JA", source: "SELF", status: "APPROVED", email: "z@example.com" },
      ],
    });
    return event;
  }

  it("zählt für Mitglieder nur zugelassene Gäste in der Belegung", async () => {
    const event = await eventWithAllGuestStates();
    loginAs(await createUser());

    const detail = await (await eventDetail(event.id)).json();
    expect(detail.voteCounts).toEqual({ JA: 2, NEIN: 0, VIELLEICHT: 0 });

    const list = await (await eventsListRoute(apiRequest("GET", "/api/events"))).json();
    const listed = list.events.find((entry: { id: string }) => entry.id === event.id);
    expect(listed.voteCounts).toEqual({ JA: 2, NEIN: 0, VIELLEICHT: 0 });
  });

  it("zeigt Administratoren in der Teilnehmerliste nur zugelassene Gäste, in der Admin-Ansicht alle", async () => {
    const event = await eventWithAllGuestStates();
    loginAs(await createAdmin());

    const detail = await (await eventDetail(event.id)).json();
    const guestNames = detail.votes
      .map((vote: { user: { name: string } }) => vote.user.name)
      .filter((name: string) => name.endsWith("(Gast)"))
      .sort();
    expect(guestNames).toEqual(["Admin Gast (Gast)", "Zugelassen (Gast)"]);

    const registrations = await (
      await adminRegistrationsRoute(
        apiRequest("GET", `/api/admin/events/${event.id}/registrations`),
        routeContext({ id: event.id })
      )
    ).json();
    expect(registrations.guests.map((guest: { name: string }) => guest.name)).toEqual([
      "Abgelehnt",
      "Admin Gast",
      "Offen",
      "Unbestaetigt",
      "Zugelassen",
    ]);
    expect(registrations.pendingGuestCount).toBe(1);
  });
});
