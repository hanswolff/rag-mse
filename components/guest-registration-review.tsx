"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import type { GuestRegistrationStatus } from "@prisma/client";
import { Modal } from "@/components/modal";
import { AlertBox } from "@/components/alert-box";
import { LoadingButton } from "@/components/loading-button";
import { formatDate, formatTime } from "@/lib/date-utils";
import { formatDateTime } from "@/lib/dates";
import {
  GUEST_REGISTRATION_STATUS_LABELS,
  GUEST_REJECTION_REASON_HINT,
  GUEST_REJECTION_REASON_MAX_LENGTH,
} from "@/lib/guest-registration-labels";
import type { GuestRegistrationReview, ReviewableGuestRegistration } from "@/lib/use-guest-registration-review";

const STATUS_BADGE_CLASSES: Record<GuestRegistrationStatus, string> = {
  UNCONFIRMED: "guest-status-unconfirmed",
  PENDING: "guest-status-pending",
  APPROVED: "guest-status-approved",
  REJECTED: "guest-status-rejected",
};

export function GuestRegistrationStatusBadge({ status }: { status: GuestRegistrationStatus }) {
  return <span className={`badge ${STATUS_BADGE_CLASSES[status]}`}>{GUEST_REGISTRATION_STATUS_LABELS[status]}</span>;
}

function eventLabel(event: NonNullable<ReviewableGuestRegistration["event"]>): string {
  const when = `${formatDate(event.date)}, ${formatTime(event.timeFrom)} - ${formatTime(event.timeTo)}`;
  return event.title ? `${event.title} (${when})` : `${when}, ${event.location}`;
}

interface ReviewActionsProps {
  registration: ReviewableGuestRegistration;
  review: GuestRegistrationReview;
}

function ReviewActions({ registration, review }: ReviewActionsProps) {
  const { id, status, decidable, name } = registration;
  const busy = review.actionKey !== null;

  return (
    <div className="flex flex-wrap gap-2">
      {decidable && status !== "APPROVED" && (
        <LoadingButton
          type="button"
          className="btn-primary text-sm px-3 py-1.5"
          loading={review.actionKey === `APPROVED-${id}`}
          disabled={busy}
          onClick={() => review.approve(registration)}
          aria-label={`${name}: zulassen`}
        >
          Zulassen
        </LoadingButton>
      )}
      {decidable && status !== "REJECTED" && (
        <button
          type="button"
          className="btn-outline text-sm px-3 py-1.5"
          disabled={busy}
          onClick={() => review.rejection.open(registration)}
          aria-label={`${name}: ablehnen`}
        >
          Ablehnen
        </button>
      )}
      <LoadingButton
        type="button"
        className="btn-danger text-sm px-3 py-1.5"
        loading={review.actionKey === `delete-${id}`}
        disabled={busy}
        onClick={() => void review.remove(registration)}
        aria-label={`${name}: löschen`}
      >
        Löschen
      </LoadingButton>
    </div>
  );
}

interface GuestRegistrationReviewListProps {
  registrations: ReviewableGuestRegistration[];
  review: GuestRegistrationReview;
  canManage: boolean;
  emptyMessage: string;
}

export function GuestRegistrationReviewList({
  registrations,
  review,
  canManage,
  emptyMessage,
}: GuestRegistrationReviewListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dialogOpen = review.rejection.registration !== null;

  useEffect(() => {
    if (review.focusRequest > 0 && !dialogOpen) {
      containerRef.current?.focus();
    }
  }, [review.focusRequest, dialogOpen]);

  return (
    <div ref={containerRef} tabIndex={-1} aria-label="Gastanmeldungen" data-testid="guest-registration-list">
      {registrations.length === 0 ? (
        <p className="text-muted text-base">{emptyMessage}</p>
      ) : (
        <GuestRegistrationRows registrations={registrations} review={review} canManage={canManage} />
      )}
    </div>
  );
}

function GuestRegistrationRows({
  registrations,
  review,
  canManage,
}: Omit<GuestRegistrationReviewListProps, "emptyMessage">) {
  return (
    <ul className="divide-y divide-gray-200 border border-gray-200 rounded-md bg-white">
      {registrations.map((registration) => (
        <li key={registration.id} className="p-4 space-y-2" data-testid="guest-registration-row">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-gray-900">{registration.name}</span>
            <GuestRegistrationStatusBadge status={registration.status} />
          </div>
          {registration.event && (
            <p className="text-base text-gray-700">
              <span className="font-semibold">Termin:</span>{" "}
              <Link href={`/termine/${registration.event.id}`} className="link-primary">
                {eventLabel(registration.event)}
              </Link>
            </p>
          )}
          <dl className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-base text-gray-700">
            <dt className="font-semibold">E-Mail</dt>
            <dd className="break-all">
              {registration.email ? <a href={`mailto:${registration.email}`} className="link-primary">{registration.email}</a> : "–"}
            </dd>
            <dt className="font-semibold">Telefon</dt>
            <dd>{registration.phone || "nicht angegeben"}</dd>
            <dt className="font-semibold">Eingegangen</dt>
            <dd>{formatDateTime(registration.confirmedAt ?? registration.createdAt)}</dd>
            {registration.decidedAt && (
              <>
                <dt className="font-semibold">Entschieden</dt>
                <dd>
                  {formatDateTime(registration.decidedAt)}
                  {registration.decidedByName ? ` von ${registration.decidedByName}` : ""}
                </dd>
              </>
            )}
            {registration.status === "REJECTED" && registration.rejectionReason && (
              <>
                <dt className="font-semibold">Ablehnungsgrund</dt>
                <dd className="whitespace-pre-wrap">{registration.rejectionReason}</dd>
              </>
            )}
          </dl>
          {canManage && <ReviewActions registration={registration} review={review} />}
        </li>
      ))}
    </ul>
  );
}

export function GuestRejectionDialog({ review }: { review: GuestRegistrationReview }) {
  const { rejection } = review;
  const registration = rejection.registration;
  const remaining = Math.max(0, GUEST_REJECTION_REASON_MAX_LENGTH - rejection.reason.length);

  return (
    <Modal
      isOpen={registration !== null}
      onClose={rejection.close}
      title={registration ? `Gastanmeldung „${registration.name}“ ablehnen` : "Gastanmeldung ablehnen"}
      size="lg"
    >
      <form onSubmit={(event) => void rejection.submit(event)} className="space-y-4" noValidate>
        <AlertBox type="error" message={rejection.error || review.error} />
        <div>
          <label htmlFor="guest-rejection-reason" className="form-label">
            Ablehnungsgrund
          </label>
          <textarea
            id="guest-rejection-reason"
            className="form-textarea"
            rows={4}
            maxLength={GUEST_REJECTION_REASON_MAX_LENGTH}
            value={rejection.reason}
            onChange={(event) => rejection.setReason(event.target.value)}
            aria-describedby="guest-rejection-reason-help"
            aria-invalid={rejection.error ? true : undefined}
            autoFocus
            required
          />
          <p id="guest-rejection-reason-help" className="form-help">
            {GUEST_REJECTION_REASON_HINT} Noch {remaining} Zeichen.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={rejection.close}>
            Abbrechen
          </button>
          <LoadingButton
            type="submit"
            className="btn-danger"
            loading={registration !== null && review.actionKey === `REJECTED-${registration.id}`}
            loadingText="Ablehnen"
          >
            Ablehnen
          </LoadingButton>
        </div>
      </form>
    </Modal>
  );
}
