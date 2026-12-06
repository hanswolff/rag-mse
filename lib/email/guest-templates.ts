export const GUEST_REGISTRATION_EMAIL_TEMPLATES = [
  "gastanmeldung-abgelehnt",
  "gastanmeldung-admin-neu",
  "gastanmeldung-admin-zurueckgezogen",
  "gastanmeldung-bereits-angemeldet",
  "gastanmeldung-bereits-eingetragen",
  "gastanmeldung-bestaetigen",
  "gastanmeldung-eingegangen",
  "gastanmeldung-konto-vorhanden",
  "gastanmeldung-nicht-moeglich",
  "gastanmeldung-termin-abgesagt",
  "gastanmeldung-zugelassen",
  "gastanmeldung-zurueckgezogen",
] as const;

const GUEST_TEMPLATE_SET: ReadonlySet<string> = new Set(GUEST_REGISTRATION_EMAIL_TEMPLATES);

export function isGuestRegistrationEmailTemplate(template: string): boolean {
  return GUEST_TEMPLATE_SET.has(template);
}
