import type { Event, OutgoingEmail, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { GET as listEventsRoute } from "@/app/api/admin/events/route";
import { DELETE as deleteEventRoute } from "@/app/api/admin/events/[id]/route";
import { commitEventDeletion, prepareEventDeletion } from "@/lib/guest-registration-cancellation";
import { GET as registrationsRoute } from "@/app/api/admin/events/[id]/registrations/route";
import { apiRequest, routeContext } from "./helpers/api";
import { loginAs, logout } from "./helpers/auth";
import { createAdmin, createAuditor, createEvent, createUser } from "./helpers/factories";

const CANCELLED_TEMPLATE = "gastanmeldung-termin-abgesagt";

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

function deleteEvent(id: string, query = "", headers?: Record<string, string>) {
  return deleteEventRoute(apiRequest("DELETE", `/api/admin/events/${id}${query}`, { headers }), routeContext({ id }));
}

function guestEvent(overrides: Parameters<typeof createEvent>[0] = {}): Promise<Event> {
  return createEvent({ guestRegistrationOpen: true, title: "Lehrgang Pistole", ...overrides });
}

function createGuest(event: Event, overrides: Partial<Prisma.GuestRegistrationUncheckedCreateInput> = {}) {
  return prisma.guestRegistration.create({
    data: {
      eventId: event.id,
      name: "Erika Gast",
      email: "erika@example.com",
      vote: "JA",
      source: "SELF",
      status: "PENDING",
      confirmedAt: new Date(),
      ...overrides,
    },
  });
}

async function seedAllGuestKinds(event: Event) {
  await createGuest(event, { name: "Paula Offen", email: "offen@example.com", status: "PENDING" });
  await createGuest(event, { name: "Zora Zugelassen", email: "zugelassen@example.com", status: "APPROVED" });
  await createGuest(event, { name: "Uwe Unbestätigt", email: "unbestaetigt@example.com", status: "UNCONFIRMED", confirmedAt: null });
  await createGuest(event, { name: "Anna Abgelehnt", email: "abgelehnt@example.com", status: "REJECTED", rejectionReason: "Voll" });
  await createGuest(event, { name: "Adam Admin", email: "admin-erfasst@example.com", source: "ADMIN", status: "APPROVED", confirmedAt: null });
  await createGuest(event, { name: "Otto Ohnemail", email: null, source: "ADMIN", status: "APPROVED", confirmedAt: null });
}

function outbox(): Promise<OutgoingEmail[]> {
  return prisma.outgoingEmail.findMany({ orderBy: { toRecipients: "asc" } });
}

async function expectEventGone(event: Event) {
  expect(await prisma.event.findUnique({ where: { id: event.id } })).toBeNull();
  expect(await prisma.guestRegistration.count({ where: { eventId: event.id } })).toBe(0);
  expect(await prisma.vote.count({ where: { eventId: event.id } })).toBe(0);
}

beforeEach(async () => {
  await prisma.outgoingEmail.deleteMany();
  await prisma.guestRegistration.deleteMany();
  logout();
});

describe("Termin löschen mit Gastanmeldungen", () => {
  it("benachrichtigt standardmäßig nur offene und zugelassene Selbstanmeldungen und löscht per Kaskade", async () => {
    const event = await guestEvent();
    await seedAllGuestKinds(event);
    const member = await createUser();
    await prisma.vote.create({ data: { eventId: event.id, userId: member.id, vote: "JA" } });
    loginAs(await createAdmin());

    const response = await deleteEvent(event.id);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, notifiedGuests: 2 });
    await expectEventGone(event);

    const mails = await outbox();
    expect(mails.map((mail) => [mail.template, mail.toRecipients])).toEqual([
      [CANCELLED_TEMPLATE, "offen@example.com"],
      [CANCELLED_TEMPLATE, "zugelassen@example.com"],
    ]);
    const mail = mails[1];
    expect(mail.subject).toMatch(/^Termin abgesagt: Lehrgang Pistole – /);
    expect(mail.textBody).toContain("Hallo Zora Zugelassen,");
    expect(mail.textBody).toContain("Lehrgang Pistole");
    expect(mail.textBody).toContain("Uhrzeit: 10:00 - 12:00");
    expect(mail.textBody).toContain(`Ort: ${event.location}`);
    expect(mail.textBody).toContain("http://localhost:3000/kontakt");
    expect(mail.textBody).toContain("Sie ");
    expect(mail.textBody).not.toMatch(/\bdu\b|\bdein/i);
    expect(mail.textBody).not.toContain("/gastanmeldung/");
    expect(mail.textBody).not.toContain(`/termine/${event.id}`);
    expect(mail.sensitiveTokensJson).toBeNull();
  });

  it("akzeptiert notifyGuests=true ausdrücklich", async () => {
    const event = await guestEvent();
    await createGuest(event);
    loginAs(await createAdmin());

    const response = await deleteEvent(event.id, "?notifyGuests=true");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, notifiedGuests: 1 });
    expect((await outbox()).map((mail) => mail.toRecipients)).toEqual(["erika@example.com"]);
  });

  it("verschickt mit notifyGuests=false keine Mails und löscht trotzdem alles", async () => {
    const event = await guestEvent();
    await seedAllGuestKinds(event);
    loginAs(await createAdmin());

    const response = await deleteEvent(event.id, "?notifyGuests=false");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, notifiedGuests: 0 });
    await expectEventGone(event);
    expect(await outbox()).toHaveLength(0);
  });

  it("verschickt bei einem vergangenen Termin keine Absage", async () => {
    const event = await guestEvent({ date: daysFromNow(-1) });
    await seedAllGuestKinds(event);
    loginAs(await createAdmin());

    const response = await deleteEvent(event.id);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, notifiedGuests: 0 });
    await expectEventGone(event);
    expect(await outbox()).toHaveLength(0);
  });

  it("lehnt einen ungültigen notifyGuests-Wert ab, ohne zu löschen", async () => {
    const event = await guestEvent();
    await createGuest(event);
    loginAs(await createAdmin());

    expect((await deleteEvent(event.id, "?notifyGuests=ja")).status).toBe(400);

    expect(await prisma.event.findUnique({ where: { id: event.id } })).not.toBeNull();
    expect(await outbox()).toHaveLength(0);
  });

  it("antwortet bei unbekanntem Termin mit 404", async () => {
    loginAs(await createAdmin());

    expect((await deleteEvent("gibt-es-nicht")).status).toBe(404);
    expect(await outbox()).toHaveLength(0);
  });

  it("verbietet Prüfern und Mitgliedern das Löschen (403), anonym 401", async () => {
    const event = await guestEvent();
    await createGuest(event);

    loginAs(await createAuditor());
    expect((await deleteEvent(event.id)).status).toBe(403);
    loginAs(await createUser());
    expect((await deleteEvent(event.id)).status).toBe(403);
    logout();
    expect((await deleteEvent(event.id)).status).toBe(401);

    expect(await prisma.guestRegistration.count({ where: { eventId: event.id } })).toBe(1);
    expect(await outbox()).toHaveLength(0);
  });

  it("lehnt einen fremden Origin aus dem Browser ab (CSRF)", async () => {
    const event = await guestEvent();
    await createGuest(event);
    loginAs(await createAdmin());

    const response = await deleteEvent(event.id, "", { origin: "https://boese.example", "user-agent": "Mozilla/5.0" });

    expect(response.status).toBe(403);
    expect(await prisma.event.findUnique({ where: { id: event.id } })).not.toBeNull();
    expect(await outbox()).toHaveLength(0);
  });
});

describe("Gäste, die sich zwischen Vorbereitung und Löschung ändern", () => {
  it("benachrichtigt, wer bei der Löschung aktiv ist — nicht, wer es bei der Vorbereitung war", async () => {
    const event = await guestEvent();
    const confirmedLater = await createGuest(event, {
      name: "Bea Bestätigt",
      email: "bestaetigt@example.com",
      status: "UNCONFIRMED",
      confirmedAt: null,
    });
    const rejectedLater = await createGuest(event, { name: "Rita Rückzug", email: "abgelehnt@example.com" });

    // Fenster zwischen Vorbereitung (Vorlage laden) und Transaktion deterministisch öffnen.
    const prepared = await prepareEventDeletion(event, true);
    await prisma.guestRegistration.update({
      where: { id: confirmedLater.id },
      data: { status: "PENDING", confirmedAt: new Date() },
    });
    await prisma.guestRegistration.update({
      where: { id: rejectedLater.id },
      data: { status: "REJECTED", rejectionReason: "Voll" },
    });
    await createGuest(event, { name: "Nina Neu", email: "neu@example.com", status: "APPROVED" });

    await expect(commitEventDeletion(prepared)).resolves.toEqual({ deleted: true, notifiedGuests: 2 });

    await expectEventGone(event);
    const mails = await outbox();
    expect(mails.map((mail) => mail.toRecipients)).toEqual(["bestaetigt@example.com", "neu@example.com"]);
    expect(mails[0].textBody).toContain("Hallo Bea Bestätigt,");
    expect(mails[1].textBody).toContain("Hallo Nina Neu,");
  });

  it("meldet einen inzwischen gelöschten Termin als nicht gelöscht und verschickt nichts", async () => {
    const event = await guestEvent();
    await createGuest(event);

    const prepared = await prepareEventDeletion(event, true);
    await prisma.event.delete({ where: { id: event.id } });

    await expect(commitEventDeletion(prepared)).resolves.toEqual({ deleted: false });
    expect(await outbox()).toHaveLength(0);
  });
});

describe("Anzahl betroffener Gäste", () => {
  it("zählt in Terminliste und Anmeldungen nur offene und zugelassene Selbstanmeldungen kommender Termine", async () => {
    const upcoming = await guestEvent({ date: daysFromNow(400) });
    await seedAllGuestKinds(upcoming);
    const past = await guestEvent({ date: daysFromNow(-400) });
    await createGuest(past, { status: "APPROVED" });
    loginAs(await createAuditor());

    const list = await (await listEventsRoute(apiRequest("GET", "/api/admin/events?limit=100"))).json();
    const counts = new Map(
      list.events.map((entry: { id: string; activeGuestCount: number }) => [entry.id, entry.activeGuestCount])
    );
    expect(counts.get(upcoming.id)).toBe(2);
    expect(counts.get(past.id)).toBe(0);

    const registrations = await (
      await registrationsRoute(
        apiRequest("GET", `/api/admin/events/${upcoming.id}/registrations`),
        routeContext({ id: upcoming.id })
      )
    ).json();
    expect(registrations.activeGuestCount).toBe(2);
    expect(registrations.pendingGuestCount).toBe(1);
  });
});
