import { GuestRegistrationSource, GuestRegistrationStatus, type GuestRegistration } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enqueueRenderedEmail, renderTemplateEmail, type RenderedEmail } from "@/lib/email-sender";
import { getAdminEmailRecipients } from "@/lib/email/admin-recipients";
import { getAppUrl } from "@/lib/site-config";
import { logError, logInfo, maskEmail } from "@/lib/logger";
import { buildAppPageUrl, hasEventStarted } from "@/lib/guest-registration";
import {
  GUEST_SIGNUP_EVENT_SELECT,
  buildGuestEmailEventVariables,
  type GuestSignupEvent,
} from "@/lib/guest-registration-signup";

export const GUEST_WITHDRAWAL_EMAIL_TEMPLATES = {
  guest: "gastanmeldung-zurueckgezogen",
  admin: "gastanmeldung-admin-zurueckgezogen",
} as const;

const WITHDRAWABLE_STATUSES: GuestRegistrationStatus[] = [
  GuestRegistrationStatus.UNCONFIRMED,
  GuestRegistrationStatus.PENDING,
  GuestRegistrationStatus.APPROVED,
];

type WithdrawableRegistration = GuestRegistration & { email: string; event: GuestSignupEvent };

export async function findGuestWithdrawal(
  tokenHash: string,
  now = new Date()
): Promise<WithdrawableRegistration | null> {
  const registration = await prisma.guestRegistration.findUnique({
    where: { withdrawTokenHash: tokenHash },
    include: { event: { select: GUEST_SIGNUP_EVENT_SELECT } },
  });

  if (
    !registration ||
    registration.source !== GuestRegistrationSource.SELF ||
    !WITHDRAWABLE_STATUSES.includes(registration.status) ||
    !registration.email ||
    !registration.withdrawTokenExpiresAt ||
    hasEventStarted(registration.event, now)
  ) {
    return null;
  }
  return { ...registration, email: registration.email };
}

async function renderGuestConfirmation(registration: WithdrawableRegistration): Promise<RenderedEmail> {
  const appUrl = getAppUrl();
  return renderTemplateEmail({
    template: GUEST_WITHDRAWAL_EMAIL_TEMPLATES.guest,
    to: registration.email,
    variables: {
      ...(await buildGuestEmailEventVariables(registration.event)),
      guestName: registration.name,
      eventUrl: buildAppPageUrl(appUrl, `/termine/${registration.event.id}`),
      contactUrl: buildAppPageUrl(appUrl, "/kontakt"),
    },
  });
}

async function renderAdminNotification(registration: WithdrawableRegistration): Promise<RenderedEmail | null> {
  if (registration.status !== GuestRegistrationStatus.APPROVED) {
    return null;
  }
  const recipients = getAdminEmailRecipients();
  if (recipients.length === 0) {
    logError("guest_registration_withdrawal_admin_notification_skipped", "ADMIN_EMAILS not configured", {
      guestRegistrationId: registration.id,
    });
    return null;
  }

  const appUrl = getAppUrl();
  return renderTemplateEmail({
    template: GUEST_WITHDRAWAL_EMAIL_TEMPLATES.admin,
    to: recipients,
    variables: {
      ...(await buildGuestEmailEventVariables(registration.event)),
      guestName: registration.name,
      guestEmail: registration.email,
      eventUrl: buildAppPageUrl(appUrl, `/termine/${registration.event.id}`),
      adminUrl: buildAppPageUrl(appUrl, "/admin/gastanmeldungen"),
    },
  });
}

export async function withdrawGuestRegistration(tokenHash: string, now = new Date()): Promise<boolean> {
  const registration = await findGuestWithdrawal(tokenHash, now);
  if (!registration) {
    return false;
  }

  const guestEmail = await renderGuestConfirmation(registration);
  const adminEmail = await renderAdminNotification(registration);

  const withdrawn = await prisma.$transaction(async (tx) => {
    const { count } = await tx.guestRegistration.deleteMany({
      where: { id: registration.id, withdrawTokenHash: tokenHash, status: registration.status },
    });
    if (count === 0) {
      return false;
    }
    await enqueueRenderedEmail(guestEmail, tx);
    if (adminEmail) {
      await enqueueRenderedEmail(adminEmail, tx);
    }
    return true;
  });

  if (withdrawn) {
    logInfo("guest_registration_withdrawn", "Guest registration withdrawn by guest", {
      guestRegistrationId: registration.id,
      eventId: registration.event.id,
      status: registration.status,
      email: maskEmail(registration.email),
    });
  }
  return withdrawn;
}
