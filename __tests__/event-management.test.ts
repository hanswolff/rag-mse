import { eventToFormData } from "@/lib/use-event-management";
import type { Event } from "@/types";

describe("event management helpers", () => {
  it("maps all copyable event fields to form data", () => {
    const event: Event = {
      id: "event-1",
      date: "2026-06-04T00:00:00.000Z",
      timeFrom: "09:30",
      timeTo: "12:15",
      location: "Schießstand Waren",
      title: "Dynamisches Pistolenschießen Level 1",
      description: "<p>Training Langwaffe</p>",
      latitude: 53.5162,
      longitude: 12.6791,
      type: "Training",
      cost: "25 € für Mitglieder, 40 € für Gäste",
      capacity: 12,
      visibility: "MEMBER",
      guestRegistrationOpen: true,
      createdAt: "2026-06-01T10:00:00.000Z",
      updatedAt: "2026-06-01T10:00:00.000Z",
    };

    expect(eventToFormData(event)).toEqual({
      date: "2026-06-04",
      timeFrom: "09:30",
      timeTo: "12:15",
      location: "Schießstand Waren",
      title: "Dynamisches Pistolenschießen Level 1",
      description: "<p>Training Langwaffe</p>",
      latitude: "53.5162",
      longitude: "12.6791",
      type: "Training",
      cost: "25 € für Mitglieder, 40 € für Gäste",
      capacity: "12",
      visibility: "MEMBER",
      guestRegistrationOpen: true,
    });
  });

  it("normalizes nullable event fields for form data", () => {
    const event: Event = {
      id: "event-2",
      date: "2026-06-05",
      timeFrom: "18:00",
      timeTo: "20:00",
      location: "Vereinsheim",
      title: null,
      description: "<p>Besprechung</p>",
      latitude: null,
      longitude: null,
      type: null,
      cost: null,
      capacity: null,
      visibility: "HIDDEN",
      guestRegistrationOpen: false,
      createdAt: "2026-06-01T10:00:00.000Z",
      updatedAt: "2026-06-01T10:00:00.000Z",
    };

    expect(eventToFormData(event)).toEqual({
      date: "2026-06-05",
      timeFrom: "18:00",
      timeTo: "20:00",
      location: "Vereinsheim",
      title: "",
      description: "<p>Besprechung</p>",
      latitude: "",
      longitude: "",
      type: "",
      cost: "",
      capacity: "",
      visibility: "HIDDEN",
      guestRegistrationOpen: false,
    });
  });
});
