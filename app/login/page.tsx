"use client";

import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { canAccessAdminArea } from "@/lib/role-utils";
import { sanitizeReturnUrl } from "@/lib/return-url";
import { LoadingButton } from "@/components/loading-button";
import { loginFormSchema } from "@/lib/validation-schema";
import { getFieldErrors } from "@/lib/zod-form-errors";
import { apiFetch, ApiError } from "@/lib/api-fetch";
import { mapServerErrorToField, AUTH_FIELD_KEYWORDS } from "@/lib/server-error-mapper";
import { pluralize } from "@/lib/pluralization";
import {
  TargetIcon,
  CalendarIcon,
  NewsIcon,
  UserIcon,
} from "@/components/icons";
import { AlertBox } from "@/components/alert-box";
import { AuthCardHeading } from "@/components/auth-card-shell";
import { appName } from "@/lib/site-config";
import Link from "next/link";

interface UseLoginFormResult {
  email: string;
  password: string;
  error: string;
  fieldErrors: { email?: string; password?: string };
  isLoading: boolean;
  setEmail: (email: string) => void;
  setPassword: (password: string) => void;
  handleSubmit: (e: React.FormEvent) => Promise<void>;
}

interface LoginPreflightResponse {
  success?: boolean;
  loginProof?: string;
  error?: string;
}

function useLoginForm(): UseLoginFormResult {
  const router = useRouter();
  const { data: session } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [isLoading, setIsLoading] = useState(false);
  const [shouldRedirect, setShouldRedirect] = useState(false);
  const [returnUrl, setReturnUrl] = useState<string | null>(null);

  const setEmailWithClearError = (newEmail: string) => {
    setEmail(newEmail);
    setError("");
    setFieldErrors((prev) => ({ ...prev, email: undefined }));
  };

  const setPasswordWithClearError = (newPassword: string) => {
    setPassword(newPassword);
    setError("");
    setFieldErrors((prev) => ({ ...prev, password: undefined }));
  };

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const requestedReturnUrl = params.get("returnUrl");
    setReturnUrl(sanitizeReturnUrl(requestedReturnUrl, window.location.origin));
  }, []);

  useEffect(() => {
    if (shouldRedirect && session?.user) {
      if (returnUrl) {
        router.push(returnUrl);
      } else if (canAccessAdminArea(session.user)) {
        router.push("/admin");
      } else {
        router.push("/");
      }
      router.refresh();
      setShouldRedirect(false);
    }
  }, [shouldRedirect, session, router, returnUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});

    const validation = loginFormSchema.safeParse({ email, password });
    if (!validation.success) {
      const nextFieldErrors = getFieldErrors(validation.error);
      setFieldErrors({
        email: nextFieldErrors.email,
        password: nextFieldErrors.password,
      });
      return;
    }

    setIsLoading(true);

    const applyServerError = (message: string) => {
      const mapped = mapServerErrorToField(message, AUTH_FIELD_KEYWORDS);
      if (mapped.email) {
        setFieldErrors({ email: mapped.email });
      } else if (mapped.password || mapped.confirmPassword) {
        setFieldErrors({ password: mapped.password ?? mapped.confirmPassword });
      } else {
        setError(message);
      }
    };

    try {
      let data: LoginPreflightResponse;
      try {
        data = await apiFetch<LoginPreflightResponse>("/api/auth/login", {
          method: "POST",
          body: { email, password },
        });
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;

        if (err.status === 429) {
          setError(
            err.serverMessage ||
              "Zu viele Login-Versuche. Bitte versuchen Sie es später erneut."
          );
        } else if (err.status === 503) {
          setError(
            err.serverMessage ||
              "Login ist vorübergehend nicht verfügbar. Bitte versuchen Sie es erneut."
          );
        } else if (err.status === 401) {
          setFieldErrors({
            password: err.serverMessage || "Ungültige E-Mail oder Passwort",
          });
        } else {
          applyServerError(
            err.serverMessage ||
              "Ein Fehler ist aufgetreten. Bitte versuchen Sie es später erneut."
          );
        }
        return;
      }

      if (data.success) {
        if (!data.loginProof) {
          setError(
            "Ein Fehler ist aufgetreten. Bitte versuchen Sie es später erneut."
          );
          return;
        }

        const result = await signIn("credentials", {
          email,
          password,
          loginProof: data.loginProof,
          redirect: false,
        });

        if (result?.error?.startsWith("RATE_LIMITED:")) {
          const minutes = result.error.split(":")[1] || "1";
          const minuteCount = Number.parseInt(minutes, 10);
          const minuteLabel = pluralize(
            Number.isFinite(minuteCount) ? minuteCount : 2,
            "Minute",
            "Minuten"
          );
          setError(
            `Zu viele fehlgeschlagene Login-Versuche. Bitte versuchen Sie es in ${minutes} ${minuteLabel} erneut.`
          );
        } else if (result?.error === "RATE_LIMIT_UNAVAILABLE") {
          setError(
            "Login ist vorübergehend nicht verfügbar. Bitte versuchen Sie es erneut."
          );
        } else if (result?.error) {
          setError("Ungültige E-Mail oder Passwort");
        } else if (result?.ok) {
          setShouldRedirect(true);
        } else {
          setError(
            "Ein Fehler ist aufgetreten. Bitte versuchen Sie es später erneut."
          );
        }
      } else {
        applyServerError(
          data.error ||
            "Ein Fehler ist aufgetreten. Bitte versuchen Sie es später erneut."
        );
      }
    } catch {
      setError("Ein Fehler ist aufgetreten. Bitte versuchen Sie es erneut.");
    } finally {
      setIsLoading(false);
    }
  };

  return {
    email,
    password,
    error,
    fieldErrors,
    isLoading,
    setEmail: setEmailWithClearError,
    setPassword: setPasswordWithClearError,
    handleSubmit,
  };
}

export default function LoginPage() {
  const {
    email,
    password,
    error,
    fieldErrors,
    isLoading,
    setEmail,
    setPassword,
    handleSubmit,
  } = useLoginForm();

  return (
    <main className="flex flex-1 bg-[linear-gradient(180deg,#eef2f6_0%,#f6f7f9_100%)]">
      <div className="hidden lg:flex lg:w-[52%] login-decor-panel items-center justify-center p-10 xl:p-14">
        <div className="relative z-10 max-w-xl">
          <div className="hero-eyebrow mb-5">
            <TargetIcon className="h-4 w-4" />
            Geschützter Mitgliederbereich
          </div>
          <p className="text-4xl font-bold text-white mb-4">
            {appName}
          </p>
          <p className="text-brand-blue-100 text-lg leading-relaxed max-w-lg">
            Mitgliederbereich der Reservistenarbeitsgemeinschaft für sportliches
            Schießen
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="login-highlight-card">
              <CalendarIcon className="h-5 w-5 text-brand-gold-400" />
              <p className="mt-3 text-sm font-semibold text-white">Termine</p>
              <p className="mt-1 text-sm text-brand-blue-200">
                Übersichten und Detailseiten bleiben klar strukturiert.
              </p>
            </div>
            <div className="login-highlight-card">
              <NewsIcon className="h-5 w-5 text-brand-gold-400" />
              <p className="mt-3 text-sm font-semibold text-white">
                Teilnahme
              </p>
              <p className="mt-1 text-sm text-brand-blue-200">
                Teilnahme schnell zusagen, absagen oder offen halten.
              </p>
            </div>
            <div className="login-highlight-card">
              <UserIcon className="h-5 w-5 text-brand-gold-400" />
              <p className="mt-3 text-sm font-semibold text-white">Profil</p>
              <p className="mt-1 text-sm text-brand-blue-200">
                Persönliche Daten zentral und nachvollziehbar pflegen.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md">
          <div className="card border border-white/70 shadow-2xl shadow-slate-200/70 backdrop-blur-sm">
            <AuthCardHeading title="Login" />

            <AlertBox type="error" message={error} className="mb-4 text-base" />

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="email" className="form-label">
                  E-Mail *
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="form-input"
                  placeholder="Ihre E-Mail-Adresse"
                  disabled={isLoading}
                  autoFocus
                  aria-invalid={!!fieldErrors.email}
                  aria-describedby={
                    fieldErrors.email ? "login-email-error" : undefined
                  }
                />
                {fieldErrors.email && (
                  <p id="login-email-error" className="form-help text-red-600">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="password" className="form-label">
                  Passwort *
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="form-input"
                  placeholder="Ihr Passwort"
                  disabled={isLoading}
                  aria-invalid={!!fieldErrors.password}
                  aria-describedby={
                    fieldErrors.password ? "login-password-error" : undefined
                  }
                />
                {fieldErrors.password && (
                  <p
                    id="login-password-error"
                    className="form-help text-red-600"
                  >
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <LoadingButton
                type="submit"
                loading={isLoading}
                loadingText="Einloggen…"
                className="w-full btn-primary py-2.5 sm:py-2 text-base sm:text-base touch-manipulation"
              >
                Einloggen
              </LoadingButton>
            </form>

            <div className="mt-4 text-center text-base">
              <Link href="/passwort-vergessen" className="link-primary">
                Passwort vergessen?
              </Link>
            </div>

            <div className="mt-6 text-center text-base text-gray-600">
              <p>
                Bei Problemen wenden Sie sich bitte an den{" "}
                <a href="/kontakt" className="link-primary">
                  Administrator
                </a>
                .
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
