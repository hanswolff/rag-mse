import path from "path";
import Database from "better-sqlite3";
import type { Event, User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { POST as postAdminEvent } from "@/app/api/admin/events/route";
import { PUT as putAdminEvent } from "@/app/api/admin/events/[id]/route";
import { DELETE as deleteRegistration, POST as postRegistration } from "@/app/api/admin/events/[id]/registrations/route";
import { GUEST_REGISTRATION_REQUIRES_PUBLIC_ERROR } from "@/lib/guest-registration";
import { runMigrations } from "../../scripts/run-db-migrations";
import { apiRequest, routeContext } from "./helpers/api";
import { loginAs } from "./helpers/auth";
import { createAdmin, createEvent } from "./helpers/factories";

const MIGRATION = "20261206_guest_registration_self_service";

const LEGACY_GUEST_TABLE = `
  CREATE TABLE "GuestRegistration" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "vote" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GuestRegistration_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  );
  CREATE UNIQUE INDEX "GuestRegistration_eventId_name_key" ON "GuestRegistration"("eventId", "name");
  CREATE INDEX "GuestRegistration_eventId_idx" ON "GuestRegistration"("eventId");
`;

describe(`Migration ${MIGRATION}`, () => {
  function migrateLegacyDatabase(fileName: string): string {
    const dbPath = path.join(process.env.RAG_MSE_INTEGRATION_TMP_DIR as string, fileName);
    const url = `file:${dbPath}`;
    runMigrations(url, { quiet: true });

    const db = new Database(dbPath);
    db.exec(`
      DELETE FROM "_AppMigration" WHERE "name" = '${MIGRATION}';
      DROP TABLE "GuestRegistration";
      ALTER TABLE "Event" DROP COLUMN "guestRegistrationOpen";
      ${LEGACY_GUEST_TABLE}
      INSERT INTO "User" ("id", "email", "password", "role", "updatedAt") VALUES ('admin', 'admin@example.com', 'x', 'ADMIN', 0);
      INSERT INTO "Event" ("id", "date", "timeFrom", "timeTo", "location", "description", "visibility", "updatedAt")
      VALUES ('termin', 0, '10:00', '12:00', 'Ort', 'Beschreibung', 'PUBLIC', 0);
      INSERT INTO "GuestRegistration" ("id", "eventId", "name", "vote", "createdAt", "updatedAt")
      VALUES ('gast-1', 'termin', 'Thomas Müller', 'JA', '2026-11-01T10:00:00.000+00:00', '2026-11-02T10:00:00.000+00:00'),
             ('gast-2', 'termin', 'Erika Muster', 'VIELLEICHT', '2026-11-03T10:00:00.000+00:00', '2026-11-03T10:00:00.000+00:00');
    `);
    db.close();

    runMigrations(url, { quiet: true });
    return dbPath;
  }

  it("übernimmt Bestandsgäste als vom Administrator eingetragen und zugelassen", () => {
    const db = new Database(migrateLegacyDatabase("bestand.db"), { readonly: true });
    const guests = db
      .prepare('SELECT "id", "name", "vote", "source", "status", "email", "createdAt", "updatedAt" FROM "GuestRegistration" ORDER BY "id"')
      .all();
    const event = db.prepare('SELECT "guestRegistrationOpen", "visible" FROM "Event" WHERE "id" = ?').get("termin");
    db.close();

    expect(guests).toEqual([
      {
        id: "gast-1",
        name: "Thomas Müller",
        vote: "JA",
        source: "ADMIN",
        status: "APPROVED",
        email: null,
        createdAt: "2026-11-01T10:00:00.000+00:00",
        updatedAt: "2026-11-02T10:00:00.000+00:00",
      },
      {
        id: "gast-2",
        name: "Erika Muster",
        vote: "VIELLEICHT",
        source: "ADMIN",
        status: "APPROVED",
        email: null,
        createdAt: "2026-11-03T10:00:00.000+00:00",
        updatedAt: "2026-11-03T10:00:00.000+00:00",
      },
    ]);
    expect(event).toEqual({ guestRegistrationOpen: 0, visible: 1 });
  });

  it("ersetzt die Namens-Eindeutigkeit durch E-Mail je Termin, mehrere NULL bleiben erlaubt", () => {
    const db = new Database(migrateLegacyDatabase("unique.db"));
    const insert = db.prepare(
      `INSERT INTO "GuestRegistration" ("id", "eventId", "name", "vote", "source", "status", "email", "updatedAt")
       VALUES (?, 'termin', ?, 'JA', ?, ?, ?, 0)`
    );

    expect(() => insert.run("gleicher-name", "Thomas Müller", "SELF", "PENDING", "thomas@example.com")).not.toThrow();
    expect(() => insert.run("ohne-mail", "Ohne Mail", "ADMIN", "APPROVED", null)).not.toThrow();
    expect(() => insert.run("doppelt", "Thomas M.", "SELF", "UNCONFIRMED", "thomas@example.com")).toThrow(/UNIQUE/);

    const indexes = db
      .prepare(`SELECT "name" FROM sqlite_master WHERE "type" = 'index' AND "tbl_name" = 'GuestRegistration' ORDER BY "name"`)
      .all();
    db.close();

    expect(indexes).not.toContainEqual({ name: "GuestRegistration_eventId_name_key" });
    expect(indexes).toContainEqual({ name: "GuestRegistration_eventId_email_key" });
  });

  it("lässt die visible-Trigger der Tabelle Event intakt", () => {
    const db = new Database(migrateLegacyDatabase("trigger.db"));
    const triggers = db
      .prepare(`SELECT "name" FROM sqlite_master WHERE "type" = 'trigger' AND "tbl_name" = 'Event' ORDER BY "name"`)
      .all();
    db.exec(`
      UPDATE "Event" SET "visibility" = 'MEMBER' WHERE "id" = 'termin';
      INSERT INTO "Event" ("id", "date", "timeFrom", "timeTo", "location", "description", "visibility", "updatedAt")
      VALUES ('neu-verborgen', 0, '10:00', '12:00', 'Ort', 'Beschreibung', 'HIDDEN', 0);
    `);
    const rows = db.prepare('SELECT "id", "visible" FROM "Event" ORDER BY "id"').all();
    db.close();

    expect(triggers).toEqual([{ name: "Event_visible_sync_insert" }, { name: "Event_visible_sync_update" }]);
    expect(rows).toEqual([
      { id: "neu-verborgen", visible: 0 },
      { id: "termin", visible: 0 },
    ]);
  });

  it("setzt decidedById auf NULL, wenn der entscheidende Administrator gelöscht wird", () => {
    const db = new Database(migrateLegacyDatabase("decided.db"));
    db.pragma("foreign_keys = ON");
    db.exec(`
      UPDATE "GuestRegistration" SET "decidedById" = 'admin' WHERE "id" = 'gast-1';
      DELETE FROM "User" WHERE "id" = 'admin';
    `);
    const row = db.prepare('SELECT "decidedById" FROM "GuestRegistration" WHERE "id" = ?').get("gast-1");
    db.close();

    expect(row).toEqual({ decidedById: null });
  });
});

describe("Eindeutigkeit über den Prisma-Client", () => {
  let event: Event;
  let otherEvent: Event;

  beforeAll(async () => {
    event = await createEvent();
    otherEvent = await createEvent();
  });

  it("erlaubt beliebig viele Gäste ohne E-Mail und gleichnamige Gäste je Termin", async () => {
    await prisma.guestRegistration.createMany({
      data: [
        { eventId: event.id, name: "Thomas Müller", vote: "JA" },
        { eventId: event.id, name: "Thomas Müller", vote: "JA", source: "SELF", status: "PENDING", email: "t1@example.com" },
        { eventId: event.id, name: "Thomas Müller", vote: "JA", source: "SELF", status: "PENDING", email: "t2@example.com" },
        { eventId: event.id, name: "Anna Ohne", vote: "NEIN" },
      ],
    });

    expect(await prisma.guestRegistration.count({ where: { eventId: event.id } })).toBe(4);
  });

  it("weist dieselbe E-Mail-Adresse am selben Termin ab, an einem anderen Termin nicht", async () => {
    await expect(
      prisma.guestRegistration.create({
        data: { eventId: event.id, name: "Zweitversuch", vote: "JA", source: "SELF", status: "UNCONFIRMED", email: "t1@example.com" },
      })
    ).rejects.toMatchObject({ code: "P2002" });

    await expect(
      prisma.guestRegistration.create({
        data: { eventId: otherEvent.id, name: "Thomas Müller", vote: "JA", source: "SELF", status: "UNCONFIRMED", email: "t1@example.com" },
      })
    ).resolves.toMatchObject({ email: "t1@example.com" });
  });

  it("legt ohne Angaben einen zugelassenen Admin-Eintrag an und schließt Gastanmeldungen am Termin", async () => {
    const guest = await prisma.guestRegistration.create({ data: { eventId: otherEvent.id, name: "Standard", vote: "JA" } });

    expect(guest).toMatchObject({ source: "ADMIN", status: "APPROVED", email: null, decidedById: null });
    expect(otherEvent.guestRegistrationOpen).toBe(false);
  });
});

describe("Admin-Eintragung von Gästen", () => {
  let admin: User;
  let event: Event;

  const registrationsPath = (eventId: string) => `/api/admin/events/${eventId}/registrations`;

  function saveGuest(name: string, vote: string) {
    return postRegistration(
      apiRequest("POST", registrationsPath(event.id), { body: { type: "guest", name, vote } }),
      routeContext({ id: event.id })
    );
  }

  function removeGuest(name: string) {
    return deleteRegistration(
      apiRequest("DELETE", registrationsPath(event.id), { body: { type: "guest", name } }),
      routeContext({ id: event.id })
    );
  }

  beforeAll(async () => {
    admin = await createAdmin();
    event = await createEvent({ guestRegistrationOpen: true });
  });

  beforeEach(() => loginAs(admin));

  it("legt Gäste als ADMIN/APPROVED an und aktualisiert gleichnamige Admin-Einträge", async () => {
    expect((await saveGuest("Petra Gast", "VIELLEICHT")).status).toBe(200);
    expect((await saveGuest("Petra Gast", "JA")).status).toBe(200);

    const guests = await prisma.guestRegistration.findMany({ where: { eventId: event.id, name: "Petra Gast" } });
    expect(guests).toHaveLength(1);
    expect(guests[0]).toMatchObject({ vote: "JA", source: "ADMIN", status: "APPROVED" });
  });

  it("prüft Namensgleichheit nur unter Admin-Einträgen und lässt Gastanmeldungen unberührt", async () => {
    const selfRegistration = await prisma.guestRegistration.create({
      data: { eventId: event.id, name: "Thomas Müller", vote: "JA", source: "SELF", status: "PENDING", email: "thomas@example.com" },
    });

    const response = await saveGuest("Thomas Müller", "NEIN");
    expect(response.status).toBe(200);

    const guests = await prisma.guestRegistration.findMany({
      where: { eventId: event.id, name: "Thomas Müller" },
      orderBy: { source: "asc" },
    });
    expect(guests.map(({ source, status, vote }) => ({ source, status, vote }))).toEqual([
      { source: "ADMIN", status: "APPROVED", vote: "NEIN" },
      { source: "SELF", status: "PENDING", vote: "JA" },
    ]);

    expect((await removeGuest("Thomas Müller")).status).toBe(200);
    expect(await prisma.guestRegistration.findMany({ where: { eventId: event.id, name: "Thomas Müller" } })).toEqual([
      expect.objectContaining({ id: selfRegistration.id }),
    ]);
    expect((await removeGuest("Thomas Müller")).status).toBe(404);
  });
});

describe("Schalter „Gastanmeldungen geöffnet“ in der Termin-API", () => {
  let admin: User;

  const baseBody = {
    date: "2027-01-16",
    timeFrom: "09:00",
    timeTo: "16:00",
    location: "Vereinsheim",
    description: "<p>Lehrgang</p>",
  };

  function create(body: Record<string, unknown>) {
    return postAdminEvent(apiRequest("POST", "/api/admin/events", { body: { ...baseBody, ...body } }));
  }

  function update(id: string, body: Record<string, unknown>) {
    return putAdminEvent(apiRequest("PUT", `/api/admin/events/${id}`, { body }), routeContext({ id }));
  }

  async function storedSwitch(id: string): Promise<boolean | undefined> {
    return (await prisma.event.findUnique({ where: { id } }))?.guestRegistrationOpen;
  }

  async function errorText(response: Response): Promise<string> {
    return JSON.stringify(await response.json());
  }

  beforeAll(async () => {
    admin = await createAdmin();
  });

  beforeEach(() => loginAs(admin));

  it("speichert den Schalter bei öffentlichen Terminen und ist sonst aus", async () => {
    const opened = await create({ visibility: "PUBLIC", guestRegistrationOpen: true });
    const plain = await create({ visibility: "PUBLIC" });

    expect(opened.status).toBe(201);
    expect(plain.status).toBe(201);
    expect(await storedSwitch((await opened.json()).id)).toBe(true);
    expect(await storedSwitch((await plain.json()).id)).toBe(false);
  });

  it.each(["MEMBER", "HIDDEN"])("lässt sich bei Sichtbarkeit %s nicht öffnen", async (visibility) => {
    const response = await create({ visibility, guestRegistrationOpen: true });

    expect(response.status).toBe(400);
    expect(await errorText(response)).toContain(GUEST_REGISTRATION_REQUIRES_PUBLIC_ERROR);
  });

  it("weist Nicht-Boolesche Werte ab", async () => {
    expect((await create({ visibility: "PUBLIC", guestRegistrationOpen: "ja" })).status).toBe(400);
  });

  it("öffnet beim Bearbeiten nur öffentliche Termine, schließen geht immer", async () => {
    const memberEvent = await createEvent({ visibility: "MEMBER" });
    const rejected = await update(memberEvent.id, { guestRegistrationOpen: true });
    expect(rejected.status).toBe(400);
    expect(await errorText(rejected)).toContain(GUEST_REGISTRATION_REQUIRES_PUBLIC_ERROR);

    expect((await update(memberEvent.id, { visibility: "PUBLIC", guestRegistrationOpen: true })).status).toBe(200);
    expect(await storedSwitch(memberEvent.id)).toBe(true);

    expect((await update(memberEvent.id, { guestRegistrationOpen: false })).status).toBe(200);
    expect(await storedSwitch(memberEvent.id)).toBe(false);
  });

  it("behält einen geöffneten Schalter, wenn der Termin nicht mehr öffentlich ist", async () => {
    const event = await createEvent({ visibility: "PUBLIC", guestRegistrationOpen: true });

    const response = await update(event.id, { visibility: "MEMBER", guestRegistrationOpen: true });

    expect(response.status).toBe(200);
    expect(await storedSwitch(event.id)).toBe(true);
  });
});
