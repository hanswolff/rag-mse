"use client";

import { useSession } from "next-auth/react";
import { canManageAdminArea } from "@/lib/role-utils";
import { useImpersonation } from "@/lib/use-impersonation";
import { useUserManagement } from "@/lib/use-user-management";
import { formatDate } from "@/lib/date-utils";
import { UserFormModal } from "@/components/user-form-modal";
import { LoadingButton } from "@/components/loading-button";
import { useState } from "react";
import { AdminPageHeader } from "@/components/admin-page-header";
import { Modal } from "@/components/modal";
import { Permissions } from "@/lib/permissions";
import { UsersIcon } from "@/components/icons";
import type { User } from "@/types";
import { AlertBox } from "@/components/alert-box";

function InviteForm({
  email,
  setEmail,
  onSubmit,
  isSubmitting,
  error,
  onCancel,
}: {
  email: string;
  setEmail: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void | Promise<void>;
  isSubmitting: boolean;
  error?: string;
  onCancel: () => void;
}) {
  return (
    <div>
      <p className="text-base text-gray-600 mb-4">
        Mitglieder legen ihr Benutzerkonto über einen Einladungslink selbst an.
      </p>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="inviteEmail" className="form-label">E-Mail *</label>
          <input
            id="inviteEmail"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={`form-input ${error ? "border-red-500 focus:border-red-500" : ""}`}
            placeholder="beispiel@email.de"
            disabled={isSubmitting}
            aria-invalid={!!error}
            aria-describedby={error ? "invite-email-error" : undefined}
          />
          {error && (
            <p id="invite-email-error" className="form-help text-red-600">
              {error}
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn-outline" onClick={onCancel} disabled={isSubmitting}>
            Abbrechen
          </button>
          <LoadingButton
            type="submit"
            loading={isSubmitting}
            loadingText="Wird versendet…"
            className="btn-primary"
          >
            Einladung senden
          </LoadingButton>
        </div>
      </form>
    </div>
  );
}

function UserList({
  users,
  onEdit,
  onDelete,
  canDeleteUser,
  canManage,
  canEditSiteAdministrator,
  canImpersonateUser,
  onImpersonate,
  impersonatingUserId,
  onResendInvitation,
  resendingInvitationEmail,
}: {
  users: User[];
  onEdit: (u: User) => void;
  onDelete: (id: string) => void;
  canDeleteUser: (id: string) => boolean;
  canManage: boolean;
  canEditSiteAdministrator: boolean;
  canImpersonateUser: (u: User) => boolean;
  onImpersonate: (u: User) => Promise<void>;
  impersonatingUserId: string | null;
  onResendInvitation: (email: string) => Promise<void>;
  resendingInvitationEmail: string | null;
}) {
  if (users.length === 0) return <p className="text-gray-500">Keine Benutzer gefunden</p>;
  return (
    <div className="space-y-2.5">
      {users.map((user) => {
        const canDelete = canDeleteUser(user.id);
        const canEdit = user.role !== "SITE_ADMINISTRATOR" || canEditSiteAdministrator;
        return (
          <article key={user.id} className="rounded-md border border-gray-200 bg-gray-50/40 p-3 sm:p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-gray-900">{user.name}</h3>
                  <span
                    className={`badge ${
                      user.role === "SITE_ADMINISTRATOR"
                        ? "bg-amber-100 text-amber-800"
                        : user.role === "ADMIN"
                        ? "bg-purple-100 text-purple-800"
                        : user.role === "AUDITOR"
                          ? "bg-slate-100 text-slate-800"
                        : "bg-brand-blue-50 text-brand-blue-800"
                    }`}
                  >
                    {Permissions.getRoleLabel(user.role)}
                  </span>
                </div>
                <p className="text-base text-gray-700 truncate">{user.email}</p>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-500">
                  {user.address && <p className="truncate">{user.address}</p>}
                  {user.phone && <p>{user.phone}</p>}
                </div>
              </div>
              {canManage && (
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-end sm:max-w-md">
                  {canImpersonateUser(user) && (
                    <button
                      onClick={() => void onImpersonate(user)}
                      disabled={impersonatingUserId !== null}
                      aria-label={`Als Benutzer einloggen: ${user.name}`}
                      className="btn-outline btn-compact"
                    >
                      Als Benutzer einloggen
                    </button>
                  )}
                  {!user.activatedAt && (
                    <button
                      onClick={() => void onResendInvitation(user.email)}
                      disabled={resendingInvitationEmail !== null}
                      aria-label={`Einladung erneut senden: ${user.name}`}
                      className="btn-outline btn-compact"
                    >
                      Einladung erneut senden
                    </button>
                  )}
                  <button
                    onClick={() => onEdit(user)}
                    disabled={!canEdit}
                    aria-label={`Benutzer bearbeiten: ${user.name}`}
                    title={!canEdit ? "Der Site-Administrator kann nur vom Site-Administrator bearbeitet werden" : undefined}
                    className="btn-outline btn-compact"
                  >
                    Bearbeiten
                  </button>
                  <button
                    onClick={() => onDelete(user.id)}
                    disabled={!canDelete}
                    aria-label={`Benutzer löschen: ${user.name}`}
                    title={!canDelete ? "Benutzer kann nicht gelöscht werden" : undefined}
                    className="btn-danger-outline btn-compact"
                  >
                    Löschen
                  </button>
                </div>
              )}
            </div>
            <div className="mt-2 border-t border-gray-200 pt-2 text-xs sm:text-sm text-gray-500 break-words">
              <p className="leading-relaxed">
                Erstellt: {formatDate(user.createdAt)} &bull; Letzter Login: {user.lastLoginAt ? formatDate(user.lastLoginAt) : "Nie"} &bull; {user.activatedAt ? `Aktiviert: ${formatDate(user.activatedAt)}` : "Noch nicht aktiviert"}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export default function BenutzerverwaltungPage() {
  const { data: session, status } = useSession();
  const userManagement = useUserManagement();
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const { impersonationError, impersonatingUserId, canImpersonateUser, handleImpersonate } = useImpersonation();
  const canManage = session ? canManageAdminArea(session.user) : false;
  const canEditSiteAdministrator = session ? Permissions.isSiteAdministrator(session.user) : false;

  if (status === "loading" || userManagement.isLoading) {
    return (
      <main className="flex-1 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="mb-8 space-y-4">
            <div className="h-8 bg-gray-200 rounded w-1/3 animate-pulse" />
            <div className="h-10 bg-gray-200 rounded w-1/2 animate-pulse" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-6">
              <div className="h-32 bg-gray-200 rounded-lg animate-pulse" />
              <div className="h-24 bg-gray-200 rounded-lg animate-pulse" />
            </div>
            <div className="h-64 bg-gray-200 rounded-lg animate-pulse" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <AdminPageHeader
          title="Benutzerverwaltung"
          subtitle="Verwalten Sie Benutzerkonten und senden Sie Einladungen."
          action={
            canManage && (
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={() => {
                  userManagement.setInviteEmail("");
                  setIsInviteOpen(true);
                }} className="btn-outline w-full sm:w-auto">
                  Mitglied einladen
                </button>
                <button type="button" onClick={userManagement.openCreateModal} className="btn-primary w-full sm:w-auto">
                  Neuer Benutzer
                </button>
              </div>
            )
          }
        />

        <AlertBox type="error" message={userManagement.error} className="mb-4" />
        <AlertBox type="error" message={impersonationError} className="mb-4" />

        <AlertBox type="success" message={userManagement.success} className="mb-4" />

          <div className="card-compact">
            <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-4">Benutzerliste</h2>
            {userManagement.users.length === 0 ? (
              <div className="empty-state">
                <UsersIcon className="empty-state-icon mx-auto h-12 w-12 mb-4" />
                <p className="text-gray-500 text-base sm:text-lg font-medium mb-4">Noch keine Benutzer vorhanden</p>
                {canManage && (
                  <button
                    onClick={userManagement.openCreateModal}
                    className="btn-primary"
                  >
                    Ersten Benutzer erstellen
                  </button>
                )}
              </div>
            ) : (
            <UserList
                users={userManagement.users}
                onEdit={userManagement.startEditingUser}
                onDelete={userManagement.handleDeleteUser}
                canDeleteUser={userManagement.canDeleteUser}
                canManage={canManage}
                canEditSiteAdministrator={canEditSiteAdministrator}
                canImpersonateUser={canImpersonateUser}
                onImpersonate={handleImpersonate}
                impersonatingUserId={impersonatingUserId}
                onResendInvitation={userManagement.handleResendInvitation}
                resendingInvitationEmail={userManagement.isResendingInvite}
              />
            )}
          </div>

        {canManage && (
          <Modal
            isOpen={isInviteOpen}
            onClose={() => {
              if (!userManagement.isSendingInvite) setIsInviteOpen(false);
            }}
            title="Mitglied einladen"
            size="md"
          >
            <InviteForm
              email={userManagement.inviteEmail}
              setEmail={userManagement.setInviteEmail}
              onSubmit={async (e) => {
                if (await userManagement.handleSendInvite(e)) setIsInviteOpen(false);
              }}
              isSubmitting={userManagement.isSendingInvite}
              error={userManagement.inviteError}
              onCancel={() => setIsInviteOpen(false)}
            />
          </Modal>
        )}

        {canManage && (
          <UserFormModal
            isOpen={userManagement.isModalOpen}
            onClose={userManagement.closeModal}
            onSubmit={userManagement.editingUser ? userManagement.handleUpdateUser : userManagement.handleCreateUser}
            isSubmitting={userManagement.isCreatingUser || userManagement.isUpdatingUser}
            userData={userManagement.modalUserData}
            setUserData={userManagement.setModalUserData}
            isEditing={!!userManagement.editingUser}
            errors={userManagement.error ? { general: userManagement.error } : {}}
            fieldErrors={userManagement.fieldErrors}
            initialUserData={userManagement.initialUserData}
          />
        )}
      </div>
    </main>
  );
}
