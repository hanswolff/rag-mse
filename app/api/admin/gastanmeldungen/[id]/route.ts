import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-utils";
import { getNoCacheHeaders, withApiErrorHandling } from "@/lib/api-error-handler";
import { validateCsrfHeaders } from "@/lib/csrf-validator";
import { failValidation, parseAndValidateBody } from "@/lib/request-body-parser";
import { logAdminAction } from "@/lib/audit-log";
import { logResourceNotFound } from "@/lib/logger";
import { decideGuestRegistration, deleteGuestRegistration } from "@/lib/guest-registration-review";
import { GUEST_REJECTION_REASON_MAX_LENGTH, type GuestDecision } from "@/lib/guest-registration-labels";

const ROUTE = "/api/admin/gastanmeldungen/[id]";

interface DecisionRequest {
  decision: string;
  reason?: string | null;
}

const decisionSchema = {
  decision: { type: "string" as const },
  reason: { type: "string" as const, optional: true, nullable: true },
} as const;

const OUTCOME_ERRORS = {
  "not-found": { status: 404, error: "Gastanmeldung nicht gefunden" },
  unconfirmed: { status: 409, error: "Unbestätigte Gastanmeldungen können nicht entschieden werden" },
  "event-started": { status: 409, error: "Der Termin hat bereits begonnen" },
  conflict: { status: 409, error: "Die Gastanmeldung wurde zwischenzeitlich geändert. Bitte neu laden." },
} as const;

function isDecision(value: string): value is GuestDecision {
  return value === "APPROVED" || value === "REJECTED";
}

function parseDecision(body: DecisionRequest, method: string): { decision: GuestDecision; reason: string | null } {
  const routeInfo = { route: ROUTE, method };
  if (!isDecision(body.decision)) {
    failValidation(routeInfo, ["Ungültige Entscheidung"], [{ field: "decision", message: "Ungültige Entscheidung" }]);
  }
  if (body.decision === "APPROVED") {
    return { decision: body.decision, reason: null };
  }

  const reason = body.reason?.trim() ?? "";
  if (!reason) {
    failValidation(routeInfo, ["Ablehnungsgrund ist erforderlich"], [
      { field: "reason", message: "Ablehnungsgrund ist erforderlich" },
    ]);
  }
  if (reason.length > GUEST_REJECTION_REASON_MAX_LENGTH) {
    const message = `Ablehnungsgrund darf maximal ${GUEST_REJECTION_REASON_MAX_LENGTH} Zeichen lang sein`;
    failValidation(routeInfo, [message], [{ field: "reason", message }]);
  }
  return { decision: body.decision, reason };
}

export const PATCH = withApiErrorHandling(async (
  request: NextRequest,
  ctx: RouteContext<"/api/admin/gastanmeldungen/[id]">
) => {
  validateCsrfHeaders(request);
  const user = await requireAdmin("write");

  const { id } = await ctx.params;
  const body = await parseAndValidateBody<DecisionRequest>(request, decisionSchema, { route: ROUTE, method: "PATCH" });
  const { decision, reason } = parseDecision(body, "PATCH");

  const result = await decideGuestRegistration({ id, decision, reason, actorId: user.id });
  if (result.outcome !== "changed" && result.outcome !== "unchanged") {
    if (result.outcome === "not-found") {
      logResourceNotFound("guest_registration", id, ROUTE, "PATCH");
    }
    const { status, error } = OUTCOME_ERRORS[result.outcome];
    return NextResponse.json({ error }, { status, headers: getNoCacheHeaders() });
  }

  if (result.outcome === "changed") {
    logAdminAction("guest_registration_decide", user, {
      guestRegistrationId: id,
      eventId: result.registration.eventId,
      decision,
    });
  }

  return NextResponse.json(
    {
      id,
      status: result.registration.status,
      rejectionReason: result.registration.rejectionReason,
      changed: result.outcome === "changed",
    },
    { headers: getNoCacheHeaders() }
  );
}, { route: ROUTE, method: "PATCH" });

export const DELETE = withApiErrorHandling(async (
  request: NextRequest,
  ctx: RouteContext<"/api/admin/gastanmeldungen/[id]">
) => {
  validateCsrfHeaders(request);
  const user = await requireAdmin("write");

  const { id } = await ctx.params;
  const deleted = await deleteGuestRegistration(id);
  if (!deleted) {
    logResourceNotFound("guest_registration", id, ROUTE, "DELETE");
    return NextResponse.json({ error: "Gastanmeldung nicht gefunden" }, { status: 404, headers: getNoCacheHeaders() });
  }

  logAdminAction("guest_registration_delete", user, {
    guestRegistrationId: id,
    eventId: deleted.eventId,
    status: deleted.status,
  });
  return NextResponse.json({ success: true }, { headers: getNoCacheHeaders() });
}, { route: ROUTE, method: "DELETE" });
