"use client";

import { useSession } from "next-auth/react";
import { BackLink } from "@/components/back-link";
import { AlertBox } from "@/components/alert-box";
import { LoadingScreen } from "@/components/loading-screen";
import { GuestRegistrationReviewList, GuestRejectionDialog } from "@/components/guest-registration-review";
import { Permissions } from "@/lib/permissions";
import { formatDate, formatTime } from "@/lib/date-utils";
import { GUEST_REGISTRATION_STATUS_LABELS } from "@/lib/guest-registration-labels";
import { useAdminGuestRegistrations, type GuestStatusFilter } from "@/lib/use-admin-guest-registrations";
import { useGuestRegistrationReview } from "@/lib/use-guest-registration-review";

const STATUS_OPTIONS: { value: GuestStatusFilter; label: string }[] = [
  { value: "PENDING", label: GUEST_REGISTRATION_STATUS_LABELS.PENDING },
  { value: "APPROVED", label: GUEST_REGISTRATION_STATUS_LABELS.APPROVED },
  { value: "REJECTED", label: GUEST_REGISTRATION_STATUS_LABELS.REJECTED },
  { value: "UNCONFIRMED", label: GUEST_REGISTRATION_STATUS_LABELS.UNCONFIRMED },
  { value: "ALL", label: "Alle" },
];

export default function GuestRegistrationsAdminPage() {
  const { data: session, status } = useSession();
  const canRead = Permissions.canAccessAdminArea(session?.user);
  const canManage = Permissions.canManageAdminArea(session?.user);
  const list = useAdminGuestRegistrations(status === "authenticated" && canRead);
  const review = useGuestRegistrationReview(list.reload);

  if (status === "loading") {
    return <LoadingScreen />;
  }

  const { filters, updateFilters } = list;

  return (
    <main className="flex-1 bg-gray-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <BackLink href="/admin/dashboard" className="text-base">Zurück zum Dashboard</BackLink>

        <div className="mt-4 mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Gastanmeldungen</h1>
          <p className="text-base text-gray-600 mt-1">
            Gastanmeldungen zu Terminen prüfen. Der Gast erhält bei Zulassung und Ablehnung eine E-Mail.
          </p>
        </div>

        <section className="card mb-6" aria-label="Filter">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label htmlFor="guest-filter-status" className="form-label">Zustand</label>
              <select
                id="guest-filter-status"
                className="form-select"
                value={filters.status}
                onChange={(event) => updateFilters({ status: event.target.value as GuestStatusFilter })}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="guest-filter-event" className="form-label">Termin</label>
              <select
                id="guest-filter-event"
                className="form-select"
                value={filters.eventId}
                onChange={(event) => updateFilters({ eventId: event.target.value })}
              >
                <option value="">Alle Termine</option>
                {list.events.map((event) => (
                  <option key={event.id} value={event.id}>
                    {formatDate(event.date)} {formatTime(event.timeFrom)}{event.title ? ` – ${event.title}` : ""}
                  </option>
                ))}
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-base text-gray-800 sm:pb-2">
              <input
                type="checkbox"
                className="form-checkbox"
                checked={filters.includePast}
                onChange={(event) => updateFilters({ includePast: event.target.checked, eventId: "" })}
              />
              Vergangene Termine einbeziehen
            </label>
          </div>
        </section>

        <AlertBox type="success" message={review.success} className="mb-4" />
        <AlertBox type="error" message={list.error || (review.rejection.registration ? "" : review.error)} className="mb-4" />

        {list.isLoading && list.registrations.length === 0 ? (
          <p className="text-gray-600 text-center py-8">Laden…</p>
        ) : (
          <>
            <p className="text-base text-gray-600 mb-3" aria-live="polite">
              {list.total === 1 ? "1 Gastanmeldung" : `${list.total} Gastanmeldungen`}
              {list.total > list.registrations.length ? ` (die ersten ${list.registrations.length} werden angezeigt)` : ""}
            </p>
            <GuestRegistrationReviewList
              registrations={list.registrations}
              review={review}
              canManage={canManage}
              emptyMessage="Keine Gastanmeldungen für diese Auswahl."
            />
          </>
        )}
      </div>

      {canManage && <GuestRejectionDialog review={review} />}
    </main>
  );
}
