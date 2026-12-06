import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { E2E_MITGLIED, E2E_TERMIN, terminDatumInZukunft } from "./testdaten";

export const CONTRAST_TOKEN = "e2econtrasttoken";

export async function seedContrastFixtures(
  prisma: PrismaClient
): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email: E2E_MITGLIED.email },
  });
  const event = await prisma.event.findFirstOrThrow({
    where: { title: E2E_TERMIN.title },
  });
  const tokenHash = createHash("sha256").update(CONTRAST_TOKEN).digest("hex");
  const expiresAt = terminDatumInZukunft(10);
  await prisma.invitation.create({
    data: { email: "einladung@e2e-test.de", tokenHash, expiresAt },
  });
  await prisma.passwordReset.create({
    data: { email: user.email, tokenHash, expiresAt },
  });
  await prisma.eventReminderDispatch.create({
    data: {
      userId: user.id,
      eventId: event.id,
      daysBefore: 1,
      queuedAt: new Date(),
      rsvpTokenHash: tokenHash,
      rsvpTokenExpiresAt: expiresAt,
      unsubscribeTokenHash: tokenHash,
      unsubscribeTokenExpiresAt: expiresAt,
    },
  });
  await prisma.news.create({
    data: {
      id: "e2econtrastnews",
      title: "Kontrastprüfung",
      content: "Eine News mit Datum und Beschreibung.",
    },
  });
  await prisma.shootingRange.create({
    data: {
      name: "Kontrast-Teststandort",
      city: "Waren",
      latitude: 53.5,
      longitude: 12.6,
    },
  });
  for (let index = 1; index <= 21; index++) {
    await prisma.event.create({
      data: {
        ...E2E_TERMIN,
        title: `Vergangener Termin ${index}`,
        date: terminDatumInZukunft(-index),
        visibility: "PUBLIC",
      },
    });
  }
  await prisma.externalEvent.create({
    data: {
      title: "Fremdtermin für die Kontrastprüfung",
      startDate: terminDatumInZukunft(),
      endDate: terminDatumInZukunft(),
      kind: "RDL",
      visibility: "MEMBER",
    },
  });
  for (const area of ["ADMIN", "MEMBER"] as const) {
    await prisma.document.create({
      data: {
        displayName: "Testdokument",
        originalFileName: "test.pdf",
        storedFileName: `${area}-test.pdf`,
        mimeType: "application/pdf",
        sizeBytes: 1024,
        area,
      },
    });
  }
  await prisma.ausschreibung.create({
    data: {
      title: "Test-Ausschreibung",
      expiresAt,
      originalFileName: "test.pdf",
      storedFileName: "ausschreibung-test.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
    },
  });
}
