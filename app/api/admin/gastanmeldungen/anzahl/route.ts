import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-utils";
import { getAuthNoCacheHeaders, withApiErrorHandling } from "@/lib/api-error-handler";
import { countPendingGuestRegistrations } from "@/lib/guest-registration-review";

export const GET = withApiErrorHandling(async () => {
  await requireAdmin("read");
  return NextResponse.json({ pending: await countPendingGuestRegistrations() }, { headers: getAuthNoCacheHeaders() });
}, { route: "/api/admin/gastanmeldungen/anzahl", method: "GET" });
