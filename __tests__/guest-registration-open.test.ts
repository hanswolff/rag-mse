import { Visibility } from "@prisma/client";
import { isGuestRegistrationOpen, type GuestRegistrationWindow } from "@/lib/guest-registration";

function event(overrides: Partial<GuestRegistrationWindow> = {}): GuestRegistrationWindow {
  return {
    guestRegistrationOpen: true,
    visibility: Visibility.PUBLIC,
    date: new Date("2026-12-12T00:00:00+01:00"),
    timeFrom: "18:30",
    ...overrides,
  };
}

describe("isGuestRegistrationOpen", () => {
  const beforeStart = new Date("2026-12-12T18:29:00+01:00");

  it("ist offen bei geöffnetem Schalter, öffentlichem Termin und vor Terminbeginn", () => {
    expect(isGuestRegistrationOpen(event(), beforeStart)).toBe(true);
  });

  it("ist geschlossen, solange der Schalter aus ist", () => {
    expect(isGuestRegistrationOpen(event({ guestRegistrationOpen: false }), beforeStart)).toBe(false);
  });

  it.each([Visibility.MEMBER, Visibility.HIDDEN])("ist bei Sichtbarkeit %s trotz Schalter geschlossen", (visibility) => {
    expect(isGuestRegistrationOpen(event({ visibility }), beforeStart)).toBe(false);
  });

  it("schließt genau mit Terminbeginn (Datum + Uhrzeit von)", () => {
    expect(isGuestRegistrationOpen(event(), new Date("2026-12-12T18:30:00+01:00"))).toBe(false);
    expect(isGuestRegistrationOpen(event(), new Date("2026-12-13T09:00:00+01:00"))).toBe(false);
  });

  it("nimmt die Uhrzeit aus timeFrom, nicht aus der Uhrzeit des gespeicherten Datums", () => {
    const storedWithStart = event({ date: new Date("2026-12-12T18:30:00+01:00") });
    expect(isGuestRegistrationOpen(storedWithStart, beforeStart)).toBe(true);
    expect(isGuestRegistrationOpen(event({ timeFrom: "08:00" }), beforeStart)).toBe(false);
  });

  it("rechnet den Terminbeginn in Europe/Berlin, auch am Tag der Zeitumstellung", () => {
    const dstDay = event({ date: new Date("2027-03-28T00:00:00+01:00"), timeFrom: "10:00" });
    expect(isGuestRegistrationOpen(dstDay, new Date("2027-03-28T07:59:00Z"))).toBe(true);
    expect(isGuestRegistrationOpen(dstDay, new Date("2027-03-28T08:00:00Z"))).toBe(false);
  });
});
