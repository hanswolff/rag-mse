"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GuestRegistrationStatus } from "@prisma/client";
import { apiFetch, toDisplayErrorMessage } from "@/lib/api-fetch";
import { API_ROUTES } from "@/lib/api-routes";
import type { ReviewableGuestRegistration } from "@/lib/use-guest-registration-review";

export type GuestStatusFilter = GuestRegistrationStatus | "ALL";

export interface GuestRegistrationFilters {
  status: GuestStatusFilter;
  eventId: string;
  includePast: boolean;
}

export interface GuestRegistrationEventOption {
  id: string;
  title: string | null;
  date: string;
  timeFrom: string;
}

interface GuestRegistrationListResponse {
  registrations: Required<ReviewableGuestRegistration>[];
  total: number;
  events: GuestRegistrationEventOption[];
}

export const DEFAULT_GUEST_REGISTRATION_FILTERS: GuestRegistrationFilters = {
  status: "PENDING",
  eventId: "",
  includePast: false,
};

export function buildGuestRegistrationListUrl(filters: GuestRegistrationFilters): string {
  const params = new URLSearchParams({ status: filters.status });
  if (filters.eventId) params.set("eventId", filters.eventId);
  if (filters.includePast) params.set("vergangene", "1");
  return `${API_ROUTES.ADMIN.GUEST_REGISTRATIONS}?${params.toString()}`;
}

export function useAdminGuestRegistrations(enabled: boolean) {
  const [filters, setFilters] = useState<GuestRegistrationFilters>(DEFAULT_GUEST_REGISTRATION_FILTERS);
  const [data, setData] = useState<GuestRegistrationListResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    try {
      const response = await apiFetch<GuestRegistrationListResponse>(buildGuestRegistrationListUrl(filters), {
        cache: "no-store",
        fallbackError: "Gastanmeldungen konnten nicht geladen werden",
      });
      if (requestId !== requestIdRef.current) return;
      setData(response);
      setError("");
    } catch (err: unknown) {
      if (requestId !== requestIdRef.current) return;
      setError(toDisplayErrorMessage(err, "Gastanmeldungen konnten nicht geladen werden"));
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  const updateFilters = useCallback((changes: Partial<GuestRegistrationFilters>) => {
    setFilters((current) => ({ ...current, ...changes }));
  }, []);

  return {
    filters,
    updateFilters,
    registrations: data?.registrations ?? [],
    events: data?.events ?? [],
    total: data?.total ?? 0,
    isLoading,
    error,
    reload: load,
  };
}
