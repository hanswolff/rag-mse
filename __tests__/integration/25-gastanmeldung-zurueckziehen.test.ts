import type { Event, GuestRegistration, OutgoingEmail, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { POST as guestRegistrationRoute } from "@/app/api/events/[id]/gastanmeldung/route";
import { POST as confirmRoute } from "@/app/api/gastanmeldung/bestaetigen/[token]/route";
import {
  GET as withdrawalStatusRoute,
  POST as withdrawRoute,
} from "@/app/api/gastanmeldung/zurueckziehen/[token]/route";
import { PATCH as decideRoute } from "@/app/api/admin/gastanmeldungen/[id]/route";
import { generateGuestToken, getGuestWithdrawExpiryDate, hashGuestToken } from "@/lib/guest-registration";
import { parseSensitiveTokens } from "@/lib/email/redact";
import { apiRequest, routeContext } from "./helpers/api";
import { loginAs, logout } from "./helpers/auth";
import { createAdmin, createEvent } from "./helpers/factories";

const ADMIN_RECIPIENTS = ["vorstand@example.com", "kassenwart@example.com"];
const GUEST_EMAIL = "erika.gast@example.com";
const INVALID_LINK = { error: "Dieser Link ist ungültig oder abgelaufen." };
const WITHDRAW_LINK = /\/gastanmeldung\/zurueckziehen\/\*\*\*TOKEN_(\d+)\*\*\*/;
const CONFIRM_LINK = /\/gastanmeldung\/bestaetigen\/\*\*\*TOKEN_(\d+)\*\*\*/;

function withdrawalStatus(token: string) {
  return withdrawalStatusRoute(
    apiRequest("GET", `/api/gastanmeldung/zurueckziehen/${token}`),
    routeContext({ token })
  );
}

function withdraw(token: string, headers?: Record<string, string>) {
  return withdrawRoute(
    apiRequest("POST", `/api/gastanmeldung/zurueckziehen/${token}`, { headers }),
    routeContext({ token })
  );
}

function submit(eventId: string) {
  return guestRegistrationRoute(
    apiRequest("POST", `/api/events/${eventId}/gastanmeldung`, {
      body: { name: "Erika Gast", email: GUEST_EMAIL, phone: "0171 1234567", website: "", fillDurationMs: 5_000 },
    }),
    routeContext({ id: eventId })
  );
}

function confirm(token: string) {
  return confirmRoute(apiRequest("POST", `/api/gastanmeldung/bestaetigen/${token}`), routeContext({ token }));
}

function decide(id: string, body: unknown) {
  return decideRoute(apiRequest("PATCH", `/api/admin/gastanmeldungen/${id}`, { body }), routeContext({ id }));
}

function outbox(): Promise<OutgoingEmail[]> {
  return prisma.outgoingEmail.findMany({ orderBy: { createdAt: "asc" } });
}

function linkToken(mail: OutgoingEmail, pattern: RegExp): string {
  const match = mail.textBody.match(pattern);
  expect(match).not.toBeNull();
  return parseSensitiveTokens(mail.sensitiveTokensJson)[Number(match![1])];
}

async function takeSingleMail(template: string): Promise<OutgoingEmail> {
  const mails = await outbox();
  expect(mails.map((mail) => mail.template)).toEqual([template]);
  await prisma.outgoingEmail.deleteMany();
  return mails[0];
}

function guestEvent(overrides: Parameters<typeof createEvent>[0] = {}): Promise<Event> {
  return createEvent({ guestRegistrationOpen: true, title: "Lehrgang Pistole", ...overrides });
}

async function createGuest(
  event: Event,
  overrides: Partial<Prisma.GuestRegistrationUncheckedCreateInput> = {}
): Promise<{ guest: GuestRegistration; token: string }> {
  const token = generateGuestToken();
  const guest = await prisma.guestRegistration.create({
    data: {
      eventId: event.id,
      name: "Erika Gast",
      email: GUEST_EMAIL,
      phone: "0171 1234567",
      vote: "JA",
      source: "SELF",
      status: "PENDING",
      confirmedAt: new Date(),
      withdrawTokenHash: hashGuestToken(token),
      withdrawTokenExpiresAt: getGuestWithdrawExpiryDate(event),
      ...overrides,
    },
  });
  return { guest, token };
}

async function registerUnconfirmed(event: Event): Promise<{ confirmToken: string; withdrawToken: string }> {
  expect((await submit(event.id)).status).toBe(200);
  const mail = await takeSingleMail("gastanmeldung-bestaetigen");
  return { confirmToken: linkToken(mail, CONFIRM_LINK), withdrawToken: linkToken(mail, WITHDRAW_LINK) };
}

async function registerPending(event: Event): Promise<string> {
  const { confirmToken } = await registerUnconfirmed(event);
  expect((await confirm(confirmToken)).status).toBe(200);
  const mails = await outbox();
  await prisma.outgoingEmail.deleteMany();
  return linkToken(mails.find((mail) => mail.template === "gastanmeldung-eingegangen")!, WITHDRAW_LINK);
}

async function approve(event: Event): Promise<string> {
  const guest = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
  loginAs(await createAdmin());
  expect((await decide(guest.id, { decision: "APPROVED" })).status).toBe(200);
  logout();
  return linkToken(await takeSingleMail("gastanmeldung-zugelassen"), WITHDRAW_LINK);
}

async function expectInvalid(response: Response) {
  expect(response.status).toBe(404);
  await expect(response.json()).resolves.toEqual(INVALID_LINK);
}

function guestCount(event: Event): Promise<number> {
  return prisma.guestRegistration.count({ where: { eventId: event.id } });
}

beforeEach(async () => {
  process.env.ADMIN_EMAILS = ADMIN_RECIPIENTS.join(", ");
  await prisma.outgoingEmail.deleteMany();
  await prisma.guestRegistration.deleteMany();
  logout();
});

afterAll(() => {
  delete process.env.ADMIN_EMAILS;
});

describe("Gastanmeldung zurückziehen: Status per GET", () => {
  it("zeigt nur den Namen und den Termin und bewirkt nichts", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event);

    for (let i = 0; i < 2; i++) {
      const response = await withdrawalStatus(token);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      await expect(response.json()).resolves.toEqual({
        name: "Erika Gast",
        event: {
          title: "Lehrgang Pistole",
          date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
          timeFrom: "10:00",
          timeTo: "12:00",
          location: event.location,
        },
      });
    }

    expect(await guestCount(event)).toBe(1);
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it("antwortet bei unbekanntem Token neutral mit „ungültig oder abgelaufen“", async () => {
    await expectInvalid(await withdrawalStatus(generateGuestToken()));
    await expectInvalid(await withdraw(generateGuestToken()));
  });
});

describe("Gastanmeldung zurückziehen: Zustände", () => {
  it("zieht eine unbestätigte Gastanmeldung über den Link aus der Bestätigungsmail zurück", async () => {
    const event = await guestEvent();
    const { confirmToken, withdrawToken } = await registerUnconfirmed(event);

    const response = await withdraw(withdrawToken);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      message: "Ihre Anmeldung wurde zurückgezogen. Sie erhalten eine Bestätigung per E-Mail.",
    });
    expect(await guestCount(event)).toBe(0);
    const mail = await takeSingleMail("gastanmeldung-zurueckgezogen");
    expect(mail.toRecipients).toBe(GUEST_EMAIL);
    expect((await confirm(confirmToken)).status).toBe(404);
  });

  it("zieht eine offene Gastanmeldung zurück, ohne die Admins zu benachrichtigen", async () => {
    const event = await guestEvent();
    const token = await registerPending(event);

    expect((await withdraw(token)).status).toBe(200);

    expect(await guestCount(event)).toBe(0);
    const mail = await takeSingleMail("gastanmeldung-zurueckgezogen");
    expect(mail.toRecipients).toBe(GUEST_EMAIL);
    expect(mail.subject).toContain("Ihre Anmeldung wurde zurückgezogen");
    expect(mail.textBody).toContain("Hallo Erika Gast");
    expect(mail.textBody).toContain("Lehrgang Pistole");
    expect(mail.textBody).toContain(`Ort: ${event.location}`);
    expect(mail.textBody).toContain(`http://localhost:3000/termine/${event.id}`);
    expect(mail.textBody).not.toMatch(/\/gastanmeldung\//);
    expect(mail.htmlBody).not.toMatch(/\/gastanmeldung\//);
    expect(mail.sensitiveTokensJson).toBeNull();
  });

  it("benachrichtigt bei einer zugelassenen Gastanmeldung zusätzlich die Admin-Empfängerliste", async () => {
    const event = await guestEvent();
    await registerPending(event);
    const token = await approve(event);

    expect((await withdraw(token)).status).toBe(200);

    expect(await guestCount(event)).toBe(0);
    const mails = await outbox();
    expect(mails.map((mail) => mail.template).sort()).toEqual([
      "gastanmeldung-admin-zurueckgezogen",
      "gastanmeldung-zurueckgezogen",
    ]);
    const adminMail = mails.find((mail) => mail.template === "gastanmeldung-admin-zurueckgezogen")!;
    expect(adminMail.toRecipients).toBe(ADMIN_RECIPIENTS.join(", "));
    expect(adminMail.subject).toContain("Erika Gast");
    expect(adminMail.textBody).toContain("Lehrgang Pistole");
    expect(adminMail.textBody).toContain(GUEST_EMAIL);
    expect(adminMail.textBody).toContain(`http://localhost:3000/termine/${event.id}`);
    expect(adminMail.textBody).toContain("http://localhost:3000/admin/gastanmeldungen");
    for (const mail of mails) {
      expect(mail.sensitiveTokensJson).toBeNull();
      expect(mail.textBody).not.toContain(token);
      expect(mail.htmlBody).not.toContain(token);
    }
  });

  it("zieht eine zugelassene Gastanmeldung auch ohne Admin-Empfängerliste zurück", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event, { status: "APPROVED", decidedAt: new Date() });
    delete process.env.ADMIN_EMAILS;
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      expect((await withdraw(token)).status).toBe(200);
      expect(errorSpy.mock.calls.flat().join(" ")).toContain("guest_registration_withdrawal_admin_notification_skipped");
    } finally {
      errorSpy.mockRestore();
    }

    expect(await guestCount(event)).toBe(0);
    await takeSingleMail("gastanmeldung-zurueckgezogen");
  });

  it("behandelt den Link einer abgelehnten Gastanmeldung als ungültig", async () => {
    const event = await guestEvent();
    await registerPending(event);
    const token = await approve(event);
    const guest = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    loginAs(await createAdmin());
    expect((await decide(guest.id, { decision: "REJECTED", reason: "Kurs ist voll" })).status).toBe(200);
    logout();
    await prisma.outgoingEmail.deleteMany();

    await expectInvalid(await withdrawalStatus(token));
    await expectInvalid(await withdraw(token));

    expect(await guestCount(event)).toBe(1);
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it("behandelt auch einen verbliebenen Token einer abgelehnten Gastanmeldung als ungültig", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event, { status: "REJECTED", rejectionReason: "Kurs ist voll" });

    await expectInvalid(await withdrawalStatus(token));
    await expectInvalid(await withdraw(token));
    expect(await guestCount(event)).toBe(1);
  });

  it("zieht admin-erfasste Gäste nicht über einen Token zurück", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event, { source: "ADMIN", status: "APPROVED", confirmedAt: null });

    await expectInvalid(await withdrawalStatus(token));
    await expectInvalid(await withdraw(token));
    expect(await guestCount(event)).toBe(1);
  });

  it("erlaubt danach eine Neuanmeldung mit derselben E-Mail", async () => {
    const event = await guestEvent();
    const token = await registerPending(event);
    expect((await withdraw(token)).status).toBe(200);
    await prisma.outgoingEmail.deleteMany();

    expect((await submit(event.id)).status).toBe(200);

    const registration = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    expect(registration).toMatchObject({ email: GUEST_EMAIL, status: "UNCONFIRMED" });
    await takeSingleMail("gastanmeldung-bestaetigen");
  });
});

describe("Gastanmeldung zurückziehen: Gültigkeit des Tokens", () => {
  it("gilt nur bis Terminbeginn (heute 10:00 Europe/Berlin)", async () => {
    const day = new Date("2027-03-10T00:00:00+01:00");
    jest.useFakeTimers({ now: new Date("2027-03-10T09:59:59+01:00"), doNotFake: ["nextTick", "setImmediate"] });
    try {
      const event = await guestEvent({ date: day, timeFrom: "10:00" });
      const early = await createGuest(event);
      const late = await createGuest(event, { email: "spaet@example.com" });

      expect((await withdrawalStatus(early.token)).status).toBe(200);
      expect((await withdraw(early.token)).status).toBe(200);

      jest.setSystemTime(new Date("2027-03-10T10:00:00+01:00"));
      await expectInvalid(await withdrawalStatus(late.token));
      await expectInvalid(await withdraw(late.token));
      expect(await prisma.guestRegistration.findUnique({ where: { id: late.guest.id } })).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("richtet sich nach dem aktuellen Terminbeginn, auch wenn der Termin vorverlegt wurde", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    await prisma.event.update({ where: { id: event.id }, data: { date: yesterday } });

    await expectInvalid(await withdraw(token));
    expect(await guestCount(event)).toBe(1);
  });

  it("bleibt gültig, wenn der Termin nach hinten verschoben wurde", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event, { withdrawTokenExpiresAt: new Date(Date.now() - 60_000) });
    const later = new Date(event.date);
    later.setDate(later.getDate() + 7);
    await prisma.event.update({ where: { id: event.id }, data: { date: later } });

    expect((await withdrawalStatus(token)).status).toBe(200);
    expect((await withdraw(token)).status).toBe(200);
    expect(await guestCount(event)).toBe(0);
  });

  it("macht bei erneuter Anmeldung im Zustand Unbestätigt den alten Link ungültig", async () => {
    const event = await guestEvent();
    const first = await registerUnconfirmed(event);
    const second = await registerUnconfirmed(event);

    expect(second.withdrawToken).not.toBe(first.withdrawToken);
    await expectInvalid(await withdrawalStatus(first.withdrawToken));
    await expectInvalid(await withdraw(first.withdrawToken));
    expect(await guestCount(event)).toBe(1);
    expect((await withdraw(second.withdrawToken)).status).toBe(200);
    expect(await guestCount(event)).toBe(0);
  });

  it("gilt nach Zulassen, Ablehnen, erneutem Zulassen und erneutem Ablehnen nicht mehr", async () => {
    const event = await guestEvent();
    await registerPending(event);
    const guest = await prisma.guestRegistration.findFirstOrThrow({ where: { eventId: event.id } });
    loginAs(await createAdmin());

    const tokens: string[] = [];
    for (const step of ["APPROVED", "REJECTED", "APPROVED", "REJECTED"] as const) {
      const body = step === "REJECTED" ? { decision: step, reason: "Kurs ist voll" } : { decision: step };
      expect((await decide(guest.id, body)).status).toBe(200);
      const [mail] = await outbox();
      await prisma.outgoingEmail.deleteMany();
      if (step === "APPROVED") {
        tokens.push(linkToken(mail, WITHDRAW_LINK));
        expect((await withdrawalStatus(tokens[tokens.length - 1])).status).toBe(200);
      } else {
        expect(mail.textBody).not.toMatch(/\/gastanmeldung\/zurueckziehen\//);
      }
    }
    logout();

    expect(tokens).toHaveLength(2);
    expect(tokens[0]).not.toBe(tokens[1]);
    for (const token of tokens) {
      await expectInvalid(await withdrawalStatus(token));
      await expectInvalid(await withdraw(token));
    }
    expect(await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } })).toMatchObject({
      status: "REJECTED",
      withdrawTokenHash: null,
    });
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it("lässt nach erneuter Anmeldung nur den zuletzt verschickten Link gelten", async () => {
    const event = await guestEvent();
    const oldToken = await registerPending(event);

    expect((await submit(event.id)).status).toBe(200);
    const newToken = linkToken(await takeSingleMail("gastanmeldung-bereits-angemeldet"), WITHDRAW_LINK);

    await expectInvalid(await withdrawalStatus(oldToken));
    await expectInvalid(await withdraw(oldToken));
    expect(await guestCount(event)).toBe(1);
    expect((await withdraw(newToken)).status).toBe(200);
    expect(await guestCount(event)).toBe(0);
  });

  it("macht den Link aus der Bestätigungsmail mit der Eingangsbestätigung ungültig", async () => {
    const event = await guestEvent();
    const { confirmToken, withdrawToken } = await registerUnconfirmed(event);
    expect((await confirm(confirmToken)).status).toBe(200);

    await expectInvalid(await withdraw(withdrawToken));
    expect(await guestCount(event)).toBe(1);
  });

  it("macht frühere Links mit der Zulassung ungültig", async () => {
    const event = await guestEvent();
    const pendingToken = await registerPending(event);
    const approvedToken = await approve(event);

    await expectInvalid(await withdraw(pendingToken));
    expect((await withdraw(approvedToken)).status).toBe(200);
  });
});

describe("Gastanmeldung zurückziehen: Robustheit", () => {
  it("wirkt nur einmal: ein zweiter POST ist ungültig und verschickt nichts", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event, { status: "APPROVED" });
    expect((await withdraw(token)).status).toBe(200);
    await prisma.outgoingEmail.deleteMany();

    await expectInvalid(await withdraw(token));
    await expectInvalid(await withdrawalStatus(token));
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it("zieht bei zwei gleichzeitigen POSTs genau einmal zurück", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event, { status: "APPROVED" });

    const responses = await Promise.all([withdraw(token), withdraw(token)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 404]);
    expect(await guestCount(event)).toBe(0);
    expect(await prisma.outgoingEmail.count({ where: { template: "gastanmeldung-zurueckgezogen" } })).toBe(1);
    expect(await prisma.outgoingEmail.count({ where: { template: "gastanmeldung-admin-zurueckgezogen" } })).toBe(1);
  });

  it("begrenzt wiederholte POSTs auf denselben Token mit 429", async () => {
    const token = generateGuestToken();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await withdraw(token)).status);
    }

    expect(statuses[0]).toBe(404);
    expect(statuses).toContain(429);
    expect(statuses.slice(statuses.indexOf(429))).toEqual(statuses.slice(statuses.indexOf(429)).map(() => 429));
  });

  it("lehnt den POST mit fremdem Origin aus dem Browser ab (CSRF)", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event);

    const response = await withdraw(token, { origin: "https://boese.example", "user-agent": "Mozilla/5.0" });

    expect(response.status).toBe(403);
    expect(await guestCount(event)).toBe(1);
    expect(await prisma.outgoingEmail.count()).toBe(0);
  });

  it("akzeptiert den POST mit eigenem Origin aus dem Browser", async () => {
    const event = await guestEvent();
    const { token } = await createGuest(event);

    const response = await withdraw(token, { origin: "http://localhost:3000", "user-agent": "Mozilla/5.0" });

    expect(response.status).toBe(200);
    expect(await guestCount(event)).toBe(0);
  });
});
