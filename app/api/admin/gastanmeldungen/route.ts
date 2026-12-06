import { NextRequest, NextResponse } from "next/server";
import { GuestRegistrationStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/auth-utils";
import { getAuthNoCacheHeaders, withApiErrorHandling } from "@/lib/api-error-handler";
import { listGuestRegistrations } from "@/lib/guest-registration-review";

const ROUTE = "/api/admin/gastanmeldungen";
const ALL_STATUSES = "ALL";

function parseStatus(value: string | null): GuestRegistrationStatus | null {
  if (value === ALL_STATUSES) {
    return null;
  }
  const statuses: string[] = Object.values(GuestRegistrationStatus);
  return value && statuses.includes(value) ? (value as GuestRegistrationStatus) : GuestRegistrationStatus.PENDING;
}

export const GET = withApiErrorHandling(async (request: NextRequest) => {
  await requireAdmin("read");

  const { searchParams } = new URL(request.url);
  const result = await listGuestRegistrations({
    status: parseStatus(searchParams.get("status")),
    eventId: searchParams.get("eventId")?.trim() || null,
    includePast: searchParams.get("vergangene") === "1",
  });

  return NextResponse.json(result, { headers: getAuthNoCacheHeaders() });
}, { route: ROUTE, method: "GET" });
