import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import TerminePage from "../app/admin/termine/page";
import { ConfirmDialogProvider } from "../components/confirm-dialog";

jest.mock("next-auth/react", () => ({
  useSession: jest.fn(() => ({
    data: { user: { role: "ADMIN" } },
    status: "authenticated",
  })),
}));

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(() => ({ push: jest.fn() })),
}));

jest.mock("../lib/use-event-management", () => ({
  useEventManagement: jest.fn(),
}));

import { useEventManagement } from "../lib/use-event-management";
import { useSession } from "next-auth/react";

describe("TerminePage (Admin)", () => {
  const mockHandlePageChange = jest.fn();
  const defaultHook = {
    events: [
      {
        id: "1",
        date: "2026-02-01",
        timeFrom: "18:00",
        timeTo: "20:00",
        location: "Vereinsheim",
        description: "Training",
        latitude: null,
        longitude: null,
        type: "Training",
        visibility: "PUBLIC",
        createdAt: "2026-01-01T10:00:00.000Z",
        updatedAt: "2026-01-01T10:00:00.000Z",
        _count: { votes: 3 },
        voteCounts: { JA: 3, NEIN: 1, VIELLEICHT: 1 },
      },
    ],
    currentPage: 1,
    totalPages: 2,
    totalEvents: 12,
    eventsPerPage: 10,
    isLoading: false,
    isCreatingEvent: false,
    isEditingEvent: false,
    isGeocoding: false,
    geocodeSuccess: false,
    error: "",
    success: "",
    editingEvent: null,
    modalEventData: {
      date: "",
      timeFrom: "",
      timeTo: "",
      location: "",
      description: "",
      latitude: "",
      longitude: "",
      type: "",
      visibility: "PUBLIC",
    },
    setModalEventData: jest.fn(),
    initialEventData: undefined,
    isModalOpen: false,
    handleCreateEvent: jest.fn(),
    handleUpdateEvent: jest.fn(),
    deleteEvent: jest.fn(),
    isDeletingEvent: false,
    startEditingEvent: jest.fn(),
    cancelEditingEvent: jest.fn(),
    handleGeocode: jest.fn(),
    startEventFromTemplate: jest.fn(),
    handlePublishEvent: jest.fn(),
    handlePageChange: mockHandlePageChange,
    openCreateModal: jest.fn(),
    closeModal: jest.fn(),
    refreshEvents: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useSession).mockReturnValue({ data: { user: { role: "ADMIN" } }, status: "authenticated" } as ReturnType<typeof useSession>);
    (useEventManagement as jest.Mock).mockReturnValue(defaultHook);
  });

  it.each(["ADMIN", "SITE_ADMINISTRATOR"])("offers the selected past hidden event as a template for %s", async (role) => {
    jest.mocked(useSession).mockReturnValue({ data: { user: { role } }, status: "authenticated" } as ReturnType<typeof useSession>);
    const event = { ...defaultHook.events[0], visibility: "HIDDEN" };
    jest.mocked(useEventManagement).mockReturnValue({ ...defaultHook, events: [event] } as unknown as ReturnType<typeof useEventManagement>);
    render(<TerminePage />);
    await userEvent.click(screen.getByRole("button", { name: "Als Vorlage verwenden" }));
    expect(defaultHook.startEventFromTemplate).toHaveBeenCalledWith(event);
  });

  it("does not offer write actions to an auditor", () => {
    jest.mocked(useSession).mockReturnValue({ data: { user: { role: "AUDITOR" } }, status: "authenticated" } as ReturnType<typeof useSession>);
    render(<TerminePage />);
    expect(screen.queryByRole("button", { name: "Als Vorlage verwenden" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Neuer Termin" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bearbeiten" })).not.toBeInTheDocument();
  });

  describe("Lösch-Dialog", () => {
    function renderWithEvent(overrides: Record<string, unknown>) {
      const event = { ...defaultHook.events[0], ...overrides };
      jest.mocked(useEventManagement).mockReturnValue({ ...defaultHook, events: [event] } as unknown as ReturnType<typeof useEventManagement>);
      render(<TerminePage />);
    }

    async function openDeleteDialog() {
      await userEvent.click(screen.getByRole("button", { name: "Löschen" }));
      return screen.getByRole("dialog");
    }

    it("bietet bei offenen oder zugelassenen Gästen die Absage-Mail an, standardmäßig eingeschaltet", async () => {
      renderWithEvent({ activeGuestCount: 3 });

      const dialog = await openDeleteDialog();

      expect(within(dialog).getByText("Betroffen: 3 Gäste mit offener oder zugelassener Gastanmeldung.")).toBeInTheDocument();
      expect(within(dialog).getByRole("checkbox", { name: "Gäste per E-Mail über die Absage informieren" })).toBeChecked();
      await userEvent.click(within(dialog).getByRole("button", { name: "Löschen" }));
      expect(defaultHook.deleteEvent).toHaveBeenCalledWith("1", true);
    });

    it("löscht ohne Benachrichtigung, wenn die Option abgewählt wird", async () => {
      renderWithEvent({ activeGuestCount: 1 });

      const dialog = await openDeleteDialog();
      expect(within(dialog).getByText("Betroffen: 1 Gast mit offener oder zugelassener Gastanmeldung.")).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole("checkbox", { name: "Gäste per E-Mail über die Absage informieren" }));
      await userEvent.click(within(dialog).getByRole("button", { name: "Löschen" }));

      expect(defaultHook.deleteEvent).toHaveBeenCalledWith("1", false);
    });

    it("zeigt ohne betroffene Gäste (auch bei vergangenen Terminen) keine Option", async () => {
      renderWithEvent({ activeGuestCount: 0 });

      const dialog = await openDeleteDialog();

      expect(within(dialog).getByText("Möchten Sie diesen Termin wirklich löschen?")).toBeInTheDocument();
      expect(within(dialog).queryByRole("checkbox")).not.toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole("button", { name: "Löschen" }));
      expect(defaultHook.deleteEvent).toHaveBeenCalledWith("1", true);
    });

    it("setzt den Fokus beim Öffnen auf „Abbrechen“", async () => {
      renderWithEvent({ activeGuestCount: 2 });

      const dialog = await openDeleteDialog();

      expect(within(dialog).getByRole("button", { name: "Abbrechen" })).toHaveFocus();
    });

    it("lässt sich während des Löschens weder per Escape noch per Klick daneben oder X schließen", async () => {
      const event = { ...defaultHook.events[0], activeGuestCount: 2 };
      const hook = { ...defaultHook, events: [event] };
      jest.mocked(useEventManagement).mockReturnValue(hook as unknown as ReturnType<typeof useEventManagement>);
      const { rerender } = render(<TerminePage />);
      await openDeleteDialog();

      jest.mocked(useEventManagement).mockReturnValue({ ...hook, isDeletingEvent: true } as unknown as ReturnType<typeof useEventManagement>);
      rerender(<TerminePage />);

      await userEvent.keyboard("{Escape}");
      await userEvent.click(screen.getByRole("button", { name: "Schließen" }));
      await userEvent.click(document.body);

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Abbrechen" })).toBeDisabled();
    });

    it("schließt nach dem Löschen und setzt den Fokus auf die Überschrift", async () => {
      jest.mocked(defaultHook.deleteEvent).mockResolvedValue(true);
      renderWithEvent({ activeGuestCount: 0 });

      const dialog = await openDeleteDialog();
      await userEvent.click(within(dialog).getByRole("button", { name: "Löschen" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole("heading", { name: "Termine verwalten", level: 1 })).toHaveFocus());
    });

    it("löscht nichts beim Abbrechen", async () => {
      renderWithEvent({ activeGuestCount: 2 });

      const dialog = await openDeleteDialog();
      await userEvent.click(within(dialog).getByRole("button", { name: "Abbrechen" }));

      expect(defaultHook.deleteEvent).not.toHaveBeenCalled();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("renders create button before the event list heading", () => {
    render(<TerminePage />);

    const createButton = screen.getByRole("button", { name: "Neuer Termin" });
    const listHeading = screen.getByRole("heading", { name: "Terminliste", level: 2 });

    expect(createButton.compareDocumentPosition(listHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("renders total events and pagination controls", () => {
    render(<TerminePage />);

    expect(screen.getByText("12 Termine gesamt")).toBeInTheDocument();
    expect(screen.getByText("Anmeldungen: 3–4 Anmeldungen")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Weiter" })).toBeInTheDocument();
  });

  it("shows the occupancy instead of the plain count when a capacity is set", () => {
    (useEventManagement as jest.Mock).mockReturnValue({
      ...defaultHook,
      events: [{ ...defaultHook.events[0], capacity: 12 }],
    });

    render(<TerminePage />);

    expect(
      screen.getByText("Anmeldungen: 3 von 12 Plätzen belegt (+1 vielleicht)")
    ).toBeInTheDocument();
    expect(screen.queryByText(/Überbucht/)).not.toBeInTheDocument();
  });

  it("warns about overbooking without blocking registrations", () => {
    (useEventManagement as jest.Mock).mockReturnValue({
      ...defaultHook,
      events: [
        {
          ...defaultHook.events[0],
          capacity: 2,
          voteCounts: { JA: 3, NEIN: 0, VIELLEICHT: 0 },
        },
      ],
    });

    render(<TerminePage />);

    expect(
      screen.getByText(
        "Überbucht: mehr Ja-Anmeldungen als Plätze. Die Anmeldung bleibt trotzdem offen."
      )
    ).toBeInTheDocument();
  });

  it("does not derive an occupancy from the plain vote count", () => {
    const { voteCounts, ...eventWithoutVoteCounts } = defaultHook.events[0];
    void voteCounts;
    (useEventManagement as jest.Mock).mockReturnValue({
      ...defaultHook,
      events: [{ ...eventWithoutVoteCounts, capacity: 2, _count: { votes: 3 } }],
    });

    render(<TerminePage />);

    expect(screen.queryByText(/belegt/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Überbucht/)).not.toBeInTheDocument();
    expect(screen.getByText("Anmeldungen: 3 Anmeldungen")).toBeInTheDocument();
  });

  it("keeps the registration count unchanged without a capacity", () => {
    render(<TerminePage />);

    expect(screen.getByText("Anmeldungen: 3–4 Anmeldungen")).toBeInTheDocument();
    expect(screen.queryByText(/belegt/)).not.toBeInTheDocument();
  });

  it("calls page change handler on pagination click", async () => {
    const user = userEvent.setup();
    render(<TerminePage />);

    await user.click(screen.getByRole("button", { name: "Weiter" }));

    expect(mockHandlePageChange).toHaveBeenCalledWith(2);
  });

  it("marks a HIDDEN event and offers to publish it", async () => {
    const user = userEvent.setup();
    (useEventManagement as jest.Mock).mockReturnValue({
      ...defaultHook,
      events: [{ ...defaultHook.events[0], id: "7", visibility: "HIDDEN" }],
    });

    render(<TerminePage />);

    expect(screen.getByText("Verborgen")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Veröffentlichen" }));
    expect(defaultHook.handlePublishEvent).toHaveBeenCalledWith("7");
  });

  it("marks a MEMBER event without a one-click publish button", () => {
    (useEventManagement as jest.Mock).mockReturnValue({
      ...defaultHook,
      events: [{ ...defaultHook.events[0], id: "7", visibility: "MEMBER" }],
    });

    render(<TerminePage />);

    expect(screen.getByText("Nur für Mitglieder")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Veröffentlichen" })).not.toBeInTheDocument();
  });

  it("shows neither badge nor publish button for a public event", () => {
    render(<TerminePage />);

    expect(screen.queryByText("Nur für Mitglieder")).not.toBeInTheDocument();
    expect(screen.queryByText("Verborgen")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Veröffentlichen" })).not.toBeInTheDocument();
  });
  describe("Anmeldungen aufklappen", () => {
    const registrationsResponse = {
      members: [
        { userId: "u1", name: "Anna Beispiel", vote: "JA" },
        { userId: "u2", name: "Bert Muster", vote: "NEIN" },
        { userId: "u3", name: "Carla Ohne", vote: null },
      ],
      guests: [
        {
          id: "g1",
          name: "Gerd Gast",
          email: "gerd@example.org",
          phone: null,
          status: "APPROVED",
          rejectionReason: null,
          decidable: true,
          createdAt: "2026-01-10T10:00:00.000Z",
          confirmedAt: "2026-01-10T10:05:00.000Z",
          decidedAt: "2026-01-11T09:00:00.000Z",
          decidedByName: "Admin",
          vote: "JA",
          source: "SELF",
        },
      ],
      pendingGuestCount: 0,
      activeGuestCount: 1,
    };
    const mockFetch = jest.fn();
    const originalFetch = global.fetch;

    beforeEach(() => {
      mockFetch.mockReset();
      mockFetch.mockResolvedValue({ ok: true, json: async () => registrationsResponse });
      global.fetch = mockFetch as unknown as typeof fetch;
    });

    afterAll(() => {
      global.fetch = originalFetch;
    });

    function renderPage() {
      render(
        <ConfirmDialogProvider>
          <TerminePage />
        </ConfirmDialogProvider>
      );
    }

    it("lädt die Anmeldungen erst beim Aufklappen und zeigt sie nach Ja/Nein/Vielleicht", async () => {
      renderPage();
      expect(mockFetch).not.toHaveBeenCalled();

      const toggle = screen.getByRole("button", { name: "Anmeldungen anzeigen" });
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      await userEvent.click(toggle);

      expect(await screen.findByText("Anna Beispiel")).toBeInTheDocument();
      expect(mockFetch).toHaveBeenCalledWith("/api/admin/events/1/registrations", { cache: "no-store" });
      expect(screen.getByRole("button", { name: "Anmeldungen ausblenden" })).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText("Bert Muster")).toBeInTheDocument();
      expect(screen.getByText("Gerd Gast (Gast)")).toBeInTheDocument();
      expect(screen.queryByText("Carla Ohne")).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Gastanmeldungen" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Ja: Anmeldung hinzufügen" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Anna Beispiel: Anmeldung entfernen" })).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Anmeldungen ausblenden" }));
      expect(screen.queryByText("Anna Beispiel")).not.toBeInTheDocument();
    });

    it("trägt ein Mitglied ein und aktualisiert danach die Terminliste", async () => {
      const refreshEvents = jest.fn().mockResolvedValue(undefined);
      jest.mocked(useEventManagement).mockReturnValue({ ...defaultHook, refreshEvents } as unknown as ReturnType<typeof useEventManagement>);
      renderPage();

      await userEvent.click(screen.getByRole("button", { name: "Anmeldungen anzeigen" }));
      await userEvent.click(await screen.findByRole("button", { name: "Vielleicht: Anmeldung hinzufügen" }));
      const dialog = screen.getByRole("dialog");
      await userEvent.selectOptions(within(dialog).getByLabelText("Nicht angemeldetes Mitglied"), "u3");
      await userEvent.click(within(dialog).getByRole("button", { name: "Hinzufügen" }));

      await waitFor(() => expect(refreshEvents).toHaveBeenCalled());
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/admin/events/1/registrations",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ type: "member", userId: "u3", vote: "VIELLEICHT" }),
        })
      );
      expect(await screen.findByText("Mitgliedsanmeldung gespeichert")).toBeInTheDocument();
    });

    it("behält aufgeklappte Anmeldungen, wenn die Liste neu geladen wird", async () => {
      const { rerender } = render(
        <ConfirmDialogProvider>
          <TerminePage />
        </ConfirmDialogProvider>
      );
      await userEvent.click(screen.getByRole("button", { name: "Anmeldungen anzeigen" }));
      expect(await screen.findByText("Anna Beispiel")).toBeInTheDocument();

      jest.mocked(useEventManagement).mockReturnValue({ ...defaultHook, isLoading: true } as unknown as ReturnType<typeof useEventManagement>);
      rerender(<ConfirmDialogProvider><TerminePage /></ConfirmDialogProvider>);
      jest.mocked(useEventManagement).mockReturnValue(defaultHook as unknown as ReturnType<typeof useEventManagement>);
      rerender(<ConfirmDialogProvider><TerminePage /></ConfirmDialogProvider>);

      expect(screen.getByRole("button", { name: "Anmeldungen ausblenden" })).toHaveAttribute("aria-expanded", "true");
      expect(await screen.findByText("Anna Beispiel")).toBeInTheDocument();
    });

    it("zeigt beim ersten Öffnen einen Ladehinweis statt eines Fehlers", async () => {
      mockFetch.mockImplementation(() => new Promise(() => {}));
      renderPage();

      await userEvent.click(screen.getByRole("button", { name: "Anmeldungen anzeigen" }));

      expect(screen.getByText("Anmeldungen werden geladen…")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("meldet, wenn die Terminliste nach einer Änderung nicht aktualisiert werden konnte", async () => {
      const refreshEvents = jest.fn().mockRejectedValue(new Error("Die Terminliste konnte nicht aktualisiert werden."));
      jest.mocked(useEventManagement).mockReturnValue({ ...defaultHook, refreshEvents } as unknown as ReturnType<typeof useEventManagement>);
      renderPage();

      await userEvent.click(screen.getByRole("button", { name: "Anmeldungen anzeigen" }));
      await userEvent.click(await screen.findByRole("button", { name: "Ja: Anmeldung hinzufügen" }));
      const dialog = screen.getByRole("dialog");
      await userEvent.selectOptions(within(dialog).getByLabelText("Nicht angemeldetes Mitglied"), "u3");
      await userEvent.click(within(dialog).getByRole("button", { name: "Hinzufügen" }));

      expect(await screen.findByText("Die Terminliste konnte nicht aktualisiert werden.")).toBeInTheDocument();
      expect(screen.getByText("Mitgliedsanmeldung gespeichert")).toBeInTheDocument();
    });

    it("zeigt einem Prüfer die Anmeldungen nur lesend", async () => {
      jest.mocked(useSession).mockReturnValue({ data: { user: { role: "AUDITOR" } }, status: "authenticated" } as ReturnType<typeof useSession>);
      renderPage();

      await userEvent.click(screen.getByRole("button", { name: "Anmeldungen anzeigen" }));

      expect(await screen.findByText("Anna Beispiel")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Anmeldung hinzufügen/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Anmeldung entfernen/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Gerd Gast: löschen" })).not.toBeInTheDocument();
    });

    it("meldet einen Ladefehler im aufgeklappten Bereich", async () => {
      mockFetch.mockResolvedValue({ ok: false, json: async () => ({ error: "Termin nicht gefunden" }) });
      renderPage();

      await userEvent.click(screen.getByRole("button", { name: "Anmeldungen anzeigen" }));

      expect(await screen.findByText("Termin nicht gefunden")).toBeInTheDocument();
    });
  });
});
