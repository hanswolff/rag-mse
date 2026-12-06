import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { EventFormModal } from "../components/event-form-modal";
import type { NewEvent } from "@/types";
import {
  createModalRenderer,
  includeSharedFormModalTests,
} from "./helpers/modal";

jest.mock("@/components/rich-text-editor", () => ({
  RichTextEditor: ({
    labelId,
    value,
    onChange,
    onBlur,
    disabled,
  }: {
    labelId: string;
    value: string;
    onChange: (value: string) => void;
    onBlur?: () => void;
    disabled?: boolean;
  }) => (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      disabled={disabled}
      aria-labelledby={labelId}
    />
  ),
}));

describe("EventFormModal", () => {
  const mockOnClose = jest.fn();
  const mockOnSubmit = jest.fn();
  const mockOnGeocode = jest.fn();

  const defaultEventData: NewEvent = {
    date: "2024-01-15",
    timeFrom: "10:00",
    timeTo: "12:00",
    location: "Vereinsheim",
    title: "",
    description: "Trainingstermin",
    latitude: "52.5200",
    longitude: "13.4050",
    type: "Training",
    cost: "",
    capacity: "",
    visibility: "PUBLIC",
    guestRegistrationOpen: false,
  };

  const initialEventData: NewEvent = {
    date: "2024-01-20",
    timeFrom: "14:00",
    timeTo: "16:00",
    location: "Sportplatz",
    title: "",
    description: "Wettkampf",
    latitude: "51.3400",
    longitude: "12.3750",
    type: "Wettkampf",
    cost: "",
    capacity: "",
    visibility: "HIDDEN",
    guestRegistrationOpen: false,
  };

  const { renderModal, modalElement } = createModalRenderer(EventFormModal, () => ({
    isOpen: true,
    onClose: mockOnClose,
    onSubmit: mockOnSubmit,
    isSubmitting: false,
    eventData: defaultEventData,
    setEventData: jest.fn(),
    isEditing: false,
    initialEventData: undefined,
  }));

  beforeEach(() => {
    mockOnClose.mockClear();
    mockOnSubmit.mockClear();
    mockOnGeocode.mockClear();
  });

  describe("Create Mode", () => {
    it("should render create modal with correct title", () => {
      renderModal();
      expect(screen.getByText("Neuen Termin erstellen")).toBeInTheDocument();
    });

    it("should show 'Erstellen' button in create mode", () => {
      renderModal();
      expect(screen.getByRole("button", { name: "Erstellen" })).toBeInTheDocument();
    });

    it("does not offer to copy the last event", () => {
      renderModal();
      expect(screen.queryByRole("button", { name: /letzten Termin übernehmen/ })).not.toBeInTheDocument();
    });

    it("requires a new date for a prefilled template", async () => {
      renderModal({ eventData: { ...defaultEventData, date: "" } });
      await userEvent.click(screen.getByRole("button", { name: "Erstellen" }));
      expect(mockOnSubmit).not.toHaveBeenCalled();
      expect(screen.getByText(/Datum ist erforderlich/)).toBeInTheDocument();
    });
  });

  describe("Edit Mode", () => {
    it("should render edit modal with correct title", () => {
      renderModal({ isEditing: true, initialEventData });
      expect(screen.getByText("Termin bearbeiten")).toBeInTheDocument();
    });

    it("should show 'Aktualisieren' button in edit mode", () => {
      renderModal({ isEditing: true, initialEventData });
      expect(screen.getByRole("button", { name: "Aktualisieren" })).toBeInTheDocument();
    });


  });

  describe("Schalter „Gastanmeldungen geöffnet“", () => {
    const switchFor = () => screen.getByRole("checkbox", { name: "Gastanmeldungen geöffnet" });

    it("lässt sich bei öffentlichen Terminen aktivieren", async () => {
      const setEventData = jest.fn();
      renderModal({ setEventData });

      expect(switchFor()).toBeEnabled();
      expect(switchFor()).not.toBeChecked();
      await userEvent.click(switchFor());

      expect(setEventData).toHaveBeenCalledWith(expect.objectContaining({ guestRegistrationOpen: true }));
    });

    it.each(["MEMBER", "HIDDEN"] as const)("ist bei Sichtbarkeit %s deaktiviert und erklärt warum", (visibility) => {
      renderModal({ eventData: { ...defaultEventData, visibility } });

      expect(switchFor()).toBeDisabled();
      expect(switchFor()).toHaveAccessibleDescription(/Nur bei öffentlichen Terminen möglich/);
    });

    it("setzt den Schalter beim Anlegen zurück, sobald der Termin nicht mehr öffentlich ist", async () => {
      const setEventData = jest.fn();
      renderModal({ setEventData, eventData: { ...defaultEventData, guestRegistrationOpen: true } });

      await userEvent.selectOptions(screen.getByLabelText("Sichtbarkeitsstufe"), "MEMBER");

      expect(setEventData).toHaveBeenLastCalledWith(
        expect.objectContaining({ visibility: "MEMBER", guestRegistrationOpen: false })
      );
    });

    it("behält den Schalter beim Bearbeiten, wenn die Sichtbarkeit wechselt", async () => {
      const setEventData = jest.fn();
      const eventData: NewEvent = { ...defaultEventData, guestRegistrationOpen: true };
      renderModal({ setEventData, eventData, isEditing: true, initialEventData: eventData });

      await userEvent.selectOptions(screen.getByLabelText("Sichtbarkeitsstufe"), "HIDDEN");

      expect(setEventData).toHaveBeenLastCalledWith(
        expect.objectContaining({ visibility: "HIDDEN", guestRegistrationOpen: true })
      );
    });

    it("lässt einen geöffneten Schalter bei nicht öffentlichem Termin schließen", async () => {
      const setEventData = jest.fn();
      renderModal({ setEventData, eventData: { ...defaultEventData, visibility: "MEMBER", guestRegistrationOpen: true } });

      expect(switchFor()).toBeEnabled();
      await userEvent.click(switchFor());

      expect(setEventData).toHaveBeenCalledWith(expect.objectContaining({ guestRegistrationOpen: false }));
    });
  });

  describe("Hinweis auf betroffene Gäste", () => {
    const HINT = "3 Gäste betroffen – sie werden nicht automatisch benachrichtigt.";

    it.each<[string, Partial<NewEvent>]>([
      ["Datum", { date: "2024-01-16" }],
      ["Uhrzeit von", { timeFrom: "09:00" }],
      ["Uhrzeit bis", { timeTo: "13:00" }],
      ["Ort", { location: "Schießstand Nord" }],
      ["Sichtbarkeit", { visibility: "MEMBER" }],
    ])("erscheint, wenn %s geändert wird", (_label, change) => {
      renderModal({
        isEditing: true,
        initialEventData: defaultEventData,
        eventData: { ...defaultEventData, ...change },
        activeGuestCount: 3,
      });

      const hint = screen.getByText(HINT);
      expect(hint).not.toHaveAttribute("role");
      expect(screen.getByRole("button", { name: "Aktualisieren" })).toHaveAccessibleDescription(HINT);
    });

    it("verwendet bei einem Gast die Einzahl", () => {
      renderModal({
        isEditing: true,
        initialEventData: defaultEventData,
        eventData: { ...defaultEventData, date: "2024-01-16" },
        activeGuestCount: 1,
      });

      expect(screen.getByText("1 Gast betroffen – er wird nicht automatisch benachrichtigt.")).toBeInTheDocument();
    });

    it.each<[string, Partial<React.ComponentProps<typeof EventFormModal>>]>([
      ["nichts Relevantes geändert wird", { eventData: { ...defaultEventData, description: "Neu", title: "Neu" }, activeGuestCount: 3 }],
      ["keine Gäste betroffen sind", { eventData: { ...defaultEventData, date: "2024-01-16" }, activeGuestCount: 0 }],
    ])("fehlt, wenn %s", (_label, props) => {
      renderModal({ isEditing: true, initialEventData: defaultEventData, ...props });

      expect(screen.queryByText(/betroffen/)).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Aktualisieren" })).not.toHaveAttribute("aria-describedby");
    });

    it("fehlt beim Anlegen", () => {
      renderModal({ eventData: { ...defaultEventData, date: "2024-01-16" }, initialEventData: defaultEventData, activeGuestCount: 3 });

      expect(screen.queryByText(/betroffen/)).not.toBeInTheDocument();
    });
  });

  describe("Form Fields", () => {
    it("should render all required fields with labels", () => {
      renderModal();
      expect(screen.getByLabelText(/Datum \*/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Uhrzeit von \*/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Uhrzeit bis \*/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Ort \*/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Beschreibung \*/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Breitengrad/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Längengrad/)).toBeInTheDocument();
    });

    it("should render type select with correct options", () => {
      renderModal();
      expect(screen.getByLabelText("Terminart")).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "Keine Terminart" })).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "Training" })).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "Wettkampf" })).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "Lehrgang" })).toBeInTheDocument();
    });

    it("should offer cost as an optional free-text field", () => {
      renderModal();
      const costInput = screen.getByLabelText("Kosten");
      expect(costInput).toHaveValue("");
      expect(costInput).not.toBeRequired();
      expect(costInput).toHaveAttribute("type", "text");
    });

    it("should let the title be filled and left empty", async () => {
      const user = userEvent.setup();
      const setEventData = jest.fn();
      renderModal({ setEventData });

      const titleInput = screen.getByLabelText("Titel");
      expect(titleInput).toHaveValue("");
      expect(titleInput).not.toBeRequired();

      await user.type(titleInput, "L");

      expect(setEventData).toHaveBeenCalledWith(
        expect.objectContaining({ title: "L" })
      );
    });

    it("offers the three visibility levels and reports the chosen one", async () => {
      const user = userEvent.setup();
      const setEventData = jest.fn();
      renderModal({ setEventData });
      const select = screen.getByLabelText("Sichtbarkeitsstufe");
      expect(select).toHaveValue("PUBLIC");
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(
        expect.arrayContaining(["Öffentlich", "Nur für Mitglieder", "Verborgen"])
      );

      await user.selectOptions(select, "MEMBER");

      expect(setEventData).toHaveBeenCalledWith(expect.objectContaining({ visibility: "MEMBER" }));
    });

    it("should render geocode button", () => {
      renderModal({ onGeocode: mockOnGeocode });
      expect(screen.getByRole("button", { name: /📍 Koordinaten suchen/ })).toBeInTheDocument();
    });

    it("should render shooting range picker button", () => {
      renderModal({ onGeocode: mockOnGeocode });
      expect(screen.getByRole("button", { name: "Standort auswählen" })).toBeInTheDocument();
    });
  });

  describe("Geocoding", () => {
    it("should call onGeocode when geocode button is clicked", async () => {
      const user = userEvent.setup();
      renderModal({
        eventData: { ...defaultEventData, location: "Test Location" },
        onGeocode: mockOnGeocode,
      });

      await user.click(screen.getByRole("button", { name: /📍 Koordinaten suchen/ }));

      expect(mockOnGeocode).toHaveBeenCalledTimes(1);
    });

    it("should disable geocode button when location is too short", () => {
      renderModal({
        eventData: { ...defaultEventData, location: "AB" },
        onGeocode: mockOnGeocode,
      });

      expect(screen.getByRole("button", { name: /📍 Koordinaten suchen/ })).toBeDisabled();
    });

    it("should show success message when geocode succeeds", () => {
      renderModal({ geocodeSuccess: true });
      expect(screen.getAllByText(/Koordinaten automatisch gefunden/)).toHaveLength(2);
    });

    it("should apply green border to coordinate inputs when geocode succeeds", () => {
      renderModal({ geocodeSuccess: true });
      expect(screen.getByLabelText(/Breitengrad/)).toHaveClass("border-green-700");
      expect(screen.getByLabelText(/Längengrad/)).toHaveClass("border-green-700");
    });
  });

  describe("Geocoding Disabled State", () => {
    it("should disable geocode button when isGeocoding is true", () => {
      renderModal({ isGeocoding: true, onGeocode: mockOnGeocode });
      expect(screen.getByRole("button", { name: "Suche…" })).toBeDisabled();
    });
  });

  describe("Form Submission", () => {
    it("should not call onSubmit when form has validation errors - empty date", async () => {
      const user = userEvent.setup();
      renderModal({ eventData: { ...defaultEventData, date: "" } });

      await user.click(screen.getByRole("button", { name: "Erstellen" }));

      expect(mockOnSubmit).not.toHaveBeenCalled();
      expect(screen.getByText("Datum ist erforderlich")).toBeInTheDocument();
    });

    it("should not call onSubmit when form has validation errors - empty location", async () => {
      const user = userEvent.setup();
      renderModal({ eventData: { ...defaultEventData, location: "" } });

      await user.click(screen.getByRole("button", { name: "Erstellen" }));

      expect(mockOnSubmit).not.toHaveBeenCalled();
      expect(screen.getByText("Ort ist erforderlich")).toBeInTheDocument();
    });

    it("should not call onSubmit when form has validation errors - empty description", async () => {
      const user = userEvent.setup();
      renderModal({ eventData: { ...defaultEventData, description: "" } });

      await user.click(screen.getByRole("button", { name: "Erstellen" }));

      expect(mockOnSubmit).not.toHaveBeenCalled();
      expect(screen.getByText("Beschreibung ist erforderlich")).toBeInTheDocument();
    });

    it("should not call onSubmit when form has all required fields empty", async () => {
      const user = userEvent.setup();
      renderModal({
        eventData: {
          ...defaultEventData,
          date: "",
          timeFrom: "",
          timeTo: "",
          location: "",
          description: "",
          latitude: "",
          longitude: "",
          type: "",
        },
      });

      await user.click(screen.getByRole("button", { name: "Erstellen" }));

      expect(mockOnSubmit).not.toHaveBeenCalled();
      expect(mockOnClose).not.toHaveBeenCalled();
      expect(screen.getByText("Datum ist erforderlich")).toBeInTheDocument();
      expect(screen.getByText("Ort ist erforderlich")).toBeInTheDocument();
      expect(screen.getByText("Beschreibung ist erforderlich")).toBeInTheDocument();
    });

    it("should clear validation state when modal is reopened", async () => {
      const user = userEvent.setup();
      const eventData = { ...defaultEventData, date: "" };
      const { rerender } = renderModal({ eventData });

      await user.click(screen.getByRole("button", { name: "Erstellen" }));
      expect(screen.getByText("Datum ist erforderlich")).toBeInTheDocument();

      rerender(modalElement({ eventData, isOpen: false }));
      rerender(modalElement({ eventData, isOpen: true }));

      expect(screen.queryByText("Datum ist erforderlich")).not.toBeInTheDocument();
    });
  });

  includeSharedFormModalTests({
    renderModal,
    onClose: mockOnClose,
    onSubmit: mockOnSubmit,
    dirtyEditProps: {
      eventData: { ...defaultEventData, location: "Changed Location" },
      isEditing: true,
      initialEventData,
    },
    cleanEditProps: {
      eventData: defaultEventData,
      isEditing: true,
      initialEventData: defaultEventData,
    },
    disabledWhenSubmitting: [/Ort/, /Breitengrad/, /Längengrad/, /Beschreibung/],
  });
});
