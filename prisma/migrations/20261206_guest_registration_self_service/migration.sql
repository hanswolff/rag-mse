-- Gastanmeldung (ADR 0014): Termin-Schalter "Gastanmeldungen geöffnet" und
-- GuestRegistration mit Herkunft, Zustand, Kontaktdaten, Entscheidung und Token-Hashes.
-- Bestehende Gäste hat ein Administrator eingetragen: source=ADMIN, status=APPROVED.
-- Eindeutig ist künftig die E-Mail je Termin statt des Namens; mehrere NULL sind erlaubt.
ALTER TABLE "Event" ADD COLUMN "guestRegistrationOpen" BOOLEAN NOT NULL DEFAULT false;

PRAGMA defer_foreign_keys=ON;

CREATE TABLE "new_GuestRegistration" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "vote" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'ADMIN',
    "status" TEXT NOT NULL DEFAULT 'APPROVED',
    "email" TEXT,
    "phone" TEXT,
    "rejectionReason" TEXT,
    "confirmedAt" DATETIME,
    "decidedAt" DATETIME,
    "decidedById" TEXT,
    "confirmTokenHash" TEXT,
    "confirmTokenExpiresAt" DATETIME,
    "withdrawTokenHash" TEXT,
    "withdrawTokenExpiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GuestRegistration_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GuestRegistration_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "GuestRegistration_vote_check" CHECK ("vote" IN ('JA', 'NEIN', 'VIELLEICHT'))
);
INSERT INTO "new_GuestRegistration" ("id", "eventId", "name", "vote", "source", "status", "createdAt", "updatedAt")
SELECT "id", "eventId", "name", "vote", 'ADMIN', 'APPROVED', "createdAt", "updatedAt" FROM "GuestRegistration";
DROP TABLE "GuestRegistration";
ALTER TABLE "new_GuestRegistration" RENAME TO "GuestRegistration";
CREATE UNIQUE INDEX "GuestRegistration_eventId_email_key" ON "GuestRegistration"("eventId", "email");
CREATE UNIQUE INDEX "GuestRegistration_confirmTokenHash_key" ON "GuestRegistration"("confirmTokenHash");
CREATE UNIQUE INDEX "GuestRegistration_withdrawTokenHash_key" ON "GuestRegistration"("withdrawTokenHash");
CREATE INDEX "GuestRegistration_eventId_idx" ON "GuestRegistration"("eventId");
CREATE INDEX "GuestRegistration_status_idx" ON "GuestRegistration"("status");

PRAGMA defer_foreign_keys=OFF;
