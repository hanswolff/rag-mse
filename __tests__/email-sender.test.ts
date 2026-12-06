import nodemailer from "nodemailer";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { renderEmailTemplate } from "../lib/email-templates";
import { classifyEmailError } from "../lib/email/error-classification";
import { getNextRetryTimeForTransientFailure } from "../lib/email/utils";
import { processDueEmailOutboxBatch, stopEmailOutboxWorkerForTests } from "../lib/email/outbox-worker";
import { sendTemplateEmail } from "../lib/email-sender";
import { prisma } from "../lib/prisma";

jest.mock("nodemailer");
jest.mock("../lib/email-templates");
jest.mock("../lib/prisma", () => ({
  prisma: {
    outgoingEmail: {
      create: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

const mockSendMail = jest.fn();
const mockCreateTransport = jest.mocked(nodemailer.createTransport);
const mockRenderEmailTemplate = jest.mocked(renderEmailTemplate);
const mockPrisma = prisma as jest.Mocked<typeof prisma>;

describe("Email Sender", () => {
  beforeEach(() => {
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_USER = "test@example.com";
    process.env.SMTP_PASSWORD = "password";
    process.env.SMTP_FROM = "noreply@example.com";

    jest.clearAllMocks();
    stopEmailOutboxWorkerForTests();

    mockCreateTransport.mockReturnValue({
      sendMail: mockSendMail,
    } as unknown as ReturnType<typeof nodemailer.createTransport>);

    mockRenderEmailTemplate.mockResolvedValue({
      subject: "Test Subject",
      body: "Test Body",
    });
  });

  describe("sendTemplateEmail", () => {
    it("queues email in database", async () => {
      (mockPrisma.outgoingEmail.create as jest.Mock).mockResolvedValue({
        id: "mail-1",
        toRecipients: "recipient@example.com",
      });

      const result = await sendTemplateEmail({
        template: "test-template",
        variables: { name: "Test" },
        to: "recipient@example.com",
      });

      expect(mockPrisma.outgoingEmail.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            template: "test-template",
            toRecipients: "recipient@example.com",
            subject: "Test Subject",
            textBody: "Test Body",
            htmlBody: expect.stringContaining("<!DOCTYPE html>") && expect.stringContaining("Test Body"),
            attachmentsJson: null,
          }),
        })
      );
      expect(result).toEqual({ queued: true, outboxId: "mail-1" });
    });

    it("stores attachments in outbox", async () => {
      (mockPrisma.outgoingEmail.create as jest.Mock).mockResolvedValue({
        id: "mail-2",
        toRecipients: "recipient@example.com",
      });

      await sendTemplateEmail({
        template: "test-template",
        variables: { name: "Test" },
        to: "recipient@example.com",
        attachments: [
          {
            filename: "termin.ics",
            content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n",
            contentType: "text/calendar; charset=utf-8; method=PUBLISH",
          },
        ],
      });

      expect(mockPrisma.outgoingEmail.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            attachmentsJson: expect.any(String),
          }),
        })
      );
    });

    it("throws for empty recipients", async () => {
      await expect(sendTemplateEmail({ template: "test", variables: {}, to: "   " })).rejects.toThrow(
        "Mindestens ein E-Mail-Empfänger ist erforderlich"
      );
    });
  });

  describe("processDueEmailOutboxBatch", () => {
    it("sends queued email and marks as sent", async () => {
      const firstQueuedAt = new Date("2026-02-08T10:00:00.000Z");
      const lastAttemptAt = new Date("2026-02-08T10:01:00.000Z");

      (mockPrisma.outgoingEmail.findFirst as jest.Mock)
        .mockResolvedValueOnce({ id: "mail-1" })
        .mockResolvedValueOnce(null);
      (mockPrisma.outgoingEmail.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (mockPrisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
        id: "mail-1",
        template: "contact",
        toRecipients: "a@example.com, b@example.com",
        subject: "Subject",
        textBody: "Body",
        htmlBody: "Body",
        attachmentsJson: null,
        attemptCount: 1,
        firstQueuedAt,
        lastAttemptAt,
      });
      mockSendMail.mockResolvedValue({ messageId: "m-1" });
      (mockPrisma.outgoingEmail.update as jest.Mock).mockResolvedValue({});

      const processed = await processDueEmailOutboxBatch();

      expect(processed).toBe(1);
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "\"RAG Schießsport MSE\" <noreply@example.com>",
        to: "a@example.com, b@example.com",
        subject: "Subject",
      })
    );
      expect(mockPrisma.outgoingEmail.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "mail-1" },
          data: expect.objectContaining({
            status: "SENT",
            lastError: null,
          }),
        })
      );
    });

    it("restores one-time tokens for sending and clears them once sent", async () => {
      const firstQueuedAt = new Date("2026-02-08T10:00:00.000Z");

      (mockPrisma.outgoingEmail.findFirst as jest.Mock)
        .mockResolvedValueOnce({ id: "mail-token" })
        .mockResolvedValueOnce(null);
      (mockPrisma.outgoingEmail.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (mockPrisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
        id: "mail-token",
        template: "passwort-zuruecksetzen",
        toRecipients: "a@example.com",
        subject: "Subject",
        textBody: "Link: https://example.com/passwort-zuruecksetzen/***TOKEN_0***",
        htmlBody: "<p>Link: https://example.com/passwort-zuruecksetzen/***TOKEN_0***</p>",
        attachmentsJson: null,
        sensitiveTokensJson: JSON.stringify(["geheimes-token"]),
        attemptCount: 1,
        firstQueuedAt,
      });
      mockSendMail.mockResolvedValue({ messageId: "m-token" });
      (mockPrisma.outgoingEmail.update as jest.Mock).mockResolvedValue({});

      await processDueEmailOutboxBatch();

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          text: "Link: https://example.com/passwort-zuruecksetzen/geheimes-token",
          html: "<p>Link: https://example.com/passwort-zuruecksetzen/geheimes-token</p>",
        })
      );
      expect(mockPrisma.outgoingEmail.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "SENT", sensitiveTokensJson: null }),
        })
      );
    });

    it("keeps one-time tokens on permanent failure so an admin retry still works", async () => {
      const firstQueuedAt = new Date("2026-02-08T10:00:00.000Z");

      (mockPrisma.outgoingEmail.findFirst as jest.Mock)
        .mockResolvedValueOnce({ id: "mail-token-fail" })
        .mockResolvedValueOnce(null);
      (mockPrisma.outgoingEmail.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (mockPrisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
        id: "mail-token-fail",
        template: "passwort-zuruecksetzen",
        toRecipients: "a@example.com",
        subject: "Subject",
        textBody: "Link: https://example.com/passwort-zuruecksetzen/***TOKEN_0***",
        htmlBody: "<p>Link</p>",
        attachmentsJson: null,
        sensitiveTokensJson: JSON.stringify(["geheimes-token"]),
        attemptCount: 1,
        firstQueuedAt,
      });
      mockSendMail.mockRejectedValue(new Error("Invalid credentials"));
      (mockPrisma.outgoingEmail.update as jest.Mock).mockResolvedValue({});

      await processDueEmailOutboxBatch();

      const failedUpdate = (mockPrisma.outgoingEmail.update as jest.Mock).mock.calls[0][0];
      expect(failedUpdate.data.status).toBe("FAILED");
      expect(failedUpdate.data).not.toHaveProperty("sensitiveTokensJson");
    });

    it("reclaims a PROCESSING email whose lock expired (crashed worker)", async () => {
      const firstQueuedAt = new Date("2026-02-08T10:00:00.000Z");

      (mockPrisma.outgoingEmail.findFirst as jest.Mock)
        .mockResolvedValueOnce({ id: "mail-crashed" })
        .mockResolvedValueOnce(null);
      (mockPrisma.outgoingEmail.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (mockPrisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
        id: "mail-crashed",
        template: "passwort-zuruecksetzen",
        toRecipients: "member@example.com",
        subject: "Subject",
        textBody: "Body",
        htmlBody: "Body",
        attachmentsJson: null,
        attemptCount: 2,
        firstQueuedAt,
        lastAttemptAt: new Date("2026-02-08T10:01:00.000Z"),
      });
      mockSendMail.mockResolvedValue({ messageId: "m-recovered" });
      (mockPrisma.outgoingEmail.update as jest.Mock).mockResolvedValue({});

      const processed = await processDueEmailOutboxBatch();
      expect(processed).toBe(1);

      // Die Claim-Query muss PROCESSING-Zeilen mit abgelaufenem Lock einschließen,
      // sonst bleiben E-Mails eines abgestürzten Prozesses für immer hängen.
      const claimWhere = (mockPrisma.outgoingEmail.findFirst as jest.Mock).mock.calls[0][0].where;
      const processingBranch = claimWhere.OR.find(
        (branch: { status?: unknown }) => branch.status === "PROCESSING"
      );
      expect(processingBranch).toBeDefined();
      expect(processingBranch.lockedUntil.lte).toBeInstanceOf(Date);

      const updateManyWhere = (mockPrisma.outgoingEmail.updateMany as jest.Mock).mock.calls[0][0].where;
      expect(updateManyWhere.id).toBe("mail-crashed");
      expect(updateManyWhere.OR.some(
        (branch: { status?: unknown }) => branch.status === "PROCESSING"
      )).toBe(true);

      expect(mockPrisma.outgoingEmail.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "mail-crashed" },
          data: expect.objectContaining({ status: "SENT" }),
        })
      );
    });

    it("schedules retry for transient SMTP errors", async () => {
      const now = new Date();
      const firstQueuedAt = new Date(now.getTime() - 10 * 60 * 1000);

      (mockPrisma.outgoingEmail.findFirst as jest.Mock)
        .mockResolvedValueOnce({ id: "mail-2" })
        .mockResolvedValueOnce(null);
      (mockPrisma.outgoingEmail.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (mockPrisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
        id: "mail-2",
        template: "contact",
        toRecipients: "a@example.com",
        subject: "Subject",
        textBody: "Body",
        htmlBody: "Body",
        attachmentsJson: null,
        attemptCount: 2,
        firstQueuedAt,
      });

      const transientError = new Error("Connection timeout") as Error & { code?: string };
      transientError.code = "ETIMEDOUT";
      mockSendMail.mockRejectedValue(transientError);
      (mockPrisma.outgoingEmail.update as jest.Mock).mockResolvedValue({});

      await processDueEmailOutboxBatch();

      expect(mockPrisma.outgoingEmail.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "mail-2" },
          data: expect.objectContaining({ status: "RETRYING" }),
        })
      );
    });

    it("marks permanent errors as failed", async () => {
      const firstQueuedAt = new Date("2026-02-08T10:00:00.000Z");

      (mockPrisma.outgoingEmail.findFirst as jest.Mock)
        .mockResolvedValueOnce({ id: "mail-3" })
        .mockResolvedValueOnce(null);
      (mockPrisma.outgoingEmail.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (mockPrisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
        id: "mail-3",
        template: "contact",
        toRecipients: "a@example.com",
        subject: "Subject",
        textBody: "Body",
        htmlBody: "Body",
        attachmentsJson: null,
        attemptCount: 1,
        firstQueuedAt,
      });

      mockSendMail.mockRejectedValue(new Error("Invalid credentials"));
      (mockPrisma.outgoingEmail.update as jest.Mock).mockResolvedValue({});

      await processDueEmailOutboxBatch();

      expect(mockPrisma.outgoingEmail.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "mail-3" },
          data: expect.objectContaining({ status: "FAILED" }),
        })
      );
    });

    it("writes attachments into dev-mode eml output", async () => {
      const devLogDir = await fs.mkdtemp(path.join(os.tmpdir(), "rag-mse-email-tests-"));

      try {
        process.env.EMAIL_DEV_MODE = "true";
        process.env.EMAIL_DEV_LOG_METHOD = "file";
        process.env.EMAIL_DEV_LOG_DIR = devLogDir;

        const firstQueuedAt = new Date("2026-02-08T10:00:00.000Z");
        const lastAttemptAt = new Date("2026-02-08T10:01:00.000Z");

        (mockPrisma.outgoingEmail.findFirst as jest.Mock)
          .mockResolvedValueOnce({ id: "mail-4" })
          .mockResolvedValueOnce(null);
        (mockPrisma.outgoingEmail.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
        (mockPrisma.outgoingEmail.findUnique as jest.Mock).mockResolvedValue({
          id: "mail-4",
          template: "termin-erinnerung",
          toRecipients: "a@example.com",
          subject: "Subject",
          textBody: "Body",
          htmlBody: "<p>Body</p>",
          attachmentsJson: JSON.stringify([
            {
              filename: "termin.ics",
              content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n",
              contentType: "text/calendar; charset=utf-8; method=PUBLISH",
            },
          ]),
          attemptCount: 1,
          firstQueuedAt,
          lastAttemptAt,
        });
        (mockPrisma.outgoingEmail.update as jest.Mock).mockResolvedValue({});

        const processed = await processDueEmailOutboxBatch();
        expect(processed).toBe(1);

        const files = await fs.readdir(devLogDir);
        expect(files.length).toBeGreaterThan(0);
        const emlPath = path.join(devLogDir, files[0]);
        const emlContent = await fs.readFile(emlPath, "utf8");

        expect(emlContent).toContain('Content-Type: multipart/mixed; boundary="mixed-mail-4-');
        expect(emlContent).toContain('Content-Disposition: attachment; filename="termin.ics"');
        expect(emlContent).toContain(Buffer.from("BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n", "utf8").toString("base64"));
        expect(mockSendMail).not.toHaveBeenCalled();
      } finally {
        delete process.env.EMAIL_DEV_MODE;
        delete process.env.EMAIL_DEV_LOG_METHOD;
        delete process.env.EMAIL_DEV_LOG_DIR;
        await fs.rm(devLogDir, { recursive: true, force: true });
      }
    });
  });

  describe("retry scheduling", () => {
    it("uses 2-minute delay for first three retries", () => {
      const now = new Date("2026-02-08T12:00:00.000Z");
      const firstQueuedAt = new Date("2026-02-08T11:00:00.000Z");

      const next = getNextRetryTimeForTransientFailure(3, firstQueuedAt, now);
      expect(next).not.toBeNull();
      expect(next?.getTime()).toBe(now.getTime() + 2 * 60 * 1000);
    });

    it("uses 10-minute delay after first three retries", () => {
      const now = new Date("2026-02-08T12:00:00.000Z");
      const firstQueuedAt = new Date("2026-02-08T11:00:00.000Z");

      const next = getNextRetryTimeForTransientFailure(4, firstQueuedAt, now);
      expect(next).not.toBeNull();
      expect(next?.getTime()).toBe(now.getTime() + 10 * 60 * 1000);
    });

    it("stops retrying after 24 hours", () => {
      const firstQueuedAt = new Date("2026-02-07T12:00:00.000Z");
      const now = new Date("2026-02-08T12:00:00.000Z");

      const next = getNextRetryTimeForTransientFailure(10, firstQueuedAt, now);
      expect(next).toBeNull();
    });
  });

  describe("classifyEmailError", () => {
    it("classifies transient errors", () => {
      const error = new Error("Connection timeout");
      const result = classifyEmailError(error);
      expect(result.type).toBe("transient");
    });

    it("classifies permanent errors", () => {
      const error = new Error("Invalid credentials");
      const result = classifyEmailError(error);
      expect(result.type).toBe("permanent");
    });

    it("classifies unknown errors", () => {
      const error = new Error("Unexpected condition");
      const result = classifyEmailError(error);
      expect(result.type).toBe("unknown");
    });
  });
});
