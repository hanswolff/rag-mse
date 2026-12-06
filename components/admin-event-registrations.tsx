"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { AlertBox } from "@/components/alert-box";
import { RegistrationGroups } from "@/components/voting-results";
import { RegistrationAddModal } from "@/components/registration-add-modal";
import { GuestRegistrationReviewList, GuestRejectionDialog } from "@/components/guest-registration-review";
import { useAdminRegistrations } from "@/lib/use-admin-registrations";
import { useGuestRegistrationReview } from "@/lib/use-guest-registration-review";

interface AdminEventRegistrationsProps {
  id: string;
  eventId: string;
  canManage: boolean;
  onChanged: () => Promise<void> | void;
  className?: string;
  label?: string;
}

export function AdminEventRegistrations({ id, eventId, canManage, onChanged, className = "", label }: AdminEventRegistrationsProps) {
  const [listRefreshError, setListRefreshError] = useState("");
  const refreshEventList = useCallback(async () => {
    try {
      await onChanged();
      setListRefreshError("");
    } catch (err: unknown) {
      setListRefreshError(err instanceof Error ? err.message : "Die Terminliste konnte nicht aktualisiert werden.");
    }
  }, [onChanged]);

  const registrations = useAdminRegistrations({
    eventId,
    onRegistrationsChanged: refreshEventList,
    isAdminUser: canManage,
    canRead: true,
  });

  const refreshRegistrations = registrations.refresh;
  const refreshAfterGuestDecision = useCallback(
    () => Promise.all([refreshEventList(), refreshRegistrations()]).then(() => undefined),
    [refreshEventList, refreshRegistrations]
  );
  const guestReview = useGuestRegistrationReview(refreshAfterGuestDecision);
  const isInitialLoad = registrations.registrations === null;
  const isInitialLoadPending = isInitialLoad && !registrations.error;

  return (
    <div
      id={id}
      role={label ? "region" : undefined}
      aria-label={label}
      className={`border-t border-gray-200 pt-4 ${className}`}
      aria-busy={registrations.isLoading || isInitialLoadPending}>
      {isInitialLoad ? (
        isInitialLoadPending ? (
          <p className="text-base text-gray-600">Anmeldungen werden geladen…</p>
        ) : (
          <AlertBox type="error" message={registrations.error} />
        )
      ) : (
        <div className="space-y-6">
          <AlertBox type="success" message={registrations.success || guestReview.success} />
          {!registrations.isAddModalOpen && <AlertBox type="error" message={registrations.error} />}
          <AlertBox type="warning" message={listRefreshError} />

          <RegistrationGroups
            votes={registrations.editableVotes}
            className="grid grid-cols-1 gap-4 sm:grid-cols-3"
            onAddVote={canManage ? registrations.openAddModal : undefined}
            onRemoveVote={
              canManage
                ? (voteId, registration) => void registrations.deleteRegistration(registration, voteId)
                : undefined
            }
            registrationActionKey={registrations.actionKey}
          />

          {registrations.selfGuestRegistrations.length > 0 && (
            <div>
              <h4 className="text-base font-semibold text-gray-900 mb-3">Gastanmeldungen</h4>
              <AlertBox
                type="error"
                message={guestReview.rejection.registration ? "" : guestReview.error}
                className="mb-3"
              />
              <GuestRegistrationReviewList
                registrations={registrations.selfGuestRegistrations}
                review={guestReview}
                canManage={canManage}
                emptyMessage="Keine Gastanmeldungen."
              />
            </div>
          )}

          <p className="text-base">
            <Link href={`/termine/${eventId}`} className="link-primary">
              Terminseite öffnen
            </Link>
          </p>
        </div>
      )}

      {canManage && <RegistrationAddModal registrations={registrations} />}
      {canManage && <GuestRejectionDialog review={guestReview} />}
    </div>
  );
}
