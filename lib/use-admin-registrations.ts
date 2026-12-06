import { FormEvent, useState, useEffect, useCallback, useRef } from "react";
import { GuestRegistrationSource, GuestRegistrationStatus, VoteType } from "@prisma/client";
import type { Vote, EditableRegistration } from "@/components/voting-results";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { GUEST_REGISTRATIONS_CHANGED_EVENT } from "@/lib/guest-registration-labels";
import type { ReviewableGuestRegistration } from "@/lib/use-guest-registration-review";

interface AdminMemberRegistration {
  userId: string;
  name: string;
  vote: VoteType | null;
}

interface AdminGuestRegistration extends ReviewableGuestRegistration {
  vote: VoteType;
  source: GuestRegistrationSource;
}

interface AdminRegistrations {
  members: AdminMemberRegistration[];
  guests: AdminGuestRegistration[];
  pendingGuestCount: number;
  activeGuestCount: number;
}

interface UseAdminRegistrationsParams {
  eventId: string;
  onRegistrationsChanged: () => Promise<unknown> | void;
  isAdminUser: boolean;
  canRead?: boolean;
}

/**
 * Admin-Sicht der Teilnahmeanmeldungen eines Termins: Liste laden,
 * Mitglieds-/Gastanmeldungen anlegen und entfernen inklusive Modal-State.
 */
export function useAdminRegistrations({
  eventId,
  onRegistrationsChanged,
  isAdminUser,
  canRead = isAdminUser,
}: UseAdminRegistrationsParams) {
  const confirm = useConfirmDialog();
  const [registrations, setRegistrations] = useState<AdminRegistrations | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addVote, setAddVote] = useState<VoteType>(VoteType.JA);
  const [addMode, setAddMode] = useState<"member" | "guest">("member");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [actionKey, setActionKey] = useState<string | null>(null);

  const fetchRequestIdRef = useRef(0);

  const fetchRegistrations = useCallback(async (id: string): Promise<boolean> => {
    const requestId = ++fetchRequestIdRef.current;
    const isStale = () => requestId !== fetchRequestIdRef.current;
    setIsLoading(true);
    try {
      const response = await fetch(`/api/admin/events/${id}/registrations`, { cache: "no-store" });
      const json = await response.json();

      if (!response.ok) {
        throw new Error(json.error || "Fehler beim Laden der Anmeldungen");
      }

      if (!isStale()) {
        setRegistrations(json);
        setError("");
      }
      return true;
    } catch (err: unknown) {
      if (!isStale()) {
        setError(err instanceof Error ? err.message : "Ein Fehler ist aufgetreten");
      }
      return false;
    } finally {
      if (!isStale()) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!canRead) {
      setRegistrations(null);
      setIsLoading(false);
      return;
    }
    void fetchRegistrations(eventId);
  }, [eventId, canRead, fetchRegistrations]);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(""), 3000);
    return () => window.clearTimeout(timer);
  }, [success]);

  function openAddModal(vote: VoteType) {
    setAddVote(vote);
    setAddMode("member");
    setSelectedMemberId("");
    setGuestName("");
    setError("");
    setIsAddModalOpen(true);
  }

  function closeAddModal() {
    setIsAddModalOpen(false);
    setSelectedMemberId("");
    setGuestName("");
  }

  async function addRegistration() {
    if (addMode === "member" && !selectedMemberId) {
      setError("Bitte ein Mitglied auswählen.");
      return;
    }

    if (addMode === "guest" && !guestName.trim()) {
      setError("Bitte einen Gastnamen eingeben.");
      return;
    }

    setActionKey("create-registration");
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/events/${eventId}/registrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          addMode === "member"
            ? { type: "member", userId: selectedMemberId, vote: addVote }
            : { type: "guest", name: guestName.trim(), vote: addVote }
        ),
      });
      const json = await response.json();

      if (!response.ok) {
        throw new Error(json.error || "Fehler beim Speichern");
      }

      const [, refreshed] = await Promise.all([onRegistrationsChanged(), fetchRegistrations(eventId)]);
      closeAddModal();
      if (refreshed) {
        setSuccess(addMode === "member" ? "Mitgliedsanmeldung gespeichert" : "Gast gespeichert");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Ein Fehler ist aufgetreten");
    } finally {
      setActionKey(null);
    }
  }

  function handleSubmitAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void addRegistration();
  }

  async function deleteRegistration(registration: EditableRegistration, voteId: string) {
    const confirmationMessage =
      registration.type === "member"
        ? `Teilnahmeanmeldung von „${registration.name}“ wirklich entfernen?`
        : registration.selfRegistered
          ? `Gastanmeldung „${registration.name}“ wirklich entfernen? Der Gast wird nicht benachrichtigt.`
          : `Gast „${registration.name}“ wirklich entfernen?`;

    if (!await confirm({
      message: confirmationMessage,
      confirmLabel: "Entfernen",
      variant: "danger",
    })) return;

    setActionKey(`delete-${voteId}`);
    setError("");
    setSuccess("");

    try {
      const response = registration.type === "guest" && registration.selfRegistered
        ? await fetch(`/api/admin/gastanmeldungen/${registration.id}`, { method: "DELETE" })
        : await fetch(`/api/admin/events/${eventId}/registrations`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              registration.type === "member"
                ? { type: "member", userId: registration.userId }
                : { type: "guest", name: registration.name }
            ),
          });
      const json = await response.json();

      if (!response.ok) {
        throw new Error(json.error || "Fehler beim Löschen");
      }

      const [, refreshed] = await Promise.all([onRegistrationsChanged(), fetchRegistrations(eventId)]);
      if (registration.type === "guest" && registration.selfRegistered) {
        window.dispatchEvent(new Event(GUEST_REGISTRATIONS_CHANGED_EVENT));
      }
      if (!refreshed) return;
      setSuccess(
        registration.type === "member"
          ? "Mitgliedsanmeldung entfernt"
          : registration.selfRegistered
            ? "Gastanmeldung entfernt"
            : "Gast entfernt"
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Ein Fehler ist aufgetreten");
    } finally {
      setActionKey(null);
    }
  }

  /** Optimistisches Update, wenn ein Mitglied die eigene Anmeldung zurückzieht. */
  const applyOwnVoteWithdrawn = useCallback((userId: string) => {
    setRegistrations((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        members: prev.members.map((member) =>
          member.userId === userId ? { ...member, vote: null } : member
        ),
      };
    });
  }, []);

  const editableVotes: Vote[] = registrations
    ? [
        ...registrations.members
          .filter((member) => member.vote !== null)
          .map((member) => ({
            id: `member-${member.userId}`,
            vote: member.vote as VoteType,
            user: {
              id: member.userId,
              name: member.name,
            },
            registration: {
              type: "member" as const,
              userId: member.userId,
              name: member.name,
            },
          })),
        ...registrations.guests.filter((guest) => guest.status === GuestRegistrationStatus.APPROVED).map((guest) => ({
          id: `guest-${guest.id}`,
          vote: guest.vote,
          user: {
            id: `guest-${guest.id}`,
            name: `${guest.name} (Gast)`,
          },
          registration: {
            type: "guest" as const,
            id: guest.id,
            name: guest.name,
            selfRegistered: guest.source === GuestRegistrationSource.SELF,
          },
        })),
      ]
    : [];

  const selfGuestRegistrations = registrations
    ? registrations.guests.filter((guest) => guest.source === GuestRegistrationSource.SELF)
    : [];

  const unregisteredMembers = registrations
    ? registrations.members.filter((member) => member.vote === null)
    : [];

  return {
    registrations,
    isLoading,
    error,
    success,
    editableVotes,
    unregisteredMembers,
    selfGuestRegistrations,
    pendingGuestCount: registrations?.pendingGuestCount ?? 0,
    activeGuestCount: registrations?.activeGuestCount ?? 0,
    isAddModalOpen,
    addVote,
    addMode,
    setAddMode,
    selectedMemberId,
    setSelectedMemberId,
    guestName,
    setGuestName,
    actionKey,
    openAddModal,
    closeAddModal,
    handleSubmitAdd,
    deleteRegistration,
    applyOwnVoteWithdrawn,
    refresh: useCallback(() => fetchRegistrations(eventId), [fetchRegistrations, eventId]),
  };
}

export type AdminRegistrationsState = ReturnType<typeof useAdminRegistrations>;
