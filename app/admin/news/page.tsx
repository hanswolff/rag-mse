"use client";

import { useSession } from "next-auth/react";
import { canManageAdminArea } from "@/lib/role-utils";
import { useNewsManagement } from "@/lib/use-news-management";
import { formatDate } from "@/lib/date-utils";
import { NewsFormModal } from "@/components/news-form-modal";
import { LoadingButton } from "@/components/loading-button";
import { LoadingScreen } from "@/components/loading-screen";
import { AdminPageHeader } from "@/components/admin-page-header";
import type { News } from "@/types";
import { AlertBox } from "@/components/alert-box";
import { EmptyNewsIllustration } from "@/components/empty-illustrations";

function NewsList({
  news,
  onEdit,
  onDelete,
  onPublish,
  publishingNewsId,
  canManage,
}: {
  news: News[];
  onEdit: (n: News) => void;
  onDelete: (id: string) => void;
  onPublish: (id: string, published: boolean) => void;
  publishingNewsId: string | null;
  canManage: boolean;
}) {
  if (news.length === 0) {
    return (
      <div className="empty-state">
        <EmptyNewsIllustration className="empty-state-icon" />
        <p className="text-gray-500 text-base sm:text-lg font-medium">Keine News gefunden</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {news.map((newsItem) => (
        <div key={newsItem.id} className="border border-gray-200 rounded-md p-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-gray-900">{newsItem.title}</h3>
                {!newsItem.published && (
                  <span className="badge bg-yellow-100 text-yellow-800">
                    Entwurf
                  </span>
                )}
              </div>
              <p className="text-base text-gray-500 mt-1 line-clamp-2">{newsItem.content}</p>
              <p className="text-base text-muted mt-2">
                Datum: {formatDate(newsItem.newsDate)}
              </p>
            </div>
            {canManage && (
              <div className="flex flex-col sm:flex-row gap-2 sm:ml-4">
                <button
                  onClick={() => onEdit(newsItem)}
                  className="btn-outline btn-compact"
                >
                  Bearbeiten
                </button>
                {!newsItem.published && (
                  <LoadingButton
                    onClick={() => onPublish(newsItem.id, true)}
                    loading={publishingNewsId === newsItem.id}
                    loadingText="Veröffentlichen"
                    className="btn-primary btn-compact"
                  >
                    Veröffentlichen
                  </LoadingButton>
                )}
                <button
                  onClick={() => onDelete(newsItem.id)}
                  className="btn-danger-outline btn-compact"
                >
                  Löschen
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function NewsPage() {
  const { data: session, status } = useSession();
  const newsManagement = useNewsManagement();
  const canManage = session ? canManageAdminArea(session.user) : false;

  if (status === "loading" || newsManagement.isLoading) {
    return <LoadingScreen />;
  }

  return (
    <main className="flex-1 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <AdminPageHeader
          title="News verwalten"
          subtitle="Veröffentlichen und verwalten Sie News und Ankündigungen."
          action={
            canManage && (
              <button type="button" onClick={newsManagement.openCreateModal} className="btn-primary w-full sm:w-auto">
                Neue News
              </button>
            )
          }
        />

        <AlertBox type="error" message={newsManagement.error} className="mb-4" />

        <AlertBox type="success" message={newsManagement.success} className="mb-4" />

        <section className="card-compact">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4">
            <h2 className="text-lg sm:text-xl font-semibold text-gray-900">News-Liste</h2>
            <p className="text-base text-gray-600">{newsManagement.news.length} News</p>
          </div>
          <NewsList
            news={newsManagement.news}
            onEdit={newsManagement.startEditingNews}
            onDelete={newsManagement.handleDeleteNews}
            onPublish={newsManagement.handlePublishNews}
            publishingNewsId={newsManagement.publishingNewsId}
            canManage={canManage}
          />
        </section>

        {canManage && (
          <NewsFormModal
            isOpen={newsManagement.isModalOpen}
            onClose={newsManagement.closeModal}
            onSubmit={newsManagement.editingNews ? newsManagement.handleUpdateNews : newsManagement.handleCreateNews}
            isSubmitting={newsManagement.isCreatingNews || newsManagement.isEditingNews}
            newsData={newsManagement.modalNewsData}
            setNewsData={newsManagement.setModalNewsData}
            isEditing={!!newsManagement.editingNews}
            errors={newsManagement.error ? { general: newsManagement.error } : {}}
            fieldErrors={newsManagement.fieldErrors}
            initialNewsData={newsManagement.initialNewsData}
          />
        )}
      </div>
    </main>
  );
}
