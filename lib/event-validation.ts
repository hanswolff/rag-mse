import { VoteType } from "@prisma/client";
import { parseDateAndTime } from "@/lib/date-picker-utils";
import { isTimeRangeValid } from "@/lib/dates";
import {
  validateDateString,
  validateTimeString as validateTimeFormat,
  validateLocation,
  validateLatitude,
  validateLongitude,
  validateEventType,
  validateEventTitle,
  validateEventCost,
  validateEventCapacity,
  MAX_EVENT_TITLE_LENGTH,
  MAX_EVENT_COST_LENGTH,
  EVENT_CAPACITY_ERROR,
} from "./validation-schema";
import {
  MAX_EVENT_DESCRIPTION_BYTES,
  hasEventDescriptionContent,
  isEventDescriptionWithinLimit,
} from "./event-description";
import { describeAllowedEventTypes } from "./event-types";
import { createValidationContext } from "./validation-context";
import { getVisibilityErrorMessage, parseVisibility, Visibility } from "./visibility";
import { GUEST_REGISTRATION_REQUIRES_PUBLIC_ERROR } from "./guest-registration";
import type { ValidationContext, ValidationResult } from "./validation-context";

// Re-export validation functions for backward compatibility with tests
export { validateLocation, validateDescription, validateLatitude, validateLongitude } from "./validation-schema";

export interface CreateEventRequest {
  date: string;
  timeFrom: string;
  timeTo: string;
  location: string;
  description: string;
  latitude?: string | number;
  longitude?: string | number;
  type?: string;
  title?: string | null;
  cost?: string | null;
  capacity?: number | string;
  visibility: string;
  guestRegistrationOpen?: unknown;
  visible?: unknown;
}

export interface UpdateEventRequest {
  date?: string;
  timeFrom?: string;
  timeTo?: string;
  location?: string;
  description?: string;
  latitude?: number | string;
  longitude?: number | string;
  type?: string;
  title?: string | null;
  cost?: string | null;
  capacity?: number | string;
  visibility?: string;
  guestRegistrationOpen?: unknown;
  visible?: unknown;
}

export type { ValidationResult } from "./validation-context";

// Titel und Kosten werden beim Anlegen und beim Ändern gleich geprüft.
const OPTIONAL_TEXT_RULES = {
  title: {
    isWithinLimit: validateEventTitle,
    typeError: "Titel muss ein Text sein",
    lengthError: `Titel darf maximal ${MAX_EVENT_TITLE_LENGTH} Zeichen haben`,
  },
  cost: {
    isWithinLimit: validateEventCost,
    typeError: "Kosten müssen als Text angegeben werden",
    lengthError: `Kosten dürfen maximal ${MAX_EVENT_COST_LENGTH} Zeichen haben`,
  },
} as const;

/**
 * Ein explizites `null` heißt „Feld leeren“ und ist zulässig. Alles andere muss
 * ein Text sein: Ein früheres `String(value)` machte aus einem JSON-Objekt
 * klaglos den Wert "[object Object]" und schrieb ihn in die Datenbank.
 */
function validateOptionalEventText(
  ctx: ValidationContext,
  field: keyof typeof OPTIONAL_TEXT_RULES,
  value: unknown
): void {
  if (value === undefined || value === null) {
    return;
  }

  const rule = OPTIONAL_TEXT_RULES[field];

  if (typeof value !== "string") {
    ctx.addError(field, rule.typeError);
  } else if (!rule.isWithinLimit(value)) {
    ctx.addError(field, rule.lengthError);
  }
}

export const LEGACY_VISIBLE_FIELD_ERROR =
  "Bitte Seite neu laden: Das Formular ist veraltet und kann die Sichtbarkeitsstufe nicht übermitteln.";

function validateVisibilityField(ctx: ValidationContext, request: CreateEventRequest | UpdateEventRequest, required: boolean): void {
  if (request.visible !== undefined) {
    ctx.addError("visibility", LEGACY_VISIBLE_FIELD_ERROR);
  } else if (request.visibility === undefined) {
    if (required) ctx.addError("visibility", "Sichtbarkeitsstufe ist erforderlich");
  } else if (!parseVisibility(request.visibility)) {
    ctx.addError("visibility", getVisibilityErrorMessage("Sichtbarkeitsstufe"));
  }
}

export const GUEST_REGISTRATION_OPEN_TYPE_ERROR = "Gastanmeldungen geöffnet muss Ja oder Nein sein";

function validateGuestRegistrationOpenField(ctx: ValidationContext, value: unknown): void {
  if (value !== undefined && typeof value !== "boolean") {
    ctx.addError("guestRegistrationOpen", GUEST_REGISTRATION_OPEN_TYPE_ERROR);
  }
}

export function validateDateTime(date: string, time: string): boolean {
  if (!date || !time) {
    return false;
  }

  if (!validateDateString(date) || !validateTimeFormat(time)) {
    return false;
  }

  try {
    const dateTime = parseDateAndTime(date, time);
    return !isNaN(dateTime.getTime());
  } catch {
    return false;
  }
}

export function validateTimeString(time: string): boolean {
  return validateTimeFormat(time);
}

export function validateCreateEventRequest(request: CreateEventRequest): ValidationResult {
  const ctx = createValidationContext();
  const { date, timeFrom, timeTo, location, description, latitude, longitude } = request;

  if (!date || typeof date !== "string") {
    ctx.addError("date", "Datum ist erforderlich");
  } else if (!validateDateTime(date, "12:00")) {
    ctx.addError("date", "Ungültiges Datumsformat");
  }

  if (!timeFrom || typeof timeFrom !== "string") {
    ctx.addError("timeFrom", "Uhrzeit von ist erforderlich");
  } else if (!validateTimeFormat(timeFrom)) {
    ctx.addError("timeFrom", "Ungültiges Zeitformat für Uhrzeit von");
  }

  if (!timeTo || typeof timeTo !== "string") {
    ctx.addError("timeTo", "Uhrzeit bis ist erforderlich");
  } else if (!validateTimeFormat(timeTo)) {
    ctx.addError("timeTo", "Ungültiges Zeitformat für Uhrzeit bis");
  }

  if (timeFrom && timeTo && validateTimeFormat(timeFrom) && validateTimeFormat(timeTo) && !isTimeRangeValid(timeFrom, timeTo)) {
    ctx.addError("timeTo", "Uhrzeit bis muss nach Uhrzeit von liegen");
  }

  if (!location || typeof location !== "string") {
    ctx.addError("location", "Ort ist erforderlich");
  } else if (!validateLocation(location)) {
    ctx.addError("location", "Ort darf nicht leer sein");
  }

  if (!description || typeof description !== "string") {
    ctx.addError("description", "Beschreibung ist erforderlich");
  } else if (!hasEventDescriptionContent(description)) {
    ctx.addError("description", "Beschreibung darf nicht leer sein");
  } else if (!isEventDescriptionWithinLimit(description)) {
    ctx.addError("description", `Beschreibung darf maximal ${MAX_EVENT_DESCRIPTION_BYTES.toLocaleString("de-DE")} Bytes haben`);
  }

  if (latitude !== undefined && latitude !== "" && !validateLatitude(String(latitude))) {
    ctx.addError("latitude", "Ungültiger Breitengrad (muss zwischen -90 und 90 liegen)");
  }

  if (longitude !== undefined && longitude !== "" && !validateLongitude(String(longitude))) {
    ctx.addError("longitude", "Ungültiger Längengrad (muss zwischen -180 und 180 liegen)");
  }

  if (request.type !== undefined && !validateEventType(request.type)) {
    ctx.addError("type", `Ungültiger Typ (muss ${describeAllowedEventTypes()} sein)`);
  }

  validateOptionalEventText(ctx, "title", request.title);
  validateOptionalEventText(ctx, "cost", request.cost);

  if (request.capacity !== undefined && request.capacity !== "" && request.capacity !== null && !validateEventCapacity(request.capacity)) {
    ctx.addError("capacity", EVENT_CAPACITY_ERROR);
  }

  validateVisibilityField(ctx, request, true);
  validateGuestRegistrationOpenField(ctx, request.guestRegistrationOpen);

  if (request.guestRegistrationOpen === true && parseVisibility(request.visibility) && request.visibility !== Visibility.PUBLIC) {
    ctx.addError("guestRegistrationOpen", GUEST_REGISTRATION_REQUIRES_PUBLIC_ERROR);
  }

  return ctx.toResult();
}

export function validateUpdateEventRequest(request: UpdateEventRequest): ValidationResult {
  const ctx = createValidationContext();
  const { date, timeFrom, timeTo, location, description } = request;

  if (date !== undefined) {
    if (date === "" || !validateDateTime(date, "12:00")) {
      ctx.addError("date", "Ungültiges Datumsformat");
    }
  }

  if (timeFrom !== undefined) {
    if (timeFrom === "" || !validateTimeFormat(timeFrom)) {
      ctx.addError("timeFrom", "Ungültiges Zeitformat für Uhrzeit von");
    }
  }

  if (timeTo !== undefined) {
    if (timeTo === "" || !validateTimeFormat(timeTo)) {
      ctx.addError("timeTo", "Ungültiges Zeitformat für Uhrzeit bis");
    }
  }

  if (location !== undefined) {
    if (location === "" || !validateLocation(location)) {
      ctx.addError("location", "Ort darf nicht leer sein");
    }
  }

  if (description !== undefined) {
    if (typeof description !== "string") {
      ctx.addError("description", "Beschreibung muss ein Text sein");
    } else if (!hasEventDescriptionContent(description)) {
      ctx.addError("description", "Beschreibung darf nicht leer sein");
    } else if (!isEventDescriptionWithinLimit(description)) {
      ctx.addError("description", `Beschreibung darf maximal ${MAX_EVENT_DESCRIPTION_BYTES.toLocaleString("de-DE")} Bytes haben`);
    }
  }

  if (request.latitude !== undefined && request.latitude !== "" && !validateLatitude(String(request.latitude))) {
    ctx.addError("latitude", "Ungültiger Breitengrad (muss zwischen -90 und 90 liegen)");
  }

  if (request.longitude !== undefined && request.longitude !== "" && !validateLongitude(String(request.longitude))) {
    ctx.addError("longitude", "Ungültiger Längengrad (muss zwischen -180 und 180 liegen)");
  }

  if (request.type !== undefined && !validateEventType(request.type)) {
    ctx.addError("type", `Ungültiger Typ (muss ${describeAllowedEventTypes()} sein)`);
  }

  validateOptionalEventText(ctx, "title", request.title);
  validateOptionalEventText(ctx, "cost", request.cost);

  if (request.capacity !== undefined && request.capacity !== "" && request.capacity !== null && !validateEventCapacity(request.capacity)) {
    ctx.addError("capacity", EVENT_CAPACITY_ERROR);
  }

  validateVisibilityField(ctx, request, false);
  validateGuestRegistrationOpenField(ctx, request.guestRegistrationOpen);

  if (timeFrom !== undefined && timeTo !== undefined && timeFrom !== "" && timeTo !== "") {
    if (validateTimeFormat(timeFrom) && validateTimeFormat(timeTo) && !isTimeRangeValid(timeFrom, timeTo)) {
      ctx.addError("timeTo", "Uhrzeit bis muss nach Uhrzeit von liegen");
    }
  }

  return ctx.toResult();
}

/**
 * Koordinaten aus dem Request-Body normalisieren. Der Unterschied liegt bei
 * fehlendem Wert: Beim Anlegen ("create") wird `undefined` zu `null`
 * (Koordinate leer speichern), beim Ändern ("update") bleibt `undefined`
 * erhalten (Feld nicht anfassen).
 */
export function normalizeCoordinate(
  value: string | number | null | undefined,
  mode: "create" | "update"
): number | null | undefined {
  if (value === undefined) return mode === "create" ? null : undefined;
  if (value === null) return null;
  if (typeof value === "number") return value;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  return parseFloat(trimmed);
}

export function validateVote(vote: string): vote is VoteType {
  return Object.values(VoteType).includes(vote as VoteType);
}
