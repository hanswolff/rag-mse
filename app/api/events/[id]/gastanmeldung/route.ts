import { NextRequest, NextResponse } from "next/server";
import { Visibility } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimitWithPolicy } from "@/lib/api-utils";
import { getNoCacheHeaders, withApiErrorHandling } from "@/lib/api-error-handler";
import { validateCsrfHeaders } from "@/lib/csrf-validator";
import { parseAndValidateBody, failValidation } from "@/lib/request-body-parser";
import { getClientIdentifier } from "@/lib/proxy-trust";
import {
  checkGuestRegistrationEmailRateLimit,
  checkGuestRegistrationIpRateLimit,
} from "@/lib/rate-limiter";
import {
  GUEST_REGISTRATION_CLOSED_ERROR,
  GUEST_REGISTRATION_MIN_FILL_DURATION_MS,
  isGuestRegistrationOpen,
} from "@/lib/guest-registration";
import {
  GUEST_REGISTRATION_NEUTRAL_MESSAGE,
  GUEST_SIGNUP_EVENT_SELECT,
  submitGuestRegistration,
} from "@/lib/guest-registration-signup";
import { guestRegistrationFormSchema } from "@/lib/validation/guest-registration";
import { normalizeOptionalField } from "@/lib/user-validation";
import { logInfo, logWarn, logResourceNotFound, maskEmail } from "@/lib/logger";

const ROUTE = "/api/events/[id]/gastanmeldung";
const METHOD = "POST";

interface GuestRegistrationRequest {
  name: string;
  email: string;
  phone?: string | null;
  website?: string;
  fillDurationMs?: number;
}

const guestRegistrationBodySchema = {
  name: { type: "string" as const },
  email: { type: "string" as const },
  phone: { type: "string" as const, optional: true, nullable: true },
  website: { type: "string" as const, optional: true },
  fillDurationMs: { type: "number" as const, optional: true },
} as const;

function neutralResponse() {
  return NextResponse.json({ message: GUEST_REGISTRATION_NEUTRAL_MESSAGE }, { headers: getNoCacheHeaders() });
}

function isLikelyBot(body: GuestRegistrationRequest): boolean {
  const honeypotFilled = typeof body.website === "string" && body.website.trim().length > 0;
  const tooFast =
    typeof body.fillDurationMs !== "number" ||
    !Number.isFinite(body.fillDurationMs) ||
    body.fillDurationMs < GUEST_REGISTRATION_MIN_FILL_DURATION_MS;
  return honeypotFilled || tooFast;
}

export const POST = withApiErrorHandling(async (
  request: NextRequest,
  ctx: RouteContext<"/api/events/[id]/gastanmeldung">
) => {
  validateCsrfHeaders(request);

  const clientId = getClientIdentifier(request);
  const ipLimit = await checkRateLimitWithPolicy(
    () => checkGuestRegistrationIpRateLimit(clientId),
    {
      unavailableAction: "guest_registration_rate_limit_unavailable",
      routeLabel: "guest-registration",
      logContext: { clientId, route: ROUTE, method: METHOD },
    }
  );
  if (ipLimit instanceof NextResponse) {
    return ipLimit;
  }
  if (!ipLimit.allowed) {
    logWarn("guest_registration_rate_limited", "Guest registration IP rate limit exceeded", {
      clientId,
      attemptCount: ipLimit.attemptCount,
      route: ROUTE,
    });
    return NextResponse.json(
      { error: "Zu viele Anfragen. Bitte später erneut versuchen." },
      { status: 429, headers: getNoCacheHeaders() }
    );
  }

  const { id } = await ctx.params;
  const event = await prisma.event.findUnique({ where: { id }, select: GUEST_SIGNUP_EVENT_SELECT });
  if (!event || event.visibility !== Visibility.PUBLIC) {
    logResourceNotFound("event", id, ROUTE, METHOD);
    return NextResponse.json({ error: "Termin nicht gefunden" }, { status: 404, headers: getNoCacheHeaders() });
  }

  const now = new Date();
  if (!isGuestRegistrationOpen(event, now)) {
    return NextResponse.json(
      { error: GUEST_REGISTRATION_CLOSED_ERROR },
      { status: 409, headers: getNoCacheHeaders() }
    );
  }

  const body = await parseAndValidateBody<GuestRegistrationRequest>(request, guestRegistrationBodySchema, {
    route: ROUTE,
    method: METHOD,
  });

  if (isLikelyBot(body)) {
    logInfo("guest_registration_bot_suspected", "Guest registration dropped by honeypot or fill time", {
      clientId,
      eventId: event.id,
    });
    return neutralResponse();
  }

  const parsed = guestRegistrationFormSchema.safeParse({
    name: body.name,
    email: body.email,
    phone: body.phone ?? "",
  });
  if (!parsed.success) {
    const fieldErrors = parsed.error.issues.map((issue) => ({
      field: String(issue.path[0] ?? "general"),
      message: issue.message,
    }));
    failValidation({ route: ROUTE, method: METHOD }, fieldErrors.map((error) => error.message), fieldErrors);
  }

  const rawEmail = parsed.data.email;
  const email = rawEmail.toLowerCase();

  const emailLimit = await checkRateLimitWithPolicy(
    () => checkGuestRegistrationEmailRateLimit(email),
    {
      unavailableAction: "guest_registration_rate_limit_unavailable",
      routeLabel: "guest-registration",
      logContext: { clientId, route: ROUTE, method: METHOD, email: maskEmail(email) },
    }
  );
  if (emailLimit instanceof NextResponse) {
    return emailLimit;
  }
  if (!emailLimit.allowed) {
    logWarn("guest_registration_email_rate_limited", "Guest registration email rate limit exceeded", {
      clientId,
      email: maskEmail(email),
      attemptCount: emailLimit.attemptCount,
    });
    return neutralResponse();
  }

  const outcome = await submitGuestRegistration(
    event,
    { name: parsed.data.name, email, rawEmail, phone: normalizeOptionalField(parsed.data.phone) },
    now
  );

  logInfo("guest_registration_submitted", "Guest registration form processed", {
    eventId: event.id,
    email: maskEmail(email),
    outcome,
  });

  return neutralResponse();
}, { route: ROUTE, method: METHOD });
