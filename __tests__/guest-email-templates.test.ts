import { readdirSync } from "fs";
import path from "path";
import { GUEST_REGISTRATION_EMAIL_TEMPLATES, isGuestRegistrationEmailTemplate } from "@/lib/email/guest-templates";

describe("GUEST_REGISTRATION_EMAIL_TEMPLATES", () => {
  it("enthält genau die Vorlagen emails/templates/gastanmeldung-*.txt", () => {
    const files = readdirSync(path.join(process.cwd(), "emails", "templates"))
      .filter((file) => file.startsWith("gastanmeldung-") && file.endsWith(".txt"))
      .map((file) => file.replace(/\.txt$/, ""))
      .sort();

    expect([...GUEST_REGISTRATION_EMAIL_TEMPLATES].sort()).toEqual(files);
  });

  it("erkennt nur Gastanmeldungs-Vorlagen", () => {
    expect(isGuestRegistrationEmailTemplate("gastanmeldung-zugelassen")).toBe(true);
    expect(isGuestRegistrationEmailTemplate("passwort-zuruecksetzen")).toBe(false);
  });
});
