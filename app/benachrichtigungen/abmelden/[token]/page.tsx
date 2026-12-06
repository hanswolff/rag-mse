"use client";

import { use, useEffect, useState } from "react";
import { AlertBox } from "@/components/alert-box";
import { TokenPageLink, TokenPageShell } from "@/components/token-page-shell";

export default function NotificationUnsubscribePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const unsubscribe = async () => {
      setIsLoading(true);
      setError("");
      setSuccess("");

      try {
        const response = await fetch(`/api/notifications/unsubscribe/${token}`, {
          method: "POST",
        });
        const json = await response.json();
        if (!response.ok) {
          throw new Error(json.error || "Deaktivierung nicht möglich");
        }
        setSuccess("Die Benachrichtigung für zukünftige Termine wurde deaktiviert.");
      } catch (unsubscribeError) {
        setError(unsubscribeError instanceof Error ? unsubscribeError.message : "Ein Fehler ist aufgetreten");
      } finally {
        setIsLoading(false);
      }
    };

    void unsubscribe();
  }, [token]);

  return (
    <TokenPageShell title="Benachrichtigungen">
      {isLoading ? (
        <p className="text-gray-600">Einstellungen werden aktualisiert…</p>
      ) : (
        <>
          <AlertBox type="success" message={success} className="mb-4" />
          <AlertBox type="error" message={error} className="mb-4" />
          <TokenPageLink />
        </>
      )}
    </TokenPageShell>
  );
}
