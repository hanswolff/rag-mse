import type { Event, GuestRegistration, OutgoingEmail, Prisma, User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { GET as listRoute } from "@/app/api/admin/gastanmeldungen/route";
import { GET as countRoute } from "@/app/api/admin/gastanmeldungen/anzahl/route";
import { DELETE as deleteRoute, PATCH as decideRoute } from "@/app/api/admin/gastanmeldungen/[id]/route";
import {
  DELETE as adminRegistrationsDeleteRoute,
  GET as adminRegistrationsRoute,
  POST as adminRegistrationsPostRoute,
} from "@/app/api/admin/events/[id]/registrations/route";
import { GET as adminEventsRoute } from "@/app/api/admin/events/route";
import { GET as eventDetailRoute } from "@/app/api/events/[id]/route";
import { GET as eventsListRoute } from "@/app/api/events/route";
import { hashGuestToken } from "@/lib/guest-registration";
import { confirmGuestRegistration } from "@/lib/guest-registration-signup";
import { parseSensitiveTokens } from "@/lib/email/redact";
import { parseStoredAttachments } from "@/lib/email/utils";
import { apiRequest, routeContext } from "./helpers/api";
import { loginAs, logout } from "./helpers/auth";
import { createAdmin, createAuditor, createEvent, createSiteAdministrator, createUser } from "./helpers/factories";

let sequence = 0;

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

function createGuestEvent(overrides: Parameters<typeof createEvent>[0] = {}): Promise<Event> {
  return createEvent({
    guestRegistrationOpen: true,
    title: "Lehrgang Pistole",
    cost: "15 € für Gäste",
    capacity: 10,
    ...overrides,
  });
}

function createGuest(
  event: Event,
  overrides: Partial<Prisma.GuestRegistrationUncheckedCreateInput> = {}
): Promise<GuestRegistration> {
  sequence += 1;
  return prisma.guestRegistration.create({
    data: {
      eventId: event.id,
      name: `Gast ${sequence}`,
      email: `gast-${sequence}@example.com`,
      phone: "0171 1234567",
      vote: "JA",
      source: "SELF",
      status: "PENDING",
      confirmedAt: new Date(),
      ...overrides,
    },
  });
}

function decide(id: string, body: unknown, headers?: Record<string, string>) {
  return decideRoute(
    apiRequest("PATCH", `/api/admin/gastanmeldungen/${id}`, { body, headers }),
    routeContext({ id })
  );
}

function remove(id: string) {
  return deleteRoute(apiRequest("DELETE", `/api/admin/gastanmeldungen/${id}`), routeContext({ id }));
}

function list(query = "") {
  return listRoute(apiRequest("GET", `/api/admin/gastanmeldungen${query}`));
}

function pendingCount() {
  return countRoute();
}

function adminRegistrations(eventId: string) {
  return adminRegistrationsRoute(
    apiRequest("GET", `/api/admin/events/${eventId}/registrations`),
    routeContext({ id: eventId })
  );
}

function eventDetail(eventId: string) {
  return eventDetailRoute(apiRequest("GET", `/api/events/${eventId}`), routeContext({ id: eventId }));
}

function outbox(): Promise<OutgoingEmail[]> {
  return prisma.outgoingEmail.findMany({ orderBy: { createdAt: "asc" } });
}

let admin: User;

beforeEach(async () => {
  await prisma.outgoingEmail.deleteMany();
  await prisma.guestRegistration.deleteMany();
  await prisma.event.deleteMany();
  admin = await createAdmin({ name: "Anna Admin" });
  loginAs(admin);
});

describe("Gastanmeldung prüfen: Zulassen", () => {
  it("setzt Zugelassen, merkt Entscheider und Zeitpunkt und verschickt Termindaten, .ics und Zurückziehen-Link", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event, { name: "Erika Gast", email: "erika@example.com" });

    const response = await decide(guest.id, { decision: "APPROVED" });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "APPROVED", changed: true });

    const stored = await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } });
    expect(stored).toMatchObject({ status: "APPROVED", decidedById: admin.id, rejectionReason: null });
    expect(stored.decidedAt).toBeInstanceOf(Date);

    const mails = await outbox();
    expect(mails).toHaveLength(1);
    const [mail] = mails;
    expect(mail).toMatchObject({ template: "gastanmeldung-zugelassen", toRecipients: "erika@example.com" });
    expect(mail.textBody).toContain("Hallo Erika Gast");
    expect(mail.textBody).toContain("Lehrgang Pistole");
    expect(mail.textBody).toContain("Uhrzeit: 10:00 - 12:00");
    expect(mail.textBody).toContain(`Ort: ${event.location}`);
    expect(mail.textBody).toContain("Kosten: 15 € für Gäste");
    expect(mail.textBody).toContain(`/termine/${event.id}`);
    expect(mail.textBody).toContain("/gastanmeldung/zurueckziehen/***TOKEN_0***");

    const [token] = parseSensitiveTokens(mail.sensitiveTokensJson);
    expect(hashGuestToken(token)).toBe(stored.withdrawTokenHash);
    expect(stored.withdrawTokenExpiresAt).toBeInstanceOf(Date);

    const [attachment] = parseStoredAttachments(mail.attachmentsJson);
    expect(attachment.filename).toMatch(/\.ics$/);
    expect(attachment.contentType).toContain("text/calendar");
    expect(attachment.content).toContain("SUMMARY:Lehrgang Pistole");
    expect(attachment.content).toContain(`UID:event-${event.id}@rag-mse`);
  });

  it("ist bei gleicher Entscheidung idempotent und verschickt keine zweite Mail", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);

    await decide(guest.id, { decision: "APPROVED" });
    const first = await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } });
    const response = await decide(guest.id, { decision: "APPROVED" });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "APPROVED", changed: false });
    expect(await outbox()).toHaveLength(1);
    const second = await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } });
    expect(second.decidedAt).toEqual(first.decidedAt);
    expect(second.withdrawTokenHash).toBe(first.withdrawTokenHash);
  });

  it("erlaubt auch dem Site-Administrator die Entscheidung", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);
    loginAs(await createSiteAdministrator());

    expect((await decide(guest.id, { decision: "APPROVED" })).status).toBe(200);
  });
});

describe("Gastanmeldung prüfen: Ablehnen", () => {
  it("verlangt einen Ablehnungsgrund (getrimmt, 1–500 Zeichen)", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);

    for (const body of [
      { decision: "REJECTED" },
      { decision: "REJECTED", reason: "   " },
      { decision: "REJECTED", reason: null },
      { decision: "REJECTED", reason: "x".repeat(501) },
    ]) {
      const response = await decide(guest.id, body);
      expect(response.status).toBe(400);
    }
    expect((await decide(guest.id, { decision: "VIELLEICHT" })).status).toBe(400);

    const response = await decide(guest.id, { decision: "REJECTED", reason: ` ${"x".repeat(500)} ` });
    expect(response.status).toBe(200);
    const stored = await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } });
    expect(stored.rejectionReason).toBe("x".repeat(500));
  });

  it("teilt dem Gast den Grund im Wortlaut mit, ohne Zurückziehen-Link, und macht den Token ungültig", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event, {
      email: "abgelehnt@example.com",
      withdrawTokenHash: hashGuestToken("alter-token"),
      withdrawTokenExpiresAt: daysFromNow(14),
    });
    const reason = "Der Lehrgang ist leider ausgebucht.\nBitte melden Sie sich beim nächsten Termin an.";

    expect((await decide(guest.id, { decision: "REJECTED", reason })).status).toBe(200);

    const stored = await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } });
    expect(stored).toMatchObject({
      status: "REJECTED",
      rejectionReason: reason,
      decidedById: admin.id,
      withdrawTokenHash: null,
      withdrawTokenExpiresAt: null,
    });

    const [mail] = await outbox();
    expect(mail).toMatchObject({ template: "gastanmeldung-abgelehnt", toRecipients: "abgelehnt@example.com" });
    expect(mail.textBody).toContain(reason);
    expect(mail.textBody).not.toContain("zurueckziehen");
    expect(mail.textBody).not.toMatch(/zurückziehen/i);
    expect(mail.textBody).toContain("30 Tage nach dem Termin gelöscht");
    expect(mail.textBody).toContain("/kontakt");
    expect(parseStoredAttachments(mail.attachmentsJson)).toEqual([]);
    expect(parseSensitiveTokens(mail.sensitiveTokensJson)).toEqual([]);
  });

  it("escaped den Grund im HTML und ersetzt darin keine Platzhalter", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);
    const reason = `<script>alert("x")</script> & {{contactUrl}} {{guestName}}`;

    expect((await decide(guest.id, { decision: "REJECTED", reason })).status).toBe(200);

    const [mail] = await outbox();
    expect(mail.textBody).toContain(reason);
    expect(mail.htmlBody).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; {{contactUrl}} {{guestName}}");
    expect(mail.htmlBody).not.toContain("<script>");
  });

  it("ändert bei erneuter Ablehnung mit anderem Grund nichts (changed: false)", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);

    await decide(guest.id, { decision: "REJECTED", reason: "Erster Grund" });
    const response = await decide(guest.id, { decision: "REJECTED", reason: "Zweiter Grund" });

    await expect(response.json()).resolves.toMatchObject({ changed: false, rejectionReason: "Erster Grund" });
    expect((await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } })).rejectionReason).toBe("Erster Grund");
    expect(await outbox()).toHaveLength(1);
  });

  it("meldet bei gleichzeitiger Änderung 409 und verschickt nur eine Mail", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);

    const responses = await Promise.all([
      decide(guest.id, { decision: "APPROVED" }),
      decide(guest.id, { decision: "REJECTED", reason: "Parallel" }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await outbox()).toHaveLength(1);
  });

  it("kehrt Zugelassen ↔ Abgelehnt um, leert den Grund bei Zulassung und informiert jedes Mal", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);

    expect((await decide(guest.id, { decision: "APPROVED" })).status).toBe(200);
    expect((await decide(guest.id, { decision: "REJECTED", reason: "Doch kein Platz" })).status).toBe(200);
    expect(await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } })).toMatchObject({
      status: "REJECTED",
      rejectionReason: "Doch kein Platz",
    });

    expect((await decide(guest.id, { decision: "APPROVED" })).status).toBe(200);
    const reapproved = await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } });
    expect(reapproved).toMatchObject({ status: "APPROVED", rejectionReason: null });
    const lastMail = (await outbox()).at(-1)!;
    expect(hashGuestToken(parseSensitiveTokens(lastMail.sensitiveTokensJson)[0])).toBe(reapproved.withdrawTokenHash);

    expect((await outbox()).map((mail) => mail.template)).toEqual([
      "gastanmeldung-zugelassen",
      "gastanmeldung-abgelehnt",
      "gastanmeldung-zugelassen",
    ]);
  });
});

describe("Gastanmeldung prüfen: nicht entscheidbar", () => {
  it("lehnt Unbestätigte mit 409 ab", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event, { status: "UNCONFIRMED", confirmedAt: null });

    expect((await decide(guest.id, { decision: "APPROVED" })).status).toBe(409);
    expect((await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } })).status).toBe("UNCONFIRMED");
    expect(await outbox()).toHaveLength(0);
  });

  it("lehnt Entscheidungen ab Terminbeginn mit 409 ab", async () => {
    const event = await createGuestEvent({ date: daysFromNow(-1) });
    const guest = await createGuest(event);

    expect((await decide(guest.id, { decision: "APPROVED" })).status).toBe(409);
    expect((await decide(guest.id, { decision: "REJECTED", reason: "Zu spät" })).status).toBe(409);
    expect(await outbox()).toHaveLength(0);
  });

  it("adressiert nur Gastanmeldungen über die ID, nicht admin-erfasste Gäste", async () => {
    const event = await createGuestEvent();
    const adminGuest = await prisma.guestRegistration.create({
      data: { eventId: event.id, name: "Admin Gast", vote: "JA" },
    });

    expect((await decide(adminGuest.id, { decision: "REJECTED", reason: "Test" })).status).toBe(404);
    expect((await remove(adminGuest.id)).status).toBe(404);
    expect((await decide("gibt-es-nicht", { decision: "APPROVED" })).status).toBe(404);
    expect(await prisma.guestRegistration.count()).toBe(1);
  });
});

describe("Gastanmeldung prüfen: Rechte", () => {
  it("lässt Prüfer alles lesen, inklusive Kontaktdaten und Ablehnungsgrund", async () => {
    const event = await createGuestEvent();
    await createGuest(event, {
      name: "Abgelehnter Gast",
      email: "a@example.com",
      phone: "0170 999",
      status: "REJECTED",
      rejectionReason: "Kein Platz",
    });
    loginAs(await createAuditor());

    const response = await list("?status=REJECTED");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.registrations).toEqual([
      expect.objectContaining({
        name: "Abgelehnter Gast",
        email: "a@example.com",
        phone: "0170 999",
        rejectionReason: "Kein Platz",
        status: "REJECTED",
      }),
    ]);

    const registrations = await (await adminRegistrations(event.id)).json();
    expect(registrations.guests[0]).toMatchObject({ email: "a@example.com", rejectionReason: "Kein Platz" });
    expect((await pendingCount()).status).toBe(200);
  });

  it("verbietet Prüfern das Entscheiden und Löschen (403)", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);
    loginAs(await createAuditor());

    expect((await decide(guest.id, { decision: "APPROVED" })).status).toBe(403);
    expect((await decide(guest.id, { decision: "REJECTED", reason: "Nein" })).status).toBe(403);
    expect((await remove(guest.id)).status).toBe(403);
    expect((await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } })).status).toBe("PENDING");
    expect(await outbox()).toHaveLength(0);
  });

  it("verweigert Mitgliedern (403) und anonymen Aufrufen (401) jeden Zugriff", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);

    loginAs(await createUser());
    expect((await list()).status).toBe(403);
    expect((await pendingCount()).status).toBe(403);
    expect((await decide(guest.id, { decision: "APPROVED" })).status).toBe(403);
    expect((await remove(guest.id)).status).toBe(403);

    logout();
    expect((await list()).status).toBe(401);
    expect((await pendingCount()).status).toBe(401);
    expect((await decide(guest.id, { decision: "APPROVED" })).status).toBe(401);
    expect((await remove(guest.id)).status).toBe(401);
  });

  it("lehnt einen fremden Origin aus dem Browser ab (CSRF)", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event);
    const response = await decide(guest.id, { decision: "APPROVED" }, {
      origin: "https://boese.example",
      "user-agent": "Mozilla/5.0",
    });

    expect(response.status).toBe(403);
    expect((await prisma.guestRegistration.findUniqueOrThrow({ where: { id: guest.id } })).status).toBe("PENDING");
  });
});

describe("Gastanmeldung löschen", () => {
  it("löscht eine Gastanmeldung ohne Mail an den Gast", async () => {
    const event = await createGuestEvent();
    const guest = await createGuest(event, { status: "APPROVED" });

    const response = await remove(guest.id);

    expect(response.status).toBe(200);
    expect(await prisma.guestRegistration.findUnique({ where: { id: guest.id } })).toBeNull();
    expect(await outbox()).toHaveLength(0);
    expect((await remove(guest.id)).status).toBe(404);
  });
});

describe("Zentrale Liste und Badge", () => {
  async function seedList() {
    const upcoming = await createGuestEvent({ title: "Kommend" });
    const other = await createGuestEvent({ title: "Anderer", date: daysFromNow(20) });
    const past = await createGuestEvent({ title: "Vorbei", date: daysFromNow(-3) });
    await prisma.guestRegistration.create({ data: { eventId: upcoming.id, name: "Admin Gast", vote: "JA" } });
    await createGuest(upcoming, { name: "Offen Kommend" });
    await createGuest(upcoming, { name: "Unbestätigt", status: "UNCONFIRMED", confirmedAt: null });
    await createGuest(upcoming, { name: "Zugelassen", status: "APPROVED" });
    await createGuest(other, { name: "Offen Anderer" });
    await createGuest(past, { name: "Offen Vorbei" });
    return { upcoming, other, past };
  }

  function names(body: { registrations: { name: string }[] }) {
    return body.registrations.map((registration) => registration.name).sort();
  }

  it("zeigt standardmäßig nur Offene kommender Termine, ohne admin-erfasste Gäste", async () => {
    const { upcoming, other } = await seedList();

    const body = await (await list()).json();

    expect(names(body)).toEqual(["Offen Anderer", "Offen Kommend"]);
    expect(body.total).toBe(2);
    expect(body.events.map((event: { id: string }) => event.id)).toEqual([upcoming.id, other.id]);
    expect(body.registrations[0]).toMatchObject({ decidable: true, event: { id: upcoming.id, title: "Kommend" } });
  });

  it("filtert nach Zustand, Termin und optional vergangenen Terminen", async () => {
    const { upcoming, past } = await seedList();

    expect(names(await (await list("?status=ALL")).json())).toEqual([
      "Offen Anderer",
      "Offen Kommend",
      "Unbestätigt",
      "Zugelassen",
    ]);
    expect(names(await (await list(`?status=ALL&eventId=${upcoming.id}`)).json())).toEqual([
      "Offen Kommend",
      "Unbestätigt",
      "Zugelassen",
    ]);
    expect(names(await (await list("?status=APPROVED")).json())).toEqual(["Zugelassen"]);

    const withPast = await (await list("?vergangene=1")).json();
    expect(names(withPast)).toEqual(["Offen Anderer", "Offen Kommend", "Offen Vorbei"]);
    const pastEntry = withPast.registrations.find((entry: { name: string }) => entry.name === "Offen Vorbei");
    expect(pastEntry).toMatchObject({ decidable: false, event: { id: past.id } });
    expect(withPast.events.map((event: { id: string }) => event.id)).toContain(past.id);
  });

  it("zählt für das Badge nur Offene kommender Termine", async () => {
    await seedList();

    const response = await pendingCount();

    await expect(response.json()).resolves.toEqual({ pending: 2 });
  });
});

describe("Belegung und Sichtbarkeit", () => {
  it("zählt erst nach der Zulassung und weist Offene im Adminbereich als „+N offen“ aus", async () => {
    const event = await createGuestEvent();
    const first = await createGuest(event, { name: "Erster Gast" });
    await createGuest(event, { name: "Zweiter Gast" });
    await createGuest(event, { name: "Abgelehnt", status: "REJECTED", rejectionReason: "Nein" });

    const before = await (await adminRegistrations(event.id)).json();
    expect(before.pendingGuestCount).toBe(2);
    expect(before.guests.map((guest: { name: string }) => guest.name)).toEqual(["Abgelehnt", "Erster Gast", "Zweiter Gast"]);
    expect(before.guests[1]).toMatchObject({ id: first.id, source: "SELF", status: "PENDING", email: first.email, decidable: true });
    expect((await (await eventDetail(event.id)).json()).voteCounts).toEqual({ JA: 0, NEIN: 0, VIELLEICHT: 0 });

    const adminList = await (await adminEventsRoute(apiRequest("GET", "/api/admin/events"))).json();
    expect(adminList.events.find((entry: { id: string }) => entry.id === event.id)).toMatchObject({
      pendingGuestCount: 2,
      voteCounts: { JA: 0, NEIN: 0, VIELLEICHT: 0 },
    });

    await decide(first.id, { decision: "APPROVED" });

    const after = await (await adminRegistrations(event.id)).json();
    expect(after.pendingGuestCount).toBe(1);
    const detail = await (await eventDetail(event.id)).json();
    expect(detail.voteCounts).toEqual({ JA: 1, NEIN: 0, VIELLEICHT: 0 });
    expect(detail.votes.map((vote: { user: { name: string } }) => vote.user.name)).toEqual(["Erster Gast (Gast)"]);

    await decide(first.id, { decision: "REJECTED", reason: "Doch nicht" });
    expect((await (await eventDetail(event.id)).json()).voteCounts).toEqual({ JA: 0, NEIN: 0, VIELLEICHT: 0 });
  });

  it("zeigt Mitgliedern nur die Belegung zugelassener Gäste und keine Kontaktdaten", async () => {
    const event = await createGuestEvent();
    await createGuest(event, { name: "Zugelassener Gast", email: "zugelassen@example.com", phone: "0170 111", status: "APPROVED" });
    await createGuest(event, { name: "Offener Gast", email: "offen@example.com", phone: "0170 222" });
    loginAs(await createUser());

    const detailResponse = await eventDetail(event.id);
    const raw = await detailResponse.text();
    const detail = JSON.parse(raw);
    expect(detail.voteCounts).toEqual({ JA: 1, NEIN: 0, VIELLEICHT: 0 });
    expect(detail.votes).toBeUndefined();
    expect(raw).not.toMatch(/@example\.com|0170 \d{3}|Offener Gast/);

    const listRaw = await (await eventsListRoute(apiRequest("GET", "/api/events"))).text();
    expect(listRaw).not.toMatch(/zugelassen@example\.com|offen@example\.com|0170 \d{3}|Offener Gast/);

    expect((await adminRegistrations(event.id)).status).toBe(403);
  });

  it("liefert anonym weder Belegung noch Gastdaten", async () => {
    const event = await createGuestEvent();
    await createGuest(event, { name: "Zugelassener Gast", status: "APPROVED" });
    logout();

    const raw = await (await eventDetail(event.id)).text();
    const detail = JSON.parse(raw);
    expect(detail.voteCounts).toBeUndefined();
    expect(detail.votes).toBeUndefined();
    expect(raw).not.toContain("Zugelassener Gast");
  });
});

describe("Admin-erfasste Gäste über die Namens-Route", () => {
  it("lässt gleichnamige Gastanmeldungen beim Speichern und Entfernen unberührt", async () => {
    const event = await createGuestEvent();
    const selfGuest = await createGuest(event, { name: "Erika Gast" });
    const path = `/api/admin/events/${event.id}/registrations`;

    const saved = await adminRegistrationsPostRoute(
      apiRequest("POST", path, { body: { type: "guest", name: "Erika Gast", vote: "VIELLEICHT" } }),
      routeContext({ id: event.id })
    );
    expect(saved.status).toBe(200);
    expect(await prisma.guestRegistration.count({ where: { eventId: event.id } })).toBe(2);
    expect(await prisma.guestRegistration.findUniqueOrThrow({ where: { id: selfGuest.id } })).toMatchObject({
      vote: "JA",
      status: "PENDING",
      source: "SELF",
    });

    const removed = await adminRegistrationsDeleteRoute(
      apiRequest("DELETE", path, { body: { type: "guest", name: "Erika Gast" } }),
      routeContext({ id: event.id })
    );
    expect(removed.status).toBe(200);
    const remaining = await prisma.guestRegistration.findMany({ where: { eventId: event.id } });
    expect(remaining.map((entry) => entry.id)).toEqual([selfGuest.id]);

    const again = await adminRegistrationsDeleteRoute(
      apiRequest("DELETE", path, { body: { type: "guest", name: "Erika Gast" } }),
      routeContext({ id: event.id })
    );
    expect(again.status).toBe(404);
  });
});

describe("Terminbeginn heute (Europe/Berlin)", () => {
  const DAY = new Date("2027-03-10T00:00:00+01:00");
  const BEFORE_START = new Date("2027-03-10T09:59:59+01:00").getTime();
  const AT_START = new Date("2027-03-10T10:00:00+01:00").getTime();

  beforeEach(() => {
    jest.useFakeTimers({
      now: BEFORE_START,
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
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("entscheidet bis 09:59:59 und lehnt ab 10:00 mit 409 ab", async () => {
    const event = await createGuestEvent({ date: DAY, timeFrom: "10:00" });
    const first = await createGuest(event);
    const second = await createGuest(event);

    expect((await decide(first.id, { decision: "APPROVED" })).status).toBe(200);

    jest.setSystemTime(AT_START);
    expect((await decide(second.id, { decision: "APPROVED" })).status).toBe(409);
    expect((await decide(first.id, { decision: "REJECTED", reason: "Zu spät" })).status).toBe(409);
  });

  it("zählt Offene begonnener Termine weder im Badge noch in der Standardliste noch als „+N offen“", async () => {
    const started = await createGuestEvent({ title: "Vormittag", date: DAY, timeFrom: "08:00", timeTo: "09:00" });
    const later = await createGuestEvent({ title: "Abend", date: DAY, timeFrom: "18:00", timeTo: "20:00" });
    await createGuest(started, { name: "Offen begonnen" });
    await createGuest(later, { name: "Offen später" });

    await expect((await pendingCount()).json()).resolves.toEqual({ pending: 1 });

    const body = await (await list()).json();
    expect(body.registrations.map((entry: { name: string }) => entry.name)).toEqual(["Offen später"]);
    expect(body.total).toBe(1);
    expect(body.events.map((entry: { id: string }) => entry.id)).toEqual([later.id]);

    const withPast = await (await list("?vergangene=1")).json();
    expect(withPast.registrations.map((entry: { name: string }) => entry.name)).toEqual(["Offen begonnen", "Offen später"]);
    expect(withPast.registrations[0].decidable).toBe(false);

    const adminList = await (await adminEventsRoute(apiRequest("GET", "/api/admin/events"))).json();
    const counts = Object.fromEntries(
      adminList.events.map((entry: { id: string; pendingGuestCount: number }) => [entry.id, entry.pendingGuestCount])
    );
    expect(counts).toEqual({ [started.id]: 0, [later.id]: 1 });

    expect((await (await adminRegistrations(started.id)).json()).pendingGuestCount).toBe(0);
    expect((await (await adminRegistrations(later.id)).json()).pendingGuestCount).toBe(1);
  });
});

describe("Ort in den Mails an Gäste", () => {
  afterEach(async () => {
    await prisma.shootingRange.deleteMany();
  });

  it("nennt in Eingangs- und Entscheidungsmail den Standort mit Adresse", async () => {
    await prisma.shootingRange.create({
      data: { name: "Stand Nord", street: "Waldweg 1", postalCode: "17033", city: "Neubrandenburg", latitude: 53.5, longitude: 13.2 },
    });
    const event = await createGuestEvent({ location: "Stand Nord" });
    const guest = await createGuest(event, { status: "UNCONFIRMED", confirmedAt: null, confirmTokenHash: hashGuestToken("bestaetigen-token"), confirmTokenExpiresAt: daysFromNow(1) });

    expect(await confirmGuestRegistration(hashGuestToken("bestaetigen-token"))).toBe("valid");
    await decide(guest.id, { decision: "APPROVED" });

    const mails = await outbox();
    const guestMails = mails.filter((mail) => mail.toRecipients === guest.email);
    expect(guestMails.map((mail) => mail.template)).toEqual(["gastanmeldung-eingegangen", "gastanmeldung-zugelassen"]);
    for (const mail of guestMails) {
      expect(mail.textBody).toContain("Ort: Stand Nord, Waldweg 1, 17033 Neubrandenburg");
    }
  });
});
