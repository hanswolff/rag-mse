import { subDays } from "date-fns";
import { GuestRegistrationSource, GuestRegistrationStatus, OutgoingEmailStatus, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logError } from "@/lib/logger";
import { getGermanDateString, parseDateAndTime } from "@/lib/date-picker-utils";
import { GUEST_CONFIRM_TOKEN_VALIDITY_HOURS } from "@/lib/guest-registration";
import { ANONYMIZED_GUEST_EMAIL_PLACEHOLDER, anonymizeEmailError } from "@/lib/email/redact";
import { GUEST_REGISTRATION_EMAIL_TEMPLATES } from "@/lib/email/guest-templates";
import { PRUNED_ATTACHMENTS_MARKER } from "@/lib/email/types";

export const GUEST_REGISTRATION_RETENTION_DAYS = 30;
export const GUEST_EMAIL_RETENTION_DAYS = 30;
export const GUEST_EMAIL_ANONYMIZE_BATCH_SIZE = 200;
const GUEST_EMAIL_UPDATE_CHUNK_SIZE = 25;

export interface GuestRetentionResult {
  deletedUnconfirmedGuestRegistrations: number;
  deletedUnapprovedGuestRegistrations: number;
  anonymizedGuestRegistrations: number;
  anonymizedGuestEmails: number;
}

export function getGuestRegistrationRetentionCutoff(now: Date): Date {
  return subDays(parseDateAndTime(getGermanDateString(now), "00:00"), GUEST_REGISTRATION_RETENTION_DAYS);
}

async function deleteExpiredUnconfirmed(now: Date): Promise<number> {
  const { count } = await prisma.guestRegistration.deleteMany({
    where: {
      source: GuestRegistrationSource.SELF,
      status: GuestRegistrationStatus.UNCONFIRMED,
      OR: [
        { confirmTokenExpiresAt: { lte: now } },
        {
          confirmTokenExpiresAt: null,
          updatedAt: { lte: new Date(now.getTime() - GUEST_CONFIRM_TOKEN_VALIDITY_HOURS * 60 * 60 * 1000) },
        },
      ],
    },
  });
  return count;
}

async function deleteExpiredUnapproved(cutoff: Date): Promise<number> {
  const { count } = await prisma.guestRegistration.deleteMany({
    where: {
      source: GuestRegistrationSource.SELF,
      status: { in: [GuestRegistrationStatus.PENDING, GuestRegistrationStatus.REJECTED] },
      event: { date: { lt: cutoff } },
    },
  });
  return count;
}

async function anonymizeExpiredRegistrations(cutoff: Date): Promise<number> {
  const { count } = await prisma.guestRegistration.updateMany({
    where: {
      source: GuestRegistrationSource.SELF,
      event: { date: { lt: cutoff } },
      OR: [
        { email: { not: null } },
        { phone: { not: null } },
        { rejectionReason: { not: null } },
        { confirmTokenHash: { not: null } },
        { confirmTokenExpiresAt: { not: null } },
        { withdrawTokenHash: { not: null } },
        { withdrawTokenExpiresAt: { not: null } },
      ],
    },
    data: {
      email: null,
      phone: null,
      rejectionReason: null,
      confirmTokenHash: null,
      confirmTokenExpiresAt: null,
      withdrawTokenHash: null,
      withdrawTokenExpiresAt: null,
    },
  });
  return count;
}

function expiredGuestEmailsWhere(now: Date) {
  return {
    template: { in: [...GUEST_REGISTRATION_EMAIL_TEMPLATES] },
    status: { in: [OutgoingEmailStatus.SENT, OutgoingEmailStatus.FAILED] },
    createdAt: { lt: subDays(now, GUEST_EMAIL_RETENTION_DAYS) },
    toRecipients: { not: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER },
  } satisfies Prisma.OutgoingEmailWhereInput;
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

async function anonymizeExpiredGuestEmails(now: Date): Promise<number> {
  const where = expiredGuestEmailsWhere(now);
  const expired = await prisma.outgoingEmail.findMany({
    where,
    select: { id: true, lastError: true },
    orderBy: { createdAt: "asc" },
    take: GUEST_EMAIL_ANONYMIZE_BATCH_SIZE,
  });

  let anonymized = 0;
  for (const emails of chunk(expired, GUEST_EMAIL_UPDATE_CHUNK_SIZE)) {
    const results = await prisma.$transaction(
      emails.map((email) =>
        prisma.outgoingEmail.updateMany({
          where: { ...where, id: email.id },
          data: {
            toRecipients: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
            subject: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
            textBody: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
            htmlBody: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
            sensitiveTokensJson: null,
            lastError: email.lastError === null ? null : anonymizeEmailError(email.lastError),
          },
        })
      )
    );
    anonymized += results.reduce((sum, result) => sum + result.count, 0);
  }

  if (expired.length > 0) {
    await prisma.outgoingEmail.updateMany({
      where: {
        id: { in: expired.map((email) => email.id) },
        toRecipients: ANONYMIZED_GUEST_EMAIL_PLACEHOLDER,
        attachmentsJson: { not: null, notIn: [PRUNED_ATTACHMENTS_MARKER] },
      },
      data: { attachmentsJson: PRUNED_ATTACHMENTS_MARKER },
    });
  }

  return anonymized;
}

async function runStep(step: string, action: () => Promise<number>): Promise<number> {
  try {
    return await action();
  } catch (error) {
    logError("guest_retention_step_failed", "Guest retention step failed", {
      step,
      error: error instanceof Error ? error.message : String(error),
    });
    return 0;
  }
}

export async function applyGuestRetention(now: Date = new Date()): Promise<GuestRetentionResult> {
  const cutoff = getGuestRegistrationRetentionCutoff(now);
  return {
    deletedUnconfirmedGuestRegistrations: await runStep("deleteUnconfirmed", () => deleteExpiredUnconfirmed(now)),
    deletedUnapprovedGuestRegistrations: await runStep("deleteUnapproved", () => deleteExpiredUnapproved(cutoff)),
    anonymizedGuestRegistrations: await runStep("anonymizeRegistrations", () => anonymizeExpiredRegistrations(cutoff)),
    anonymizedGuestEmails: await runStep("anonymizeEmails", () => anonymizeExpiredGuestEmails(now)),
  };
}
