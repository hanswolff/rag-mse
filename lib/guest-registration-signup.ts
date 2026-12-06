import {
  GuestRegistrationSource,
  GuestRegistrationStatus,
  VoteType,
  type Event,
  type GuestRegistration,
  type Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enqueueRenderedEmail, renderTemplateEmail, type RenderedEmail } from "@/lib/email-sender";
import { getAdminEmailRecipients } from "@/lib/email/admin-recipients";
import { formatDate, formatTime } from "@/lib/date-utils";
import { getAppUrl } from "@/lib/site-config";
import { createShootingRangeLookup, getEventLocationDisplay, getRangeNameFromLocation } from "@/lib/event-location";
import { isUniqueConstraintError } from "@/lib/prisma-errors";
import { logError, logInfo, maskEmail } from "@/lib/logger";
import {
  GUEST_CONFIRM_TOKEN_VALIDITY_HOURS,
  buildAppPageUrl,
  buildGuestConfirmUrl,
  buildGuestWithdrawUrl,
  generateGuestToken,
  getGuestConfirmExpiryDate,
  getGuestWithdrawExpiryDate,
  hashGuestToken,
  isGuestRegistrationOpen,
} from "@/lib/guest-registration";

export const GUEST_REGISTRATION_NEUTRAL_MESSAGE =
  "Bitte bestätigen Sie Ihre E-Mail-Adresse über den Link, den wir Ihnen geschickt haben.";

export const GUEST_EMAIL_TEMPLATES = {
  confirm: "gastanmeldung-bestaetigen",
  alreadyRegistered: "gastanmeldung-bereits-angemeldet",
  alreadyRegisteredByAdmin: "gastanmeldung-bereits-eingetragen",
  rejected: "gastanmeldung-nicht-moeglich",
  hasAccount: "gastanmeldung-konto-vorhanden",
  received: "gastanmeldung-eingegangen",
  adminNotification: "gastanmeldung-admin-neu",
} as const;

export type GuestSignupEvent = Pick<
  Event,
  "id" | "title" | "date" | "timeFrom" | "timeTo" | "location" | "visibility" | "guestRegistrationOpen"
>;

export const GUEST_SIGNUP_EVENT_SELECT = {
  id: true,
  title: true,
  date: true,
  timeFrom: true,
  timeTo: true,
  location: true,
  visibility: true,
  guestRegistrationOpen: true,
} as const satisfies Prisma.EventSelect;

export interface GuestSignupInput {
  name: string;
  email: string;
  phone: string | null;
}

export type GuestSignupOutcome =
  | "created"
  | "confirmation-resent"
  | "already-registered"
  | "rejected"
  | "has-account"
  | "concurrent";

export function buildGuestEventVariables(
  event: Pick<Event, "title" | "date" | "timeFrom" | "timeTo" | "location">
): { eventTitle: string; eventDate: string; eventTime: string; eventLocation: string } {
  const eventDate = formatDate(event.date.toISOString());
  return {
    eventTitle: event.title || `Termin am ${eventDate}`,
    eventDate,
    eventTime: `${formatTime(event.timeFrom)} - ${formatTime(event.timeTo)}`,
    eventLocation: event.location,
  };
}

async function resolveEventLocationDisplay(location: string): Promise<string> {
  const range = await prisma.shootingRange.findUnique({
    where: { name: getRangeNameFromLocation(location) },
    select: { name: true, street: true, postalCode: true, city: true },
  });
  return getEventLocationDisplay(location, createShootingRangeLookup(range ? [range] : []));
}

export async function buildGuestEmailEventVariables(
  event: Pick<Event, "title" | "date" | "timeFrom" | "timeTo" | "location">
): Promise<ReturnType<typeof buildGuestEventVariables>> {
  return { ...buildGuestEventVariables(event), eventLocation: await resolveEventLocationDisplay(event.location) };
}

async function renderGuestEmail(
  template: string,
  to: string | string[],
  event: GuestSignupEvent,
  variables: Record<string, string> = {}
): Promise<RenderedEmail> {
  return renderTemplateEmail({
    template,
    to,
    variables: { ...(await buildGuestEmailEventVariables(event)), ...variables },
  });
}

function confirmTokenData(now: Date) {
  const token = generateGuestToken();
  return {
    token,
    data: { confirmTokenHash: hashGuestToken(token), confirmTokenExpiresAt: getGuestConfirmExpiryDate(now) },
  };
}

export function createGuestWithdrawToken(event: Pick<Event, "date" | "timeFrom">) {
  const token = generateGuestToken();
  return {
    token,
    data: { withdrawTokenHash: hashGuestToken(token), withdrawTokenExpiresAt: getGuestWithdrawExpiryDate(event) },
  };
}

async function prepareConfirmation(event: GuestSignupEvent, input: GuestSignupInput, now: Date) {
  const confirm = confirmTokenData(now);
  const withdraw = createGuestWithdrawToken(event);
  const appUrl = getAppUrl();
  const email = await renderGuestEmail(GUEST_EMAIL_TEMPLATES.confirm, input.email, event, {
    guestName: input.name,
    confirmUrl: buildGuestConfirmUrl(appUrl, confirm.token),
    confirmValidityHours: String(GUEST_CONFIRM_TOKEN_VALIDITY_HOURS),
    withdrawUrl: buildGuestWithdrawUrl(appUrl, withdraw.token),
  });
  return { confirm, withdraw, email };
}

async function hasUserAccount(email: string, rawEmail: string): Promise<boolean> {
  const user = await prisma.user.findFirst({
    where: { email: { in: Array.from(new Set([email, rawEmail])) } },
    select: { id: true },
  });
  return user !== null;
}

async function createRegistration(
  event: GuestSignupEvent,
  input: GuestSignupInput,
  now: Date
): Promise<GuestSignupOutcome> {
  const { confirm, withdraw, email } = await prepareConfirmation(event, input, now);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.guestRegistration.create({
        data: {
          eventId: event.id,
          name: input.name,
          email: input.email,
          phone: input.phone,
          vote: VoteType.JA,
          source: GuestRegistrationSource.SELF,
          status: GuestRegistrationStatus.UNCONFIRMED,
          ...confirm.data,
          ...withdraw.data,
        },
      });
      await enqueueRenderedEmail(email, tx);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return "concurrent";
    }
    throw error;
  }
  return "created";
}

async function renewConfirmation(
  event: GuestSignupEvent,
  existing: GuestRegistration,
  input: GuestSignupInput,
  now: Date
): Promise<GuestSignupOutcome> {
  const { confirm, withdraw, email } = await prepareConfirmation(event, input, now);

  const updated = await prisma.$transaction(async (tx) => {
    const { count } = await tx.guestRegistration.updateMany({
      where: { id: existing.id, status: GuestRegistrationStatus.UNCONFIRMED },
      data: { name: input.name, phone: input.phone, ...confirm.data, ...withdraw.data },
    });
    if (count === 1) {
      await enqueueRenderedEmail(email, tx);
    }
    return count === 1;
  });
  return updated ? "confirmation-resent" : "concurrent";
}

async function remindAlreadyRegistered(
  event: GuestSignupEvent,
  existing: GuestRegistration,
  recipient: string
): Promise<GuestSignupOutcome> {
  const withdraw = createGuestWithdrawToken(event);
  const email = await renderGuestEmail(GUEST_EMAIL_TEMPLATES.alreadyRegistered, recipient, event, {
    withdrawUrl: buildGuestWithdrawUrl(getAppUrl(), withdraw.token),
  });

  const updated = await prisma.$transaction(async (tx) => {
    const { count } = await tx.guestRegistration.updateMany({
      where: { id: existing.id, status: existing.status },
      data: withdraw.data,
    });
    if (count === 1) {
      await enqueueRenderedEmail(email, tx);
    }
    return count === 1;
  });
  return updated ? "already-registered" : "concurrent";
}

async function enqueueSingle(
  template: string,
  recipient: string,
  event: GuestSignupEvent,
  variables: Record<string, string>
): Promise<void> {
  await enqueueRenderedEmail(await renderGuestEmail(template, recipient, event, variables));
}

export async function submitGuestRegistration(
  event: GuestSignupEvent,
  input: GuestSignupInput & { rawEmail: string },
  now = new Date()
): Promise<GuestSignupOutcome> {
  const appUrl = getAppUrl();

  if (await hasUserAccount(input.email, input.rawEmail)) {
    await enqueueSingle(GUEST_EMAIL_TEMPLATES.hasAccount, input.email, event, {
      eventUrl: buildAppPageUrl(appUrl, `/termine/${event.id}`),
    });
    return "has-account";
  }

  const existing = await prisma.guestRegistration.findUnique({
    where: { eventId_email: { eventId: event.id, email: input.email } },
  });

  if (!existing) {
    return createRegistration(event, input, now);
  }

  switch (existing.status) {
    case GuestRegistrationStatus.UNCONFIRMED:
      return renewConfirmation(event, existing, input, now);
    case GuestRegistrationStatus.REJECTED:
      await enqueueSingle(GUEST_EMAIL_TEMPLATES.rejected, input.email, event, {
        contactUrl: buildAppPageUrl(appUrl, "/kontakt"),
      });
      return "rejected";
    default:
      if (existing.source === GuestRegistrationSource.ADMIN) {
        await enqueueSingle(GUEST_EMAIL_TEMPLATES.alreadyRegisteredByAdmin, input.email, event, {
          contactUrl: buildAppPageUrl(appUrl, "/kontakt"),
        });
        return "already-registered";
      }
      return remindAlreadyRegistered(event, existing, input.email);
  }
}

export type GuestConfirmationFailure = "invalid" | "expired" | "closed";
export type GuestConfirmationState = "valid" | GuestConfirmationFailure;

type RegistrationWithEvent = GuestRegistration & { event: GuestSignupEvent };

export type GuestConfirmationLookup =
  | { state: "invalid"; registration: null }
  | { state: Exclude<GuestConfirmationState, "invalid">; registration: RegistrationWithEvent };

export function isGuestConfirmationFailure(state: GuestConfirmationState): state is GuestConfirmationFailure {
  return state !== "valid";
}

export async function findGuestConfirmation(tokenHash: string, now = new Date()): Promise<GuestConfirmationLookup> {
  const registration = await prisma.guestRegistration.findUnique({
    where: { confirmTokenHash: tokenHash },
    include: { event: { select: GUEST_SIGNUP_EVENT_SELECT } },
  });

  if (!registration) {
    return { state: "invalid", registration: null };
  }
  if (registration.status !== GuestRegistrationStatus.UNCONFIRMED) {
    return { state: "invalid", registration: null };
  }
  if (!registration.confirmTokenExpiresAt || registration.confirmTokenExpiresAt <= now) {
    return { state: "expired", registration };
  }
  if (!isGuestRegistrationOpen(registration.event, now)) {
    return { state: "closed", registration };
  }
  return { state: "valid", registration };
}

async function renderAdminNotification(
  registration: GuestRegistration,
  event: GuestSignupEvent
): Promise<RenderedEmail | null> {
  const recipients = getAdminEmailRecipients();
  if (recipients.length === 0) {
    logError("guest_registration_admin_notification_skipped", "ADMIN_EMAILS not configured", {
      guestRegistrationId: registration.id,
    });
    return null;
  }

  return renderGuestEmail(GUEST_EMAIL_TEMPLATES.adminNotification, recipients, event, {
    guestName: registration.name,
    guestEmail: registration.email ?? "",
    guestPhone: registration.phone ?? "nicht angegeben",
    adminUrl: buildAppPageUrl(getAppUrl(), "/admin/gastanmeldungen"),
  });
}

export async function confirmGuestRegistration(tokenHash: string, now = new Date()): Promise<GuestConfirmationState> {
  const lookup = await findGuestConfirmation(tokenHash, now);
  if (lookup.state !== "valid") {
    return lookup.state;
  }
  const { registration } = lookup;
  if (!registration.email) {
    return "invalid";
  }

  const { event } = registration;
  const withdraw = createGuestWithdrawToken(event);
  const guestEmail = await renderGuestEmail(GUEST_EMAIL_TEMPLATES.received, registration.email, event, {
    guestName: registration.name,
    withdrawUrl: buildGuestWithdrawUrl(getAppUrl(), withdraw.token),
  });
  const adminEmail = await renderAdminNotification(registration, event);

  const confirmed = await prisma.$transaction(async (tx) => {
    const updated = await tx.guestRegistration.updateMany({
      where: { id: registration.id, status: GuestRegistrationStatus.UNCONFIRMED, confirmTokenHash: tokenHash },
      data: {
        status: GuestRegistrationStatus.PENDING,
        confirmedAt: now,
        confirmTokenHash: null,
        confirmTokenExpiresAt: null,
        ...withdraw.data,
      },
    });
    if (updated.count === 0) {
      return false;
    }
    await enqueueRenderedEmail(guestEmail, tx);
    if (adminEmail) {
      await enqueueRenderedEmail(adminEmail, tx);
    }
    return true;
  });

  if (!confirmed) {
    return "invalid";
  }

  logInfo("guest_registration_confirmed", "Guest registration confirmed", {
    guestRegistrationId: registration.id,
    eventId: event.id,
    email: maskEmail(registration.email),
  });
  return "valid";
}
