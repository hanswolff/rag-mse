import { NextRequest } from "next/server";
import { OutgoingEmailStatus } from "@prisma/client";
import { GET } from "@/app/api/admin/outgoing-emails/route";
import { POST } from "@/app/api/admin/outgoing-emails/[id]/retry/route";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/auth-utils";
import { processDueEmailOutboxBatch } from "@/lib/email/outbox-worker";

jest.mock("@/lib/prisma", () =>
  jest.requireActual<typeof import("./helpers/prisma-mock")>("./helpers/prisma-mock").prismaModuleMock,
);

jest.mock("@/lib/auth-utils", () => ({
  requireAdmin: jest.fn(),
  requireAuth: jest.fn(),
  ForbiddenError: class ForbiddenError extends Error {
    constructor(message = "Keine Berechtigung") {
      super(message);
      this.name = "ForbiddenError";
    }
  },
}));

jest.mock("@/lib/email/outbox-worker", () => ({
  processDueEmailOutboxBatch: jest.fn(),
}));

describe("/api/admin/outgoing-emails", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (requireAuth as jest.Mock).mockResolvedValue({
      id: "admin-1",
      role: "ADMIN",
      email: "admin@example.com",
    });
    (requireAdmin as jest.Mock).mockResolvedValue({
      id: "admin-1",
      role: "ADMIN",
      email: "admin@example.com",
    });
  });

  it("returns paginated outgoing emails from the last 30 days", async () => {
    (prisma.outgoingEmail.findMany as jest.Mock).mockResolvedValue([
      {
        id: "email-1",
        template: "contact",
        toRecipients: "admin@example.com",
        subject: "Kontaktanfrage",
        textBody: "Hallo, ich habe eine Frage.",
        htmlBody: "<p>Hallo, ich habe eine Frage.</p>",
        status: OutgoingEmailStatus.SENT,
        attemptCount: 1,
        firstQueuedAt: new Date("2026-02-15T09:00:00.000Z"),
        nextAttemptAt: new Date("2026-02-15T09:00:00.000Z"),
        lastAttemptAt: new Date("2026-02-15T09:00:05.000Z"),
        lastError: null,
        sentAt: new Date("2026-02-15T09:00:05.000Z"),
        createdAt: new Date("2026-02-15T09:00:00.000Z"),
      },
    ]);
    (prisma.outgoingEmail.count as jest.Mock).mockResolvedValue(1);

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails?page=1&limit=20");
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(requireAuth).toHaveBeenCalled();
    expect(data.emails).toHaveLength(1);
    expect(data.emails[0].subject).toBe("Kontaktanfrage");
    expect(data.emails[0].attemptCount).toBe(1);
    expect(data.pagination).toEqual({
      total: 1,
      page: 1,
      limit: 20,
      pages: 1,
    });

    const firstCall = (prisma.outgoingEmail.findMany as jest.Mock).mock.calls[0][0];
    expect(firstCall.where.createdAt.gte).toBeInstanceOf(Date);
    expect(firstCall.orderBy).toEqual([{ createdAt: "desc" }, { id: "desc" }]);
  });

  it("applies search query to subject, recipient and template", async () => {
    (prisma.outgoingEmail.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.outgoingEmail.count as jest.Mock).mockResolvedValue(0);

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails?q=kontakt");
    await GET(request);

    const firstCall = (prisma.outgoingEmail.findMany as jest.Mock).mock.calls[0][0];
    expect(firstCall.where.OR).toEqual([
      { subject: { contains: "kontakt" } },
      { toRecipients: { contains: "kontakt" } },
      { template: { contains: "kontakt" } },
    ]);
  });

  it("enforces max page size", async () => {
    (prisma.outgoingEmail.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.outgoingEmail.count as jest.Mock).mockResolvedValue(0);

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails?limit=999&page=2");
    await GET(request);

    const firstCall = (prisma.outgoingEmail.findMany as jest.Mock).mock.calls[0][0];
    expect(firstCall.take).toBe(100);
    expect(firstCall.skip).toBe(100);
  });

  it("uses requested sorting for supported fields", async () => {
    (prisma.outgoingEmail.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.outgoingEmail.count as jest.Mock).mockResolvedValue(0);

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails?sortBy=attemptCount&sortDir=asc");
    await GET(request);

    const firstCall = (prisma.outgoingEmail.findMany as jest.Mock).mock.calls[0][0];
    expect(firstCall.orderBy).toEqual([{ attemptCount: "asc" }, { id: "desc" }]);
  });

  it("falls back to default sort field for invalid sortBy", async () => {
    (prisma.outgoingEmail.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.outgoingEmail.count as jest.Mock).mockResolvedValue(0);

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails?sortBy=unknown&sortDir=asc");
    await GET(request);

    const firstCall = (prisma.outgoingEmail.findMany as jest.Mock).mock.calls[0][0];
    expect(firstCall.orderBy).toEqual([{ createdAt: "asc" }, { id: "desc" }]);
  });

  it("redacts raw reset/invitation tokens from email bodies", async () => {
    (prisma.outgoingEmail.findMany as jest.Mock).mockResolvedValue([
      {
        id: "email-reset",
        template: "passwort-zuruecksetzen",
        toRecipients: "member@example.com",
        subject: "Passwort zurücksetzen",
        textBody: "Link: https://example.com/passwort-zuruecksetzen/super-secret-raw-token",
        htmlBody: '<a href="https://example.com/passwort-zuruecksetzen/super-secret-raw-token">Link</a>',
        status: OutgoingEmailStatus.SENT,
        attemptCount: 1,
        firstQueuedAt: new Date("2026-02-15T09:00:00.000Z"),
        nextAttemptAt: new Date("2026-02-15T09:00:00.000Z"),
        lastAttemptAt: new Date("2026-02-15T09:00:05.000Z"),
        lastError: null,
        sentAt: new Date("2026-02-15T09:00:05.000Z"),
        createdAt: new Date("2026-02-15T09:00:00.000Z"),
      },
    ]);
    (prisma.outgoingEmail.count as jest.Mock).mockResolvedValue(1);

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails");
    const response = await GET(request);
    const data = await response.json();
    const rawBody = JSON.stringify(data);

    expect(rawBody).not.toContain("super-secret-raw-token");
    expect(data.emails[0].textBody).toContain("***REDACTED***");
    expect(data.emails[0].htmlBody).toContain("***REDACTED***");
  });

  it("returns 403 for auditor role", async () => {
    (requireAuth as jest.Mock).mockResolvedValue({
      id: "auditor-1",
      role: "AUDITOR",
      email: "auditor@example.com",
    });

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails");
    const response = await GET(request);

    expect(response.status).toBe(403);
  });
});

describe("/api/admin/outgoing-emails/[id]/retry", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (requireAdmin as jest.Mock).mockResolvedValue({
      id: "admin-1",
      role: "ADMIN",
      email: "admin@example.com",
    });
  });

  it("retries a failed email", async () => {
    (prisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
      id: "email-failed",
      status: OutgoingEmailStatus.FAILED,
      textBody: "Hallo, bitte melden Sie sich.",
      htmlBody: "<p>Hallo, bitte melden Sie sich.</p>",
      sensitiveTokensJson: null,
    });
    (prisma.outgoingEmail.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (processDueEmailOutboxBatch as jest.Mock).mockResolvedValue(1);

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails/email-failed/retry", { method: "POST" });
    const response = await POST(request, { params: Promise.resolve({ id: "email-failed" }) });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toContain("erneuten Versand eingeplant");
    expect(prisma.outgoingEmail.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "email-failed",
          status: OutgoingEmailStatus.FAILED,
          toRecipients: { not: "[entfernt – Gastanmeldung – Aufbewahrungsfrist abgelaufen]" },
        },
        data: expect.objectContaining({
          status: OutgoingEmailStatus.RETRYING,
          lockedUntil: null,
          lastError: null,
        }),
      })
    );
    expect(processDueEmailOutboxBatch).toHaveBeenCalled();
  });

  it("retries a failed email whose one-time tokens are still stored", async () => {
    (prisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
      id: "email-failed",
      status: OutgoingEmailStatus.FAILED,
      textBody: "Link: https://example.com/passwort-zuruecksetzen/***TOKEN_0***",
      htmlBody: "<p>Link: https://example.com/passwort-zuruecksetzen/***TOKEN_0***</p>",
      sensitiveTokensJson: JSON.stringify(["real-token"]),
    });
    (prisma.outgoingEmail.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (processDueEmailOutboxBatch as jest.Mock).mockResolvedValue(1);

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails/email-failed/retry", { method: "POST" });
    const response = await POST(request, { params: Promise.resolve({ id: "email-failed" }) });

    expect(response.status).toBe(200);
  });

  it("rejects retry when one-time tokens were pruned and only placeholders remain", async () => {
    // Ohne gespeicherte Token würde der Versand ***TOKEN_0*** statt eines
    // funktionierenden Links ausliefern
    (prisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
      id: "email-failed",
      status: OutgoingEmailStatus.FAILED,
      textBody: "Link: https://example.com/passwort-zuruecksetzen/***TOKEN_0***",
      htmlBody: "<p>Link: https://example.com/passwort-zuruecksetzen/***TOKEN_0***</p>",
      sensitiveTokensJson: null,
    });

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails/email-failed/retry", { method: "POST" });
    const response = await POST(request, { params: Promise.resolve({ id: "email-failed" }) });
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain("Sicherheits-Links");
    expect(prisma.outgoingEmail.updateMany).not.toHaveBeenCalled();
  });

  it("rejects retry for non-failed email", async () => {
    (prisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
      id: "email-sent",
      status: OutgoingEmailStatus.SENT,
    });

    const request = new NextRequest("http://localhost:3000/api/admin/outgoing-emails/email-sent/retry", { method: "POST" });
    const response = await POST(request, { params: Promise.resolve({ id: "email-sent" }) });
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain("Nur fehlgeschlagene E-Mails");
    expect(prisma.outgoingEmail.updateMany).not.toHaveBeenCalled();
  });
});
