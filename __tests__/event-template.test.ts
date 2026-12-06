import { act, renderHook, waitFor } from "@testing-library/react";
import { useEventManagement } from "@/lib/use-event-management";
import { EMPTY_EVENT_FORM } from "@/lib/event-form-defaults";
import type { Event, NewEvent } from "@/types";

jest.mock("@/components/confirm-dialog", () => ({
  useConfirmDialog: () => jest.fn(),
}));
jest.mock("@/lib/use-admin-auth", () => ({
  useAdminAuth: () => ({ status: "loading", session: null }),
}));

const source: Event = {
  id: "old-event",
  date: "2020-01-15",
  timeFrom: "09:30",
  timeTo: "12:15",
  location: "Vereinsheim",
  title: "Lehrgang",
  description: "<p>Mit <strong>Formatierung</strong></p>",
  latitude: 0,
  longitude: 12.6,
  type: "Lehrgang",
  cost: "25 €",
  capacity: 12,
  visibility: "HIDDEN",
  guestRegistrationOpen: true,
  createdAt: "2020-01-01T10:00:00.000Z",
  updatedAt: "2020-01-01T10:00:00.000Z",
  voteCounts: { JA: 3, NEIN: 1, VIELLEICHT: 2 },
};
const expectedForm: NewEvent = {
  date: "",
  timeFrom: "09:30",
  timeTo: "12:15",
  location: "Vereinsheim",
  title: "Lehrgang",
  description: "<p>Mit <strong>Formatierung</strong></p>",
  latitude: "0",
  longitude: "12.6",
  type: "Lehrgang",
  cost: "25 €",
  capacity: "12",
  visibility: "HIDDEN",
  guestRegistrationOpen: false,
};

describe("Termin als Vorlage", () => {
  const originalFetch = global.fetch;
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ events: [], pagination: { pages: 1, total: 0 } }),
    });
  });
  afterEach(() => { global.fetch = originalFetch; });

  it.each(["PUBLIC", "MEMBER", "HIDDEN"] as const)("opens an independent create form preserving %s visibility (Gastanmeldungen nur bei PUBLIC)", (visibility) => {
    const { result } = renderHook(() => useEventManagement({ enabled: false }));
    act(() => result.current.startEditingEvent(source));
    act(() => result.current.startEventFromTemplate({ ...source, visibility }));
    expect(result.current.isModalOpen).toBe(true);
    expect(result.current.editingEvent).toBeNull();
    expect(result.current.initialEventData).toBeUndefined();
    expect(result.current.modalEventData).toEqual({
      ...expectedForm,
      visibility,
      guestRegistrationOpen: visibility === "PUBLIC",
    });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(source.date).toBe("2020-01-15");
  });

  it("discards a template and opens a clean create form next time without saving", () => {
    const { result } = renderHook(() => useEventManagement({ enabled: false }));
    act(() => result.current.startEventFromTemplate(source));
    act(() => result.current.closeModal());
    expect(result.current.isModalOpen).toBe(false);
    act(() => result.current.openCreateModal());
    expect(result.current.modalEventData).toEqual(EMPTY_EVENT_FORM);
    expect(result.current.editingEvent).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("saves edited template fields through POST without the source identity or registrations", async () => {
    const { result } = renderHook(() => useEventManagement({ enabled: false }));
    act(() => result.current.startEventFromTemplate(source));
    const form = { ...expectedForm, date: "2027-02-01", title: "Neuer Lehrgang" };
    act(() => result.current.setModalEventData(form));
    await act(async () => { await result.current.handleCreateEvent({ preventDefault: jest.fn() } as unknown as React.FormEvent); });
    expect(global.fetch).toHaveBeenCalledWith("/api/admin/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    await waitFor(() => expect(result.current.isModalOpen).toBe(false));
    expect(source.title).toBe("Lehrgang");
    expect(source.date).toBe("2020-01-15");
  });
});
