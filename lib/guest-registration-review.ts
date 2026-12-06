import {
  GuestRegistrationSource,
  GuestRegistrationStatus,
  type GuestRegistration,
  type Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatDateForStorage, getStartOfToday } from "@/lib/date-picker-utils";
import { enqueueRenderedEmail, renderTemplateEmail, type RenderedEmail } from "@/lib/email-sender";
import { buildEventIcsAttachment } from "@/lib/calendar";
import { getAppUrl } from "@/lib/site-config";
import { buildAppPageUrl, buildGuestWithdrawUrl, hasEventStarted } from "@/lib/guest-registration";
import { buildGuestEmailEventVariables, createGuestWithdrawToken } from "@/lib/guest-registration-signup";
import type { GuestDecision } from "@/lib/guest-registration-labels";

export const GUEST_DECISION_EMAIL_TEMPLATES = {
  APPROVED: "gastanmeldung-zugelassen",
  REJECTED: "gastanmeldung-abgelehnt",
} as const satisfies Record<GuestDecision, string>;

const SELF_REGISTRATION = { source: GuestRegistrationSource.SELF } as const satisfies Prisma.GuestRegistrationWhereInput;

const LIST_LIMIT = 500;

const REVIEW_EVENT_SELECT = {
  id: true,
  title: true,
  date: true,
  timeFrom: true,
  timeTo: true,
  location: true,
  cost: true,
} as const satisfies Prisma.EventSelect;

type ReviewEvent = Prisma.EventGetPayload<{ select: typeof REVIEW_EVENT_SELECT }>;

const ADMIN_GUEST_SELECT = {
  id: true,
  name: true,
  vote: true,
  source: true,
  status: true,
  email: true,
  phone: true,
  rejectionReason: true,
  createdAt: true,
  confirmedAt: true,
  decidedAt: true,
  decidedBy: { select: { name: true, email: true } },
} as const satisfies Prisma.GuestRegistrationSelect;

type AdminGuestRow = Prisma.GuestRegistrationGetPayload<{ select: typeof ADMIN_GUEST_SELECT }>;

export function isGuestRegistrationDecidable(
  registration: Pick<GuestRegistration, "source" | "status">,
  event: Pick<ReviewEvent, "date" | "timeFrom">,
  now: Date
): boolean {
  return (
    registration.source === GuestRegistrationSource.SELF &&
    registration.status !== GuestRegistrationStatus.UNCONFIRMED &&
    !hasEventStarted(event, now)
  );
}

function toAdminGuest(row: AdminGuestRow, event: Pick<ReviewEvent, "date" | "timeFrom">, now: Date) {
  const { decidedBy, ...guest } = row;
  return {
    ...guest,
    decidedByName: decidedBy ? decidedBy.name?.trim() || decidedBy.email : null,
    decidable: isGuestRegistrationDecidable(row, event, now),
  };
}

export type AdminGuestRegistration = ReturnType<typeof toAdminGuest>;

export async function listEventGuestRegistrations(eventId: string, now = new Date()) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      date: true,
      timeFrom: true,
      guestRegistrations: { select: ADMIN_GUEST_SELECT, orderBy: [{ name: "asc" }, { createdAt: "asc" }] },
    },
  });
  if (!event) {
    return null;
  }
  const guests = event.guestRegistrations.map((row) => toAdminGuest(row, event, now));
  const started = hasEventStarted(event, now);
  const countSelfGuests = (statuses: GuestRegistrationStatus[]) =>
    started
      ? 0
      : guests.filter((guest) => guest.source === GuestRegistrationSource.SELF && statuses.includes(guest.status)).length;
  return {
    guests,
    pendingGuestCount: countSelfGuests([GuestRegistrationStatus.PENDING]),
    activeGuestCount: countSelfGuests([GuestRegistrationStatus.PENDING, GuestRegistrationStatus.APPROVED]),
  };
}

export interface GuestRegistrationListFilter {
  status: GuestRegistrationStatus | null;
  eventId: string | null;
  includePast: boolean;
}

function upcomingEventFilter(includePast: boolean): Prisma.EventWhereInput {
  return includePast ? {} : { date: { gte: getStartOfToday() } };
}

function isListed(event: Pick<ReviewEvent, "date" | "timeFrom">, includePast: boolean, now: Date): boolean {
  return includePast || !hasEventStarted(event, now);
}

export async function listGuestRegistrations(filter: GuestRegistrationListFilter, now = new Date()) {
  const eventFilter = upcomingEventFilter(filter.includePast);
  const where: Prisma.GuestRegistrationWhereInput = {
    ...SELF_REGISTRATION,
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.eventId ? { eventId: filter.eventId } : {}),
    event: eventFilter,
  };

  const [rows, events] = await Promise.all([
    prisma.guestRegistration.findMany({
      where,
      select: { ...ADMIN_GUEST_SELECT, event: { select: REVIEW_EVENT_SELECT } },
      orderBy: [{ event: { date: "asc" } }, { event: { timeFrom: "asc" } }, { createdAt: "asc" }],
    }),
    prisma.event.findMany({
      where: { ...eventFilter, guestRegistrations: { some: SELF_REGISTRATION } },
      select: { id: true, title: true, date: true, timeFrom: true },
      orderBy: [{ date: "asc" }, { timeFrom: "asc" }],
    }),
  ]);
  const listed = rows.filter((row) => isListed(row.event, filter.includePast, now));

  return {
    registrations: listed.slice(0, LIST_LIMIT).map(({ event, ...row }) => ({
      ...toAdminGuest(row, event, now),
      event: { ...event, date: formatDateForStorage(event.date) },
    })),
    total: listed.length,
    events: events
      .filter((event) => isListed(event, filter.includePast, now))
      .map((event) => ({ ...event, date: formatDateForStorage(event.date) })),
  };
}

export async function countPendingGuestRegistrations(now = new Date()): Promise<number> {
  const pending = await prisma.guestRegistration.findMany({
    where: {
      ...SELF_REGISTRATION,
      status: GuestRegistrationStatus.PENDING,
      event: upcomingEventFilter(false),
    },
    select: { event: { select: { date: true, timeFrom: true } } },
  });
  return pending.filter((registration) => !hasEventStarted(registration.event, now)).length;
}

export type GuestDecisionOutcome =
  | { outcome: "changed" | "unchanged"; registration: GuestRegistration }
  | { outcome: "not-found" | "unconfirmed" | "event-started" | "conflict" };

export interface GuestDecisionInput {
  id: string;
  decision: GuestDecision;
  reason: string | null;
  actorId: string;
  now?: Date;
}

type GuestWithEmail = GuestRegistration & { email: string };

async function renderApprovalEmail(
  registration: GuestWithEmail,
  event: ReviewEvent,
  withdrawToken: string
): Promise<RenderedEmail> {
  const appUrl = getAppUrl();
  const eventVariables = await buildGuestEmailEventVariables(event);
  return renderTemplateEmail({
    template: GUEST_DECISION_EMAIL_TEMPLATES.APPROVED,
    to: registration.email,
    variables: {
      ...eventVariables,
      guestName: registration.name,
      withdrawUrl: buildGuestWithdrawUrl(appUrl, withdrawToken),
      eventCost: event.cost?.trim() || "keine Angabe",
      eventUrl: buildAppPageUrl(appUrl, `/termine/${event.id}`),
    },
    attachments: [
      buildEventIcsAttachment(
        { ...event, location: eventVariables.eventLocation },
        { title: eventVariables.eventTitle }
      ),
    ],
  });
}

async function renderRejectionEmail(
  registration: GuestWithEmail,
  event: ReviewEvent,
  reason: string
): Promise<RenderedEmail> {
  return renderTemplateEmail({
    template: GUEST_DECISION_EMAIL_TEMPLATES.REJECTED,
    to: registration.email,
    variables: {
      ...(await buildGuestEmailEventVariables(event)),
      guestName: registration.name,
      rejectionReason: reason,
      contactUrl: buildAppPageUrl(getAppUrl(), "/kontakt"),
    },
  });
}

function hasEmail(registration: GuestRegistration): registration is GuestWithEmail {
  return typeof registration.email === "string" && registration.email.length > 0;
}

export async function decideGuestRegistration({
  id,
  decision,
  reason,
  actorId,
  now = new Date(),
}: GuestDecisionInput): Promise<GuestDecisionOutcome> {
  const registration = await prisma.guestRegistration.findFirst({
    where: { id, ...SELF_REGISTRATION },
    include: { event: { select: REVIEW_EVENT_SELECT } },
  });

  if (!registration) {
    return { outcome: "not-found" };
  }
  if (registration.status === GuestRegistrationStatus.UNCONFIRMED) {
    return { outcome: "unconfirmed" };
  }
  if (hasEventStarted(registration.event, now)) {
    return { outcome: "event-started" };
  }

  const { event, ...current } = registration;
  if (current.status === decision) {
    return { outcome: "unchanged", registration: current };
  }

  const withdraw = decision === GuestRegistrationStatus.APPROVED ? createGuestWithdrawToken(event) : null;
  const email = !hasEmail(current)
    ? null
    : withdraw
      ? await renderApprovalEmail(current, event, withdraw.token)
      : await renderRejectionEmail(current, event, reason ?? "");

  const updated = await prisma.$transaction(async (tx) => {
    const { count } = await tx.guestRegistration.updateMany({
      where: { id, status: current.status },
      data: {
        status: decision,
        rejectionReason: decision === GuestRegistrationStatus.REJECTED ? reason : null,
        decidedAt: now,
        decidedById: actorId,
        ...(withdraw ? withdraw.data : { withdrawTokenHash: null, withdrawTokenExpiresAt: null }),
      },
    });
    if (count === 0) {
      return null;
    }
    if (email) {
      await enqueueRenderedEmail(email, tx);
    }
    return tx.guestRegistration.findUniqueOrThrow({ where: { id } });
  });

  return updated ? { outcome: "changed", registration: updated } : { outcome: "conflict" };
}

export async function deleteGuestRegistration(id: string): Promise<GuestRegistration | null> {
  const registration = await prisma.guestRegistration.findFirst({ where: { id, ...SELF_REGISTRATION } });
  if (!registration) {
    return null;
  }
  const { count } = await prisma.guestRegistration.deleteMany({ where: { id, ...SELF_REGISTRATION } });
  return count === 1 ? registration : null;
}
