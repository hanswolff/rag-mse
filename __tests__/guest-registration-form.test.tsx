import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { GuestRegistrationForm } from "@/components/guest-registration-form";

const mockFetch = jest.fn();
global.fetch = mockFetch as jest.MockedFunction<typeof fetch>;

const NEUTRAL_MESSAGE = "Bitte bestätigen Sie Ihre E-Mail-Adresse über den Link, den wir Ihnen geschickt haben.";

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function fillValidForm() {
  fireEvent.change(screen.getByLabelText("Name *"), { target: { value: "Erika Gast" } });
  fireEvent.change(screen.getByLabelText("E-Mail *"), { target: { value: "erika@example.com" } });
  fireEvent.change(screen.getByLabelText("Telefon (optional)"), { target: { value: "0171 1234567" } });
}

async function submitForm() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Als Gast anmelden" }));
  });
}

describe("GuestRegistrationForm", () => {
  let now: number;

  beforeEach(() => {
    mockFetch.mockReset();
    now = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders the fields, a hidden honeypot and the privacy note", () => {
    render(<GuestRegistrationForm eventId="event-1" />);

    expect(screen.getByLabelText("Name *")).toBeInTheDocument();
    expect(screen.getByLabelText("E-Mail *")).toBeInTheDocument();
    expect(screen.getByLabelText("Telefon (optional)")).toBeInTheDocument();

    const honeypot = document.querySelector<HTMLInputElement>('input[name="website"]')!;
    expect(honeypot.tabIndex).toBe(-1);
    expect(honeypot.closest('[aria-hidden="true"]')).toHaveClass("honeypot-field");

    expect(screen.getByRole("link", { name: "Datenschutzerklärung" })).toHaveAttribute("href", "/datenschutz#gastanmeldung");
  });

  it("shows validation errors without contacting the server", async () => {
    render(<GuestRegistrationForm eventId="event-1" />);

    fireEvent.change(screen.getByLabelText("E-Mail *"), { target: { value: "keine-mail" } });
    await submitForm();

    expect(screen.getByText("Name ist erforderlich")).toBeInTheDocument();
    expect(screen.getByText("Bitte geben Sie eine gültige E-Mail-Adresse ein")).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("sends the form with honeypot and fill duration and shows the neutral answer", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, { message: NEUTRAL_MESSAGE }));
    render(<GuestRegistrationForm eventId="event-1" />);

    fillValidForm();
    now += 8_000;
    await submitForm();

    expect(mockFetch).toHaveBeenCalledWith(
      "/api/events/event-1/gastanmeldung",
      expect.objectContaining({ method: "POST" })
    );
    expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({
      name: "Erika Gast",
      email: "erika@example.com",
      phone: "0171 1234567",
      website: "",
      fillDurationMs: 8_000,
    });
    await waitFor(() => expect(screen.getByText(NEUTRAL_MESSAGE)).toBeInTheDocument());
    expect(screen.queryByRole("form", { name: "Gastanmeldung" })).not.toBeInTheDocument();
  });

  it("passes a filled honeypot on to the server", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, { message: NEUTRAL_MESSAGE }));
    render(<GuestRegistrationForm eventId="event-1" />);

    fillValidForm();
    fireEvent.change(document.querySelector('input[name="website"]')!, { target: { value: "https://spam.example" } });
    await submitForm();

    expect(JSON.parse(mockFetch.mock.calls[0][1].body).website).toBe("https://spam.example");
  });

  it("maps server field errors onto the fields", async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(400, {
        error: "Telefonnummer enthält ungültige Zeichen",
        fieldErrors: [{ field: "phone", message: "Telefonnummer enthält ungültige Zeichen" }],
      })
    );
    render(<GuestRegistrationForm eventId="event-1" />);

    fillValidForm();
    await submitForm();

    await waitFor(() => expect(screen.getByText("Telefonnummer enthält ungültige Zeichen")).toBeInTheDocument());
    expect(screen.getByLabelText("Telefon (optional)")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows other server errors above the form", async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(409, { error: "Die Gastanmeldung für diesen Termin ist geschlossen." })
    );
    render(<GuestRegistrationForm eventId="event-1" />);

    fillValidForm();
    await submitForm();

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Die Gastanmeldung für diesen Termin ist geschlossen."));
    expect(screen.getByRole("form", { name: "Gastanmeldung" })).toBeInTheDocument();
  });
});
