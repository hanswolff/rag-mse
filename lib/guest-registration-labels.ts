import type { GuestRegistrationStatus } from "@prisma/client";
import { pluralize } from "@/lib/pluralization";

export const GUEST_REGISTRATION_STATUS_LABELS: Record<GuestRegistrationStatus, string> = {
  UNCONFIRMED: "Unbestätigt",
  PENDING: "Offen",
  APPROVED: "Zugelassen",
  REJECTED: "Abgelehnt",
};

export const GUEST_REGISTRATIONS_CHANGED_EVENT = "guest-registrations-changed";

export const GUEST_REJECTION_REASON_MAX_LENGTH = 500;
export const GUEST_REJECTION_REASON_HINT = "Der Grund wird dem Gast so mitgeteilt.";

export type GuestDecision = "APPROVED" | "REJECTED";

export function formatPendingGuests(count: number): string {
  return count > 0 ? `+${count} offen` : "";
}

export function formatGuestCount(count: number): string {
  return `${count} ${pluralize(count, "Gast", "Gäste")}`;
}

export function formatAffectedGuestsHint(count: number): string {
  return `${formatGuestCount(count)} betroffen – ${pluralize(count, "er wird", "sie werden")} nicht automatisch benachrichtigt.`;
}
