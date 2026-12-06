"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import type { GuestRegistrationStatus } from "@prisma/client";
import { ApiError, apiFetch, toDisplayErrorMessage } from "@/lib/api-fetch";
import { useConfirmDialog } from "@/components/confirm-dialog";
import {
  GUEST_REGISTRATIONS_CHANGED_EVENT,
  GUEST_REJECTION_REASON_MAX_LENGTH,
  type GuestDecision,
} from "@/lib/guest-registration-labels";

export interface ReviewableGuestRegistration {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: GuestRegistrationStatus;
  rejectionReason: string | null;
  decidable: boolean;
  createdAt: string;
  confirmedAt: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  event?: {
    id: string;
    title: string | null;
    date: string;
    timeFrom: string;
    timeTo: string;
    location: string;
  };
}

interface DecisionResponse {
  changed: boolean;
}

const STALE_STATE_STATUSES = new Set([404, 409]);

const SUCCESS_MESSAGES: Record<GuestDecision, string> = {
  APPROVED: "Gastanmeldung zugelassen. Der Gast wird per E-Mail informiert.",
  REJECTED: "Gastanmeldung abgelehnt. Der Gast wird per E-Mail informiert.",
};

export function validateRejectionReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (!trimmed) {
    return "Bitte einen Ablehnungsgrund angeben.";
  }
  if (trimmed.length > GUEST_REJECTION_REASON_MAX_LENGTH) {
    return `Der Ablehnungsgrund darf maximal ${GUEST_REJECTION_REASON_MAX_LENGTH} Zeichen lang sein.`;
  }
  return null;
}

export function useGuestRegistrationReview(onChanged: () => Promise<void> | void) {
  const confirm = useConfirmDialog();
  const [actionKey, setActionKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [rejecting, setRejecting] = useState<ReviewableGuestRegistration | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [focusRequest, setFocusRequest] = useState(0);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(""), 4000);
    return () => window.clearTimeout(timer);
  }, [success]);

  const runAction = useCallback(async (key: string, action: () => Promise<string>) => {
    setActionKey(key);
    setError("");
    setSuccess("");
    try {
      const message = await action();
      await onChanged();
      window.dispatchEvent(new Event(GUEST_REGISTRATIONS_CHANGED_EVENT));
      setSuccess(message);
      setFocusRequest((current) => current + 1);
      return true;
    } catch (err: unknown) {
      setError(toDisplayErrorMessage(err));
      if (err instanceof ApiError && STALE_STATE_STATUSES.has(err.status)) {
        await onChanged();
        window.dispatchEvent(new Event(GUEST_REGISTRATIONS_CHANGED_EVENT));
      }
      return false;
    } finally {
      setActionKey(null);
    }
  }, [onChanged]);

  const decide = useCallback(
    (registration: ReviewableGuestRegistration, decision: GuestDecision, rejectionReason?: string) =>
      runAction(`${decision}-${registration.id}`, async () => {
        const result = await apiFetch<DecisionResponse>(`/api/admin/gastanmeldungen/${registration.id}`, {
          method: "PATCH",
          body: { decision, ...(rejectionReason !== undefined ? { reason: rejectionReason } : {}) },
          fallbackError: "Die Entscheidung konnte nicht gespeichert werden",
        });
        return result.changed ? SUCCESS_MESSAGES[decision] : "Die Gastanmeldung war bereits so entschieden.";
      }),
    [runAction]
  );

  const approve = useCallback(
    (registration: ReviewableGuestRegistration) => void decide(registration, "APPROVED"),
    [decide]
  );

  const openReject = useCallback((registration: ReviewableGuestRegistration) => {
    setRejecting(registration);
    setReason("");
    setReasonError("");
  }, []);

  const closeReject = useCallback(() => {
    setRejecting(null);
    setReason("");
    setReasonError("");
  }, []);

  const submitReject = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rejecting) return;
    const validationError = validateRejectionReason(reason);
    if (validationError) {
      setReasonError(validationError);
      return;
    }
    if (await decide(rejecting, "REJECTED", reason.trim())) {
      closeReject();
    }
  }, [rejecting, reason, decide, closeReject]);

  const remove = useCallback(async (registration: ReviewableGuestRegistration) => {
    const confirmed = await confirm({
      message: `Gastanmeldung „${registration.name}“ wirklich löschen? Der Gast wird nicht benachrichtigt.`,
      confirmLabel: "Löschen",
      variant: "danger",
    });
    if (!confirmed) return;
    await runAction(`delete-${registration.id}`, async () => {
      await apiFetch(`/api/admin/gastanmeldungen/${registration.id}`, {
        method: "DELETE",
        fallbackError: "Die Gastanmeldung konnte nicht gelöscht werden",
      });
      return "Gastanmeldung gelöscht";
    });
  }, [confirm, runAction]);

  return {
    actionKey,
    error,
    success,
    focusRequest,
    approve,
    remove,
    rejection: {
      registration: rejecting,
      reason,
      setReason,
      error: reasonError,
      open: openReject,
      close: closeReject,
      submit: submitReject,
    },
  };
}

export type GuestRegistrationReview = ReturnType<typeof useGuestRegistrationReview>;
