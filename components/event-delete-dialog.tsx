"use client";

import { useState } from "react";
import { Modal } from "./modal";
import { LoadingButton } from "./loading-button";
import { formatDate, formatTime } from "@/lib/date-utils";
import { formatGuestCount } from "@/lib/guest-registration-labels";
import type { Event } from "@/types";

interface EventDeleteDialogProps {
  event: Event;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: (notifyGuests: boolean) => void;
}

export function EventDeleteDialog({ event, isDeleting, onCancel, onConfirm }: EventDeleteDialogProps) {
  const [notifyGuests, setNotifyGuests] = useState(true);
  const guestCount = event.activeGuestCount ?? 0;
  const cancelUnlessDeleting = () => {
    if (!isDeleting) onCancel();
  };

  return (
    <Modal isOpen onClose={cancelUnlessDeleting} title="Termin löschen" size="md">
      <p className="text-gray-700">Möchten Sie diesen Termin wirklich löschen?</p>
      <p className="text-gray-600 mt-1">
        {event.title || event.locationDisplay || event.location}, {formatDate(event.date)} {formatTime(event.timeFrom)} -{" "}
        {formatTime(event.timeTo)}
      </p>
      {guestCount > 0 && (
        <div className="mt-4">
          <p className="text-gray-700">
            Betroffen: {formatGuestCount(guestCount)} mit offener oder zugelassener Gastanmeldung.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <input
              id="event-delete-notify-guests"
              type="checkbox"
              checked={notifyGuests}
              onChange={(e) => setNotifyGuests(e.target.checked)}
              className="form-checkbox"
              disabled={isDeleting}
            />
            <label htmlFor="event-delete-notify-guests" className="text-base text-gray-700">
              Gäste per E-Mail über die Absage informieren
            </label>
          </div>
        </div>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="btn-outline" disabled={isDeleting} autoFocus>
          Abbrechen
        </button>
        <LoadingButton
          type="button"
          onClick={() => onConfirm(notifyGuests)}
          loading={isDeleting}
          loadingText="Löschen"
          className="btn-danger"
        >
          Löschen
        </LoadingButton>
      </div>
    </Modal>
  );
}
