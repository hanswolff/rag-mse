import { GuestRegistrationSource, GuestRegistrationStatus, Visibility, type Event, type Prisma } from "@prisma/client";
import { buildEventDateTime } from "@/lib/dates";
import { generateRandomToken, hashToken } from "@/lib/crypto-utils";

export type GuestRegistrationWindow = Pick<Event, "guestRegistrationOpen" | "visibility" | "date" | "timeFrom">;

export const GUEST_REGISTRATION_REQUIRES_PUBLIC_ERROR =
  "Gastanmeldungen können nur bei öffentlichen Terminen geöffnet werden";

export const PARTICIPATING_GUEST_REGISTRATIONS = {
  status: GuestRegistrationStatus.APPROVED,
} as const satisfies Prisma.GuestRegistrationWhereInput;

export const PENDING_GUEST_REGISTRATIONS = {
  source: GuestRegistrationSource.SELF,
  status: GuestRegistrationStatus.PENDING,
} as const satisfies Prisma.GuestRegistrationWhereInput;

export const ACTIVE_GUEST_REGISTRATIONS = {
  source: GuestRegistrationSource.SELF,
  status: { in: [GuestRegistrationStatus.PENDING, GuestRegistrationStatus.APPROVED] },
} satisfies Prisma.GuestRegistrationWhereInput;

export const GUEST_REGISTRATION_CLOSED_ERROR = "Die Gastanmeldung für diesen Termin ist geschlossen.";
export const GUEST_REGISTRATION_MIN_FILL_DURATION_MS = 2_000;
export const GUEST_CONFIRM_TOKEN_VALIDITY_HOURS = 24;
const GUEST_TOKEN_LENGTH = 32;

export function isGuestRegistrationOpen(event: GuestRegistrationWindow, now: Date): boolean {
  return (
    event.guestRegistrationOpen &&
    event.visibility === Visibility.PUBLIC &&
    now < buildEventDateTime(event.date, event.timeFrom)
  );
}

export type GuestRegistrationAvailability = "open" | "closed" | null;

export function getGuestRegistrationAvailability(
  event: GuestRegistrationWindow,
  now: Date
): GuestRegistrationAvailability {
  if (!event.guestRegistrationOpen || event.visibility !== Visibility.PUBLIC) {
    return null;
  }
  return isGuestRegistrationOpen(event, now) ? "open" : "closed";
}

export function generateGuestToken(): string {
  return generateRandomToken(GUEST_TOKEN_LENGTH);
}

export function hashGuestToken(token: string): string {
  return hashToken(token);
}

export function getGuestConfirmExpiryDate(now: Date): Date {
  return new Date(now.getTime() + GUEST_CONFIRM_TOKEN_VALIDITY_HOURS * 60 * 60 * 1000);
}

export function getGuestWithdrawExpiryDate(event: Pick<Event, "date" | "timeFrom">): Date {
  return buildEventDateTime(event.date, event.timeFrom);
}

export function hasEventStarted(event: Pick<Event, "date" | "timeFrom">, now: Date): boolean {
  return now >= buildEventDateTime(event.date, event.timeFrom);
}

export function buildAppPageUrl(appUrl: string, path: string): string {
  return `${appUrl.replace(/\/+$/, "")}${path}`;
}

export function buildGuestConfirmUrl(appUrl: string, token: string): string {
  return buildAppPageUrl(appUrl, `/gastanmeldung/bestaetigen/${token}`);
}

export function buildGuestWithdrawUrl(appUrl: string, token: string): string {
  return buildAppPageUrl(appUrl, `/gastanmeldung/zurueckziehen/${token}`);
}
