"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { LoadingButton } from "@/components/loading-button";
import { AlertBox } from "@/components/alert-box";
import { GuestEventSummary, type GuestEventSummaryData } from "@/components/guest-event-summary";
import { apiFetch, toDisplayErrorMessage } from "@/lib/api-fetch";

interface ConfirmationStatus {
  name: string;
  event: GuestEventSummaryData;
}

const FALLBACK_ERROR = "Dieser Link ist ungültig oder wurde bereits verwendet.";

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1 bg-gray-50">
      <div className="max-w-3xl mx-auto px-4 py-6 sm:py-8 lg:py-10">
        <article className="card">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Gastanmeldung bestätigen</h1>
          {children}
        </article>
      </div>
    </main>
  );
}

export default function GuestConfirmationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [status, setStatus] = useState<ConfirmationStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        setStatus(await apiFetch<ConfirmationStatus>(`/api/gastanmeldung/bestaetigen/${token}`, {
          fallbackError: FALLBACK_ERROR,
        }));
      } catch (loadError) {
        setError(toDisplayErrorMessage(loadError, FALLBACK_ERROR));
      } finally {
        setIsLoading(false);
      }
    };
    void load();
  }, [token]);

  async function handleConfirm() {
    setIsSubmitting(true);
    setError("");
    try {
      const result = await apiFetch<{ message: string }>(`/api/gastanmeldung/bestaetigen/${token}`, {
        method: "POST",
        fallbackError: FALLBACK_ERROR,
      });
      setSuccess(result.message);
    } catch (confirmError) {
      setError(toDisplayErrorMessage(confirmError, FALLBACK_ERROR));
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!status) {
    return (
      <PageShell>
        <AlertBox type="error" message={error} className="mb-4" />
        <Link href="/termine" className="link-primary">Zur Termin-Übersicht</Link>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <GuestEventSummary event={status.event} />
      <AlertBox type="error" message={error} className="mt-6" />
      {success ? (
        <AlertBox type="success" message={success} className="mt-6" />
      ) : (
        <div className="mt-6">
          <p className="text-gray-700 mb-4">
            Hallo {status.name}, bitte bestätigen Sie Ihre Gastanmeldung zu diesem Termin.
          </p>
          <LoadingButton
            type="button"
            onClick={handleConfirm}
            loading={isSubmitting}
            loadingText="Wird bestätigt…"
            className="btn-primary w-full sm:w-auto"
          >
            Anmeldung bestätigen
          </LoadingButton>
        </div>
      )}
    </PageShell>
  );
}
