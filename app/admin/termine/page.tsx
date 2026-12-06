"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { canManageAdminArea } from "@/lib/role-utils";
import { useEventManagement } from "@/lib/use-event-management";
import { formatDate, formatTime } from "@/lib/date-utils";
import { getEventDescriptionPreview } from "@/lib/event-description";
import { pluralize } from "@/lib/pluralization";
import { formatOccupancy, formatRegistrationCount, isOverbooked } from "@/lib/registration-count";
import { formatPendingGuests } from "@/lib/guest-registration-labels";
import { EventTypeBadge } from "@/components/event-type-badge";
import { VisibilityBadge } from "@/components/visibility-badge";
import { Visibility } from "@/lib/visibility";
import { EventFormModal } from "@/components/event-form-modal";
import { EventDeleteDialog } from "@/components/event-delete-dialog";
import { LoadingButton } from "@/components/loading-button";
import { LoadingScreen } from "@/components/loading-screen";
import { AdminPageHeader } from "@/components/admin-page-header";
import { Pagination } from "@/components/pagination";
import { ChevronDownIcon } from "@/components/icons";
import { EmptyCalendarIllustration } from "@/components/empty-illustrations";
import { AdminEventRegistrations } from "@/components/admin-event-registrations";
import type { Event } from "@/types";
import { AlertBox } from "@/components/alert-box";

function EventList({
  events,
  onEdit,
  onUseTemplate,
  onDelete,
  onPublish,
  publishingEventId,
  canManage,
  expandedIds,
  onToggleRegistrations,
  onRegistrationsChanged,
}: {
  events: Event[];
  onEdit: (e: Event) => void;
  onUseTemplate: (event: Event) => void;
  onDelete: (event: Event) => void;
  onPublish: (id: string) => void;
  publishingEventId: string | null;
  canManage: boolean;
  expandedIds: ReadonlySet<string>;
  onToggleRegistrations: (eventId: string) => void;
  onRegistrationsChanged: () => Promise<void> | void;
}) {
  // Ohne voteCounts steht nur die Gesamtzahl der Mitglieder-Anmeldungen zur Verfügung —
  // die taugt nicht als Belegung, weil sie Nein/Vielleicht mitzählt und Gäste auslässt.
  function getOccupancy(event: Event) {
    if (!event.voteCounts || typeof event.capacity !== "number") return null;
    return { voteCounts: event.voteCounts, capacity: event.capacity };
  }

  function getEventRegistrationCountLabel(event: Event): string {
    const occupancy = getOccupancy(event);
    if (occupancy) {
      return formatOccupancy(occupancy.voteCounts, occupancy.capacity);
    }
    return formatRegistrationCount(
      event.voteCounts ?? { JA: event._count?.votes || 0, NEIN: 0, VIELLEICHT: 0 }
    );
  }

  function isEventOverbooked(event: Event): boolean {
    const occupancy = getOccupancy(event);
    return !!occupancy && isOverbooked(occupancy.voteCounts, occupancy.capacity);
  }

  if (events.length === 0) {
    return (
      <div className="empty-state">
        <EmptyCalendarIllustration className="empty-state-icon" />
        <p className="text-gray-500 text-base sm:text-lg font-medium">Noch keine Termine vorhanden</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {events.map((event) => (
        <div key={event.id} className="border border-gray-200 rounded-md p-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start sm:justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h3 className="font-semibold text-gray-900">{event.title || event.locationDisplay || event.location}</h3>
                <EventTypeBadge type={event.type} />
                <VisibilityBadge visibility={event.visibility} />
              </div>
              <p className="text-base text-gray-600 mt-1">
                {formatDate(event.date)} {formatTime(event.timeFrom)} – {formatTime(event.timeTo)}
                {event.title && `, ${event.locationDisplay || event.location}`}
              </p>
              <p className="text-base text-gray-500 mt-1">{getEventDescriptionPreview(event.description, 220)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-base text-muted">
                  Anmeldungen: {getEventRegistrationCountLabel(event)}
                  {event.pendingGuestCount ? ` · ${formatPendingGuests(event.pendingGuestCount)}` : null}
                </p>
                <button
                  type="button"
                  onClick={() => onToggleRegistrations(event.id)}
                  aria-expanded={expandedIds.has(event.id)}
                  aria-controls={expandedIds.has(event.id) ? `anmeldungen-${event.id}` : undefined}
                  className="disclosure-toggle"
                >
                  {expandedIds.has(event.id) ? "Anmeldungen ausblenden" : "Anmeldungen anzeigen"}
                  <ChevronDownIcon
                    className={`h-4 w-4 transition-transform motion-reduce:transition-none ${expandedIds.has(event.id) ? "rotate-180" : ""}`}
                  />
                </button>
              </div>
              <AlertBox
                type="warning"
                className="mt-2"
                message={
                  isEventOverbooked(event)
                    ? "Überbucht: mehr Ja-Anmeldungen als Plätze. Die Anmeldung bleibt trotzdem offen."
                    : null
                }
              />
            </div>
            {canManage && (
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:justify-end gap-2 sm:ml-4">
                <button
                  onClick={() => onEdit(event)}
                  className="btn-outline btn-compact"
                >
                  Bearbeiten
                </button>
                <button
                  onClick={() => onUseTemplate(event)}
                  className="btn-outline btn-compact"
                >
                  Als Vorlage verwenden
                </button>
                {event.visibility === Visibility.HIDDEN && (
                  <LoadingButton
                    onClick={() => onPublish(event.id)}
                    loading={publishingEventId === event.id}
                    loadingText="Veröffentlichen"
                    className="btn-primary btn-compact"
                  >
                    Veröffentlichen
                  </LoadingButton>
                )}
                <button
                  onClick={() => onDelete(event)}
                  className="btn-danger-outline btn-compact"
                >
                  Löschen
                </button>
              </div>
            )}
            {expandedIds.has(event.id) && (
              <AdminEventRegistrations
                id={`anmeldungen-${event.id}`}
                eventId={event.id}
                canManage={canManage}
                onChanged={onRegistrationsChanged}
                className="basis-full sm:mt-1"
                label={`Anmeldungen: ${event.title || event.locationDisplay || event.location}`}
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TerminePage() {
  const { data: session, status } = useSession();
  const eventManagement = useEventManagement();
  const canManage = session ? canManageAdminArea(session.user) : false;
  const [eventToDelete, setEventToDelete] = useState<Event | null>(null);

  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [focusHeadingAfterDelete, setFocusHeadingAfterDelete] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isListLoading = status === "loading" || eventManagement.isLoading;

  useEffect(() => {
    if (focusHeadingAfterDelete && !isListLoading && !eventToDelete) {
      headingRef.current?.focus();
      setFocusHeadingAfterDelete(false);
    }
  }, [focusHeadingAfterDelete, isListLoading, eventToDelete]);

  const toggleRegistrations = (eventId: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (!next.delete(eventId)) next.add(eventId);
      return next;
    });
  };

  const confirmDelete = async (notifyGuests: boolean) => {
    if (!eventToDelete) return;
    const deletedId = eventToDelete.id;
    const deleted = await eventManagement.deleteEvent(deletedId, notifyGuests);
    setEventToDelete((current) => (current?.id === deletedId ? null : current));
    setFocusHeadingAfterDelete(deleted);
  };

  if (isListLoading) {
    return <LoadingScreen />;
  }

  return (
    <main className="flex-1 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <AdminPageHeader
          title="Termine verwalten"
          subtitle="Erstellen, bearbeiten und verwalten Sie Trainingstermine und Wettkämpfe."
          headingRef={headingRef}
          action={
            canManage && (
              <button type="button" onClick={eventManagement.openCreateModal} className="btn-primary w-full sm:w-auto">
                Neuer Termin
              </button>
            )
          }
        />

        <AlertBox type="error" message={eventManagement.error} className="mb-4" />

        <AlertBox type="success" message={eventManagement.success} className="mb-4" />

        <section className="card-compact">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4">
            <h2 className="text-lg sm:text-xl font-semibold text-gray-900">Terminliste</h2>
            <p className="text-base text-gray-600">{eventManagement.totalEvents} {pluralize(eventManagement.totalEvents, "Termin", "Termine")} gesamt</p>
          </div>
          <EventList
            events={eventManagement.events}
            onEdit={eventManagement.startEditingEvent}
            onUseTemplate={eventManagement.startEventFromTemplate}
            onDelete={setEventToDelete}
            onPublish={eventManagement.handlePublishEvent}
            publishingEventId={eventManagement.publishingEventId}
            canManage={canManage}
            expandedIds={expandedIds}
            onToggleRegistrations={toggleRegistrations}
            onRegistrationsChanged={eventManagement.refreshEvents}
          />
          <Pagination
            currentPage={eventManagement.currentPage}
            totalPages={eventManagement.totalPages}
            onPageChange={eventManagement.handlePageChange}
          />
        </section>

        {canManage && (
          <EventFormModal
            isOpen={eventManagement.isModalOpen}
            onClose={eventManagement.closeModal}
            onSubmit={eventManagement.editingEvent ? eventManagement.handleUpdateEvent : eventManagement.handleCreateEvent}
            isSubmitting={eventManagement.isCreatingEvent || eventManagement.isEditingEvent}
            eventData={eventManagement.modalEventData}
            setEventData={eventManagement.setModalEventData}
            isEditing={!!eventManagement.editingEvent}
            eventId={eventManagement.editingEvent?.id}
            errors={eventManagement.error ? { general: eventManagement.error } : {}}
            fieldErrors={eventManagement.fieldErrors}
            initialEventData={eventManagement.initialEventData}
            isGeocoding={eventManagement.isGeocoding}
            onGeocode={eventManagement.handleGeocode}
            geocodeSuccess={eventManagement.geocodeSuccess}
            activeGuestCount={eventManagement.editingEvent?.activeGuestCount}
          />
        )}

        {canManage && eventToDelete && (
          <EventDeleteDialog
            key={eventToDelete.id}
            event={eventToDelete}
            isDeleting={eventManagement.isDeletingEvent}
            onCancel={() => setEventToDelete(null)}
            onConfirm={confirmDelete}
          />
        )}
      </div>
    </main>
  );
}
