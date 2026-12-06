import type { Event } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createTemplateEmailRenderer, enqueueRenderedEmail, type RenderedEmail } from "@/lib/email-sender";
import { getAppUrl } from "@/lib/site-config";
import { ACTIVE_GUEST_REGISTRATIONS, buildAppPageUrl, hasEventStarted } from "@/lib/guest-registration";
import { buildGuestEmailEventVariables } from "@/lib/guest-registration-signup";

export const GUEST_EVENT_CANCELLED_TEMPLATE = "gastanmeldung-termin-abgesagt";

const NOTIFIABLE_GUEST_REGISTRATIONS = { ...ACTIVE_GUEST_REGISTRATIONS, email: { not: null } };

type CancellableEvent = Pick<Event, "id" | "title" | "date" | "timeFrom" | "timeTo" | "location">;

export type EventDeletionResult = { deleted: false } | { deleted: true; notifiedGuests: number };

type CancellationRecipient = { name: string; email: string };

export type PreparedEventDeletion = {
  event: CancellableEvent;
  renderCancellation: ((guest: CancellationRecipient) => RenderedEmail) | null;
};

// Alles mit Wartezeit (Vorlage lesen, Ortsauflösung über die DB) passiert vor der
// Transaktion (ADR 0012). Gerendert wird erst in der Transaktion, synchron aus der
// geladenen Vorlage — so bekommt auch ein Gast eine Absage, der zwischen Vorbereitung
// und Löschung bestätigt oder neu angemeldet wurde.
export async function prepareEventDeletion(
  event: CancellableEvent,
  notifyGuests: boolean,
  now = new Date()
): Promise<PreparedEventDeletion> {
  if (!notifyGuests || hasEventStarted(event, now)) {
    return { event, renderCancellation: null };
  }

  const render = await createTemplateEmailRenderer(GUEST_EVENT_CANCELLED_TEMPLATE);
  const eventVariables = await buildGuestEmailEventVariables(event);
  const contactUrl = buildAppPageUrl(getAppUrl(), "/kontakt");
  return {
    event,
    renderCancellation: (guest) =>
      render({ to: guest.email, variables: { ...eventVariables, guestName: guest.name, contactUrl } }),
  };
}

export async function commitEventDeletion({ event, renderCancellation }: PreparedEventDeletion): Promise<EventDeletionResult> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.event.findUnique({ where: { id: event.id }, select: { id: true } });
    if (!existing) {
      return { deleted: false };
    }

    let notifiedGuests = 0;
    if (renderCancellation) {
      const guests = await tx.guestRegistration.findMany({
        where: { eventId: event.id, ...NOTIFIABLE_GUEST_REGISTRATIONS },
        select: { name: true, email: true },
      });
      for (const guest of guests) {
        await enqueueRenderedEmail(renderCancellation({ name: guest.name, email: guest.email! }), tx);
      }
      notifiedGuests = guests.length;
    }

    await tx.event.delete({ where: { id: event.id } });
    return { deleted: true, notifiedGuests };
  });
}

export async function deleteEventWithGuestNotice(
  event: CancellableEvent,
  notifyGuests: boolean,
  now = new Date()
): Promise<EventDeletionResult> {
  return commitEventDeletion(await prepareEventDeletion(event, notifyGuests, now));
}
