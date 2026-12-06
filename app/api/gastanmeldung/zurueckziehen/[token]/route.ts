import { NextRequest, NextResponse } from "next/server";
import { getNoCacheHeaders } from "@/lib/api-error-handler";
import { recordSuccessfulTokenUsageWithPolicy, withTokenRateLimit } from "@/lib/api-utils";
import { formatDateForStorage } from "@/lib/date-picker-utils";
import { hashGuestToken } from "@/lib/guest-registration";
import { findGuestWithdrawal, withdrawGuestRegistration } from "@/lib/guest-registration-withdrawal";
import { logResourceNotFound, maskToken } from "@/lib/logger";

const ROUTE = "/api/gastanmeldung/zurueckziehen/[token]";
const INVALID_LINK_ERROR = "Dieser Link ist ungültig oder abgelaufen.";

function invalidLinkResponse(token: string, method: string) {
  logResourceNotFound("guest_registration_withdrawal", maskToken(token), ROUTE, method);
  return NextResponse.json({ error: INVALID_LINK_ERROR }, { status: 404, headers: getNoCacheHeaders() });
}

export const GET = withTokenRateLimit({
  route: ROUTE,
  method: "GET",
  action: "guest_registration_withdraw_rate_limited",
  hashToken: hashGuestToken,
  kind: "read",
  invalidTokenMessage: INVALID_LINK_ERROR,
  invalidTokenNoCache: true,
}, async (_request: NextRequest, { token, tokenHash }) => {
  const registration = await findGuestWithdrawal(tokenHash);
  if (!registration) {
    return invalidLinkResponse(token, "GET");
  }

  const { event } = registration;
  return NextResponse.json(
    {
      name: registration.name,
      event: {
        title: event.title,
        date: formatDateForStorage(event.date),
        timeFrom: event.timeFrom,
        timeTo: event.timeTo,
        location: event.location,
      },
    },
    { headers: getNoCacheHeaders() }
  );
});

export const POST = withTokenRateLimit({
  route: ROUTE,
  method: "POST",
  action: "guest_registration_withdraw_rate_limited",
  hashToken: hashGuestToken,
  requireCsrf: true,
  invalidTokenMessage: INVALID_LINK_ERROR,
}, async (_request: NextRequest, { token, tokenHash, clientIp }) => {
  if (!(await withdrawGuestRegistration(tokenHash))) {
    return invalidLinkResponse(token, "POST");
  }

  await recordSuccessfulTokenUsageWithPolicy(ROUTE, "POST", tokenHash, clientIp, maskToken(token));

  return NextResponse.json(
    { message: "Ihre Anmeldung wurde zurückgezogen. Sie erhalten eine Bestätigung per E-Mail." },
    { headers: getNoCacheHeaders() }
  );
});
