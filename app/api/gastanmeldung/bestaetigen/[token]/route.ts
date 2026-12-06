import { NextRequest, NextResponse } from "next/server";
import { getNoCacheHeaders } from "@/lib/api-error-handler";
import { recordSuccessfulTokenUsageWithPolicy, withTokenRateLimit } from "@/lib/api-utils";
import { formatDateForStorage } from "@/lib/date-picker-utils";
import { GUEST_REGISTRATION_CLOSED_ERROR, hashGuestToken } from "@/lib/guest-registration";
import {
  confirmGuestRegistration,
  findGuestConfirmation,
  isGuestConfirmationFailure,
  type GuestConfirmationFailure,
} from "@/lib/guest-registration-signup";
import { logResourceNotFound, maskToken } from "@/lib/logger";

const ROUTE = "/api/gastanmeldung/bestaetigen/[token]";
const INVALID_LINK_ERROR = "Dieser Link ist ungültig oder wurde bereits verwendet.";

const ERROR_RESPONSES: Record<GuestConfirmationFailure, { error: string; status: number }> = {
  invalid: { error: INVALID_LINK_ERROR, status: 404 },
  expired: {
    error: "Dieser Link ist abgelaufen. Bitte melden Sie sich auf der Terminseite erneut an.",
    status: 410,
  },
  closed: { error: GUEST_REGISTRATION_CLOSED_ERROR, status: 409 },
};

function errorResponse(state: GuestConfirmationFailure, token: string, method: string) {
  const response = ERROR_RESPONSES[state];
  logResourceNotFound("guest_registration_confirmation", maskToken(token), ROUTE, method, { reason: state });
  return NextResponse.json({ error: response.error }, { status: response.status, headers: getNoCacheHeaders() });
}

export const GET = withTokenRateLimit({
  route: ROUTE,
  method: "GET",
  action: "guest_registration_confirm_rate_limited",
  hashToken: hashGuestToken,
  kind: "read",
  invalidTokenMessage: INVALID_LINK_ERROR,
  invalidTokenNoCache: true,
}, async (_request: NextRequest, { token, tokenHash }) => {
  const lookup = await findGuestConfirmation(tokenHash);
  if (lookup.state !== "valid") {
    return errorResponse(lookup.state, token, "GET");
  }

  const { event } = lookup.registration;
  return NextResponse.json(
    {
      name: lookup.registration.name,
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
  action: "guest_registration_confirm_rate_limited",
  hashToken: hashGuestToken,
  requireCsrf: true,
  invalidTokenMessage: INVALID_LINK_ERROR,
}, async (_request: NextRequest, { token, tokenHash, clientIp }) => {
  const state = await confirmGuestRegistration(tokenHash);
  if (isGuestConfirmationFailure(state)) {
    return errorResponse(state, token, "POST");
  }

  await recordSuccessfulTokenUsageWithPolicy(ROUTE, "POST", tokenHash, clientIp, maskToken(token));

  return NextResponse.json(
    {
      message:
        "Vielen Dank! Ihre Anmeldung ist bestätigt und wird jetzt geprüft. Sie erhalten eine E-Mail, sobald entschieden ist.",
    },
    { headers: getNoCacheHeaders() }
  );
});
