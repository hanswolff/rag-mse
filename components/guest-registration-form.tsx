"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ValidatedFieldGroup } from "@/components/validated-field-group";
import { LoadingButton } from "@/components/loading-button";
import { AlertBox } from "@/components/alert-box";
import { apiFetch, ApiError, toDisplayErrorMessage } from "@/lib/api-fetch";
import { getFieldErrors } from "@/lib/zod-form-errors";
import { guestRegistrationFormSchema, type GuestRegistrationFormData } from "@/lib/validation/guest-registration";

type FieldName = keyof GuestRegistrationFormData;

const EMPTY_FORM: GuestRegistrationFormData = { name: "", email: "", phone: "" };
const FIELD_NAMES: FieldName[] = ["name", "email", "phone"];

function isFieldName(value: string): value is FieldName {
  return (FIELD_NAMES as string[]).includes(value);
}

export function GuestRegistrationForm({ eventId }: { eventId: string }) {
  const [formData, setFormData] = useState<GuestRegistrationFormData>(EMPTY_FORM);
  const [website, setWebsite] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  const handleChange = (field: FieldName) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { value } = event.target;
    setFormData((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    setError("");
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    const validation = guestRegistrationFormSchema.safeParse(formData);
    if (!validation.success) {
      setFieldErrors(getFieldErrors(validation.error));
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await apiFetch<{ message: string }>(`/api/events/${eventId}/gastanmeldung`, {
        method: "POST",
        body: {
          ...formData,
          website,
          fillDurationMs: startedAt.current === null ? 0 : Date.now() - startedAt.current,
        },
        fallbackError: "Die Anmeldung konnte nicht gesendet werden.",
      });
      setSuccessMessage(result.message);
      setFormData(EMPTY_FORM);
    } catch (submitError) {
      const serverFieldErrors = submitError instanceof ApiError ? submitError.fieldErrors ?? [] : [];
      const mapped = Object.fromEntries(
        serverFieldErrors.filter(({ field }) => isFieldName(field)).map(({ field, message }) => [field, message])
      );
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      } else {
        setError(toDisplayErrorMessage(submitError, "Die Anmeldung konnte nicht gesendet werden."));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (successMessage) {
    return <AlertBox type="success" message={successMessage} />;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate aria-label="Gastanmeldung">
      <AlertBox type="error" message={error} />

      <ValidatedFieldGroup
        label="Name"
        name="guest-name"
        type="text"
        value={formData.name}
        onChange={handleChange("name")}
        error={fieldErrors.name}
        required
        maxLength={100}
        autoComplete="name"
        disabled={isSubmitting}
      />

      <ValidatedFieldGroup
        label="E-Mail"
        name="guest-email"
        type="email"
        value={formData.email}
        onChange={handleChange("email")}
        error={fieldErrors.email}
        required
        autoComplete="email"
        disabled={isSubmitting}
      />

      <ValidatedFieldGroup
        label="Telefon (optional)"
        name="guest-phone"
        type="tel"
        value={formData.phone}
        onChange={handleChange("phone")}
        error={fieldErrors.phone}
        maxLength={30}
        autoComplete="tel"
        disabled={isSubmitting}
      />

      <div className="honeypot-field" aria-hidden="true">
        <label htmlFor="guest-website">Webseite</label>
        <input
          id="guest-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>

      <LoadingButton
        type="submit"
        loading={isSubmitting}
        loadingText="Wird gesendet…"
        className="btn-primary w-full sm:w-auto"
      >
        Als Gast anmelden
      </LoadingButton>

      <p className="text-sm text-gray-600">
        Ihre Angaben verwenden wir nur für die Gastanmeldung zu diesem Termin. Details finden Sie in der{" "}
        <Link href="/datenschutz#gastanmeldung" className="link-primary">Datenschutzerklärung</Link>.
      </p>
    </form>
  );
}
