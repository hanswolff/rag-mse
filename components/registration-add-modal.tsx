"use client";

import { Modal } from "@/components/modal";
import { AlertBox } from "@/components/alert-box";
import { LoadingButton } from "@/components/loading-button";
import { VOTE_OPTIONS } from "@/lib/vote-utils";
import type { AdminRegistrationsState } from "@/lib/use-admin-registrations";

export function RegistrationAddModal({ registrations }: { registrations: AdminRegistrationsState }) {
  return (
    <Modal
      isOpen={registrations.isAddModalOpen}
      onClose={registrations.closeAddModal}
      title={`Anmeldung hinzufügen (${VOTE_OPTIONS.find((option) => option.value === registrations.addVote)?.label ?? "Ja"})`}
      size="lg"
    >
      <form onSubmit={registrations.handleSubmitAdd} className="space-y-5">
        <AlertBox type="error" message={registrations.error} />
        <div className="flex flex-wrap gap-5">
          <label className="inline-flex items-center gap-2.5 text-base text-gray-800">
            <input
              type="radio"
              name="registration-mode"
              value="member"
              checked={registrations.addMode === "member"}
              onChange={() => registrations.setAddMode("member")}
              className="h-4 w-4 accent-brand-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red-600/30"
            />
            Mitglied
          </label>
          <label className="inline-flex items-center gap-2.5 text-base text-gray-800">
            <input
              type="radio"
              name="registration-mode"
              value="guest"
              checked={registrations.addMode === "guest"}
              onChange={() => registrations.setAddMode("guest")}
              className="h-4 w-4 accent-brand-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red-600/30"
            />
            Gast
          </label>
        </div>

        {registrations.addMode === "member" ? (
          <div>
            <label htmlFor="member-select" className="form-label">
              Nicht angemeldetes Mitglied
            </label>
            <select
              id="member-select"
              value={registrations.selectedMemberId}
              onChange={(e) => registrations.setSelectedMemberId(e.target.value)}
              className="form-select"
            >
              <option value="">Bitte auswählen</option>
              {registrations.unregisteredMembers.map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.name}
                </option>
              ))}
            </select>
            {registrations.unregisteredMembers.length === 0 && (
              <p className="text-sm text-gray-500 mt-2">Es sind keine weiteren Mitglieder ohne Anmeldung verfügbar.</p>
            )}
          </div>
        ) : (
          <div>
            <label htmlFor="guest-name" className="form-label">
              Gastname
            </label>
            <input
              id="guest-name"
              type="text"
              value={registrations.guestName}
              onChange={(e) => registrations.setGuestName(e.target.value)}
              className="form-input"
              placeholder="Name des Gasts"
            />
          </div>
        )}

        <div className="modal-actions">
          <button type="button" onClick={registrations.closeAddModal} className="btn-outline">
            Abbrechen
          </button>
          <LoadingButton
            type="submit"
            loading={registrations.actionKey === "create-registration"}
            loadingText="Speichern"
            className="btn-primary"
          >
            Hinzufügen
          </LoadingButton>
        </div>
      </form>
    </Modal>
  );
}
